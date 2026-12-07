"use server";

import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/auth";
import { ADMIN_ERRORS } from "@/lib/admin/labels";
import { bookingErrorCode } from "@/lib/booking/errors";
import { CATALOG_TAG } from "@/lib/data/catalog";
import type { ActionState } from "./actions";

const uuid = z.uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const PHOTO_TYPES = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" } as const;
const PHOTO_PATH = /^rooms\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg|png|avif)$/;

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function nullable(v: string) {
  return v === "" ? null : v;
}

function dbFailure(error: { code?: string; message?: string } | null | undefined, duplicate: string): ActionState {
  if (error?.code === "23505") return { error: duplicate };
  if (error?.code === "23503") return { error: "Cet élément est encore utilisé (réservations, chambres…)." };
  if (error?.code === "42501") return { error: ADMIN_ERRORS.MKR_FORBIDDEN };
  const code = bookingErrorCode(error) ?? "generic";
  return { error: ADMIN_ERRORS[code] ?? ADMIN_ERRORS.generic };
}

function slugify(input: string) {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

const optionalNumber = (max: number) =>
  z.union([z.literal(""), z.coerce.number().min(0).max(max)]).transform((v) => (v === "" ? null : v));
const optionalInt = (min: number, max: number) =>
  z.union([z.literal(""), z.coerce.number().int().min(min).max(max)]).transform((v) => (v === "" ? null : v));
const decimal = (form: FormData, key: string) => text(form, key).replace(/\s/g, "").replace(",", ".");

// ---------------------------------------------------------------------------
// Rooms (each one is bookable on its own)
// ---------------------------------------------------------------------------
const roomSchema = z.object({
  id: z.union([z.literal(""), uuid]),
  label: z.string().min(1, "label").max(20, "label"),
  title: z.string().min(2, "title").max(80, "title"),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug").max(60, "slug"),
  room_type_id: uuid,
  capacity: optionalInt(1, 20),
  base_price: optionalNumber(10_000_000),
  short_description: z.string().max(240),
  description: z.string().max(4000),
  size_m2: optionalNumber(10000),
  beds: z.string().max(120),
  floor: z.string().max(40),
  notes: z.string().max(500),
  sort_order: z.coerce.number().int().min(0).max(1000),
  is_active: z.boolean(),
  under_maintenance: z.boolean(),
});

const ROOM_FIELD_ERRORS: Record<string, string> = {
  label: "Numéro de chambre invalide (1 à 20 caractères).",
  title: "Le titre doit contenir entre 2 et 80 caractères.",
  slug: "L'adresse web ne peut contenir que des lettres minuscules, des chiffres et des tirets.",
  room_type_id: "Choisissez la catégorie.",
  capacity: "Capacité invalide (1 à 20 personnes).",
  base_price: "Prix par nuit invalide.",
  size_m2: "Surface invalide.",
  sort_order: "Ordre d'affichage invalide.",
};

export async function saveRoom(_prev: ActionState, form: FormData): Promise<ActionState> {
  const label = text(form, "label");
  const title = text(form, "title");
  const parsed = roomSchema.safeParse({
    id: text(form, "id"),
    label,
    title,
    slug: text(form, "slug") || slugify(`${title}-${label}`),
    room_type_id: form.get("room_type_id"),
    capacity: text(form, "capacity"),
    base_price: decimal(form, "base_price"),
    short_description: text(form, "short_description"),
    description: text(form, "description"),
    size_m2: decimal(form, "size_m2"),
    beds: text(form, "beds"),
    floor: text(form, "floor"),
    notes: text(form, "notes"),
    sort_order: text(form, "sort_order") || "0",
    is_active: form.get("is_active") === "on",
    under_maintenance: form.get("under_maintenance") === "on",
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return { error: ROOM_FIELD_ERRORS[field] ?? "Vérifiez les champs du formulaire." };
  }
  const { id, ...v } = parsed.data;
  const row = {
    ...v,
    short_description: nullable(v.short_description),
    description: nullable(v.description),
    beds: nullable(v.beds),
    floor: nullable(v.floor),
    notes: nullable(v.notes),
  };
  const duplicate = "Ce numéro de chambre ou cette adresse web est déjà utilisé.";
  const { supabase } = await requireStaff();
  if (id) {
    const { error } = await supabase.from("rooms").update(row).eq("id", id);
    if (error) return dbFailure(error, duplicate);
    updateTag(CATALOG_TAG);
    return { ok: "Chambre enregistrée." };
  }
  const { data, error } = await supabase.from("rooms").insert(row).select("id").single();
  if (error) return dbFailure(error, duplicate);
  updateTag(CATALOG_TAG);
  redirect(`/admin/chambres/${data.id}?cree=1`);
}

export async function setRoomFlag(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  const flag = form.get("flag");
  if (!id.success || (flag !== "is_active" && flag !== "under_maintenance")) return;
  const { supabase } = await requireStaff();
  await supabase.from("rooms").update({ [flag]: form.get("value") === "1" }).eq("id", id.data);
  updateTag(CATALOG_TAG);
}

export async function deleteRoom(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: ADMIN_ERRORS.generic };
  if (text(form, "confirm").toUpperCase() !== "SUPPRIMER") {
    return { error: "Tapez SUPPRIMER pour confirmer." };
  }
  const { supabase } = await requireStaff();
  const { data, error } = await supabase.rpc("admin_delete_room", { p_room_id: id.data });
  if (error) return dbFailure(error, ADMIN_ERRORS.generic);
  const paths = (data ?? []) as string[];
  if (paths.length) await supabase.storage.from("room-photos").remove(paths);
  updateTag(CATALOG_TAG);
  redirect("/admin/chambres?supprimee=1");
}

export async function setRoomAmenity(form: FormData) {
  const roomId = uuid.safeParse(form.get("room_id"));
  const amenityId = uuid.safeParse(form.get("amenity_id"));
  if (!roomId.success || !amenityId.success) return;
  const { supabase } = await requireStaff();
  if (form.get("on") === "1") {
    await supabase.from("room_amenities").upsert({ room_id: roomId.data, amenity_id: amenityId.data });
  } else {
    await supabase.from("room_amenities").delete().eq("room_id", roomId.data).eq("amenity_id", amenityId.data);
  }
  updateTag(CATALOG_TAG);
}

// ---------------------------------------------------------------------------
// Photos: the browser uploads straight to Storage with a one-time signed URL
// (no file goes through the server), then the photo is attached to the room.
// ---------------------------------------------------------------------------
export async function preparePhotoUpload(roomId: string, contentType: string): Promise<{ path: string; token: string } | { error: string }> {
  const id = uuid.safeParse(roomId);
  const ext = PHOTO_TYPES[contentType as keyof typeof PHOTO_TYPES];
  if (!id.success || !ext) return { error: "Format non pris en charge (JPEG, PNG, WebP ou AVIF)." };
  const { supabase } = await requireStaff();
  const path = `rooms/${id.data}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await supabase.storage.from("room-photos").createSignedUploadUrl(path);
  if (error || !data) return { error: "Impossible de préparer l'envoi de la photo." };
  return { path: data.path, token: data.token };
}

function validPath(roomId: string, path: string) {
  return PHOTO_PATH.test(path) && path.startsWith(`rooms/${roomId}/`);
}

export async function attachPhoto(roomId: string, path: string): Promise<ActionState> {
  const id = uuid.safeParse(roomId);
  if (!id.success || !validPath(id.data, path)) return { error: ADMIN_ERRORS.generic };
  const { supabase } = await requireStaff();
  const { data: last } = await supabase
    .from("room_photos")
    .select("sort_order")
    .eq("room_id", id.data)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("room_photos").insert({
    room_id: id.data,
    storage_path: path,
    sort_order: (last?.sort_order ?? -1) + 1,
  });
  if (error) {
    await supabase.storage.from("room-photos").remove([path]);
    return dbFailure(error, ADMIN_ERRORS.generic);
  }
  updateTag(CATALOG_TAG);
  return { ok: "Photo ajoutée." };
}

/** Swap the file of an existing photo, keeping its position and description. */
export async function replacePhoto(photoId: string, path: string): Promise<ActionState> {
  const id = uuid.safeParse(photoId);
  if (!id.success) return { error: ADMIN_ERRORS.generic };
  const { supabase } = await requireStaff();
  const { data: photo } = await supabase.from("room_photos").select("room_id, storage_path").eq("id", id.data).maybeSingle();
  if (!photo || !validPath(photo.room_id, path)) return { error: ADMIN_ERRORS.generic };
  const { error } = await supabase.from("room_photos").update({ storage_path: path }).eq("id", id.data);
  if (error) {
    await supabase.storage.from("room-photos").remove([path]);
    return dbFailure(error, ADMIN_ERRORS.generic);
  }
  await supabase.storage.from("room-photos").remove([photo.storage_path]);
  updateTag(CATALOG_TAG);
  return { ok: "Photo remplacée." };
}

async function reorder(roomId: string, move: (ids: string[]) => string[]) {
  const { supabase } = await requireStaff();
  const { data: list } = await supabase
    .from("room_photos")
    .select("id, sort_order, created_at")
    .eq("room_id", roomId)
    .order("sort_order")
    .order("created_at");
  const after = move((list ?? []).map((p) => p.id as string));
  await Promise.all(after.map((pid, index) => supabase.from("room_photos").update({ sort_order: index }).eq("id", pid)));
  updateTag(CATALOG_TAG);
}

export async function movePhoto(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  const roomId = uuid.safeParse(form.get("room_id"));
  const dir = form.get("dir") === "up" ? -1 : 1;
  if (!id.success || !roomId.success) return;
  await reorder(roomId.data, (ids) => {
    const i = ids.indexOf(id.data);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return ids;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
}

export async function setCoverPhoto(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  const roomId = uuid.safeParse(form.get("room_id"));
  if (!id.success || !roomId.success) return;
  await reorder(roomId.data, (ids) => (ids.includes(id.data) ? [id.data, ...ids.filter((x) => x !== id.data)] : ids));
}

export async function updatePhotoAlt(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const alt = text(form, "alt").slice(0, 200);
  const { supabase } = await requireStaff();
  await supabase.from("room_photos").update({ alt: alt || null }).eq("id", id.data);
  updateTag(CATALOG_TAG);
}

export async function deletePhoto(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  const { data: photo } = await supabase.from("room_photos").select("storage_path").eq("id", id.data).maybeSingle();
  if (!photo) return;
  const { error } = await supabase.from("room_photos").delete().eq("id", id.data);
  if (!error) await supabase.storage.from("room-photos").remove([photo.storage_path]);
  updateTag(CATALOG_TAG);
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
const categorySchema = z.object({
  id: z.union([z.literal(""), uuid]),
  name: z.string().min(2, "name").max(80, "name"),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug").max(60, "slug"),
  short_description: z.string().max(240),
  description: z.string().max(4000),
  capacity_adults: z.coerce.number().int().min(1).max(20),
  base_price: optionalNumber(10_000_000),
  sort_order: z.coerce.number().int().min(0).max(1000),
  is_active: z.boolean(),
});

export async function saveCategory(_prev: ActionState, form: FormData): Promise<ActionState> {
  const name = text(form, "name");
  const parsed = categorySchema.safeParse({
    id: text(form, "id"),
    name,
    slug: text(form, "slug") || slugify(name),
    short_description: text(form, "short_description"),
    description: text(form, "description"),
    capacity_adults: text(form, "capacity") || "2",
    base_price: decimal(form, "base_price"),
    sort_order: text(form, "sort_order") || "0",
    is_active: form.get("is_active") === "on",
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    const msg: Record<string, string> = {
      name: "Le nom doit contenir entre 2 et 80 caractères.",
      slug: "Adresse web invalide.",
      capacity_adults: "Capacité invalide (1 à 20).",
      base_price: "Prix invalide.",
    };
    return { error: msg[field] ?? "Vérifiez les champs du formulaire." };
  }
  const { id, ...v } = parsed.data;
  const row = { ...v, capacity_children: 0, short_description: nullable(v.short_description), description: nullable(v.description) };
  const { supabase } = await requireStaff();
  if (id) {
    const { error } = await supabase.from("room_types").update(row).eq("id", id);
    if (error) return dbFailure(error, "Cette adresse web est déjà utilisée par une autre catégorie.");
    updateTag(CATALOG_TAG);
    return { ok: "Catégorie enregistrée." };
  }
  const { data, error } = await supabase.from("room_types").insert(row).select("id").single();
  if (error) return dbFailure(error, "Cette adresse web est déjà utilisée par une autre catégorie.");
  updateTag(CATALOG_TAG);
  redirect(`/admin/chambres/categories/${data.id}`);
}

export async function deleteCategory(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  const { count } = await supabase.from("rooms").select("id", { count: "exact", head: true }).eq("room_type_id", id.data);
  if (count) return;
  const { error } = await supabase.from("room_types").delete().eq("id", id.data);
  if (error) return;
  updateTag(CATALOG_TAG);
  redirect("/admin/chambres/categories");
}

// ---------------------------------------------------------------------------
// Seasonal / weekday prices (for one room or a whole category)
// ---------------------------------------------------------------------------
export async function addRateRule(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      target: z.enum(["room", "category"]),
      target_id: uuid,
      name: z.string().min(1).max(80),
      start_date: isoDate,
      end_date: isoDate,
      price: z.coerce.number().min(0).max(10_000_000),
      priority: z.coerce.number().int().min(0).max(100),
      weekdays: z.array(z.coerce.number().int().min(0).max(6)),
    })
    .safeParse({
      target: form.get("target"),
      target_id: form.get("target_id"),
      name: text(form, "name"),
      start_date: form.get("start_date"),
      end_date: form.get("end_date"),
      price: decimal(form, "price"),
      priority: text(form, "priority") || "0",
      weekdays: form.getAll("weekdays").map(String),
    });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return { error: field === "name" ? "Donnez un nom à ce tarif (ex. Été, Week-end)." : field === "price" ? "Prix invalide." : "Dates invalides." };
  }
  const v = parsed.data;
  if (v.end_date < v.start_date) return { error: "La date de fin doit suivre la date de début." };
  const weekdays = v.weekdays.length === 0 || v.weekdays.length === 7 ? null : [...new Set(v.weekdays)].sort();
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("rate_rules").insert({
    room_id: v.target === "room" ? v.target_id : null,
    room_type_id: v.target === "category" ? v.target_id : null,
    name: v.name,
    start_date: v.start_date,
    end_date: v.end_date,
    price: v.price,
    priority: v.priority,
    weekdays,
  });
  if (error) return dbFailure(error, ADMIN_ERRORS.generic);
  refresh();
  return { ok: "Tarif ajouté." };
}

export async function deleteRateRule(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  await supabase.from("rate_rules").delete().eq("id", id.data);
  refresh();
}

export async function setRateRuleActive(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  await supabase.from("rate_rules").update({ is_active: form.get("active") === "1" }).eq("id", id.data);
  refresh();
}

// ---------------------------------------------------------------------------
// Closures (works, out of order…)
// ---------------------------------------------------------------------------
export async function addRoomBlock(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({ room_id: uuid, start: isoDate, end: isoDate, reason: z.string().max(200) })
    .safeParse({ room_id: form.get("room_id"), start: form.get("start"), end: form.get("end"), reason: text(form, "reason") });
  if (!parsed.success) return { error: "Choisissez une chambre et des dates." };
  const { supabase } = await requireStaff();
  const { error } = await supabase.rpc("admin_create_room_block", {
    p_room_id: parsed.data.room_id,
    p_start: parsed.data.start,
    p_end: parsed.data.end,
    p_reason: parsed.data.reason || null,
  });
  if (error) return dbFailure(error, ADMIN_ERRORS.generic);
  refresh();
  return { ok: "Chambre fermée sur cette période." };
}

export async function deleteRoomBlock(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  await supabase.from("room_blocks").delete().eq("id", id.data);
  refresh();
}
