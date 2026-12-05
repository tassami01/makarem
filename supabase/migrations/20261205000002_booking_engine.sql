-- MAKAREM booking engine: pricing, availability, reservation creation,
-- admin operations and statistics. Errors are raised with stable codes
-- ('MKR_...') in the message so the app can show French text for each.

-- ---------------------------------------------------------------------------
-- Pricing
-- ---------------------------------------------------------------------------
create or replace function public.nightly_price(p_room_type_id uuid, p_night date)
returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select r.price
       from rate_rules r
      where r.room_type_id = p_room_type_id
        and r.is_active
        and p_night between r.start_date and r.end_date
        and (r.weekdays is null or extract(dow from p_night)::smallint = any (r.weekdays))
      order by r.priority desc, r.created_at desc
      limit 1),
    (select t.base_price from room_types t where t.id = p_room_type_id)
  )
$$;

create or replace function public.quote_stay(p_room_type_id uuid, p_check_in date, p_check_out date)
returns table (night date, price numeric)
language sql stable security definer set search_path = public as $$
  select d::date, public.nightly_price(p_room_type_id, d::date)
    from generate_series(p_check_in, p_check_out - 1, interval '1 day') d
$$;

-- Validates a requested stay against the motel's rules. Raises on failure.
create or replace function public.assert_valid_stay(p_check_in date, p_check_out date)
returns void
language plpgsql stable security definer set search_path = public as $$
declare
  s motel_settings;
  n integer;
begin
  select * into s from motel_settings where id = 1;
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in then
    raise exception 'MKR_INVALID_DATES';
  end if;
  if p_check_in < motel_today() then
    raise exception 'MKR_DATE_IN_PAST';
  end if;
  if p_check_in > motel_today() + s.booking_horizon_days then
    raise exception 'MKR_TOO_FAR_AHEAD';
  end if;
  n := p_check_out - p_check_in;
  if n < s.min_nights then
    raise exception 'MKR_STAY_TOO_SHORT';
  end if;
  if n > s.max_nights then
    raise exception 'MKR_STAY_TOO_LONG';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Availability (public)
-- ---------------------------------------------------------------------------
create or replace function public.free_rooms(p_room_type_id uuid, p_check_in date, p_check_out date,
                                             p_ignore_reservation uuid default null)
returns setof public.rooms
language sql stable security definer set search_path = public as $$
  select r.*
    from rooms r
   where r.room_type_id = p_room_type_id
     and r.is_active
     and not exists (
       select 1 from reservations x
        where x.room_id = r.id
          and x.status in ('pending', 'confirmed', 'checked_in')
          and x.stay && daterange(p_check_in, p_check_out, '[)')
          and (p_ignore_reservation is null or x.id <> p_ignore_reservation))
     and not exists (
       select 1 from room_blocks b
        where b.room_id = r.id
          and b.period && daterange(p_check_in, p_check_out, '[)'))
   order by r.label
$$;

create or replace function public.search_availability(p_check_in date, p_check_out date,
                                                      p_adults integer default 1, p_children integer default 0)
