-- The website server talks to the database with the PUBLISHABLE key only.
-- Every public entry point below validates its own input in the database,
-- so the secret key is needed only by the WhatsApp notification sender.

create or replace function public.public_quote_stay(p_room_type_id uuid, p_check_in date, p_check_out date)
returns table (night date, price numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_valid_stay(p_check_in, p_check_out);
  if not exists (select 1 from room_types where id = p_room_type_id and is_active) then
    raise exception 'MKR_ROOM_TYPE_UNAVAILABLE';
  end if;
  return query select q.night, q.price from quote_stay(p_room_type_id, p_check_in, p_check_out) q;
end $$;

create or replace function public.public_unavailable_nights(p_room_type_id uuid, p_from date, p_to date)
returns table (night date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from room_types where id = p_room_type_id and is_active) then
    return;
  end if;
  return query
    select u.night from room_type_unavailable_nights(
      p_room_type_id, greatest(p_from, motel_today()), least(p_to, motel_today() + 400)) u;
end $$;

revoke execute on function public.public_quote_stay(uuid, date, date) from public;
revoke execute on function public.public_unavailable_nights(uuid, date, date) from public;

grant execute on function public.search_availability(date, date, integer, integer) to anon, authenticated;
grant execute on function public.public_quote_stay(uuid, date, date) to anon, authenticated;
grant execute on function public.public_unavailable_nights(uuid, date, date) to anon, authenticated;
grant execute on function public.create_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric) to anon, authenticated;
grant execute on function public.get_reservation_public(text, text) to anon, authenticated;
grant execute on all functions in schema public to service_role;
