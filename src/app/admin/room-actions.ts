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

// ---------------------------------------------------------------------------
// Room types (what customers book)
// ---------------------------------------------------------------------------
const optionalNumber = (max: number) =>
  z.union([z.literal(""), z.coerce.number().min(0).max(max)]).transform((v) => (v === "" ? null : v));

const roomTypeSchema = z.object({
  id: z.union([z.literal(""), uuid]),
  name: z.string().min(2, "name").max(80, "name"),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug").max(60, "slug"),
  short_description: z.string().max(240),
  description: z.string().max(4000),
  capacity_adults: z.coerce.number().int().min(1).max(20),
  capacity_children: z.coerce.number().int().min(0).max(20),
  beds: z.string().max(120),
  size_m2: optionalNumber(10000),
  base_price: optionalNumber(10_000_000),
  sort_order: z.coerce.number().int().min(0).max(1000),
  is_active: z.boolean(),
});

const ROOM_TYPE_FIELD_ERRORS: Record<string, string> = {
  name: "Le nom doit contenir entre 2 et 80 caractères.",
  slug: "L'adresse web ne peut contenir que des lettres minuscules, des chiffres et des tirets.",
  capacity_adults: "Capacité adultes invalide (1 à 20).",
  capacity_children: "Capacité enfants invalide (0 à 20).",
  size_m2: "Surface invalide.",
  base_price: "Prix par nuit invalide.",
  sort_order: "Ordre d'affichage invalide.",
};