returns table (
  room_type_id uuid, slug text, name text, nights integer,
  available_rooms integer, total_amount numeric, priced boolean, fits_guests boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_valid_stay(p_check_in, p_check_out);
  return query
  select t.id, t.slug, t.name, (p_check_out - p_check_in),
         (select count(*)::integer from free_rooms(t.id, p_check_in, p_check_out)),
         q.total, q.missing = 0,
         (coalesce(p_adults, 1) <= t.capacity_adults
           and coalesce(p_adults, 1) + coalesce(p_children, 0) <= t.capacity_adults + t.capacity_children)
    from room_types t
    cross join lateral (
      select sum(price) as total, count(*) filter (where price is null) as missing
        from quote_stay(t.id, p_check_in, p_check_out)) q
   where t.is_active
   order by t.sort_order, t.name;
end $$;

-- Busy dates for one room type (for greying out calendar days): a night is
-- unavailable when no active room of the type is free that night.
create or replace function public.room_type_unavailable_nights(p_room_type_id uuid, p_from date, p_to date)
returns table (night date)
language sql stable security definer set search_path = public as $$
  select d::date
    from generate_series(p_from, least(p_to, p_from + 400) - 1, interval '1 day') d
   where not exists (select 1 from free_rooms(p_room_type_id, d::date, d::date + 1))
$$;

-- ---------------------------------------------------------------------------
-- Reservation creation (server only: called with the service role)
-- ---------------------------------------------------------------------------
create or replace function public.generate_reference() returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  suffix text := '';
begin
  for i in 1..5 loop
    suffix := suffix || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return 'MKR-' || to_char(motel_today(), 'YYMM') || '-' || suffix;
end $$;

create or replace function public.create_reservation(
  p_room_type_id   uuid,
  p_check_in       date,
  p_check_out      date,
  p_adults         integer,
  p_children       integer,
  p_full_name      text,
  p_phone          text,
  p_email          text,
  p_note           text,
  p_expected_total numeric default null
)
returns table (reservation_id uuid, reference text, total_amount numeric, status public.reservation_status)
language plpgsql volatile security definer set search_path = public as $$
declare
  t           room_types;
  s           motel_settings;
  ns          notification_settings;
  v_total     numeric;
  v_missing   integer;
  v_prices    jsonb;
  v_customer  uuid;
  v_room      record;
  v_id        uuid;
  v_ref       text;
  v_pending   integer;
  v_number    text;
  v_payload   jsonb;
begin
  -- Basic input validation (the app validates too; never trust it alone).
  p_full_name := btrim(p_full_name);
  p_email     := nullif(lower(btrim(coalesce(p_email, ''))), '');
  p_note      := nullif(btrim(coalesce(p_note, '')), '');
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

  select * into t from room_types where id = p_room_type_id;
  if not found or not t.is_active then
    raise exception 'MKR_ROOM_TYPE_UNAVAILABLE';
  end if;
  if coalesce(p_adults, 0) < 1 or coalesce(p_children, 0) < 0
     or p_adults > t.capacity_adults
     or p_adults + coalesce(p_children, 0) > t.capacity_adults + t.capacity_children then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;

  -- Price is always computed here, from the database.
  select sum(q.price), count(*) filter (where q.price is null),
         jsonb_agg(jsonb_build_object('date', q.night, 'price', q.price) order by q.night)
    into v_total, v_missing, v_prices
    from quote_stay(t.id, p_check_in, p_check_out) q;
  if v_missing > 0 then
    raise exception 'MKR_PRICE_NOT_SET';
  end if;
  if p_expected_total is not null and p_expected_total <> v_total then
    raise exception 'MKR_PRICE_CHANGED';
  end if;

  -- Anti-abuse: limit open pending requests per phone number.
  select count(*) into v_pending
    from reservations r
   where r.guest_phone = p_phone and r.status = 'pending' and r.check_out > motel_today();
  if v_pending >= 3 then
    raise exception 'MKR_TOO_MANY_PENDING';
  end if;

  -- Customer record (matched by phone). An existing customer's saved
  -- details are NOT overwritten by public input; the booking keeps its own copy.
  insert into customers (full_name, phone, email)
  values (p_full_name, p_phone, p_email)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_customer;

  select * into s from motel_settings where id = 1;

  -- Try each free room. The exclusion constraint is the real guard: if a
  -- concurrent request took the room first, we move on to the next one.
  for v_room in select * from free_rooms(t.id, p_check_in, p_check_out) loop
    for attempt in 1..5 loop
      v_ref := generate_reference();
      begin
        insert into reservations (reference, room_type_id, room_id, customer_id,
                                  guest_name, guest_phone, guest_email,
                                  check_in, check_out, adults, children, status,
                                  currency, nightly_prices, total_amount, customer_note, source)
        values (v_ref, t.id, v_room.id, v_customer,
                p_full_name, p_phone, p_email,
                p_check_in, p_check_out, p_adults, coalesce(p_children, 0), 'pending',
                s.currency, v_prices, v_total, p_note, 'website')
        returning id into v_id;
        exit;
      exception
        when unique_violation then
          v_id := null;            -- reference collision: retry with a new one
        when exclusion_violation then
          v_id := null;            -- room taken concurrently: next room
          exit;
      end;
    end loop;
    exit when v_id is not null;
  end loop;

  if v_id is null then
    raise exception 'MKR_UNAVAILABLE';
  end if;

  insert into reservation_events (reservation_id, actor_label, event, to_status, details)
  values (v_id, 'client', 'created', 'pending',
          jsonb_build_object('total', v_total, 'check_in', p_check_in, 'check_out', p_check_out));

  -- Queue admin notifications. Whether WhatsApp is actually configured is
  -- decided by the app's sender; nothing is marked "sent" here.
  select * into ns from notification_settings where id = 1;
  v_payload := jsonb_build_object(
    'reference', v_ref, 'room_type', t.name, 'room', v_room.label,
    'check_in', p_check_in, 'check_out', p_check_out, 'nights', p_check_out - p_check_in,
    'adults', p_adults, 'children', coalesce(p_children, 0),
    'guest_name', p_full_name, 'guest_phone', p_phone, 'guest_email', p_email,
    'total', v_total, 'currency', s.currency, 'note', p_note);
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

-- Public lookup of one booking: needs the reference AND the phone number.
create or replace function public.get_reservation_public(p_reference text, p_phone text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reference', r.reference, 'status', r.status,
    'check_in', r.check_in, 'check_out', r.check_out, 'nights', r.nights,
    'adults', r.adults, 'children', r.children,
    'guest_name', r.guest_name, 'guest_phone', r.guest_phone, 'guest_email', r.guest_email,
    'total_amount', r.total_amount, 'currency', r.currency, 'nightly_prices', r.nightly_prices,
    'customer_note', r.customer_note, 'created_at', r.created_at,
    'room_type', jsonb_build_object('name', t.name, 'slug', t.slug))
    from reservations r join room_types t on t.id = r.room_type_id
   where r.reference = upper(btrim(p_reference)) and r.guest_phone = p_phone
$$;

-- ---------------------------------------------------------------------------
-- Admin operations (require a logged-in admin)
-- ---------------------------------------------------------------------------
create or replace function public.assert_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'MKR_FORBIDDEN';
  end if;
end $$;

create or replace function public.admin_set_reservation_status(
  p_reservation_id uuid, p_status public.reservation_status, p_note text default null)
returns public.reservations
language plpgsql volatile security definer set search_path = public as $$
declare
  r      reservations;
  ok     boolean;
  v_prev reservation_status;
begin
  perform assert_admin();
  select * into r from reservations where id = p_reservation_id for update;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  v_prev := r.status;

  ok := case r.status
    when 'pending'    then p_status in ('confirmed', 'rejected', 'cancelled')
    when 'confirmed'  then p_status in ('checked_in', 'cancelled', 'no_show', 'pending')
    when 'checked_in' then p_status in ('checked_out')
    else false
  end;
  if not ok then
    raise exception 'MKR_INVALID_TRANSITION';
  end if;

  update reservations
     set status       = p_status,
         confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
         cancelled_at = case when p_status in ('cancelled', 'rejected') then now() else cancelled_at end
   where id = r.id
   returning * into r;

  insert into reservation_events (reservation_id, actor_id, actor_label, event, from_status, to_status, details)
  values (r.id, auth.uid(), 'admin', 'status_changed', v_prev, p_status,
          jsonb_build_object('note', nullif(btrim(coalesce(p_note, '')), '')));

  -- Queue a customer update for the statuses a guest needs to know about.
  if p_status in ('confirmed', 'rejected', 'cancelled') then
    insert into notifications (reservation_id, audience, recipient, kind, payload)
    values (r.id, 'customer', r.guest_phone, 'status_changed',
            jsonb_build_object('reference', r.reference, 'status', p_status,
                               'guest_name', r.guest_name,
                               'check_in', r.check_in, 'check_out', r.check_out));
  end if;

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
  old_r    reservations;
  new_r    reservations;
  v_room   rooms;
  t        room_types;
  v_total  numeric;
  v_prices jsonb;
  v_missing integer;
begin
  perform assert_admin();
  select * into old_r from reservations where id = p_reservation_id for update;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in then
    raise exception 'MKR_INVALID_DATES';
  end if;

  select * into v_room from rooms where id = coalesce(p_room_id, old_r.room_id);
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  select * into t from room_types where id = v_room.room_type_id;
  if p_adults < 1 or p_children < 0 or p_adults + p_children > t.capacity_adults + t.capacity_children then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;
  if old_r.status in ('pending', 'confirmed', 'checked_in') and exists (
       select 1 from room_blocks b
        where b.room_id = v_room.id and b.period && daterange(p_check_in, p_check_out, '[)')) then
    raise exception 'MKR_UNAVAILABLE';
  end if;

  if p_recalculate then
    select sum(q.price), count(*) filter (where q.price is null),
           jsonb_agg(jsonb_build_object('date', q.night, 'price', q.price) order by q.night)
      into v_total, v_missing, v_prices
      from quote_stay(t.id, p_check_in, p_check_out) q;
    if v_missing > 0 then
      raise exception 'MKR_PRICE_NOT_SET';
    end if;
  else
    v_total  := coalesce(p_total_amount, old_r.total_amount);
    v_prices := old_r.nightly_prices;
    if v_total < 0 then
      raise exception 'MKR_INVALID_AMOUNT';
    end if;
  end if;

  begin
    update reservations
       set check_in = p_check_in, check_out = p_check_out,
           room_id = v_room.id, room_type_id = t.id,
           adults = p_adults, children = p_children,
           total_amount = v_total, nightly_prices = v_prices,
           admin_note = p_admin_note
     where id = old_r.id
     returning * into new_r;
  exception when exclusion_violation then
    raise exception 'MKR_UNAVAILABLE';
  end;

  insert into reservation_events (reservation_id, actor_id, actor_label, event, details)
  values (new_r.id, auth.uid(), 'admin', 'modified', jsonb_build_object(
    'before', jsonb_build_object('check_in', old_r.check_in, 'check_out', old_r.check_out,
              'room_id', old_r.room_id, 'adults', old_r.adults, 'children', old_r.children,
              'total_amount', old_r.total_amount),
    'after',  jsonb_build_object('check_in', new_r.check_in, 'check_out', new_r.check_out,
              'room_id', new_r.room_id, 'adults', new_r.adults, 'children', new_r.children,
              'total_amount', new_r.total_amount)));
  return new_r;
end $$;

create or replace function public.admin_create_room_block(
  p_room_id uuid, p_start date, p_end date, p_reason text)
returns public.room_blocks
language plpgsql volatile security definer set search_path = public as $$
declare
  b room_blocks;
begin
  perform assert_admin();
  if p_end <= p_start then
    raise exception 'MKR_INVALID_DATES';
  end if;
  -- Lock the room's active reservations so a booking can't slip in meanwhile.
  perform 1 from rooms where id = p_room_id for update;
  if exists (select 1 from reservations x
              where x.room_id = p_room_id
                and x.status in ('pending', 'confirmed', 'checked_in')
                and x.stay && daterange(p_start, p_end, '[)')) then
    raise exception 'MKR_BLOCK_CONFLICT';
  end if;
  insert into room_blocks (room_id, start_date, end_date, reason, created_by)
  values (p_room_id, p_start, p_end, nullif(btrim(coalesce(p_reason, '')), ''), auth.uid())
  returning * into b;
  return b;
end $$;

-- Dashboard statistics for a date range [p_from, p_to).
create or replace function public.admin_dashboard_stats(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_rooms     integer;
  v_days      integer := greatest(p_to - p_from, 1);
  v_occupied  integer;
  result      jsonb;
begin
  perform assert_admin();
  select count(*) into v_rooms from rooms where is_active;
  select coalesce(sum(upper(x.stay * daterange(p_from, p_to, '[)')) - lower(x.stay * daterange(p_from, p_to, '[)'))), 0)
    into v_occupied
    from reservations x
   where x.status in ('confirmed', 'checked_in', 'checked_out')
     and x.stay && daterange(p_from, p_to, '[)');

  select jsonb_build_object(
    'total',          (select count(*) from reservations),
    'today_created',  (select count(*) from reservations where (created_at at time zone 'Africa/Algiers')::date = motel_today()),
    'today_arrivals', (select count(*) from reservations where check_in = motel_today() and status in ('confirmed', 'checked_in')),
    'today_departures', (select count(*) from reservations where check_out = motel_today() and status in ('checked_in', 'checked_out')),
    'pending',        (select count(*) from reservations where status = 'pending'),
    'confirmed',      (select count(*) from reservations where status in ('confirmed', 'checked_in')),
    'cancelled',      (select count(*) from reservations where status in ('cancelled', 'rejected')),
    'revenue_range',  (select coalesce(sum(total_amount), 0) from reservations
                        where status in ('confirmed', 'checked_in', 'checked_out')
                          and check_in >= p_from and check_in < p_to),
    'pending_value',  (select coalesce(sum(total_amount), 0) from reservations where status = 'pending'),
    'active_rooms',   v_rooms,
    'occupied_room_nights', v_occupied,
    'occupancy_rate', case when v_rooms = 0 then 0
                           else round(v_occupied::numeric / (v_rooms * v_days), 4) end,
    'from', p_from, 'to', p_to)
  into result;
  return result;
end $$;
