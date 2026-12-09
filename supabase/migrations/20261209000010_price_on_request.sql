-- MAKAREM: bookings without published prices + national ID card number.
-- The motel may choose not to publish prices. Rooms without a price can still
-- be requested online; the total stays empty ("à définir") until staff set it
-- when confirming. Rooms with a price keep the exact computed total.

alter table public.reservations alter column total_amount drop not null;

-- National ID card number of the main guest (required for online bookings).
-- Only staff can read it (reservations are admin-only under RLS); it is never
-- returned by public functions.
alter table public.reservations
  add column if not exists guest_id_number text
  check (guest_id_number is null or guest_id_number ~ '^[A-Z0-9]{6,20}$');

-- New trailing parameter: replace the previous signature.
drop function if exists public.create_room_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text);

create or replace function public.public_search_rooms(p_check_in date, p_check_out date, p_guests integer)
returns table (room_id uuid, nights integer, total_amount numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_valid_stay(p_check_in, p_check_out);
  if p_guests is null or p_guests < 1 or p_guests > 20 then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;
  return query
  select r.id, (p_check_out - p_check_in), case when q.missing = 0 then q.total end
    from rooms r
    cross join lateral (
      select sum(price) as total, count(*) filter (where price is null) as missing
        from quote_room_stay(r.id, p_check_in, p_check_out)) q
   where room_is_bookable(r)
     and room_capacity(r) >= p_guests
     and room_is_free(r.id, p_check_in, p_check_out)
   order by (q.missing = 0) desc, q.total, r.sort_order, r.label;
end $$;

create or replace function public.create_room_reservation(
  p_room_id        uuid,
  p_check_in       date,
  p_check_out      date,
  p_adults         integer,
  p_children       integer,
  p_full_name      text,
  p_phone          text,
  p_email          text,
  p_note           text,
  p_expected_total numeric default null,
  p_arrival_window text default null,
  p_id_number      text default null
)
returns table (reservation_id uuid, reference text, total_amount numeric, status public.reservation_status)
language plpgsql volatile security definer set search_path = public as $$
declare
  v_room      rooms;
  t           room_types;
  s           motel_settings;
  ns          notification_settings;
  v_total     numeric;
  v_missing   integer;
  v_prices    jsonb;
  v_customer  uuid;
  v_id        uuid;
  v_ref       text;
  v_pending   integer;
  v_number    text;
  v_payload   jsonb;
begin
  p_full_name := btrim(p_full_name);
  p_email     := nullif(lower(btrim(coalesce(p_email, ''))), '');
  p_note      := nullif(btrim(coalesce(p_note, '')), '');
  p_arrival_window := nullif(btrim(coalesce(p_arrival_window, '')), '');
  if p_arrival_window is not null and p_arrival_window not in ('before_14', '14_18', '18_22', 'after_22') then
    raise exception 'MKR_INVALID_ARRIVAL';
  end if;
  p_id_number := upper(regexp_replace(coalesce(p_id_number, ''), '[\s.-]', '', 'g'));
  if p_id_number !~ '^[A-Z0-9]{6,20}$' then
    raise exception 'MKR_INVALID_ID_NUMBER';
  end if;
  if p_full_name is null or char_length(p_full_name) < 2 or char_length(p_full_name) > 120 then
    raise exception 'MKR_INVALID_NAME';
  end if;
  if p_phone is null or p_phone !~ '^\+?[0-9]{8,15}$' then
    raise exception 'MKR_INVALID_PHONE';
  end if;
  if p_email is not null and p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'MKR_INVALID_EMAIL';
  end if;

  perform assert_valid_stay(p_check_in, p_check_out);

  -- Lock the room: concurrent bookings of the same room are serialised here,
  -- and the exclusion constraint remains the final guard.
  select * into v_room from rooms where id = p_room_id for update;
  if not found or not room_is_bookable(v_room) then
    raise exception 'MKR_ROOM_TYPE_UNAVAILABLE';
  end if;
  select * into t from room_types where id = v_room.room_type_id;
  if coalesce(p_adults, 0) < 1 or coalesce(p_children, 0) < 0
     or p_adults + coalesce(p_children, 0) > room_capacity(v_room) then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;
  if not room_is_free(v_room.id, p_check_in, p_check_out) then
    raise exception 'MKR_UNAVAILABLE';
  end if;

  select sum(q.price), count(*) filter (where q.price is null),
         jsonb_agg(jsonb_build_object('date', q.night, 'price', q.price) order by q.night)
    into v_total, v_missing, v_prices
    from quote_room_stay(v_room.id, p_check_in, p_check_out) q;
  -- No price configured: the request is still recorded; the hotel gives the
  -- price when it confirms (total stays empty until staff set it).
  if v_missing > 0 then
    v_total := null;
  end if;
  if p_expected_total is not null and p_expected_total is distinct from v_total then
    raise exception 'MKR_PRICE_CHANGED';
  end if;

  select count(*) into v_pending
    from reservations r
   where r.guest_phone = p_phone and r.status = 'pending' and r.check_out > motel_today();
  if v_pending >= 3 then
    raise exception 'MKR_TOO_MANY_PENDING';
  end if;

  insert into customers (full_name, phone, email)
  values (p_full_name, p_phone, p_email)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_customer;

  select * into s from motel_settings where id = 1;

  for attempt in 1..5 loop
    v_ref := generate_reference();
    begin
      insert into reservations (reference, room_type_id, room_id, customer_id,
                                guest_name, guest_phone, guest_email,
                                check_in, check_out, adults, children, status,
                                currency, nightly_prices, total_amount, customer_note, arrival_window, source,
                                guest_id_number)
      values (v_ref, t.id, v_room.id, v_customer,
              p_full_name, p_phone, p_email,
              p_check_in, p_check_out, p_adults, coalesce(p_children, 0), 'pending',
              s.currency, v_prices, v_total, p_note, p_arrival_window, 'website',
              p_id_number)
      returning id into v_id;
      exit;
    exception
      when unique_violation then
        v_id := null;
      when exclusion_violation then
        raise exception 'MKR_UNAVAILABLE';
    end;
  end loop;
  if v_id is null then
    raise exception 'MKR_UNAVAILABLE';
  end if;

  insert into reservation_events (reservation_id, actor_label, event, to_status, details)
  values (v_id, 'client', 'created', 'pending',
          jsonb_build_object('total', v_total, 'check_in', p_check_in, 'check_out', p_check_out,
                             'room_id', v_room.id, 'room', v_room.label));

  select * into ns from notification_settings where id = 1;
  v_payload := jsonb_build_object(
    'reference', v_ref, 'room_type', t.name, 'room', v_room.label, 'room_title', v_room.title,
    'check_in', p_check_in, 'check_out', p_check_out, 'nights', p_check_out - p_check_in,
    'adults', p_adults, 'children', coalesce(p_children, 0),
    'guest_name', p_full_name, 'guest_phone', p_phone, 'guest_email', p_email,
    'total', v_total, 'currency', s.currency, 'note', p_note, 'arrival_window', p_arrival_window);
  if ns.notify_admin_on_booking then
    if coalesce(array_length(ns.admin_whatsapp_numbers, 1), 0) = 0 then
      insert into notifications (reservation_id, audience, recipient, kind, payload, status, error)
      values (v_id, 'admin', null, 'booking_created', v_payload, 'not_configured',
              'Aucun numéro WhatsApp administrateur configuré');
    else
      foreach v_number in array ns.admin_whatsapp_numbers loop
        insert into notifications (reservation_id, audience, recipient, kind, payload)
        values (v_id, 'admin', v_number, 'booking_created', v_payload);
      end loop;
    end if;
  end if;

  return query select v_id, v_ref, v_total, 'pending'::reservation_status;
end $$;

create or replace function public.admin_create_reservation(
  p_room_id      uuid,
  p_check_in     date,
  p_check_out    date,
  p_adults       integer,
  p_children     integer,
  p_full_name    text,
  p_phone        text,
  p_email        text,
  p_note         text,
  p_total_amount numeric default null,
  p_status       public.reservation_status default 'confirmed')
returns public.reservations
language plpgsql volatile security definer set search_path = public as $$
declare
  v_room     rooms;
  t          room_types;
  s          motel_settings;
  v_total    numeric;
  v_missing  integer;
  v_prices   jsonb;
  v_customer uuid;
  v_ref      text;
  r          reservations;
begin
  perform assert_admin();
  p_full_name := btrim(coalesce(p_full_name, ''));
  p_email     := nullif(lower(btrim(coalesce(p_email, ''))), '');
  p_note      := nullif(btrim(coalesce(p_note, '')), '');
  if char_length(p_full_name) < 2 or char_length(p_full_name) > 120 then
    raise exception 'MKR_INVALID_NAME';
  end if;
  if p_phone is null or p_phone !~ '^\+?[0-9]{8,15}$' then
    raise exception 'MKR_INVALID_PHONE';
  end if;
  if p_email is not null and p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'MKR_INVALID_EMAIL';
  end if;
  if p_status not in ('pending', 'confirmed', 'checked_in') then
    raise exception 'MKR_INVALID_TRANSITION';
  end if;
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in
     or p_check_out - p_check_in > 90 then
    raise exception 'MKR_INVALID_DATES';
  end if;
  if p_status = 'checked_in' and not (p_check_in <= motel_today() and p_check_out > motel_today()) then
    raise exception 'MKR_INVALID_DATES';
  end if;
  if p_status <> 'checked_in' and p_check_in < motel_today() then
    raise exception 'MKR_DATE_IN_PAST';
  end if;

  select * into v_room from rooms where id = p_room_id for update;
  if not found or not v_room.is_active then
    raise exception 'MKR_NOT_FOUND';
  end if;
  if v_room.under_maintenance then
    raise exception 'MKR_MAINTENANCE';
  end if;
  select * into t from room_types where id = v_room.room_type_id;
  if coalesce(p_adults, 0) < 1 or coalesce(p_children, 0) < 0
     or p_adults + coalesce(p_children, 0) > room_capacity(v_room) then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;
  if not room_is_free(v_room.id, p_check_in, p_check_out) then
    raise exception 'MKR_UNAVAILABLE';
  end if;

  select sum(q.price), count(*) filter (where q.price is null),
         jsonb_agg(jsonb_build_object('date', q.night, 'price', q.price) order by q.night)
    into v_total, v_missing, v_prices
    from quote_room_stay(v_room.id, p_check_in, p_check_out) q;
  if p_total_amount is not null then
    if p_total_amount < 0 or p_total_amount > 100000000 then
      raise exception 'MKR_INVALID_AMOUNT';
    end if;
    v_total := round(p_total_amount, 2);
  elsif v_missing > 0 then
    v_total := null;  -- price to be set later by staff
  end if;

  insert into customers (full_name, phone, email)
  values (p_full_name, p_phone, p_email)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_customer;

  select * into s from motel_settings where id = 1;

  for attempt in 1..5 loop
    v_ref := generate_reference();
    begin
      insert into reservations (reference, room_type_id, room_id, customer_id,
                                guest_name, guest_phone, guest_email,
                                check_in, check_out, adults, children, status,
                                currency, nightly_prices, total_amount, customer_note, source,
                                confirmed_at)
      values (v_ref, t.id, v_room.id, v_customer,
              p_full_name, p_phone, p_email,
              p_check_in, p_check_out, p_adults, coalesce(p_children, 0), p_status,
              s.currency, v_prices, v_total, p_note, 'reception',
              case when p_status in ('confirmed', 'checked_in') then now() end)
      returning * into r;
      exit;
    exception
      when unique_violation then
        r := null;
      when exclusion_violation then
        raise exception 'MKR_UNAVAILABLE';
    end;
  end loop;
  if r.id is null then
    raise exception 'MKR_UNAVAILABLE';
  end if;

  insert into reservation_events (reservation_id, actor_id, actor_label, event, to_status, details)
  values (r.id, auth.uid(), 'admin', 'created', p_status,
          jsonb_build_object('total', v_total, 'check_in', p_check_in, 'check_out', p_check_out,
                             'source', 'reception', 'manual_total', p_total_amount is not null));
  return r;
end $$;

create or replace function public.admin_update_reservation(
  p_reservation_id uuid,
  p_check_in       date,
  p_check_out      date,
  p_room_id        uuid,
  p_adults         integer,
  p_children       integer,
  p_recalculate    boolean,
  p_total_amount   numeric,
  p_admin_note     text)
returns public.reservations
language plpgsql volatile security definer set search_path = public as $$
declare
  old_r     reservations;
  new_r     reservations;
  v_room    rooms;
  v_total   numeric;
  v_prices  jsonb;
  v_missing integer;
  v_active  boolean;
  v_changed boolean;
begin
  perform assert_admin();
  select * into old_r from reservations where id = p_reservation_id for update;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in
     or p_check_out - p_check_in > 90 then
    raise exception 'MKR_INVALID_DATES';
  end if;

  select * into v_room from rooms where id = coalesce(p_room_id, old_r.room_id) for update;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  if coalesce(p_adults, 0) < 1 or coalesce(p_children, 0) < 0
     or p_adults + p_children > room_capacity(v_room) then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;

  v_active  := old_r.status in ('pending', 'confirmed', 'checked_in');
  v_changed := v_room.id <> old_r.room_id or p_check_in <> old_r.check_in or p_check_out <> old_r.check_out;
  if v_active and v_changed then
    if not v_room.is_active or v_room.under_maintenance then
      raise exception 'MKR_MAINTENANCE';
    end if;
    if not room_is_free(v_room.id, p_check_in, p_check_out, old_r.id) then
      raise exception 'MKR_UNAVAILABLE';
    end if;
  end if;

  if p_recalculate then
    select sum(q.price), count(*) filter (where q.price is null),
           jsonb_agg(jsonb_build_object('date', q.night, 'price', q.price) order by q.night)
      into v_total, v_missing, v_prices
      from quote_room_stay(v_room.id, p_check_in, p_check_out) q;
    if v_missing > 0 then
      raise exception 'MKR_PRICE_NOT_SET';
    end if;
  else
    v_total  := coalesce(p_total_amount, old_r.total_amount);
    v_prices := old_r.nightly_prices;
    if v_total is not null and (v_total < 0 or v_total > 100000000) then
      raise exception 'MKR_INVALID_AMOUNT';
    end if;
  end if;

  begin
    update reservations
       set check_in = p_check_in, check_out = p_check_out,
           room_id = v_room.id, room_type_id = v_room.room_type_id,
           adults = p_adults, children = p_children,
           total_amount = v_total, nightly_prices = v_prices,
           admin_note = p_admin_note
     where id = old_r.id
     returning * into new_r;
  exception when exclusion_violation then
    raise exception 'MKR_UNAVAILABLE';
  end;

  if v_changed or new_r.total_amount is distinct from old_r.total_amount
     or new_r.adults <> old_r.adults or new_r.children <> old_r.children then
    insert into reservation_events (reservation_id, actor_id, actor_label, event, details)
    values (new_r.id, auth.uid(), 'admin', 'modified', jsonb_build_object(
      'before', jsonb_build_object('check_in', old_r.check_in, 'check_out', old_r.check_out,
                'room_id', old_r.room_id, 'adults', old_r.adults, 'children', old_r.children,
                'total_amount', old_r.total_amount),
      'after',  jsonb_build_object('check_in', new_r.check_in, 'check_out', new_r.check_out,
                'room_id', new_r.room_id, 'adults', new_r.adults, 'children', new_r.children,
                'total_amount', new_r.total_amount)));
  end if;
  return new_r;
end $$;

revoke execute on function public.create_room_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text, text) from public;
grant execute on function public.create_room_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text, text) to anon, authenticated, service_role;
