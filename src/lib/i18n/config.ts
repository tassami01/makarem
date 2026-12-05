export const locales = ["fr"] as const; // add "ar" when the Arabic dictionary is ready
export type Locale = (typeof locales)[number] | "ar";
export const defaultLocale = "fr" satisfies Locale;

export const localeDirection: Record<Locale, "ltr" | "rtl"> = { fr: "ltr", ar: "rtl" };
export const intlLocale: Record<Locale, string> = { fr: "fr-DZ", ar: "ar-DZ" };

export function isLocale(value: string): value is (typeof locales)[number] {
  return (locales as readonly string[]).includes(value);
}
