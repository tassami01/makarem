-- MAKAREM: room-level catalogue and booking of a specific room.
--
-- * room_types become "categories" (Single, Double, ...).
-- * Every physical room has its own title, description, capacity, price,
--   photos, amenities and status, and can be booked individually.
-- * Availability is always computed from real reservation dates and
--   closures. The only manual statuses are "maintenance" and "inactive".
-- * The overlap guard stays the exclusion constraint on reservations.

-- ---------------------------------------------------------------------------
-- Rooms: per-room content
-- ---------------------------------------------------------------------------
alter table public.rooms
  add column if not exists slug              text,
  add column if not exists title             text,
  add column if not exists short_description text,
  add column if not exists description       text,
  add column if not exists capacity          integer,
  add column if not exists base_price        numeric(12,2),
  add column if not exists size_m2           numeric(6,1),
  add column if not exists beds              text,
  add column if not exists under_maintenance boolean not null default false,
  add column if not exists sort_order        integer not null default 0,
  add column if not exists updated_at        timestamptz not null default now();

update public.rooms
   set slug  = coalesce(slug, 'chambre-' || trim(both '-' from lower(regexp_replace(label, '[^a-zA-Z0-9]+', '-', 'g')))),
       title = coalesce(title, 'Chambre ' || label);

alter table public.rooms
  alter column slug set not null,
  alter column title set not null,
  add constraint rooms_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add constraint rooms_title_length check (char_length(btrim(title)) between 2 and 80),
  add constraint rooms_capacity_range check (capacity is null or capacity between 1 and 20),
  add constraint rooms_base_price_positive check (base_price is null or base_price >= 0),
  add constraint rooms_size_positive check (size_m2 is null or size_m2 > 0);
create unique index if not exists rooms_slug_key on public.rooms (slug);

create trigger rooms_updated before update on public.rooms
  for each row execute function public.set_updated_at();

-- Photos and amenities per room
create table public.room_photos (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  storage_path text not null,            -- path in the 'room-photos' bucket
  alt          text check (alt is null or char_length(alt) <= 200),
  sort_order   integer not null default 0,  -- 0 = cover photo
  created_at   timestamptz not null default now()
);
create index room_photos_room_idx on public.room_photos (room_id, sort_order);

create table public.room_amenities (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  amenity_id uuid not null references public.amenities (id) on delete cascade,
  primary key (room_id, amenity_id)
);

alter table public.room_photos enable row level security;
alter table public.room_amenities enable row level security;
create policy "admins manage room photos" on public.room_photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage room amenities" on public.room_amenities
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- The public site reads rooms through public_list_rooms() only.

-- Seasonal prices can target a whole category or a single room.
alter table public.rate_rules
  add column if not exists room_id uuid references public.rooms (id) on delete cascade,
  alter column room_type_id drop not null;
alter table public.rate_rules
  add constraint rate_rules_one_target check ((room_type_id is null) <> (room_id is null));
create index if not exists rate_rules_room_idx on public.rate_rules (room_id, start_date, end_date);

-- Website content managed from the dashboard (empty = section hidden).
alter table public.motel_settings
  add column if not exists hero_image   text,                          -- storage path in 'room-photos'
  add column if not exists highlights   jsonb not null default '[]'::jsonb,  -- [{ "value": "24", "label": "Chambres" }]
  add column if not exists testimonials jsonb not null default '[]'::jsonb;  -- [{ "name": "", "text": "", "origin": "", "rating": 5 }]

-- ---------------------------------------------------------------------------
-- Categories requested by the owner. Prices stay empty until set.
-- ---------------------------------------------------------------------------
insert into public.room_types (slug, name, capacity_adults, capacity_children, is_active, sort_order)
values ('single',            'Chambre Single',         1, 0, true, 1),
       ('double',            'Chambre Double',         2, 0, true, 2),
       ('triple',            'Chambre Triple',         3, 0, true, 3),
       ('familiale',         'Chambre Familiale',      4, 0, true, 4),
       ('vip',               'Chambre VIP',            2, 0, true, 5),
       ('suite-balcon',      'Suite avec balcon',      2, 0, true, 6)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Pricing and availability for one room
-- ---------------------------------------------------------------------------
-- Effective capacity (total guests) of a room.
create or replace function public.room_capacity(r public.rooms)
returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(r.capacity, (select t.capacity_adults + t.capacity_children from room_types t where t.id = r.room_type_id))
$$;

