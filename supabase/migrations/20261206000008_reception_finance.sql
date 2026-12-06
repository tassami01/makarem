-- MAKAREM: reception desk and finance.
-- Payments (encaissements) and expenses (dépenses), walk-in bookings made at
-- the desk, and a finance summary for the admin dashboard.

create type public.payment_method as enum ('cash', 'card', 'transfer', 'other');
create type public.payment_kind as enum ('payment', 'refund');

create table public.payments (
  id             uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id) on delete restrict,
  kind           public.payment_kind not null default 'payment',
  amount         numeric(12,2) not null check (amount > 0),
  method         public.payment_method not null,
  paid_on        date not null default public.motel_today(),
  note           text check (note is null or char_length(note) <= 500),
  recorded_by    uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index payments_reservation_idx on public.payments (reservation_id);
create index payments_paid_on_idx on public.payments (paid_on);

create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  spent_on    date not null default public.motel_today(),
  category    text not null check (char_length(btrim(category)) between 1 and 60),
  amount      numeric(12,2) not null check (amount > 0),
  method      public.payment_method not null default 'cash',
  note        text check (note is null or char_length(note) <= 500),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index expenses_spent_on_idx on public.expenses (spent_on);

alter table public.payments enable row level security;
alter table public.expenses enable row level security;
create policy "admins read payments" on public.payments
  for select to authenticated using (public.is_admin());
create policy "admins read expenses" on public.expenses
  for select to authenticated using (public.is_admin());
-- Writes go through the admin_* functions below, which validate and log.

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
create or replace function public.admin_record_payment(
  p_reservation_id uuid,
  p_kind           public.payment_kind,
  p_amount         numeric,
  p_method         public.payment_method,
  p_paid_on        date,
  p_note           text)
returns public.payments
language plpgsql volatile security definer set search_path = public as $$
declare
  r reservations;
  p payments;
