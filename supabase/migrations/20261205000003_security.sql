-- MAKAREM: Row Level Security and function privileges.
-- The public can read only the active catalogue and public settings.
-- Reservations are created only by the server (service role) through
-- create_reservation; admins work through RLS + security-definer functions.

alter table public.admin_users            enable row level security;
alter table public.motel_settings         enable row level security;
alter table public.notification_settings  enable row level security;
alter table public.amenities              enable row level security;
alter table public.room_types             enable row level security;
alter table public.room_type_photos       enable row level security;
alter table public.room_type_amenities    enable row level security;
alter table public.rooms                  enable row level security;
alter table public.rate_rules             enable row level security;
alter table public.room_blocks            enable row level security;
alter table public.customers              enable row level security;
alter table public.reservations           enable row level security;
alter table public.reservation_events     enable row level security;
alter table public.notifications          enable row level security;

-- Public catalogue ----------------------------------------------------------
create policy "public reads settings" on public.motel_settings
  for select to anon, authenticated using (true);
create policy "admins update settings" on public.motel_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "public reads active amenities" on public.amenities
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "admins manage amenities" on public.amenities
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "public reads active room types" on public.room_types
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "admins manage room types" on public.room_types
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "public reads photos of active types" on public.room_type_photos
  for select to anon, authenticated using (
    public.is_admin() or exists (select 1 from public.room_types t where t.id = room_type_id and t.is_active));
create policy "admins manage photos" on public.room_type_photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "public reads amenities of active types" on public.room_type_amenities
  for select to anon, authenticated using (
    public.is_admin() or exists (select 1 from public.room_types t where t.id = room_type_id and t.is_active));
create policy "admins manage type amenities" on public.room_type_amenities
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Admin-only tables ---------------------------------------------------------
create policy "admins read admin users" on public.admin_users
  for select to authenticated using (public.is_admin());

create policy "admins manage notification settings" on public.notification_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage rooms" on public.rooms
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage rate rules" on public.rate_rules
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins read room blocks" on public.room_blocks
  for select to authenticated using (public.is_admin());
create policy "admins delete room blocks" on public.room_blocks
  for delete to authenticated using (public.is_admin());
create policy "admins manage customers" on public.customers
  for select to authenticated using (public.is_admin());
create policy "admins update customers" on public.customers
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins read reservations" on public.reservations
  for select to authenticated using (public.is_admin());
create policy "admins read events" on public.reservation_events
  for select to authenticated using (public.is_admin());
create policy "admins read notifications" on public.notifications
  for select to authenticated using (public.is_admin());
-- Reservations are changed only through admin_* functions (no direct UPDATE),
-- so every change is validated and written to reservation_events.

-- Function privileges -------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.is_admin()                         to anon, authenticated;
grant execute on function public.motel_today()                      to anon, authenticated;
grant execute on function public.search_availability(date, date, integer, integer) to anon, authenticated;
grant execute on function public.room_type_unavailable_nights(uuid, date, date)    to anon, authenticated;

grant execute on function public.admin_set_reservation_status(uuid, public.reservation_status, text) to authenticated;
grant execute on function public.admin_update_reservation(uuid, date, date, uuid, integer, integer, boolean, numeric, text) to authenticated;
grant execute on function public.admin_create_room_block(uuid, date, date, text) to authenticated;
grant execute on function public.admin_dashboard_stats(date, date) to authenticated;
grant execute on function public.quote_stay(uuid, date, date) to authenticated;
grant execute on function public.free_rooms(uuid, date, date, uuid) to authenticated;

-- create_reservation and get_reservation_public stay server-only (service role).
grant execute on all functions in schema public to service_role;

-- Functions created later are not executable by the public unless granted.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