-- Price of one night: room rule > category rule > room price > category price.
create or replace function public.room_nightly_price(p_room_id uuid, p_night date)
returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select x.price from rate_rules x
      where x.room_id = p_room_id and x.is_active
        and p_night between x.start_date and x.end_date
        and (x.weekdays is null or extract(dow from p_night)::smallint = any (x.weekdays))
      order by x.priority desc, x.created_at desc limit 1),
    (select x.price from rate_rules x join rooms r on r.room_type_id = x.room_type_id
      where r.id = p_room_id and x.is_active
        and p_night between x.start_date and x.end_date
        and (x.weekdays is null or extract(dow from p_night)::smallint = any (x.weekdays))
      order by x.priority desc, x.created_at desc limit 1),
    (select coalesce(r.base_price, t.base_price) from rooms r join room_types t on t.id = r.room_type_id
      where r.id = p_room_id))
$$;

create or replace function public.quote_room_stay(p_room_id uuid, p_check_in date, p_check_out date)
returns table (night date, price numeric)
language sql stable security definer set search_path = public as $$
  select d::date, room_nightly_price(p_room_id, d::date)
    from generate_series(p_check_in, p_check_out - 1, interval '1 day') d
$$;

-- True when no active reservation or closure overlaps the stay.
create or replace function public.room_is_free(p_room_id uuid, p_check_in date, p_check_out date,
                                               p_ignore_reservation uuid default null)
returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
           select 1 from reservations x
            where x.room_id = p_room_id
              and x.status in ('pending', 'confirmed', 'checked_in')
              and x.stay && daterange(p_check_in, p_check_out, '[)')
              and (p_ignore_reservation is null or x.id <> p_ignore_reservation))
     and not exists (
           select 1 from room_blocks b
            where b.room_id = p_room_id
              and b.period && daterange(p_check_in, p_check_out, '[)'))
$$;

-- A room can be booked online when it, and its category, are active and
-- it is not under maintenance.
create or replace function public.room_is_bookable(r public.rooms)
returns boolean
language sql stable security definer set search_path = public as $$
  select r.is_active and not r.under_maintenance
     and exists (select 1 from room_types t where t.id = r.room_type_id and t.is_active)
$$;

-- Category-level availability now also skips rooms under maintenance.
create or replace function public.free_rooms(p_room_type_id uuid, p_check_in date, p_check_out date,
                                             p_ignore_reservation uuid default null)
returns setof public.rooms
language sql stable security definer set search_path = public as $$
  select r.*
    from rooms r
   where r.room_type_id = p_room_type_id
     and r.is_active
     and not r.under_maintenance
     and room_is_free(r.id, p_check_in, p_check_out, p_ignore_reservation)
   order by r.label
$$;

-- ---------------------------------------------------------------------------
-- Public API (publishable key)
-- ---------------------------------------------------------------------------
-- Catalogue of rooms shown on the website.
create or replace function public.public_list_rooms()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.room order by x.t_sort, x.r_sort, x.label), '[]'::jsonb)
    from (
      select t.sort_order as t_sort, r.sort_order as r_sort, r.label,
             jsonb_build_object(
               'id', r.id, 'slug', r.slug, 'label', r.label, 'title', r.title,
               'short_description', r.short_description, 'description', r.description,
               'capacity', room_capacity(r), 'size_m2', r.size_m2, 'beds', r.beds,
               'base_price', coalesce(r.base_price, t.base_price),
               'under_maintenance', r.under_maintenance,
               'category', jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name,
                                              'description', t.short_description),
               'photos', coalesce((
                  select jsonb_agg(jsonb_build_object('id', p.id, 'storage_path', p.storage_path, 'alt', p.alt)
                                   order by p.sort_order, p.created_at)
                    from room_photos p where p.room_id = r.id), '[]'::jsonb),
               'amenities', coalesce((
                  select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label, 'icon', a.icon, 'category', a.category)
                                   order by a.sort_order, a.label)
                    from room_amenities ra join amenities a on a.id = ra.amenity_id
                   where ra.room_id = r.id and a.is_active), '[]'::jsonb)) as room
        from rooms r join room_types t on t.id = r.room_type_id
       where r.is_active and t.is_active) x
$$;

