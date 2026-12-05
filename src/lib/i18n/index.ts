import "server-only";
import fr, { type Dictionary } from "./dictionaries/fr";
import type { Locale } from "./config";

const dictionaries: Partial<Record<Locale, Dictionary>> = { fr };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? fr;
}
export type { Dictionary };
