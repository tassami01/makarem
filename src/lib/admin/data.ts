import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReservationStatus } from "@/lib/data/types";
import { publicEnv } from "@/lib/env";

export type AdminRoom = {
  id: string;
  label: string;
  title: string;
  floor: string | null;
  is_active: boolean;
  under_maintenance: boolean;
  capacity: number | null;
  base_price: number | null;
  room_type: { id: string; name: string; capacity_adults: number; capacity_children: number; base_price: number | null } | null;
};

/** Total guests a room can host (its own capacity, else its category's). */
export function roomCapacity(r: Pick<AdminRoom, "capacity" | "room_type">) {
  return r.capacity ?? (r.room_type ? r.room_type.capacity_adults + r.room_type.capacity_children : 1);
}

export type AdminReservation = {
  id: string;
  reference: string;
  status: ReservationStatus;
  guest_name: string;
  guest_phone: string;
  guest_email: string | null;
  guest_id_number: string | null;
  check_in: string;
  check_out: string;
  nights: number;
  adults: number;
  children: number;
  /** null: price not set yet (to agree with the guest). */
  total_amount: number | null;
  currency: string;
  customer_note: string | null;
  admin_note: string | null;
  source: string;
  created_at: string;
  room_id: string;
  room: { id: string; label: string; title?: string } | null;
  room_type: { id: string; name: string } | null;
};

export type Payment = {
  id: string;
  reservation_id: string;
  kind: "payment" | "refund";
  amount: number;
  method: string;
  paid_on: string;
  note: string | null;
  created_at: string;
};

export type Expense = {
  id: string;
  spent_on: string;
  category: string;
  amount: number;
  method: string;
  note: string | null;
};

export type RoomBlock = { id: string; room_id: string; start_date: string; end_date: string; reason: string | null };

const RES_SELECT = `id, reference, status, guest_name, guest_phone, guest_email, guest_id_number, check_in, check_out, nights,
  adults, children, total_amount, currency, customer_note, admin_note, source, created_at, room_id,
  room:rooms (id, label, title), room_type:room_types (id, name)`;

function num<T extends { total_amount: unknown }>(r: T): T {
  return { ...r, total_amount: r.total_amount === null ? null : Number(r.total_amount) };
}

const ACTIVE: ReservationStatus[] = ["pending", "confirmed", "checked_in"];

