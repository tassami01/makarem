// Usable from client components (no secrets here, only copy).
import fr, { type Dictionary } from "./fr";
import type { Locale } from "../config";

const all: Partial<Record<Locale, Dictionary>> = { fr };

export function useDictionary(locale: Locale): Dictionary {
  return all[locale] ?? fr;
}
