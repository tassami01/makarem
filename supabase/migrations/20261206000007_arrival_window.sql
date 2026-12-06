-- Professional booking form: optional estimated arrival window.
alter table public.reservations
  add column if not exists arrival_window text
  check (arrival_window in ('before_14', '14_18', '18_22', 'after_22'));

-- The signature changes (new trailing parameter), so replace the function.
drop function if exists public.create_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric);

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
  p_expected_total numeric default null,
  p_arrival_window text default null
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
  p_arrival_window := nullif(btrim(coalesce(p_arrival_window, '')), '');
  if p_arrival_window is not null and p_arrival_window not in ('before_14', '14_18', '18_22', 'after_22') then
    raise exception 'MKR_INVALID_ARRIVAL';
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
                                  currency, nightly_prices, total_amount, customer_note, arrival_window, source)
        values (v_ref, t.id, v_room.id, v_customer,
                p_full_name, p_phone, p_email,
                p_check_in, p_check_out, p_adults, coalesce(p_children, 0), 'pending',
                s.currency, v_prices, v_total, p_note, p_arrival_window, 'website')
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


create or replace function public.get_reservation_public(p_reference text, p_phone text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reference', r.reference, 'status', r.status,
    'check_in', r.check_in, 'check_out', r.check_out, 'nights', r.nights,
    'adults', r.adults, 'children', r.children,
    'guest_name', r.guest_name, 'guest_phone', r.guest_phone, 'guest_email', r.guest_email,
    'total_amount', r.total_amount, 'currency', r.currency, 'nightly_prices', r.nightly_prices,
    'customer_note', r.customer_note, 'arrival_window', r.arrival_window, 'created_at', r.created_at,
    'room_type', jsonb_build_object('name', t.name, 'slug', t.slug))
    from reservations r join room_types t on t.id = r.room_type_id
   where r.reference = upper(btrim(p_reference)) and r.guest_phone = p_phone
$$;


revoke execute on function public.create_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text) from public;
grant execute on function public.create_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text) to anon, authenticated;
grant execute on function public.get_reservation_public(text, text) to anon, authenticated;
grant execute on function public.create_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text) to service_role;
