"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/auth";
import { ADMIN_ERRORS } from "@/lib/admin/labels";
import { normalizePhone } from "@/lib/booking/phone";
import { CATALOG_TAG, SETTINGS_TAG } from "@/lib/data/catalog";
import type { ActionState } from "./actions";

const t = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const orNull = (v: string) => (v === "" ? null : v);
const time = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]);

export async function saveMotelSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  const titles = form.getAll("policy_title").map((v) => String(v).trim());
  const bodies = form.getAll("policy_body").map((v) => String(v).trim());
  const policies = titles
    .map((title, i) => ({ title: title.slice(0, 120), body: (bodies[i] ?? "").slice(0, 2000) }))
    .filter((p) => p.title || p.body);

  const parsed = z
    .object({
      name: z.string().min(1).max(80),
      tagline: z.string().max(160),
      description: z.string().max(4000),
      address: z.string().max(240),
      city: z.string().max(80),
      maps_url: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)]),
      phone: z.string().max(30),
      email: z.union([z.literal(""), z.email().max(160)]),
      whatsapp_number: z.string().max(30),
      check_in_time: time,
      check_out_time: time,
      min_nights: z.coerce.number().int().min(1).max(60),
      max_nights: z.coerce.number().int().min(1).max(365),
      booking_horizon_days: z.coerce.number().int().min(1).max(1095),
    })
    .safeParse({
      name: t(form, "name"),
      tagline: t(form, "tagline"),
      description: t(form, "description"),
      address: t(form, "address"),
      city: t(form, "city"),
      maps_url: t(form, "maps_url"),
      phone: t(form, "phone"),
      email: t(form, "email"),
      whatsapp_number: t(form, "whatsapp_number"),
      check_in_time: t(form, "check_in_time").slice(0, 5),
      check_out_time: t(form, "check_out_time").slice(0, 5),
      min_nights: t(form, "min_nights") || "1",
      max_nights: t(form, "max_nights") || "30",
      booking_horizon_days: t(form, "booking_horizon_days") || "365",
    });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    const msg: Record<string, string> = {
      name: "Le nom du motel est obligatoire.",
      maps_url: "Le lien Google Maps doit commencer par https://",
      email: "Adresse e-mail invalide.",
      check_in_time: "Heure d'arrivée invalide.",
      check_out_time: "Heure de départ invalide.",
    };
    return { error: msg[field] ?? "Vérifiez les durées de séjour (nuits minimum / maximum, horizon)." };
  }
  const v = parsed.data;
  if (v.max_nights < v.min_nights) return { error: "Le séjour maximum doit être supérieur ou égal au minimum." };
  for (const key of ["phone", "whatsapp_number"] as const) {
    if (v[key] && !normalizePhone(v[key])) return { error: `${key === "phone" ? "Téléphone" : "Numéro WhatsApp"} invalide.` };
  }

  const { supabase } = await requireStaff();
  const { error } = await supabase
    .from("motel_settings")
    .update({
      ...v,
      tagline: orNull(v.tagline),
      description: orNull(v.description),
      address: orNull(v.address),
      city: orNull(v.city),
      maps_url: orNull(v.maps_url),
      phone: v.phone ? normalizePhone(v.phone) : null,
      email: orNull(v.email),
      whatsapp_number: v.whatsapp_number ? normalizePhone(v.whatsapp_number) : null,
      check_in_time: orNull(v.check_in_time),
      check_out_time: orNull(v.check_out_time),
      policies,
    })
    .eq("id", 1);
  if (error) return { error: ADMIN_ERRORS.generic };
  updateTag(SETTINGS_TAG);
  return { ok: "Informations du motel enregistrées." };
}

export async function saveNotificationSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  const raw = t(form, "admin_whatsapp_numbers").split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  const numbers: string[] = [];
  for (const n of raw.slice(0, 10)) {
    const norm = normalizePhone(n);
    if (!norm) return { error: `Numéro invalide : ${n}` };
    numbers.push(norm);
  }
  const { supabase } = await requireStaff();
  const { error } = await supabase
    .from("notification_settings")
    .update({ admin_whatsapp_numbers: [...new Set(numbers)], notify_admin_on_booking: form.get("notify") === "on" })
    .eq("id", 1);
  if (error) return { error: ADMIN_ERRORS.generic };
  refresh();
  return { ok: "Notifications enregistrées." };
}

export async function addAmenity(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z
    .object({ label: z.string().min(2).max(80), category: z.enum(["room", "service"]) })
    .safeParse({ label: t(form, "label"), category: form.get("category") });
  if (!parsed.success) return { error: "Indiquez un libellé (2 à 80 caractères)." };
  const { supabase } = await requireStaff();
  const { data: last } = await supabase.from("amenities").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("amenities").insert({ ...parsed.data, sort_order: (last?.sort_order ?? -1) + 1 });
  if (error) return { error: ADMIN_ERRORS.generic };
  updateTag(CATALOG_TAG);
  return { ok: "Ajouté." };
}

