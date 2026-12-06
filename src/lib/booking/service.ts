import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import type { AvailabilityResult, PublicReservation } from "@/lib/data/types";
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

export async function searchAvailability(q: {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
}): Promise<AvailabilityResult[]> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("search_availability", {
    p_check_in: q.checkIn,
    p_check_out: q.checkOut,
    p_adults: q.adults,
    p_children: q.children,
  });
  if (error) fail(error);
  return (data ?? []).map((r: AvailabilityResult) => ({
    ...r,
    total_amount: r.total_amount === null ? null : Number(r.total_amount),
  }));
}

export async function quoteStay(roomTypeId: string, checkIn: string, checkOut: string) {
  const db = createPublicClient();
  const { data, error } = await db.rpc("public_quote_stay", {
    p_room_type_id: roomTypeId,
    p_check_in: checkIn,
    p_check_out: checkOut,
  });
  if (error) fail(error);
  return (data ?? []).map((r: { night: string; price: number | null }) => ({
    date: r.night,
    price: r.price === null ? null : Number(r.price),
  }));
}

export async function unavailableNights(roomTypeId: string, from: string, to: string): Promise<string[]> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("public_unavailable_nights", {
    p_room_type_id: roomTypeId,
    p_from: from,
    p_to: to,
  });
  if (error) fail(error);
  return (data ?? []).map((r: { night: string }) => r.night);
}

export async function createReservation(input: ReservationInput) {
  const db = createPublicClient();
  const { data, error } = await db.rpc("create_reservation", {
    p_room_type_id: input.roomTypeId,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_adults: input.adults,
    p_children: input.children,
    p_full_name: input.fullName,
    p_phone: input.phone,
    p_email: input.email ?? null,
    p_note: input.note ?? null,
    p_expected_total: input.expectedTotal ?? null,
    // Only sent when chosen, so older database versions keep working.
    ...(input.arrivalWindow ? { p_arrival_window: input.arrivalWindow } : {}),
  });
  if (error) fail(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new BookingError("generic");
  return row as { reservation_id: string; reference: string; total_amount: number; status: string };
}

export async function getPublicReservation(reference: string, phone: string): Promise<PublicReservation | null> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("get_reservation_public", { p_reference: reference, p_phone: phone });
  if (error) fail(error);
  if (!data) return null;
  const r = data as PublicReservation;
  return { ...r, total_amount: Number(r.total_amount) };
}
