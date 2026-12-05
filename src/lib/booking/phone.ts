/**
 * Normalises an Algerian phone number to E.164 (+213XXXXXXXXX).
 * Accepts 05/06/07 mobiles and 02x-04x landlines, with or without +213 / 00213.
 * Foreign numbers given with a "+" prefix are kept as-is if plausible.
 */
export function normalizePhone(input: string): string | null {
  const raw = input.replace(/[\s.\-()]/g, "");
  if (/^\+(?!213)[1-9]\d{7,14}$/.test(raw)) return raw;
  let digits = raw.replace(/^\+/, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("213")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (/^[567]\d{8}$/.test(digits) || /^[234]\d{7,8}$/.test(digits)) return `+213${digits}`;
  return null;
}

/** Digits only, as wa.me expects (e.g. 213555123456). */
export function whatsappDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const normalized = normalizePhone(phone);
  return normalized ? normalized.replace("+", "") : null;
}

export function whatsappLink(phone: string | null | undefined, text?: string): string | null {
  const digits = whatsappDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
