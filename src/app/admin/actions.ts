"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/session";
import { requireStaff } from "@/lib/admin/auth";
import { ADMIN_ERRORS } from "@/lib/admin/labels";
import { bookingErrorCode } from "@/lib/booking/errors";
import { normalizePhone } from "@/lib/booking/phone";
import { motelToday } from "@/lib/booking/format";

export type ActionState = { error?: string; ok?: string } | null;

function failure(error: unknown): ActionState {
  const code = bookingErrorCode(error) ?? "generic";
  return { error: ADMIN_ERRORS[code] ?? ADMIN_ERRORS.generic };
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const uuid = z.uuid();
const amount = z.coerce.number().positive().max(100_000_000);

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
export async function signIn(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({ email: z.email(), password: z.string().min(6).max(200) })
    .safeParse({ email: String(form.get("email") ?? "").trim().toLowerCase(), password: form.get("password") });
  if (!parsed.success) return { error: "Adresse e-mail ou mot de passe incorrect." };

  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "Adresse e-mail ou mot de passe incorrect." };

  const { data: admin } = await supabase.from("admin_users").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!admin) {
    await supabase.auth.signOut();
    return { error: "Ce compte n'a pas accès à l'espace de gestion." };
  }
  redirect("/admin");
}

export async function signOut() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/admin/connexion");
}

// ---------------------------------------------------------------------------
// Reservations
// ---------------------------------------------------------------------------
const STATUSES = ["pending", "confirmed", "checked_in", "checked_out", "rejected", "cancelled", "no_show"] as const;

export async function setReservationStatus(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({ id: uuid, to: z.enum(STATUSES), note: z.string().max(500).optional() })
    .safeParse({ id: form.get("id"), to: form.get("to"), note: form.get("note") || undefined });
  if (!parsed.success) return { error: ADMIN_ERRORS.generic };
  const { supabase } = await requireStaff();
  const { error } = await supabase.rpc("admin_set_reservation_status", {
    p_reservation_id: parsed.data.id,
    p_status: parsed.data.to,
    p_note: parsed.data.note ?? null,
  });
  if (error) return failure(error);
  refresh();
  return { ok: "Statut mis à jour." };
}

export async function updateAdminNote(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({ id: uuid, note: z.string().max(2000) })
    .safeParse({ id: form.get("id"), note: String(form.get("note") ?? "") });
  if (!parsed.success) return { error: ADMIN_ERRORS.generic };
  const { supabase } = await requireStaff();
  const { data: r, error: readError } = await supabase
    .from("reservations")
    .select("check_in, check_out, room_id, adults, children, total_amount")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (readError || !r) return { error: ADMIN_ERRORS.MKR_NOT_FOUND };
  const { error } = await supabase.rpc("admin_update_reservation", {
    p_reservation_id: parsed.data.id,
    p_check_in: r.check_in,
    p_check_out: r.check_out,
    p_room_id: r.room_id,
    p_adults: r.adults,
    p_children: r.children,
    p_recalculate: false,
    p_total_amount: r.total_amount,
    p_admin_note: parsed.data.note.trim() || null,
  });
  if (error) return failure(error);
  refresh();
  return { ok: "Note enregistrée." };
}

export async function modifyReservation(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      id: uuid,
      roomId: uuid,
      checkIn: isoDate,
      checkOut: isoDate,
      adults: z.coerce.number().int().min(1).max(20),
      children: z.coerce.number().int().min(0).max(20),
      pricing: z.enum(["keep", "recalculate", "manual"]),
      total: z.union([z.literal(""), z.coerce.number().min(0).max(100_000_000)]),
    })
    .safeParse({
      id: form.get("id"),
      roomId: form.get("roomId"),
      checkIn: form.get("checkIn"),
      checkOut: form.get("checkOut"),
      adults: form.get("adults"),
      children: form.get("children") || "0",
      pricing: form.get("pricing"),
      total: String(form.get("total") ?? "").replace(/\s/g, "").replace(",", "."),
    });
  if (!parsed.success) return { error: "Vérifiez la chambre, les dates et le nombre de voyageurs." };
  const v = parsed.data;
  if (v.checkOut <= v.checkIn) return { error: ADMIN_ERRORS.MKR_INVALID_DATES };
  if (v.pricing === "manual" && v.total === "") return { error: "Indiquez le nouveau montant total." };
  const { supabase } = await requireStaff();
  const { data: r } = await supabase.from("reservations").select("admin_note").eq("id", v.id).maybeSingle();
  if (!r) return { error: ADMIN_ERRORS.MKR_NOT_FOUND };
  const { error } = await supabase.rpc("admin_update_reservation", {
    p_reservation_id: v.id,
    p_check_in: v.checkIn,
    p_check_out: v.checkOut,
    p_room_id: v.roomId,
    p_adults: v.adults,
    p_children: v.children,
    p_recalculate: v.pricing === "recalculate",
    p_total_amount: v.pricing === "manual" ? v.total : null,
    p_admin_note: r.admin_note,
  });
  if (error) return failure(error);
  refresh();
  return { ok: "Réservation modifiée. La disponibilité a été vérifiée." };
}

