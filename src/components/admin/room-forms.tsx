"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { ImagePlus, Loader2 } from "lucide-react";
import type { ActionState } from "@/app/admin/actions";
import { addRateRule, addRoom, addRoomBlock, attachPhoto, preparePhotoUpload, saveRoomType, updateRoom } from "@/app/admin/room-actions";
import type { AdminRoomType } from "@/lib/admin/data";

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

// ---------------------------------------------------------------------------
// Room type
// ---------------------------------------------------------------------------
export function RoomTypeForm({ type }: { type?: AdminRoomType }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveRoomType, null);
  return (
    <form action={action} className="grid gap-4 p-5 sm:grid-cols-2">
      <input type="hidden" name="id" value={type?.id ?? ""} />
      <div className="sm:col-span-2 grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <label className="label" htmlFor="rt-name">Nom affiché aux clients *</label>
          <input id="rt-name" name="name" required minLength={2} maxLength={80} defaultValue={type?.name} placeholder="ex. Chambre double" className="field" />
        </div>
        <div>
          <label className="label" htmlFor="rt-price">Prix par nuit (DA)</label>
          <input id="rt-price" name="base_price" inputMode="decimal" defaultValue={type?.base_price ?? ""} placeholder="Non défini" className="field tabular-nums" />
        </div>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="rt-short">Phrase d&apos;accroche</label>
        <input id="rt-short" name="short_description" maxLength={240} defaultValue={type?.short_description ?? ""} className="field" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="rt-desc">Description complète</label>
        <textarea id="rt-desc" name="description" maxLength={4000} defaultValue={type?.description ?? ""} className="field min-h-32" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:col-span-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="rt-ad">Adultes max</label>
          <input id="rt-ad" name="capacity_adults" type="number" min={1} max={20} defaultValue={type?.capacity_adults ?? 2} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="rt-ch">Enfants max</label>
          <input id="rt-ch" name="capacity_children" type="number" min={0} max={20} defaultValue={type?.capacity_children ?? 0} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="rt-size">Surface (m²)</label>
          <input id="rt-size" name="size_m2" inputMode="decimal" defaultValue={type?.size_m2 ?? ""} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="rt-sort">Ordre d&apos;affichage</label>
          <input id="rt-sort" name="sort_order" type="number" min={0} max={1000} defaultValue={type?.sort_order ?? 0} className="field" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="rt-beds">Literie</label>
        <input id="rt-beds" name="beds" maxLength={120} defaultValue={type?.beds ?? ""} placeholder="ex. 1 lit double" className="field" />
      </div>
      <div>
        <label className="label" htmlFor="rt-slug">Adresse web</label>
        <input id="rt-slug" name="slug" maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={type?.slug ?? ""} placeholder="Générée depuis le nom" className="field font-mono text-sm" />
      </div>
      <label className="flex items-center gap-3 text-sm text-sand sm:col-span-2">
        <input type="checkbox" name="is_active" defaultChecked={type?.is_active ?? false} className="size-4 accent-gold" />
        En ligne : visible et réservable sur le site (un prix est nécessaire)
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Submit pending={pending}>{type ? "Enregistrer" : "Créer le type de chambre"}</Submit>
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
async function prepareImage(file: File): Promise<Blob> {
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

export function PhotoUploader({ roomTypeId, supabaseUrl, supabaseKey }: { roomTypeId: string; supabaseUrl: string; supabaseKey: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<ActionState>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function upload(files: FileList) {
    const list = Array.from(files).slice(0, 20);
    if (!list.length) return;
    const storage = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } }).storage.from("room-photos");
    setStatus(null);
    let done = 0;
    const errors: string[] = [];
    for (const file of list) {
      setProgress(`Envoi ${done + 1} / ${list.length}…`);
      try {
        const blob = await prepareImage(file);
        if (blob.size > 10 * 1024 * 1024) throw new Error("Photo trop lourde (10 Mo maximum).");
        const ticket = await preparePhotoUpload(roomTypeId, blob.type);
        if ("error" in ticket) throw new Error(ticket.error);
        const { error } = await storage.uploadToSignedUrl(ticket.path, ticket.token, blob, { contentType: blob.type });
        if (error) throw new Error("L'envoi de la photo a échoué.");
        const res = await attachPhoto(roomTypeId, ticket.path, "");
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
      <label className={`flex cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-gold/40 px-6 py-8 text-center transition-colors hover:border-gold hover:bg-wine/10 ${progress ? "pointer-events-none opacity-60" : ""}`}>
        {progress ? <Loader2 size={22} className="animate-spin text-gold" /> : <ImagePlus size={22} className="text-gold" />}
        <span className="text-sm text-ivory">{progress ?? "Ajouter des photos"}</span>
        <span className="text-xs text-mist">JPEG, PNG, WebP · redimensionnées automatiquement · la première photo sert de couverture</span>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          className="sr-only"
          onChange={(e) => e.target.files && upload(e.target.files)}
        />
      </label>
      <Feedback state={status} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rate rules
// ---------------------------------------------------------------------------
const WEEKDAYS = [
  { v: 0, l: "Dim" }, { v: 1, l: "Lun" }, { v: 2, l: "Mar" }, { v: 3, l: "Mer" },
  { v: 4, l: "Jeu" }, { v: 5, l: "Ven" }, { v: 6, l: "Sam" },
];

export function RateRuleForm({ roomTypeId, today }: { roomTypeId: string; today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addRateRule, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="room_type_id" value={roomTypeId} />
      <div className="sm:col-span-2 lg:col-span-1">
        <label className="label" htmlFor="rr-name">Nom</label>
        <input id="rr-name" name="name" required maxLength={80} placeholder="ex. Été, Week-end" className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="rr-start">Du</label>
        <input id="rr-start" name="start_date" type="date" required defaultValue={today} className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="rr-end">Au (inclus)</label>
        <input id="rr-end" name="end_date" type="date" required className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="rr-price">Prix / nuit (DA)</label>
        <input id="rr-price" name="price" inputMode="decimal" required className="field text-sm tabular-nums" />
      </div>
      <fieldset className="sm:col-span-2 lg:col-span-3">
        <legend className="label">Jours concernés (aucun coché = tous les jours)</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((d) => (
            <label key={d.v} className="flex cursor-pointer items-center gap-1.5 border border-gold/20 px-3 py-2 text-xs text-sand has-[:checked]:border-gold has-[:checked]:bg-wine/30 has-[:checked]:text-ivory">
              <input type="checkbox" name="weekdays" value={d.v} className="sr-only" /> {d.l}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="rr-prio">Priorité</label>
        <input id="rr-prio" name="priority" type="number" min={0} max={100} defaultValue={0} className="field text-sm" />
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
        <Submit pending={pending} className="btn btn-outline min-h-10 px-5 text-[0.65rem]">Ajouter ce tarif</Submit>
        <Feedback state={state} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Physical rooms
// ---------------------------------------------------------------------------
type TypeOption = { id: string; name: string };

export function AddRoomForm({ types }: { types: TypeOption[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addRoom, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.5fr_auto] lg:items-end">
      <div>
        <label className="label" htmlFor="room-label">Numéro *</label>
        <input id="room-label" name="label" required maxLength={20} placeholder="ex. 12" className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="room-floor">Étage</label>
        <input id="room-floor" name="floor" maxLength={40} placeholder="ex. 1er" className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="room-type">Type *</label>
        <select id="room-type" name="room_type_id" required defaultValue="" className="field text-sm">
          <option value="" disabled>Choisir…</option>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      <Submit pending={pending} className="btn btn-gold min-h-12 px-5">Ajouter</Submit>
      <div className="sm:col-span-2 lg:col-span-4"><Feedback state={state} /></div>
    </form>
  );
}

export function RoomRowForm({ room, types }: { room: { id: string; label: string; floor: string | null; is_active: boolean; room_type_id: string }; types: TypeOption[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateRoom, null);
  return (
    <form action={action} className="grid items-center gap-3 px-5 py-3 sm:grid-cols-[5rem_6rem_1fr_auto_auto]">
      <input type="hidden" name="id" value={room.id} />
      <input name="label" aria-label="Numéro" required maxLength={20} defaultValue={room.label} className="field py-2 text-sm" />
      <input name="floor" aria-label="Étage" maxLength={40} defaultValue={room.floor ?? ""} placeholder="Étage" className="field py-2 text-sm" />
      <select name="room_type_id" aria-label="Type" defaultValue={room.room_type_id} className="field py-2 text-sm">
        {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <label className="flex items-center gap-2 text-xs text-sand">
        <input type="checkbox" name="is_active" defaultChecked={room.is_active} className="size-4 accent-gold" /> En service
      </label>
      <div className="flex items-center gap-3">
        <Submit pending={pending} className="btn btn-outline min-h-9 px-4 text-[0.6rem]">Enregistrer</Submit>
      </div>
      {state && <div className="sm:col-span-5"><Feedback state={state} /></div>}
    </form>
  );
}

export function RoomBlockForm({ rooms, today }: { rooms: { id: string; label: string }[]; today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addRoomBlock, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.5fr_auto] lg:items-end">
      <div>
        <label className="label" htmlFor="blk-room">Chambre</label>
        <select id="blk-room" name="room_id" required defaultValue="" className="field text-sm">
          <option value="" disabled>Choisir…</option>
          {rooms.map((r) => <option key={r.id} value={r.id}>Chambre {r.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="blk-start">Du</label>
        <input id="blk-start" name="start" type="date" required defaultValue={today} className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="blk-end">Jusqu&apos;au (exclu)</label>
        <input id="blk-end" name="end" type="date" required className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="blk-reason">Motif</label>
        <input id="blk-reason" name="reason" maxLength={200} placeholder="Travaux, panne…" className="field text-sm" />
      </div>
      <Submit pending={pending} className="btn btn-outline min-h-12 px-5 text-[0.65rem]">Fermer</Submit>
      <div className="sm:col-span-2 lg:col-span-5"><Feedback state={state} /></div>
    </form>
  );
}
