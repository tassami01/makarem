import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import type { PublicReservation, RoomSearchResult } from "@/lib/data/types";
import { bookingErrorCode } from "./errors";
import type { ReservationInput } from "./schema";

export class BookingError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

function fail(error: unknown): never {
  throw new BookingError(bookingErrorCode(error) ?? "generic");
}

export async function searchRooms(q: { checkIn: string; checkOut: string; guests: number }): Promise<RoomSearchResult[]> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("public_search_rooms", {
    p_check_in: q.checkIn,
    p_check_out: q.checkOut,
    p_guests: q.guests,
  });
  if (error) fail(error);
  return (data ?? []).map((r: RoomSearchResult) => ({ ...r, total_amount: r.total_amount === null ? null : Number(r.total_amount) }));
}

export async function quoteRoom(roomId: string, checkIn: string, checkOut: string) {
  const db = createPublicClient();
  const { data, error } = await db.rpc("public_quote_room", { p_room_id: roomId, p_check_in: checkIn, p_check_out: checkOut });
  if (error) fail(error);
  return (data ?? []).map((r: { night: string; price: number | null }) => ({
    date: r.night,
    price: r.price === null ? null : Number(r.price),
  }));
}

export async function roomUnavailableNights(roomId: string, from: string, to: string): Promise<string[]> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("public_room_unavailable_nights", { p_room_id: roomId, p_from: from, p_to: to });
  if (error) fail(error);
  return (data ?? []).map((r: { night: string }) => r.night);
}

export async function createReservation(input: ReservationInput) {
  const db = createPublicClient();
  const { data, error } = await db.rpc("create_room_reservation", {
    p_room_id: input.roomId,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_adults: input.adults,
    p_children: input.children,
    p_full_name: input.fullName,
    p_phone: input.phone,
    p_email: input.email ?? null,
    p_note: input.note ?? null,
    p_expected_total: input.expectedTotal ?? null,
    p_arrival_window: input.arrivalWindow ?? null,
    p_id_number: input.idNumber,
  });
  if (error) fail(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new BookingError("generic");
  return row as { reservation_id: string; reference: string; total_amount: number | null; status: string };
}

export async function getPublicReservation(reference: string, phone: string): Promise<PublicReservation | null> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("get_reservation_public", { p_reference: reference, p_phone: phone });
  if (error) fail(error);
  if (!data) return null;
  const r = data as PublicReservation;
  return { ...r, total_amount: r.total_amount === null ? null : Number(r.total_amount) };
}
