import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReservationStatus } from "@/lib/data/types";
import { publicEnv } from "@/lib/env";

export type AdminRoom = {
  id: string;
  label: string;
  floor: string | null;
  is_active: boolean;
  room_type: { id: string; name: string; capacity_adults: number; capacity_children: number } | null;
};

export type AdminReservation = {
  id: string;
  reference: string;
  status: ReservationStatus;
  guest_name: string;
  guest_phone: string;
  guest_email: string | null;
  check_in: string;
  check_out: string;
  nights: number;
  adults: number;
  children: number;
  total_amount: number;
  currency: string;
  customer_note: string | null;
  admin_note: string | null;
  source: string;
  created_at: string;
  room_id: string;
  room: { id: string; label: string } | null;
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

const RES_SELECT = `id, reference, status, guest_name, guest_phone, guest_email, check_in, check_out, nights,
  adults, children, total_amount, currency, customer_note, admin_note, source, created_at, room_id,
  room:rooms (id, label), room_type:room_types (id, name)`;

function num<T extends { total_amount: unknown }>(r: T): T {
  return { ...r, total_amount: Number(r.total_amount) };
}

const ACTIVE: ReservationStatus[] = ["pending", "confirmed", "checked_in"];

export async function getRooms(db: SupabaseClient): Promise<AdminRoom[]> {
  const { data, error } = await db
    .from("rooms")
    .select("id, label, floor, is_active, room_type:room_types (id, name, capacity_adults, capacity_children)")
    .order("label");
  if (error) throw error;
  return (data ?? []) as unknown as AdminRoom[];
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
    balance: reservation.total_amount - paid,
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
// Rooms & catalogue management
// ---------------------------------------------------------------------------
export type AdminPhoto = { id: string; url: string; alt: string | null; sort_order: number; uploaded: boolean };

export type AdminRoomType = {
  id: string;
  slug: string;
  name: string;
  short_description: string | null;
  description: string | null;
  capacity_adults: number;
  capacity_children: number;
  beds: string | null;
  size_m2: number | null;
  base_price: number | null;
  is_active: boolean;
  sort_order: number;
  photos: AdminPhoto[];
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

export type AdminRoomRow = {
  id: string;
  label: string;
  floor: string | null;
  is_active: boolean;
  notes: string | null;
  room_type_id: string;
  room_type: { id: string; name: string } | null;
};

function adminPhotoUrl(p: { storage_path: string | null; external_url: string | null }) {
  if (p.storage_path) return `${publicEnv.supabaseUrl}/storage/v1/object/public/room-photos/${p.storage_path}`;
  return p.external_url ?? "";
}

const TYPE_SELECT = `id, slug, name, short_description, description, capacity_adults, capacity_children, beds,
  size_m2, base_price, is_active, sort_order,
  room_type_photos (id, storage_path, external_url, alt, sort_order, created_at),
  rooms (id, is_active)`;

type TypeRow = Omit<AdminRoomType, "photos"> & {
  room_type_photos: { id: string; storage_path: string | null; external_url: string | null; alt: string | null; sort_order: number; created_at: string }[];
};

function mapType(row: TypeRow): AdminRoomType {
  const { room_type_photos, ...rest } = row;
  return {
    ...rest,
    size_m2: rest.size_m2 === null ? null : Number(rest.size_m2),
    base_price: rest.base_price === null ? null : Number(rest.base_price),
    rooms: rest.rooms ?? [],
    photos: [...(room_type_photos ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
      .map((p) => ({ id: p.id, url: adminPhotoUrl(p), alt: p.alt, sort_order: p.sort_order, uploaded: !!p.storage_path })),
  };
}

export async function getRoomTypesAdmin(db: SupabaseClient): Promise<AdminRoomType[]> {
  const { data, error } = await db.from("room_types").select(TYPE_SELECT).order("sort_order").order("name");
  if (error) throw error;
  return (data as unknown as TypeRow[]).map(mapType);
}

export async function getRoomTypeAdmin(db: SupabaseClient, id: string) {
  const [type, rules, amenities, linked] = await Promise.all([
    db.from("room_types").select(TYPE_SELECT).eq("id", id).maybeSingle(),
    db.from("rate_rules").select("id, name, start_date, end_date, weekdays, price, priority, is_active")
      .eq("room_type_id", id).order("start_date", { ascending: false }),
    db.from("amenities").select("id, label, category, is_active").order("category").order("sort_order"),
    db.from("room_type_amenities").select("amenity_id").eq("room_type_id", id),
  ]);
  if (type.error) throw type.error;
  if (!type.data) return null;
  return {
    type: mapType(type.data as unknown as TypeRow),
    rules: ((rules.data ?? []) as RateRule[]).map((r) => ({ ...r, price: Number(r.price) })),
    amenities: (amenities.data ?? []) as { id: string; label: string; category: string; is_active: boolean }[],
    selectedAmenities: new Set((linked.data ?? []).map((l) => l.amenity_id as string)),
  };
}

export async function getAllRooms(db: SupabaseClient): Promise<AdminRoomRow[]> {
  const { data, error } = await db
    .from("rooms")
    .select("id, label, floor, is_active, notes, room_type_id, room_type:room_types (id, name)")
    .order("label");
  if (error) throw error;
  return ((data ?? []) as unknown as AdminRoomRow[]).sort((a, b) => a.label.localeCompare(b.label, "fr", { numeric: true }));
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
