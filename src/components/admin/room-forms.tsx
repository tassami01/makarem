"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { ImagePlus, Loader2, RefreshCw } from "lucide-react";
import type { ActionState } from "@/app/admin/actions";
import {
  addRateRule, addRoomBlock, attachPhoto, deleteRoom, preparePhotoUpload, replacePhoto, saveCategory, saveRoom,
} from "@/app/admin/room-actions";
import type { Category, ManagedRoom } from "@/lib/admin/data";

function Feedback({ state }: { state: ActionState }) {
  if (!state) return null;
  return state.error ? (
    <p role="alert" className="text-xs text-danger">{state.error}</p>
  ) : state.ok ? (
    <p role="status" className="text-xs text-success">{state.ok}</p>
  ) : null;
}

function useResetOnSuccess(state: ActionState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

function Submit({ pending, children, className = "btn btn-gold min-h-11 px-5" }: { pending: boolean; children: React.ReactNode; className?: string }) {
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending && <Loader2 size={14} className="animate-spin" />} {children}
    </button>
  );
}

function Field({ id, label, hint, children, className = "" }: { id: string; label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="mt-1 text-[0.7rem] text-mist">{hint}</p>}
    </div>
  );
}

type CategoryOption = Pick<Category, "id" | "name" | "capacity_adults" | "capacity_children" | "base_price">;