export async function saveRoomType(_prev: ActionState, form: FormData): Promise<ActionState> {
  const name = text(form, "name");
  const parsed = roomTypeSchema.safeParse({
    id: text(form, "id"),
    name,
    slug: text(form, "slug") || slugify(name),
    short_description: text(form, "short_description"),
    description: text(form, "description"),
    capacity_adults: text(form, "capacity_adults") || "2",
    capacity_children: text(form, "capacity_children") || "0",
    beds: text(form, "beds"),
    size_m2: text(form, "size_m2").replace(",", "."),
    base_price: text(form, "base_price").replace(/\s/g, "").replace(",", "."),
    sort_order: text(form, "sort_order") || "0",
    is_active: form.get("is_active") === "on",
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return { error: ROOM_TYPE_FIELD_ERRORS[field] ?? "Vérifiez les champs du formulaire." };
  }
  const { id, ...values } = parsed.data;
  const row = {
    ...values,
    short_description: nullable(values.short_description),
    description: nullable(values.description),
    beds: nullable(values.beds),
  };
  if (row.is_active && row.base_price === null) {
    return { error: "Indiquez un prix par nuit avant de mettre ce type de chambre en ligne." };
  }
  const { supabase } = await requireStaff();
  if (id) {
    const { error } = await supabase.from("room_types").update(row).eq("id", id);
    if (error) return dbFailure(error, "Cette adresse web est déjà utilisée par un autre type de chambre.");
    updateTag(CATALOG_TAG);
    return { ok: "Modifications enregistrées." };
  }
  const { data, error } = await supabase.from("room_types").insert(row).select("id").single();
  if (error) return dbFailure(error, "Cette adresse web est déjà utilisée par un autre type de chambre.");
  updateTag(CATALOG_TAG);
  redirect(`/admin/chambres/${data.id}?cree=1`);
}

export async function setRoomTypeActive(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const active = form.get("active") === "1";
  const { supabase } = await requireStaff();
  if (active) {
    const { data } = await supabase.from("room_types").select("base_price").eq("id", id.data).maybeSingle();
    if (!data || data.base_price === null) return;
  }
  await supabase.from("room_types").update({ is_active: active }).eq("id", id.data);
  updateTag(CATALOG_TAG);
}

// ---------------------------------------------------------------------------
// Photos: the browser uploads straight to Storage with a one-time signed URL
// (no file goes through the server, so large photos are fine), then the
// photo is attached to its room type.
// ---------------------------------------------------------------------------
export async function preparePhotoUpload(roomTypeId: string, contentType: string): Promise<{ path: string; token: string } | { error: string }> {
  const id = uuid.safeParse(roomTypeId);
  const ext = PHOTO_TYPES[contentType as keyof typeof PHOTO_TYPES];
  if (!id.success || !ext) return { error: "Format non pris en charge (JPEG, PNG, WebP ou AVIF)." };
  const { supabase } = await requireStaff();
  const path = `${id.data}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await supabase.storage.from("room-photos").createSignedUploadUrl(path);
  if (error || !data) return { error: "Impossible de préparer l'envoi de la photo." };
  return { path: data.path, token: data.token };
}

export async function attachPhoto(roomTypeId: string, path: string, alt: string): Promise<ActionState> {
  const id = uuid.safeParse(roomTypeId);
  if (!id.success || !path.startsWith(`${id.data}/`) || !/^[0-9a-f-]+\/[0-9a-f-]+\.(webp|jpg|png|avif)$/.test(path)) {
    return { error: ADMIN_ERRORS.generic };
  }
  const { supabase } = await requireStaff();
  const { data: last } = await supabase
    .from("room_type_photos")
    .select("sort_order")
    .eq("room_type_id", id.data)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("room_type_photos").insert({
    room_type_id: id.data,
    storage_path: path,
    alt: alt.trim().slice(0, 200) || null,
    sort_order: (last?.sort_order ?? -1) + 1,
  });
  if (error) {
    await supabase.storage.from("room-photos").remove([path]);
    return dbFailure(error, ADMIN_ERRORS.generic);
  }
  updateTag(CATALOG_TAG);
  return { ok: "Photo ajoutée." };
}

export async function movePhoto(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  const dir = form.get("dir") === "up" ? -1 : 1;
  if (!id.success) return;
  const { supabase } = await requireStaff();
  const { data: photo } = await supabase.from("room_type_photos").select("room_type_id").eq("id", id.data).maybeSingle();
  if (!photo) return;
  const { data: list } = await supabase
    .from("room_type_photos")
    .select("id, sort_order")
    .eq("room_type_id", photo.room_type_id)
    .order("sort_order")
    .order("created_at");
  const ids = (list ?? []).map((p) => p.id);
  const i = ids.indexOf(id.data);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await Promise.all(ids.map((pid, index) => supabase.from("room_type_photos").update({ sort_order: index }).eq("id", pid)));
  updateTag(CATALOG_TAG);
}

export async function updatePhotoAlt(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const alt = text(form, "alt").slice(0, 200);
  const { supabase } = await requireStaff();
  await supabase.from("room_type_photos").update({ alt: alt || null }).eq("id", id.data);
  updateTag(CATALOG_TAG);
}

export async function deletePhoto(form: FormData) {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  const { data: photo } = await supabase.from("room_type_photos").select("storage_path").eq("id", id.data).maybeSingle();
  if (!photo) return;
  const { error } = await supabase.from("room_type_photos").delete().eq("id", id.data);
  if (!error && photo.storage_path) {
    await supabase.storage.from("room-photos").remove([photo.storage_path]);
  }
  updateTag(CATALOG_TAG);
}

// ---------------------------------------------------------------------------
// Seasonal / weekday prices
// ---------------------------------------------------------------------------
export async function addRateRule(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      room_type_id: uuid,
      name: z.string().min(1).max(80),
      start_date: isoDate,
      end_date: isoDate,
      price: z.coerce.number().min(0).max(10_000_000),
      priority: z.coerce.number().int().min(0).max(100),
      weekdays: z.array(z.coerce.number().int().min(0).max(6)),
    })
    .safeParse({
      room_type_id: form.get("room_type_id"),
      name: text(form, "name"),
      start_date: form.get("start_date"),
      end_date: form.get("end_date"),
      price: text(form, "price").replace(/\s/g, "").replace(",", "."),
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
  const { error } = await supabase.from("rate_rules").insert({ ...v, weekdays });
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
// Physical rooms
// ---------------------------------------------------------------------------
export async function addRoom(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({ label: z.string().min(1).max(20), floor: z.string().max(40), room_type_id: uuid, notes: z.string().max(500) })
    .safeParse({ label: text(form, "label"), floor: text(form, "floor"), room_type_id: form.get("room_type_id"), notes: text(form, "notes") });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return { error: field === "room_type_id" ? "Choisissez le type de chambre." : "Numéro de chambre invalide." };
  }
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("rooms").insert({
    ...parsed.data,
    floor: nullable(parsed.data.floor),
    notes: nullable(parsed.data.notes),
  });
  if (error) return dbFailure(error, "Ce numéro de chambre existe déjà.");
  updateTag(CATALOG_TAG);
  return { ok: `Chambre ${parsed.data.label} ajoutée.` };
}

export async function updateRoom(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({ id: uuid, label: z.string().min(1).max(20), floor: z.string().max(40), room_type_id: uuid, is_active: z.boolean() })
    .safeParse({
      id: form.get("id"),
      label: text(form, "label"),
      floor: text(form, "floor"),
      room_type_id: form.get("room_type_id"),
      is_active: form.get("is_active") === "on",
    });
  if (!parsed.success) return { error: "Vérifiez le numéro et le type de chambre." };
  const { id, ...values } = parsed.data;
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("rooms").update({ ...values, floor: nullable(values.floor) }).eq("id", id);
  if (error) return dbFailure(error, "Ce numéro de chambre existe déjà.");
  updateTag(CATALOG_TAG);
  return { ok: "Chambre mise à jour." };
}

// ---------------------------------------------------------------------------
// Closures (maintenance, out of order…)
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
