import type { Dictionary } from "@/lib/i18n/dictionaries/fr";

const KNOWN = /MKR_[A-Z_]+/;

/** Extracts a stable error code from a Postgres/Supabase error message. */
export function bookingErrorCode(error: unknown): string | null {
  const msg =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  return msg.match(KNOWN)?.[0] ?? null;
}

export function errorMessage(code: string | null | undefined, dict: Dictionary): string {
  if (!code) return dict.errors.generic;
  const map = dict.errors as Record<string, string>;
  return map[code] ?? dict.errors.generic;
}
