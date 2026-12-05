"use server";

import { redirect } from "next/navigation";
import { normalizePhone } from "@/lib/booking/phone";
import { getPublicReservation } from "@/lib/booking/service";
import { grantBookingAccess } from "@/lib/booking/access";
import { isLocale } from "@/lib/i18n/config";

export type LookupState = { error?: "not_found" | "invalid_phone" | "generic"; reference?: string };

export async function lookupReservation(_prev: LookupState, form: FormData): Promise<LookupState> {
  const locale = String(form.get("locale") ?? "fr");
  const reference = String(form.get("reference") ?? "").trim().toUpperCase().slice(0, 32);
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  if (!phone) return { error: "invalid_phone", reference };
  if (!/^MKR-\d{4}-[A-Z0-9]{5}$/.test(reference)) return { error: "not_found", reference };

  let found = false;
  try {
    found = Boolean(await getPublicReservation(reference, phone));
  } catch {
    return { error: "generic", reference };
  }
  if (!found) return { error: "not_found", reference };

  await grantBookingAccess(reference, phone);
  redirect(`/${isLocale(locale) ? locale : "fr"}/reservation/${reference}`);
}
