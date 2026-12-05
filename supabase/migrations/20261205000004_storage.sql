-- Photo storage for room types (Supabase Storage). Not applied locally.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('room-photos', 'room-photos', true, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "admins upload room photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'room-photos' and public.is_admin());
create policy "admins update room photos" on storage.objects
  for update to authenticated using (bucket_id = 'room-photos' and public.is_admin());
create policy "admins delete room photos" on storage.objects
  for delete to authenticated using (bucket_id = 'room-photos' and public.is_admin());
