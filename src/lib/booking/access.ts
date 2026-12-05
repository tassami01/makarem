import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";

// A guest who just booked (or looked their booking up with reference + phone)
// gets a signed, httpOnly cookie that lets them view that booking only.
const COOKIE = "mkr_booking_access";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function sign(reference: string, phone: string) {
  return createHmac("sha256", serverEnv.bookingAccessSecret()).update(`${reference}|${phone}`).digest("base64url");
}

type Grant = { r: string; p: string; s: string };

async function readGrants(): Promise<Grant[]> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    return [];
  }
}

export async function grantBookingAccess(reference: string, phone: string) {
  const grants = (await readGrants()).filter((g) => g.r !== reference);
  grants.unshift({ r: reference, p: phone, s: sign(reference, phone) });
  (await cookies()).set(COOKIE, Buffer.from(JSON.stringify(grants.slice(0, 10))).toString("base64url"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

/** Returns the phone number the visitor proved for this reference, if any. */
export async function provenPhoneFor(reference: string): Promise<string | null> {
  for (const g of await readGrants()) {
    if (g.r !== reference) continue;
    const expected = Buffer.from(sign(g.r, g.p));
    const given = Buffer.from(String(g.s));
    if (expected.length === given.length && timingSafeEqual(expected, given)) return g.p;
  }
  return null;
}