// ---------------------------------------------------------------------------
// Room
// ---------------------------------------------------------------------------
export function RoomForm({ room, categories, defaultCategory }: { room?: ManagedRoom; categories: CategoryOption[]; defaultCategory?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveRoom, null);
  const [catId, setCatId] = useState(room?.room_type_id ?? defaultCategory ?? "");
  const cat = categories.find((c) => c.id === catId);
  return (
    <form action={action} className="grid gap-4 p-5 sm:grid-cols-2">
      <input type="hidden" name="id" value={room?.id ?? ""} />
      <Field id="rm-label" label="Numéro de chambre *">
        <input id="rm-label" name="label" required maxLength={20} defaultValue={room?.label} placeholder="ex. 12" className="field" />
      </Field>
      <Field id="rm-cat" label="Catégorie *">
        <select id="rm-cat" name="room_type_id" required value={catId} onChange={(e) => setCatId(e.target.value)} className="field">
          <option value="" disabled>Choisir…</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field id="rm-title" label="Titre affiché aux clients *" className="sm:col-span-2">
        <input id="rm-title" name="title" required minLength={2} maxLength={80} defaultValue={room?.title} placeholder="ex. Chambre Double Jardin" className="field" />
      </Field>
      <Field id="rm-cap" label="Capacité (personnes)" hint={cat ? `Vide = ${cat.capacity_adults + cat.capacity_children} (catégorie)` : undefined}>
        <input id="rm-cap" name="capacity" type="number" min={1} max={20} defaultValue={room?.capacity ?? ""} className="field" />
      </Field>
      <Field id="rm-price" label="Prix par nuit (DA)" hint={cat ? (cat.base_price !== null ? `Vide = ${cat.base_price.toLocaleString("fr-FR")} DA (catégorie)` : "Vide = non réservable tant qu'aucun prix n'est défini") : undefined}>
        <input id="rm-price" name="base_price" inputMode="decimal" defaultValue={room?.base_price ?? ""} className="field tabular-nums" />
      </Field>
      <Field id="rm-short" label="Phrase d'accroche" className="sm:col-span-2">
        <input id="rm-short" name="short_description" maxLength={240} defaultValue={room?.short_description ?? ""} className="field" />
      </Field>
      <Field id="rm-desc" label="Description complète" className="sm:col-span-2">
        <textarea id="rm-desc" name="description" maxLength={4000} defaultValue={room?.description ?? ""} className="field min-h-32" />
      </Field>
      <div className="grid grid-cols-2 gap-4 sm:col-span-2 lg:grid-cols-4">
        <Field id="rm-beds" label="Literie"><input id="rm-beds" name="beds" maxLength={120} defaultValue={room?.beds ?? ""} placeholder="ex. 1 lit double" className="field" /></Field>
        <Field id="rm-size" label="Surface (m²)"><input id="rm-size" name="size_m2" inputMode="decimal" defaultValue={room?.size_m2 ?? ""} className="field" /></Field>
        <Field id="rm-floor" label="Étage"><input id="rm-floor" name="floor" maxLength={40} defaultValue={room?.floor ?? ""} className="field" /></Field>
        <Field id="rm-sort" label="Ordre d'affichage"><input id="rm-sort" name="sort_order" type="number" min={0} max={1000} defaultValue={room?.sort_order ?? 0} className="field" /></Field>
      </div>
      <Field id="rm-slug" label="Adresse web" hint="Générée automatiquement si vide.">
        <input id="rm-slug" name="slug" maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={room?.slug ?? ""} className="field font-mono text-sm" />
      </Field>
      <Field id="rm-notes" label="Note interne (non affichée)">
        <input id="rm-notes" name="notes" maxLength={500} defaultValue={room?.notes ?? ""} className="field" />
      </Field>
      <div className="flex flex-wrap gap-6 sm:col-span-2">
        <label className="flex items-center gap-3 text-sm text-sand">
          <input type="checkbox" name="is_active" defaultChecked={room?.is_active ?? true} className="size-4 accent-gold" /> Active (visible et réservable)
        </label>
        <label className="flex items-center gap-3 text-sm text-sand">
          <input type="checkbox" name="under_maintenance" defaultChecked={room?.under_maintenance ?? false} className="size-4 accent-gold" /> En maintenance
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Submit pending={pending}>{room ? "Enregistrer" : "Créer la chambre"}</Submit>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function DeleteRoomForm({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(deleteRoom, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-sand">
        La suppression est définitive (photos comprises). Une chambre qui a déjà des réservations ne peut pas être supprimée : désactivez-la.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input name="confirm" aria-label={`Tapez SUPPRIMER pour supprimer la chambre ${label}`} placeholder="Tapez SUPPRIMER" autoComplete="off" className="field max-w-48 text-sm" />
        <Submit pending={pending} className="btn min-h-11 border border-danger/60 px-5 text-danger hover:bg-danger/10">Supprimer la chambre</Submit>
      </div>
      <Feedback state={state} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Category
// ---------------------------------------------------------------------------
export function CategoryForm({ category }: { category?: Category }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCategory, null);
  return (
    <form action={action} className="grid gap-4 p-5 sm:grid-cols-2">
      <input type="hidden" name="id" value={category?.id ?? ""} />
      <Field id="ct-name" label="Nom *"><input id="ct-name" name="name" required minLength={2} maxLength={80} defaultValue={category?.name} className="field" /></Field>
      <Field id="ct-cap" label="Capacité par défaut (personnes)"><input id="ct-cap" name="capacity" type="number" min={1} max={20} defaultValue={category ? category.capacity_adults + category.capacity_children : 2} className="field" /></Field>
      <Field id="ct-price" label="Prix par défaut (DA / nuit)" hint="Utilisé pour les chambres sans prix propre."><input id="ct-price" name="base_price" inputMode="decimal" defaultValue={category?.base_price ?? ""} className="field tabular-nums" /></Field>
      <Field id="ct-sort" label="Ordre d'affichage"><input id="ct-sort" name="sort_order" type="number" min={0} max={1000} defaultValue={category?.sort_order ?? 0} className="field" /></Field>
      <Field id="ct-short" label="Accroche" className="sm:col-span-2"><input id="ct-short" name="short_description" maxLength={240} defaultValue={category?.short_description ?? ""} className="field" /></Field>
      <Field id="ct-desc" label="Description" className="sm:col-span-2"><textarea id="ct-desc" name="description" maxLength={4000} defaultValue={category?.description ?? ""} className="field min-h-24" /></Field>
      <Field id="ct-slug" label="Adresse web"><input id="ct-slug" name="slug" maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={category?.slug ?? ""} className="field font-mono text-sm" /></Field>
      <label className="flex items-center gap-3 self-end pb-3 text-sm text-sand">
        <input type="checkbox" name="is_active" defaultChecked={category?.is_active ?? true} className="size-4 accent-gold" /> Visible sur le site
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Submit pending={pending}>{category ? "Enregistrer" : "Créer la catégorie"}</Submit>
        <Feedback state={state} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------
const MAX_EDGE = 2400;

/** Resize big camera photos in the browser before upload (keeps the site fast). */
export async function prepareImage(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1_500_000) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  return blob && blob.type === "image/webp" ? blob : file;
}

type Storage = { url: string; key: string };

async function uploadOne(roomId: string, file: File, storage: Storage) {
  const blob = await prepareImage(file);
  if (blob.size > 10 * 1024 * 1024) throw new Error("Photo trop lourde (10 Mo maximum).");
  const ticket = await preparePhotoUpload(roomId, blob.type);
  if ("error" in ticket) throw new Error(ticket.error);
  const bucket = createClient(storage.url, storage.key, { auth: { persistSession: false } }).storage.from("room-photos");
  const { error } = await bucket.uploadToSignedUrl(ticket.path, ticket.token, blob, { contentType: blob.type });
  if (error) throw new Error("L'envoi de la photo a échoué.");
  return ticket.path;
}

export function PhotoUploader({ roomId, storage }: { roomId: string; storage: Storage }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<ActionState>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [, startTransition] = useTransition();

  async function upload(files: File[]) {
    const list = files.filter((f) => f.type.startsWith("image/")).slice(0, 20);
    if (!list.length) return;
    setStatus(null);
    let done = 0;
    const errors: string[] = [];
    for (const file of list) {
      setProgress(`Envoi ${done + errors.length + 1} / ${list.length}…`);
      try {
        const path = await uploadOne(roomId, file, storage);
        const res = await attachPhoto(roomId, path);
        if (res?.error) throw new Error(res.error);
        done++;
      } catch (e) {
        errors.push(`${file.name} : ${e instanceof Error ? e.message : "erreur"}`);
      }
    }
    setProgress(null);
    if (input.current) input.current.value = "";
    setStatus(errors.length ? { error: errors.join(" · ") } : { ok: done > 1 ? `${done} photos ajoutées.` : "Photo ajoutée." });
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); upload(Array.from(e.dataTransfer.files)); }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-6 py-8 text-center transition-colors ${dragging ? "border-gold bg-wine/20" : "border-gold/40 hover:border-gold hover:bg-wine/10"} ${progress ? "pointer-events-none opacity-60" : ""}`}
      >
        {progress ? <Loader2 size={22} className="animate-spin text-gold" /> : <ImagePlus size={22} className="text-gold" />}
        <span className="text-sm text-ivory">{progress ?? "Ajouter des photos (cliquer ou glisser-déposer)"}</span>
        <span className="text-xs text-mist">Plusieurs à la fois · JPEG, PNG, WebP · redimensionnées automatiquement</span>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only"
          onChange={(e) => e.target.files && upload(Array.from(e.target.files))} />
      </label>
      <Feedback state={status} />
    </div>
  );
}

export function ReplacePhotoButton({ roomId, photoId, storage }: { roomId: string; photoId: string; storage: Storage }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const path = await uploadOne(roomId, file, storage);
      const res = await replacePhoto(photoId, path);
      if (res?.error) throw new Error(res.error);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }
  return (
    <label className="cursor-pointer p-1 text-mist hover:text-ivory" title={error ?? "Remplacer la photo"}>
      {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} className={error ? "text-danger" : ""} />}
      <span className="sr-only">Remplacer la photo</span>
      <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
    </label>
  );
}

// ---------------------------------------------------------------------------
// Rate rules
// ---------------------------------------------------------------------------
const WEEKDAYS = [
  { v: 0, l: "Dim" }, { v: 1, l: "Lun" }, { v: 2, l: "Mar" }, { v: 3, l: "Mer" },
  { v: 4, l: "Jeu" }, { v: 5, l: "Ven" }, { v: 6, l: "Sam" },
];

export function RateRuleForm({ target, targetId, today }: { target: "room" | "category"; targetId: string; today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addRateRule, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="target" value={target} />
      <input type="hidden" name="target_id" value={targetId} />
      <Field id="rr-name" label="Nom"><input id="rr-name" name="name" required maxLength={80} placeholder="ex. Été, Week-end" className="field text-sm" /></Field>
      <Field id="rr-start" label="Du"><input id="rr-start" name="start_date" type="date" required defaultValue={today} className="field text-sm" /></Field>
      <Field id="rr-end" label="Au (inclus)"><input id="rr-end" name="end_date" type="date" required className="field text-sm" /></Field>
      <Field id="rr-price" label="Prix / nuit (DA)"><input id="rr-price" name="price" inputMode="decimal" required className="field text-sm tabular-nums" /></Field>
      <fieldset className="sm:col-span-2 lg:col-span-3">
        <legend className="label">Jours concernés (aucun coché = tous les jours)</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((d) => (
            <label key={d.v} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-gold/20 px-3 py-2 text-xs text-sand has-[:checked]:border-gold has-[:checked]:bg-wine/30 has-[:checked]:text-ivory">
              <input type="checkbox" name="weekdays" value={d.v} className="sr-only" /> {d.l}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="rr-prio" label="Priorité"><input id="rr-prio" name="priority" type="number" min={0} max={100} defaultValue={0} className="field text-sm" /></Field>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
        <Submit pending={pending} className="btn btn-outline min-h-10 px-5 text-[0.65rem]">Ajouter ce tarif</Submit>
        <Feedback state={state} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Closures
// ---------------------------------------------------------------------------
export function RoomBlockForm({ rooms, today, fixedRoom }: { rooms?: { id: string; label: string }[]; today: string; fixedRoom?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addRoomBlock, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.5fr_auto] lg:items-end">
      {fixedRoom ? (
        <input type="hidden" name="room_id" value={fixedRoom} />
      ) : (
        <Field id="blk-room" label="Chambre">
          <select id="blk-room" name="room_id" required defaultValue="" className="field text-sm">
            <option value="" disabled>Choisir…</option>
            {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>Chambre {r.label}</option>)}
          </select>
        </Field>
      )}
      <Field id="blk-start" label="Du"><input id="blk-start" name="start" type="date" required defaultValue={today} className="field text-sm" /></Field>
      <Field id="blk-end" label="Jusqu'au (exclu)"><input id="blk-end" name="end" type="date" required className="field text-sm" /></Field>
      <Field id="blk-reason" label="Motif"><input id="blk-reason" name="reason" maxLength={200} placeholder="Travaux, panne…" className="field text-sm" /></Field>
      <Submit pending={pending} className="btn btn-outline min-h-12 px-5 text-[0.65rem]">Fermer</Submit>
      <div className="sm:col-span-2 lg:col-span-5"><Feedback state={state} /></div>
    </form>
  );
}