export async function getRooms(db: SupabaseClient): Promise<AdminRoom[]> {
  const { data, error } = await db
    .from("rooms")
    .select("id, label, title, floor, is_active, under_maintenance, capacity, base_price, room_type:room_types (id, name, capacity_adults, capacity_children, base_price)")
    .order("label");
  if (error) throw error;
  return ((data ?? []) as unknown as AdminRoom[])
    .map((r) => ({
      ...r,
      base_price: r.base_price === null ? null : Number(r.base_price),
      room_type: r.room_type ? { ...r.room_type, base_price: r.room_type.base_price === null ? null : Number(r.room_type.base_price) } : null,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr", { numeric: true }));
}

/** Everything the reception screen needs for one day. */
export async function getBoard(db: SupabaseClient, today: string) {
  const [arrivals, departures, inHouse, pending, rooms, blocks, tonight] = await Promise.all([
    db.from("reservations").select(RES_SELECT).eq("check_in", today).in("status", ["pending", "confirmed", "checked_in"]).order("guest_name"),
    db.from("reservations").select(RES_SELECT).eq("check_out", today).in("status", ["checked_in", "checked_out"]).order("guest_name"),
    db.from("reservations").select(RES_SELECT).eq("status", "checked_in").order("check_out"),
    db.from("reservations").select(RES_SELECT).eq("status", "pending").order("created_at", { ascending: false }).limit(20),
    getRooms(db),
    db.from("room_blocks").select("id, room_id, start_date, end_date, reason").lte("start_date", today).gt("end_date", today),
    db.from("reservations").select(RES_SELECT).lte("check_in", today).gt("check_out", today).in("status", ACTIVE),
  ]);
  for (const r of [arrivals, departures, inHouse, pending, blocks, tonight]) if (r.error) throw r.error;
  const cast = (rows: unknown) => ((rows ?? []) as AdminReservation[]).map(num);
  return {
    arrivals: cast(arrivals.data),
    departures: cast(departures.data),
    inHouse: cast(inHouse.data),
    pending: cast(pending.data),
    rooms: rooms.filter((r) => r.is_active),
    blocks: (blocks.data ?? []) as RoomBlock[],
    tonight: cast(tonight.data),
  };
}

/** Reservations and blocks overlapping [from, to). */
export async function getCalendar(db: SupabaseClient, from: string, to: string) {
  const [rooms, res, blocks] = await Promise.all([
    getRooms(db),
    db.from("reservations").select(RES_SELECT).lt("check_in", to).gt("check_out", from)
      .in("status", ["pending", "confirmed", "checked_in", "checked_out"]),
    db.from("room_blocks").select("id, room_id, start_date, end_date, reason").lt("start_date", to).gt("end_date", from),
  ]);
  if (res.error) throw res.error;
  if (blocks.error) throw blocks.error;
  return {
    rooms: rooms.filter((r) => r.is_active),
    reservations: ((res.data ?? []) as unknown as AdminReservation[]).map(num),
    blocks: (blocks.data ?? []) as RoomBlock[],
  };
}

export async function listReservations(
  db: SupabaseClient,
  opts: { status?: string; q?: string; from?: string; page: number; pageSize: number },
) {
  let query = db.from("reservations").select(RES_SELECT, { count: "exact" });
  if (opts.status === "active") query = query.in("status", ACTIVE);
  else if (opts.status) query = query.eq("status", opts.status);
  if (opts.from) query = query.gte("check_out", opts.from);
  if (opts.q) {
    const q = opts.q.replace(/[%,()]/g, " ").trim();
    if (q) query = query.or(`reference.ilike.%${q}%,guest_name.ilike.%${q}%,guest_phone.ilike.%${q}%`);
  }
  const start = (opts.page - 1) * opts.pageSize;
  const { data, error, count } = await query
    .order("check_in", { ascending: opts.status === "active" })
    .order("created_at", { ascending: false })
    .range(start, start + opts.pageSize - 1);
  if (error) throw error;
  return { rows: ((data ?? []) as unknown as AdminReservation[]).map(num), count: count ?? 0 };
}

export async function getReservationDetail(db: SupabaseClient, id: string) {
  const [res, payments, events] = await Promise.all([
    db.from("reservations").select(RES_SELECT).eq("id", id).maybeSingle(),
    db.from("payments").select("*").eq("reservation_id", id).order("paid_on").order("created_at"),
    db.from("reservation_events").select("id, event, from_status, to_status, actor_label, details, created_at")
      .eq("reservation_id", id).order("created_at", { ascending: false }),
  ]);
  if (res.error) throw res.error;
  if (!res.data) return null;
  const pays = ((payments.data ?? []) as Payment[]).map((p) => ({ ...p, amount: Number(p.amount) }));
  const paid = pays.reduce((s, p) => s + (p.kind === "payment" ? p.amount : -p.amount), 0);
  const reservation = num(res.data as unknown as AdminReservation);
  return {
    reservation,
    payments: pays,
    paid,
    balance: (reservation.total_amount ?? 0) - paid,
    events: (events.data ?? []) as {
      id: string; event: string; from_status: string | null; to_status: string | null;
      actor_label: string | null; details: Record<string, unknown> | null; created_at: string;
    }[],
  };
}

/** Sum of payments minus refunds for each reservation id. */
export async function getPaidByReservation(db: SupabaseClient, ids: string[]) {
  const out = new Map<string, number>();
  if (ids.length === 0) return out;
  const { data, error } = await db.from("payments").select("reservation_id, kind, amount").in("reservation_id", ids);
  if (error) throw error;
  for (const p of (data ?? []) as Pick<Payment, "reservation_id" | "kind" | "amount">[]) {
    const v = Number(p.amount) * (p.kind === "payment" ? 1 : -1);
    out.set(p.reservation_id, (out.get(p.reservation_id) ?? 0) + v);
  }
  return out;
}

export type FinanceSummary = {
  from: string;
  to: string;
  days: number;
  active_rooms: number;
  room_revenue: number;
  stays: number;
  occupied_room_nights: number;
  occupancy_rate: number;
  collected: number;
  collected_by_method: Record<string, number>;
  expenses: number;
  expenses_by_category: Record<string, number>;
  outstanding: number;
  outstanding_count: number;
  pending_value: number;
  daily: { date: string; revenue: number; occupied: number; collected: number; expenses: number }[];
};

export async function getFinance(db: SupabaseClient, from: string, to: string) {
  const [summary, payments, expenses] = await Promise.all([
    db.rpc("admin_finance_summary", { p_from: from, p_to: to }),
    db.from("payments").select("*, reservation:reservations (id, reference, guest_name)")
      .gte("paid_on", from).lt("paid_on", to).order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    db.from("expenses").select("*").gte("spent_on", from).lt("spent_on", to)
      .order("spent_on", { ascending: false }).order("created_at", { ascending: false }).limit(200),
  ]);
  if (summary.error) throw summary.error;
  return {
    summary: summary.data as FinanceSummary,
    payments: ((payments.data ?? []) as (Payment & { reservation: { id: string; reference: string; guest_name: string } | null })[])
      .map((p) => ({ ...p, amount: Number(p.amount) })),
    expenses: ((expenses.data ?? []) as Expense[]).map((e) => ({ ...e, amount: Number(e.amount) })),
  };
}

// ---------------------------------------------------------------------------
// Room management
// ---------------------------------------------------------------------------
export type AdminPhoto = { id: string; url: string; storage_path: string; alt: string | null; sort_order: number };

export function photoPublicUrl(path: string) {
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/room-photos/${path}`;
}

export type Category = {
  id: string;
  slug: string;
  name: string;
  short_description: string | null;
  description: string | null;
  capacity_adults: number;
  capacity_children: number;
  base_price: number | null;
  is_active: boolean;
  sort_order: number;
  rooms: { id: string; is_active: boolean }[];
};

export type RateRule = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  weekdays: number[] | null;
  price: number;
  priority: number;
  is_active: boolean;
};

export type RoomStatus = "available" | "occupied" | "maintenance" | "inactive";

export type ManagedRoom = {
  id: string;
  slug: string;
  label: string;
  title: string;
  short_description: string | null;
  description: string | null;
  floor: string | null;
  notes: string | null;
  capacity: number | null;
  base_price: number | null;
  size_m2: number | null;
  beds: string | null;
  is_active: boolean;
  under_maintenance: boolean;
  sort_order: number;
  room_type_id: string;
  room_type: { id: string; name: string; capacity_adults: number; capacity_children: number; base_price: number | null; is_active: boolean } | null;
  photos: AdminPhoto[];
};

const ROOM_SELECT = `id, slug, label, title, short_description, description, floor, notes, capacity, base_price, size_m2, beds,
  is_active, under_maintenance, sort_order, room_type_id,
  room_type:room_types (id, name, capacity_adults, capacity_children, base_price, is_active),
  room_photos (id, storage_path, alt, sort_order, created_at)`;

type RoomRow = Omit<ManagedRoom, "photos"> & {
  room_photos: { id: string; storage_path: string; alt: string | null; sort_order: number; created_at: string }[];
};

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function mapRoom(row: RoomRow): ManagedRoom {
  const { room_photos, ...rest } = row;
  return {
    ...rest,
    base_price: n(rest.base_price),
    size_m2: n(rest.size_m2),
    room_type: rest.room_type ? { ...rest.room_type, base_price: n(rest.room_type.base_price) } : null,
    photos: [...(room_photos ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
      .map((p) => ({ id: p.id, storage_path: p.storage_path, url: photoPublicUrl(p.storage_path), alt: p.alt, sort_order: p.sort_order })),
  };
}

export function effectivePrice(r: Pick<ManagedRoom, "base_price" | "room_type">) {
  return r.base_price ?? r.room_type?.base_price ?? null;
}

export function managedCapacity(r: Pick<ManagedRoom, "capacity" | "room_type">) {
  return r.capacity ?? (r.room_type ? r.room_type.capacity_adults + r.room_type.capacity_children : 1);
}

/** All rooms with their live status (occupancy comes from reservations, never typed by hand). */
export async function getManagedRooms(db: SupabaseClient, today: string) {
  const [rooms, occupied] = await Promise.all([
    db.from("rooms").select(ROOM_SELECT),
    db.from("reservations").select("room_id, guest_name, check_out, status")
      .lte("check_in", today).gt("check_out", today).in("status", ["confirmed", "checked_in"]),
  ]);
  if (rooms.error) throw rooms.error;
  if (occupied.error) throw occupied.error;
  const occ = new Map((occupied.data ?? []).map((o) => [o.room_id as string, o as { guest_name: string; check_out: string; status: string }]));
  return ((rooms.data ?? []) as unknown as RoomRow[])
    .map(mapRoom)
    .sort((a, b) => a.label.localeCompare(b.label, "fr", { numeric: true }))
    .map((r) => {
      const o = occ.get(r.id);
      const status: RoomStatus = !r.is_active ? "inactive" : r.under_maintenance ? "maintenance" : o ? "occupied" : "available";
      return { ...r, status, occupant: o ?? null };
    });
}

export async function getManagedRoom(db: SupabaseClient, id: string, today: string) {
  const [room, rules, amenities, linked, upcoming, blocks] = await Promise.all([
    db.from("rooms").select(ROOM_SELECT).eq("id", id).maybeSingle(),
    db.from("rate_rules").select("id, name, start_date, end_date, weekdays, price, priority, is_active")
      .eq("room_id", id).order("start_date", { ascending: false }),
    db.from("amenities").select("id, label, category, is_active").order("category").order("sort_order"),
    db.from("room_amenities").select("amenity_id").eq("room_id", id),
    db.from("reservations").select("id, reference, guest_name, check_in, check_out, status")
      .eq("room_id", id).gte("check_out", today).in("status", ["pending", "confirmed", "checked_in"]).order("check_in").limit(20),
    db.from("room_blocks").select("id, room_id, start_date, end_date, reason").eq("room_id", id).gt("end_date", today).order("start_date"),
  ]);
  if (room.error) throw room.error;
  if (!room.data) return null;
  const r = mapRoom(room.data as unknown as RoomRow);
  const occupiedNow = (upcoming.data ?? []).find((x) => x.check_in <= today && x.check_out > today && x.status !== "pending");
  const status: RoomStatus = !r.is_active ? "inactive" : r.under_maintenance ? "maintenance" : occupiedNow ? "occupied" : "available";
  return {
    room: r,
    status,
    rules: ((rules.data ?? []) as RateRule[]).map((x) => ({ ...x, price: Number(x.price) })),
    amenities: (amenities.data ?? []) as { id: string; label: string; category: string; is_active: boolean }[],
    selectedAmenities: new Set((linked.data ?? []).map((l) => l.amenity_id as string)),
    upcoming: (upcoming.data ?? []) as { id: string; reference: string; guest_name: string; check_in: string; check_out: string; status: ReservationStatus }[],
    blocks: (blocks.data ?? []) as RoomBlock[],
  };
}

const CATEGORY_SELECT = `id, slug, name, short_description, description, capacity_adults, capacity_children,
  base_price, is_active, sort_order, rooms (id, is_active)`;

function mapCategory(c: Category): Category {
  return { ...c, base_price: n(c.base_price), rooms: c.rooms ?? [] };
}

export async function getCategories(db: SupabaseClient): Promise<Category[]> {
  const { data, error } = await db.from("room_types").select(CATEGORY_SELECT).order("sort_order").order("name");
  if (error) throw error;
  return ((data ?? []) as unknown as Category[]).map(mapCategory);
}

export async function getCategory(db: SupabaseClient, id: string) {
  const [cat, rules] = await Promise.all([
    db.from("room_types").select(CATEGORY_SELECT).eq("id", id).maybeSingle(),
    db.from("rate_rules").select("id, name, start_date, end_date, weekdays, price, priority, is_active")
      .eq("room_type_id", id).order("start_date", { ascending: false }),
  ]);
  if (cat.error) throw cat.error;
  if (!cat.data) return null;
  return {
    category: mapCategory(cat.data as unknown as Category),
    rules: ((rules.data ?? []) as RateRule[]).map((x) => ({ ...x, price: Number(x.price) })),
  };
}

export async function getUpcomingBlocks(db: SupabaseClient, today: string) {
  const { data, error } = await db
    .from("room_blocks")
    .select("id, room_id, start_date, end_date, reason, room:rooms (label)")
    .gt("end_date", today)
    .order("start_date");
  if (error) throw error;
  return (data ?? []) as unknown as (RoomBlock & { room: { label: string } | null })[];
}
