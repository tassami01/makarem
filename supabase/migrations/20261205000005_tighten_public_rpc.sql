-- The website calls availability through its own server (service role),
-- so these do not need to be reachable directly from the public API.
revoke execute on function public.search_availability(date, date, integer, integer) from anon, authenticated;
revoke execute on function public.room_type_unavailable_nights(uuid, date, date) from anon, authenticated;
revoke execute on function public.quote_stay(uuid, date, date) from authenticated;
revoke execute on function public.free_rooms(uuid, date, date, uuid) from authenticated;
revoke execute on function public.motel_today() from anon;
