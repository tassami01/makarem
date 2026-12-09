import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { publicEnv } from "@/lib/env";
import type { Amenity, MotelSettings, PublicCategory, Room } from "./types";

export const CATALOG_TAG = "catalog";
export const SETTINGS_TAG = "settings";

const EMPTY_SETTINGS: MotelSettings = {
  name: "MAKAREM",
  tagline: null,
  description: null,
  address: null,
  city: null,
  maps_url: null,
  phone: null,
  email: null,
  whatsapp_number: null,
  check_in_time: null,
  check_out_time: null,
  currency: "DZD",
  min_nights: 1,
  max_nights: 30,
  booking_horizon_days: 365,
  policies: [],
  hero_image: null,
  highlights: [],
  testimonials: [],
};

export async function getSettings(): Promise<MotelSettings> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SETTINGS_TAG);
  const db = createPublicClient();
  const { data, error } = await db.from("motel_settings").select("*").eq("id", 1).maybeSingle();
  if (error) throw error;
  if (!data) return EMPTY_SETTINGS;
  return {
    ...EMPTY_SETTINGS,
    ...data,
    policies: Array.isArray(data.policies) ? data.policies : [],
    highlights: Array.isArray(data.highlights) ? data.highlights : [],
    testimonials: Array.isArray(data.testimonials) ? data.testimonials : [],
  } as MotelSettings;
}

export async function getServices(): Promise<Amenity[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOG_TAG);
  const db = createPublicClient();
  const { data, error } = await db
    .from("amenities")
    .select("id, label, icon, category")
    .eq("is_active", true)
    .eq("category", "service")
    .order("sort_order");
  if (error) throw error;
  return (data ?? []) as Amenity[];
}

// ---------------------------------------------------------------------------
// Rooms (each room is bookable on its own)
// ---------------------------------------------------------------------------
/** Public URL of an uploaded photo. Paths starting with "/" are images shipped with the site (public/). */
export function storageUrl(path: string | null | undefined) {
  if (!path) return null;
  if (path.startsWith("/")) return path;
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/room-photos/${path}`;
}

type RoomJson = Omit<Room, "photos" | "base_price" | "size_m2"> & {
  base_price: number | string | null;
  size_m2: number | string | null;
  photos: { id: string; storage_path: string; alt: string | null }[];
};

export async function getRooms(): Promise<Room[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOG_TAG);
  const db = createPublicClient();
  const { data, error } = await db.rpc("public_list_rooms");
  if (error) throw error;
  return ((data ?? []) as RoomJson[]).map((r) => ({
    ...r,
    base_price: r.base_price === null ? null : Number(r.base_price),
    size_m2: r.size_m2 === null ? null : Number(r.size_m2),
    photos: r.photos.map((p) => ({ id: p.id, url: storageUrl(p.storage_path) ?? "", alt: p.alt, placeholder: false })),
  }));
}

export async function getRoom(slug: string): Promise<Room | null> {
  const rooms = await getRooms();
  return rooms.find((r) => r.slug === slug) ?? null;
}

export async function getCategories(): Promise<PublicCategory[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOG_TAG);
  const db = createPublicClient();
  const [{ data, error }, rooms] = await Promise.all([
    db.from("room_types")
      .select("id, slug, name, short_description, capacity_adults, capacity_children, base_price, sort_order")
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    getRooms(),
  ]);
  if (error) throw error;
  return (data ?? []).map((c) => {
    const inCat = rooms.filter((r) => r.category.id === c.id);
    const prices = inCat.map((r) => r.base_price).filter((p): p is number => p !== null);
    const withPhoto = inCat.find((r) => r.photos.length > 0);
    return {
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.short_description,
      capacity: inCat.length ? Math.max(...inCat.map((r) => r.capacity)) : c.capacity_adults + c.capacity_children,
      from_price: prices.length ? Math.min(...prices) : c.base_price === null ? null : Number(c.base_price),
      cover: withPhoto?.photos[0] ?? null,
      rooms: inCat.length,
    };
  });
}
