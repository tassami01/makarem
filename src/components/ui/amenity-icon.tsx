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

export function AmenityIcon({ name, size = 18 }: { name: string | null; size?: number }) {
  const Icon = (name && AMENITY_ICONS[name]) || Sparkles;
  return <Icon size={size} strokeWidth={1.25} className="shrink-0 text-gold" aria-hidden="true" />;
}
