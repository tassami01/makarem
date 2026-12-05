-- MAKAREM booking platform: core schema
-- Customers book a room TYPE; the database assigns a physical ROOM.
-- An exclusion constraint guarantees that one room never holds two active,
-- overlapping stays, even under concurrent requests.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.reservation_status as enum (
  'pending', 'confirmed', 'checked_in', 'checked_out', 'rejected', 'cancelled', 'no_show'
);

create type public.notification_status as enum (
  'queued', 'not_configured', 'sending', 'sent', 'failed'
);

create type public.admin_role as enum ('owner', 'staff');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Motel-local "today" (Algiers has no DST, UTC+1).
create or replace function public.motel_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Algiers')::date
$$;

-- ---------------------------------------------------------------------------
-- Admin users
-- ---------------------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  role       public.admin_role not null default 'staff',
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Settings (single row). Every business value starts EMPTY: nothing invented.
-- ---------------------------------------------------------------------------
create table public.motel_settings (
  id                   smallint primary key default 1 check (id = 1),
  name                 text not null default 'MAKAREM',
  tagline              text,
  description          text,
  address              text,
  city                 text,
  maps_url             text,
  phone                text,
  email                text,
  whatsapp_number      text,          -- public "Contactez-nous" number
  check_in_time        time,
  check_out_time       time,
  currency             text not null default 'DZD',
  min_nights           integer not null default 1 check (min_nights >= 1),
  max_nights           integer not null default 30 check (max_nights >= min_nights),
  booking_horizon_days integer not null default 365 check (booking_horizon_days between 1 and 1095),
  policies             jsonb not null default '[]'::jsonb,  -- [{ "title": "...", "body": "..." }]
  updated_at           timestamptz not null default now()
);
insert into public.motel_settings (id) values (1);
create trigger motel_settings_updated before update on public.motel_settings
  for each row execute function public.set_updated_at();

