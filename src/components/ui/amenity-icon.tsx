import { createElement } from "react";
import {
  Bath, BedDouble, Car, Clock, Coffee, ConciergeBell, Dumbbell, Lock, Refrigerator, ShieldCheck,
  ShowerHead, Snowflake, Sparkles, Tv, Utensils, WashingMachine, Wifi, Wind, type LucideIcon,
} from "lucide-react";

// Icons the admin can pick for an amenity (stored as the key).
export const AMENITY_ICONS: Record<string, LucideIcon> = {
  wifi: Wifi,
  climatisation: Snowflake,
  chauffage: Wind,
  tv: Tv,
  parking: Car,
  "petit-dejeuner": Coffee,
  restaurant: Utensils,
  "salle-de-bain": Bath,
  douche: ShowerHead,
  reception: ConciergeBell,
  securite: ShieldCheck,
  coffre: Lock,
  "mini-frigo": Refrigerator,
  blanchisserie: WashingMachine,
  "24h": Clock,
  literie: BedDouble,
  sport: Dumbbell,
};

// When no icon was picked, guess one from the label (French or English).
const GUESSES: [RegExp, string][] = [
  [/wi-?fi|internet/i, "wifi"],
  [/clim|air/i, "climatisation"],
  [/chauff|heat/i, "chauffage"],
  [/t[ée]l[ée]|tv/i, "tv"],
  [/parking|garage|voiture/i, "parking"],
  [/petit[- ]d[ée]j|caf[ée]|breakfast/i, "petit-dejeuner"],
  [/restau|repas|cuisine/i, "restaurant"],
  [/baignoire|salle de bain|bain/i, "salle-de-bain"],
  [/douche|shower/i, "douche"],
  [/r[ée]ception|accueil/i, "reception"],
  [/s[ée]curit|surveill|cam[ée]ra/i, "securite"],
  [/coffre/i, "coffre"],
  [/frigo|r[ée]frig/i, "mini-frigo"],
  [/linge|blanchiss|laverie|pressing/i, "blanchisserie"],
  [/24|nuit/i, "24h"],
  [/lit|literie/i, "literie"],
  [/sport|fitness/i, "sport"],
];

export function amenityIconKey(name: string | null, label?: string): string | undefined {
  if (name && AMENITY_ICONS[name]) return name;
  return label ? GUESSES.find(([re]) => re.test(label))?.[1] : undefined;
}

export function AmenityIcon({ name, label, size = 18, className = "text-gold" }: { name: string | null; label?: string; size?: number; className?: string }) {
  const key = amenityIconKey(name, label);
  return createElement((key && AMENITY_ICONS[key]) || Sparkles, {
    size,
    strokeWidth: 1.25,
    className: `shrink-0 ${className}`,
    "aria-hidden": true,
  });
}