-- Rooms free for the whole stay that fit the guests, with their total price.
create or replace function public.public_search_rooms(p_check_in date, p_check_out date, p_guests integer)
returns table (room_id uuid, nights integer, total_amount numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_valid_stay(p_check_in, p_check_out);
  if p_guests is null or p_guests < 1 or p_guests > 20 then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;
  return query
  select r.id, (p_check_out - p_check_in), q.total
    from rooms r
    cross join lateral (
      select sum(price) as total, count(*) filter (where price is null) as missing
        from quote_room_stay(r.id, p_check_in, p_check_out)) q
   where room_is_bookable(r)
     and room_capacity(r) >= p_guests
     and q.missing = 0
     and room_is_free(r.id, p_check_in, p_check_out)
   order by q.total, r.label;
end $$;

create or replace function public.public_quote_room(p_room_id uuid, p_check_in date, p_check_out date)
returns table (night date, price numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_valid_stay(p_check_in, p_check_out);
  if not exists (select 1 from rooms r where r.id = p_room_id and room_is_bookable(r)) then
    raise exception 'MKR_ROOM_TYPE_UNAVAILABLE';
  end if;
  return query select q.night, q.price from quote_room_stay(p_room_id, p_check_in, p_check_out) q;
end $$;

-- Nights a given room cannot be booked (for the date picker).
create or replace function public.public_room_unavailable_nights(p_room_id uuid, p_from date, p_to date)
returns table (night date)
language plpgsql stable security definer set search_path = public as $$
declare
  v_from date := greatest(coalesce(p_from, motel_today()), motel_today());
  v_to   date := least(coalesce(p_to, motel_today() + 400), motel_today() + 400);
begin
  if not exists (select 1 from rooms r where r.id = p_room_id and room_is_bookable(r)) then
    return;
  end if;
  return query
    select d::date
      from generate_series(v_from, v_to - 1, interval '1 day') d
     where not room_is_free(p_room_id, d::date, d::date + 1);
end $$;

-- Booking of one specific room by a customer.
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
  p_arrival_window text default null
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
  if v_missing > 0 then
    raise exception 'MKR_PRICE_NOT_SET';
  end if;
  if p_expected_total is not null and p_expected_total <> v_total then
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
                                currency, nightly_prices, total_amount, customer_note, arrival_window, source)
      values (v_ref, t.id, v_room.id, v_customer,
              p_full_name, p_phone, p_email,
              p_check_in, p_check_out, p_adults, coalesce(p_children, 0), 'pending',
              s.currency, v_prices, v_total, p_note, p_arrival_window, 'website')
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

-- Public reservation lookup now includes the room booked.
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
    'room_type', jsonb_build_object('name', t.name, 'slug', t.slug),
    'room', jsonb_build_object('label', rm.label, 'title', rm.title, 'slug', rm.slug))
    from reservations r
    join room_types t on t.id = r.room_type_id
    join rooms rm on rm.id = r.room_id
   where r.reference = upper(btrim(p_reference)) and r.guest_phone = p_phone
$$;

-- ---------------------------------------------------------------------------
-- Admin: bookings and changes use the room's own capacity and prices.
-- ---------------------------------------------------------------------------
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
    raise exception 'MKR_PRICE_NOT_SET';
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
    if v_total < 0 or v_total > 100000000 then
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

  if v_changed or new_r.total_amount <> old_r.total_amount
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

-- Delete a room only when it has no booking history.
create or replace function public.admin_delete_room(p_room_id uuid)
returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare
  v_paths text[];
begin
  perform assert_admin();
  if exists (select 1 from reservations where room_id = p_room_id) then
    raise exception 'MKR_ROOM_HAS_RESERVATIONS';
  end if;
  select coalesce(array_agg(storage_path), '{}') into v_paths from room_photos where room_id = p_room_id;
  delete from rooms where id = p_room_id;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  return v_paths;   -- the app removes these files from Storage
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.room_capacity(public.rooms) from public, anon, authenticated;
revoke execute on function public.room_nightly_price(uuid, date) from public, anon, authenticated;
revoke execute on function public.quote_room_stay(uuid, date, date) from public, anon, authenticated;
revoke execute on function public.room_is_free(uuid, date, date, uuid) from public, anon, authenticated;
revoke execute on function public.room_is_bookable(public.rooms) from public, anon, authenticated;
revoke execute on function public.public_list_rooms() from public;
revoke execute on function public.public_search_rooms(date, date, integer) from public;
revoke execute on function public.public_quote_room(uuid, date, date) from public;
revoke execute on function public.public_room_unavailable_nights(uuid, date, date) from public;
revoke execute on function public.create_room_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text) from public;
revoke execute on function public.admin_delete_room(uuid) from public, anon;

grant execute on function public.public_list_rooms() to anon, authenticated;
grant execute on function public.public_search_rooms(date, date, integer) to anon, authenticated;
grant execute on function public.public_quote_room(uuid, date, date) to anon, authenticated;
grant execute on function public.public_room_unavailable_nights(uuid, date, date) to anon, authenticated;
grant execute on function public.create_room_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, text) to anon, authenticated;
grant execute on function public.get_reservation_public(text, text) to anon, authenticated;
grant execute on function public.admin_delete_room(uuid) to authenticated;
grant execute on all functions in schema public to service_role;