-- Private settings: never readable by the public.
create table public.notification_settings (
  id                       smallint primary key default 1 check (id = 1),
  admin_whatsapp_numbers   text[] not null default '{}',
  notify_admin_on_booking  boolean not null default true,
  updated_at               timestamptz not null default now()
);
insert into public.notification_settings (id) values (1);
create trigger notification_settings_updated before update on public.notification_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.amenities (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  icon       text,                       -- lucide icon name
  category   text not null default 'room' check (category in ('room', 'service')),
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.room_types (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text not null,
  short_description text,
  description       text,
  capacity_adults   integer not null default 2 check (capacity_adults between 1 and 20),
  capacity_children integer not null default 0 check (capacity_children between 0 and 20),
  beds              text,
  size_m2           numeric(6,1) check (size_m2 is null or size_m2 > 0),
  base_price        numeric(12,2) check (base_price is null or base_price >= 0), -- null = not priced yet, not bookable
  is_active         boolean not null default false,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger room_types_updated before update on public.room_types
  for each row execute function public.set_updated_at();

create table public.room_type_photos (
  id           uuid primary key default gen_random_uuid(),
  room_type_id uuid not null references public.room_types (id) on delete cascade,
  storage_path text,                     -- path in the 'room-photos' bucket
  external_url text,                     -- temporary placeholder image
  alt          text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  check (storage_path is not null or external_url is not null)
);
create index on public.room_type_photos (room_type_id, sort_order);

create table public.room_type_amenities (
  room_type_id uuid not null references public.room_types (id) on delete cascade,
  amenity_id   uuid not null references public.amenities (id) on delete cascade,
  primary key (room_type_id, amenity_id)
);

create table public.rooms (
  id           uuid primary key default gen_random_uuid(),
  room_type_id uuid not null references public.room_types (id) on delete restrict,
  label        text not null unique,     -- e.g. room number "12"
  floor        text,
  is_active    boolean not null default true,
  notes        text,
  created_at   timestamptz not null default now()
);
create index on public.rooms (room_type_id);

create table public.rate_rules (
  id           uuid primary key default gen_random_uuid(),
  room_type_id uuid not null references public.room_types (id) on delete cascade,
  name         text not null,
  start_date   date not null,
  end_date     date not null,            -- inclusive
  weekdays     smallint[],               -- 0 = Sunday .. 6 = Saturday; null = every day
  price        numeric(12,2) not null check (price >= 0),
  priority     integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  check (end_date >= start_date),
  check (weekdays is null or weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);
create index on public.rate_rules (room_type_id, start_date, end_date);

create table public.room_blocks (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  start_date date not null,
  end_date   date not null,              -- exclusive, like check-out
  period     daterange generated always as (daterange(start_date, end_date, '[)')) stored,
  reason     text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);
create index on public.room_blocks using gist (room_id, period);

-- ---------------------------------------------------------------------------
-- Customers and reservations
-- ---------------------------------------------------------------------------
create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null check (char_length(full_name) between 2 and 120),
  phone      text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  email      text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index customers_phone_key on public.customers (phone);
create trigger customers_updated before update on public.customers
  for each row execute function public.set_updated_at();

create table public.reservations (
  id              uuid primary key default gen_random_uuid(),
  reference       text not null unique,
  room_type_id    uuid not null references public.room_types (id) on delete restrict,
  room_id         uuid not null references public.rooms (id) on delete restrict,
  customer_id     uuid not null references public.customers (id) on delete restrict,
  guest_name      text not null,         -- snapshot as typed for this booking
  guest_phone     text not null,
  guest_email     text,
  check_in        date not null,
  check_out       date not null,
  stay            daterange generated always as (daterange(check_in, check_out, '[)')) stored,
  nights          integer generated always as (check_out - check_in) stored,
  adults          integer not null check (adults >= 1),
  children        integer not null default 0 check (children >= 0),
  status          public.reservation_status not null default 'pending',
  currency        text not null,
  nightly_prices  jsonb not null,        -- [{ "date": "2026-12-24", "price": 0 }]
  total_amount    numeric(12,2) not null check (total_amount >= 0),
  customer_note   text check (customer_note is null or char_length(customer_note) <= 1000),
  admin_note      text,
  source          text not null default 'website',
  confirmed_at    timestamptz,
  cancelled_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (check_out > check_in),
  constraint reservations_no_overlap exclude using gist (room_id with =, stay with &&)
    where (status in ('pending', 'confirmed', 'checked_in'))
);
create index on public.reservations (status, check_in);
create index on public.reservations (check_in, check_out);
create index on public.reservations (customer_id);
create index on public.reservations (room_type_id);
create index on public.reservations (guest_phone);
create trigger reservations_updated before update on public.reservations
  for each row execute function public.set_updated_at();

create table public.reservation_events (
  id             bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  actor_id       uuid references auth.users (id) on delete set null,
  actor_label    text not null,          -- 'client', 'admin', 'system'
  event          text not null,          -- 'created', 'status_changed', 'modified', 'note'
  from_status    public.reservation_status,
  to_status      public.reservation_status,
  details        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index on public.reservation_events (reservation_id, created_at);

create table public.notifications (
  id                  uuid primary key default gen_random_uuid(),
  reservation_id      uuid references public.reservations (id) on delete cascade,
  channel             text not null default 'whatsapp' check (channel in ('whatsapp')),
  audience            text not null check (audience in ('admin', 'customer')),
  recipient           text,
  kind                text not null,      -- 'booking_created', 'status_changed'
  payload             jsonb not null default '{}'::jsonb,
  status              public.notification_status not null default 'queued',
  provider_message_id text,
  error               text,
  attempts            integer not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  sent_at             timestamptz
);
create index on public.notifications (status, created_at);
create index on public.notifications (reservation_id);
create trigger notifications_updated before update on public.notifications
  for each row execute function public.set_updated_at();
