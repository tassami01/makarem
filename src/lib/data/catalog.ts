import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { publicEnv } from "@/lib/env";
import type { Amenity, MotelSettings, Photo, RoomType } from "./types";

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
};

function photoUrl(p: { storage_path: string | null; external_url: string | null }) {
  if (p.storage_path) {
    return `${publicEnv.supabaseUrl}/storage/v1/object/public/room-photos/${p.storage_path}`;
  }
  return p.external_url ?? "";
}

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
  } as MotelSettings;
}

type RoomRow = Omit<RoomType, "photos" | "amenities"> & {
  room_type_photos: { id: string; storage_path: string | null; external_url: string | null; alt: string | null; sort_order: number }[];
  room_type_amenities: { amenities: Amenity & { is_active: boolean; sort_order: number } }[];
};

const ROOM_SELECT = `id, slug, name, short_description, description, capacity_adults, capacity_children,
  beds, size_m2, base_price,
  room_type_photos (id, storage_path, external_url, alt, sort_order),
  room_type_amenities (amenities (id, label, icon, category, is_active, sort_order))`;

function mapRoom(row: RoomRow): RoomType {
  const photos: Photo[] = [...(row.room_type_photos ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((p) => ({ id: p.id, url: photoUrl(p), alt: p.alt, placeholder: !p.storage_path }));
  const amenities = (row.room_type_amenities ?? [])
    .map((x) => x.amenities)
    .filter((a) => a && a.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(({ id, label, icon, category }) => ({ id, label, icon, category }));
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    short_description: row.short_description,
    description: row.description,
    capacity_adults: row.capacity_adults,
    capacity_children: row.capacity_children,
    beds: row.beds,
    size_m2: row.size_m2 === null ? null : Number(row.size_m2),
    base_price: row.base_price === null ? null : Number(row.base_price),
    photos,
    amenities,
  };
}

export async function getRoomTypes(): Promise<RoomType[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOG_TAG);
  const db = createPublicClient();
  const { data, error } = await db
    .from("room_types")
    .select(ROOM_SELECT)
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return (data as unknown as RoomRow[]).map(mapRoom);
}

export async function getRoomType(slug: string): Promise<RoomType | null> {
  const rooms = await getRoomTypes();
  return rooms.find((r) => r.slug === slug) ?? null;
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