export async function setAmenityActive(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  await supabase.from("amenities").update({ is_active: form.get("active") === "1" }).eq("id", id.data);
  updateTag(CATALOG_TAG);
}

export async function deleteAmenity(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const { supabase } = await requireStaff();
  await supabase.from("amenities").delete().eq("id", id.data);
  updateTag(CATALOG_TAG);
}

export async function setTypeAmenity(form: FormData) {
  const typeId = z.uuid().safeParse(form.get("room_type_id"));
  const amenityId = z.uuid().safeParse(form.get("amenity_id"));
  if (!typeId.success || !amenityId.success) return;
  const { supabase } = await requireStaff();
  if (form.get("on") === "1") {
    await supabase.from("room_type_amenities").upsert({ room_type_id: typeId.data, amenity_id: amenityId.data });
  } else {
    await supabase.from("room_type_amenities").delete().eq("room_type_id", typeId.data).eq("amenity_id", amenityId.data);
  }
  updateTag(CATALOG_TAG);
}

// ---------------------------------------------------------------------------
// Website content: hero photo, key figures, testimonials (entered by staff).
// ---------------------------------------------------------------------------
const HERO_TYPES = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" } as const;
const HERO_PATH = /^site\/hero-[0-9a-f-]{36}\.(webp|jpg|png|avif)$/;

export async function prepareHeroUpload(contentType: string): Promise<{ path: string; token: string } | { error: string }> {
  const ext = HERO_TYPES[contentType as keyof typeof HERO_TYPES];
  if (!ext) return { error: "Format non pris en charge (JPEG, PNG, WebP ou AVIF)." };
  const { supabase } = await requireStaff();
  const { data, error } = await supabase.storage.from("room-photos").createSignedUploadUrl(`site/hero-${crypto.randomUUID()}.${ext}`);
  if (error || !data) return { error: "Impossible de préparer l'envoi de la photo." };
  return { path: data.path, token: data.token };
}

/** Sets (or removes, with null) the home page photo; the previous file is deleted. */
export async function setHeroImage(path: string | null): Promise<ActionState> {
  if (path !== null && !HERO_PATH.test(path)) return { error: ADMIN_ERRORS.generic };
  const { supabase } = await requireStaff();
  const { data: before } = await supabase.from("motel_settings").select("hero_image").eq("id", 1).maybeSingle();
  const { error } = await supabase.from("motel_settings").update({ hero_image: path }).eq("id", 1);
  if (error) return { error: ADMIN_ERRORS.generic };
  const old = before?.hero_image as string | null | undefined;
  if (old && old !== path && HERO_PATH.test(old)) await supabase.storage.from("room-photos").remove([old]);
  updateTag(SETTINGS_TAG);
  refresh();
  return { ok: path ? "Photo d'accueil mise à jour." : "Photo d'accueil retirée." };
}

export async function saveSiteContent(_prev: ActionState, form: FormData): Promise<ActionState> {
  const all = (k: string) => form.getAll(k).map((v) => String(v).trim());
  const hv = all("highlight_value");
  const hl = all("highlight_label");
  const highlights = hv
    .map((value, i) => ({ value: value.slice(0, 12), label: (hl[i] ?? "").slice(0, 60) }))
    .filter((h) => h.value || h.label);
  if (highlights.some((h) => !h.value || !h.label)) return { error: "Chaque chiffre clé doit avoir une valeur et un libellé." };
  if (highlights.length > 4) return { error: "4 chiffres clés maximum." };

  const tn = all("testimonial_name");
  const tt = all("testimonial_text");
  const to = all("testimonial_origin");
  const tr = all("testimonial_rating");
  const testimonials = tn
    .map((name, i) => {
      const rating = Number(tr[i]);
      return {
        name: name.slice(0, 80),
        text: (tt[i] ?? "").slice(0, 600),
        ...(to[i] ? { origin: to[i].slice(0, 80) } : {}),
        ...(Number.isInteger(rating) && rating >= 1 && rating <= 5 ? { rating } : {}),
      };
    })
    .filter((x) => x.name || x.text);
  if (testimonials.some((x) => !x.name || !x.text)) return { error: "Chaque témoignage doit avoir un nom et un texte." };
  if (testimonials.length > 12) return { error: "12 témoignages maximum." };

  const { supabase } = await requireStaff();
  const { error } = await supabase.from("motel_settings").update({ highlights, testimonials }).eq("id", 1);
  if (error) return { error: ADMIN_ERRORS.generic };
  updateTag(SETTINGS_TAG);
  return { ok: "Contenu du site enregistré." };
}
