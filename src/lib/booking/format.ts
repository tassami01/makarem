import { intlLocale, type Locale } from "@/lib/i18n/config";

export function formatMoney(amount: number | string | null | undefined, currency = "DZD", locale: Locale = "fr") {
  if (amount === null || amount === undefined || amount === "") return null;
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(n)) return null;
  const value = new Intl.NumberFormat(intlLocale[locale], { maximumFractionDigits: 0 }).format(n);
  return currency === "DZD" ? `${value} DA` : `${value} ${currency}`;
}

/** Parses "YYYY-MM-DD" as a calendar date (no timezone shift). */
export function parseISODate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((parseISODate(checkOut).getTime() - parseISODate(checkIn).getTime()) / 86_400_000);
}

export function formatDate(iso: string, locale: Locale = "fr", style: "long" | "short" = "long") {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: "UTC",
    weekday: style === "long" ? "long" : "short",
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
  }).format(parseISODate(iso));
}

/** Today's date at the motel (Africa/Algiers). */
export function motelToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers" }).format(new Date());
}

export function formatTime(value: string | null | undefined) {
  if (!value) return null;
  const [h, m] = value.split(":");
  return `${h}h${m}`;
}