begin
  perform assert_admin();
  select * into r from reservations where id = p_reservation_id for update;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then
    raise exception 'MKR_INVALID_AMOUNT';
  end if;
  if p_paid_on is not null and p_paid_on > motel_today() then
    raise exception 'MKR_INVALID_DATES';
  end if;
  insert into payments (reservation_id, kind, amount, method, paid_on, note, recorded_by)
  values (r.id, coalesce(p_kind, 'payment'), round(p_amount, 2), p_method,
          coalesce(p_paid_on, motel_today()), nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning * into p;

  insert into reservation_events (reservation_id, actor_id, actor_label, event, details)
  values (r.id, auth.uid(), 'admin', 'payment_' || p.kind::text,
          jsonb_build_object('payment_id', p.id, 'amount', p.amount, 'method', p.method, 'paid_on', p.paid_on));
  return p;
end $$;

create or replace function public.admin_delete_payment(p_payment_id uuid)
returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  p payments;
begin
  perform assert_admin();
  delete from payments where id = p_payment_id returning * into p;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
  insert into reservation_events (reservation_id, actor_id, actor_label, event, details)
  values (p.reservation_id, auth.uid(), 'admin', 'payment_deleted',
          jsonb_build_object('payment_id', p.id, 'kind', p.kind, 'amount', p.amount,
                             'method', p.method, 'paid_on', p.paid_on));
end $$;

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create or replace function public.admin_add_expense(
  p_spent_on date, p_category text, p_amount numeric, p_method public.payment_method, p_note text)
returns public.expenses
language plpgsql volatile security definer set search_path = public as $$
declare
  e expenses;
begin
  perform assert_admin();
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then
    raise exception 'MKR_INVALID_AMOUNT';
  end if;
  if p_spent_on is not null and p_spent_on > motel_today() then
    raise exception 'MKR_INVALID_DATES';
  end if;
  if p_category is null or char_length(btrim(p_category)) not between 1 and 60 then
    raise exception 'MKR_INVALID_CATEGORY';
  end if;
  insert into expenses (spent_on, category, amount, method, note, recorded_by)
  values (coalesce(p_spent_on, motel_today()), btrim(p_category), round(p_amount, 2),
          coalesce(p_method, 'cash'), nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning * into e;
  return e;
end $$;

create or replace function public.admin_delete_expense(p_expense_id uuid)
returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform assert_admin();
  delete from expenses where id = p_expense_id;
  if not found then
    raise exception 'MKR_NOT_FOUND';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Walk-in / phone booking made by staff, on a specific room.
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
  select * into t from room_types where id = v_room.room_type_id;
  if coalesce(p_adults, 0) < 1 or coalesce(p_children, 0) < 0
     or p_adults + coalesce(p_children, 0) > t.capacity_adults + t.capacity_children then
    raise exception 'MKR_TOO_MANY_GUESTS';
  end if;
  if exists (select 1 from room_blocks b
              where b.room_id = v_room.id and b.period && daterange(p_check_in, p_check_out, '[)')) then
    raise exception 'MKR_UNAVAILABLE';
  end if;

  select sum(q.price), count(*) filter (where q.price is null),
         jsonb_agg(jsonb_build_object('date', q.night, 'price', q.price) order by q.night)
    into v_total, v_missing, v_prices
    from quote_stay(t.id, p_check_in, p_check_out) q;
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

-- ---------------------------------------------------------------------------
-- Finance summary for [p_from, p_to).
-- Revenue is accrued per night (total / nights) on confirmed, in-house and
-- completed stays. Cash figures come from recorded payments and expenses.
-- ---------------------------------------------------------------------------
create or replace function public.admin_finance_summary(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days     integer;
  v_rooms    integer;
  v_range    daterange;
  result     jsonb;
begin
  perform assert_admin();
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > 400 then
    raise exception 'MKR_INVALID_DATES';
  end if;
  v_days  := p_to - p_from;
  v_range := daterange(p_from, p_to, '[)');
  select count(*) into v_rooms from rooms where is_active;

  with stays as (
    select x.id, x.total_amount, x.nights,
           (upper(x.stay * v_range) - lower(x.stay * v_range)) as nights_in_range
      from reservations x
     where x.status in ('confirmed', 'checked_in', 'checked_out')
       and x.stay && v_range
  ),
  nightly as (
    select d::date as day,
           coalesce(sum(x.total_amount / x.nights), 0) as revenue,
           count(x.id) as occupied
      from generate_series(p_from, p_to - 1, interval '1 day') d
      left join reservations x
        on x.status in ('confirmed', 'checked_in', 'checked_out')
       and x.stay @> d::date
     group by d
  ),
  cash as (
    select paid_on as day,
           sum(case when kind = 'payment' then amount else -amount end) as net
      from payments where paid_on >= p_from and paid_on < p_to
     group by paid_on
  ),
  spend as (
    select spent_on as day, sum(amount) as total
      from expenses where spent_on >= p_from and spent_on < p_to
     group by spent_on
  ),
  balances as (
    select x.id, x.total_amount
           - coalesce((select sum(case when p.kind = 'payment' then p.amount else -p.amount end)
                         from payments p where p.reservation_id = x.id), 0) as due
      from reservations x
     where x.status in ('confirmed', 'checked_in', 'checked_out')
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'days', v_days, 'active_rooms', v_rooms,
    'room_revenue', round(coalesce((select sum(total_amount / nights * nights_in_range) from stays), 0), 2),
    'stays', (select count(*) from stays),
    'occupied_room_nights', coalesce((select sum(nights_in_range) from stays), 0),
    'occupancy_rate', case when v_rooms = 0 then 0
                           else round(coalesce((select sum(nights_in_range) from stays), 0)::numeric
                                      / (v_rooms * v_days), 4) end,
    'collected', round(coalesce((select sum(net) from cash), 0), 2),
    'collected_by_method', coalesce((
        select jsonb_object_agg(method, total) from (
          select method::text, round(sum(case when kind = 'payment' then amount else -amount end), 2) as total
            from payments where paid_on >= p_from and paid_on < p_to group by method) m), '{}'::jsonb),
    'expenses', round(coalesce((select sum(total) from spend), 0), 2),
    'expenses_by_category', coalesce((
        select jsonb_object_agg(category, total) from (
          select category, round(sum(amount), 2) as total
            from expenses where spent_on >= p_from and spent_on < p_to group by category) c), '{}'::jsonb),
    'outstanding', round(coalesce((select sum(due) from balances where due > 0), 0), 2),
    'outstanding_count', (select count(*) from balances where due > 0),
    'pending_value', round(coalesce((select sum(total_amount) from reservations where status = 'pending'), 0), 2),
    'daily', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'date', n.day,
                 'revenue', round(n.revenue, 2),
                 'occupied', n.occupied,
                 'collected', round(coalesce(c.net, 0), 2),
                 'expenses', round(coalesce(s.total, 0), 2)) order by n.day)
          from nightly n
          left join cash c on c.day = n.day
          left join spend s on s.day = n.day), '[]'::jsonb))
  into result;
  return result;
end $$;

revoke execute on function public.admin_record_payment(uuid, public.payment_kind, numeric, public.payment_method, date, text) from public, anon;
revoke execute on function public.admin_delete_payment(uuid) from public, anon;
revoke execute on function public.admin_add_expense(date, text, numeric, public.payment_method, text) from public, anon;
revoke execute on function public.admin_delete_expense(uuid) from public, anon;
revoke execute on function public.admin_create_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, public.reservation_status) from public, anon;
revoke execute on function public.admin_finance_summary(date, date) from public, anon;
grant execute on function public.admin_record_payment(uuid, public.payment_kind, numeric, public.payment_method, date, text) to authenticated;
grant execute on function public.admin_delete_payment(uuid) to authenticated;
grant execute on function public.admin_add_expense(date, text, numeric, public.payment_method, text) to authenticated;
grant execute on function public.admin_delete_expense(uuid) to authenticated;
grant execute on function public.admin_create_reservation(uuid, date, date, integer, integer, text, text, text, text, numeric, public.reservation_status) to authenticated;
grant execute on function public.admin_finance_summary(date, date) to authenticated;
grant execute on all functions in schema public to service_role;