export async function createDeskReservation(_prev: ActionState, form: FormData): Promise<ActionState> {
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  if (!phone) return { error: ADMIN_ERRORS.MKR_INVALID_PHONE };
  const parsed = z
    .object({
      roomId: uuid,
      checkIn: isoDate,
      checkOut: isoDate,
      adults: z.coerce.number().int().min(1).max(20),
      children: z.coerce.number().int().min(0).max(20),
      fullName: z.string().trim().min(2).max(120),
      email: z.union([z.literal(""), z.email()]),
      note: z.string().trim().max(1000),
      total: z.union([z.literal(""), z.coerce.number().min(0).max(100_000_000)]),
      status: z.enum(["pending", "confirmed", "checked_in"]),
    })
    .safeParse({
      roomId: form.get("roomId"),
      checkIn: form.get("checkIn"),
      checkOut: form.get("checkOut"),
      adults: form.get("adults"),
      children: form.get("children") || 0,
      fullName: form.get("fullName"),
      email: String(form.get("email") ?? "").trim(),
      note: String(form.get("note") ?? ""),
      total: String(form.get("total") ?? "").replace(/\s/g, ""),
      status: form.get("status"),
    });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    const byField: Record<string, string> = {
      fullName: ADMIN_ERRORS.MKR_INVALID_NAME,
      email: ADMIN_ERRORS.MKR_INVALID_EMAIL,
      checkIn: ADMIN_ERRORS.MKR_INVALID_DATES,
      checkOut: ADMIN_ERRORS.MKR_INVALID_DATES,
      total: ADMIN_ERRORS.MKR_INVALID_AMOUNT,
      roomId: "Choisissez une chambre.",
    };
    return { error: byField[field] ?? ADMIN_ERRORS.generic };
  }
  const v = parsed.data;
  if (v.checkOut <= v.checkIn) return { error: ADMIN_ERRORS.MKR_INVALID_DATES };

  const { supabase } = await requireStaff();
  const { data, error } = await supabase.rpc("admin_create_reservation", {
    p_room_id: v.roomId,
    p_check_in: v.checkIn,
    p_check_out: v.checkOut,
    p_adults: v.adults,
    p_children: v.children,
    p_full_name: v.fullName,
    p_phone: phone,
    p_email: v.email || null,
    p_note: v.note || null,
    p_total_amount: v.total === "" ? null : v.total,
    p_status: v.status,
  });
  if (error) return failure(error);
  const created = (Array.isArray(data) ? data[0] : data) as { id: string } | null;
  redirect(created ? `/admin/reservations/${created.id}` : "/admin/reservations");
}

// ---------------------------------------------------------------------------
// Payments & expenses
// ---------------------------------------------------------------------------
export async function recordPayment(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      id: uuid,
      kind: z.enum(["payment", "refund"]),
      amount,
      method: z.enum(["cash", "card", "transfer", "other"]),
      paidOn: isoDate,
      note: z.string().trim().max(500),
    })
    .safeParse({
      id: form.get("id"),
      kind: form.get("kind") || "payment",
      amount: String(form.get("amount") ?? "").replace(/\s/g, ""),
      method: form.get("method"),
      paidOn: form.get("paidOn") || motelToday(),
      note: String(form.get("note") ?? ""),
    });
  if (!parsed.success) return { error: ADMIN_ERRORS.MKR_INVALID_AMOUNT };
  const { supabase } = await requireStaff();
  const { error } = await supabase.rpc("admin_record_payment", {
    p_reservation_id: parsed.data.id,
    p_kind: parsed.data.kind,
    p_amount: parsed.data.amount,
    p_method: parsed.data.method,
    p_paid_on: parsed.data.paidOn,
    p_note: parsed.data.note || null,
  });
  if (error) return failure(error);
  refresh();
  return { ok: parsed.data.kind === "refund" ? "Remboursement enregistré." : "Encaissement enregistré." };
}

export async function deletePayment(form: FormData) {
  const id = uuid.safeParse(form.get("paymentId"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  await supabase.rpc("admin_delete_payment", { p_payment_id: id.data });
  refresh();
}

export async function addExpense(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      spentOn: isoDate,
      category: z.string().trim().min(1).max(60),
      amount,
      method: z.enum(["cash", "card", "transfer", "other"]),
      note: z.string().trim().max(500),
    })
    .safeParse({
      spentOn: form.get("spentOn") || motelToday(),
      category: form.get("category"),
      amount: String(form.get("amount") ?? "").replace(/\s/g, ""),
      method: form.get("method") || "cash",
      note: String(form.get("note") ?? ""),
    });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return { error: field === "category" ? ADMIN_ERRORS.MKR_INVALID_CATEGORY : ADMIN_ERRORS.MKR_INVALID_AMOUNT };
  }
  const { supabase } = await requireStaff();
  const { error } = await supabase.rpc("admin_add_expense", {
    p_spent_on: parsed.data.spentOn,
    p_category: parsed.data.category,
    p_amount: parsed.data.amount,
    p_method: parsed.data.method,
    p_note: parsed.data.note || null,
  });
  if (error) return failure(error);
  refresh();
  return { ok: "Dépense enregistrée." };
}

export async function deleteExpense(form: FormData) {
  const id = uuid.safeParse(form.get("expenseId"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  await supabase.rpc("admin_delete_expense", { p_expense_id: id.data });
  refresh();
}
