"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { ImagePlus, Loader2, Plus, X } from "lucide-react";
import type { ActionState } from "@/app/admin/actions";
import { addAmenity, prepareHeroUpload, saveMotelSettings, saveNotificationSettings, saveSiteContent, setHeroImage } from "@/app/admin/settings-actions";
import { prepareImage } from "./room-forms";
import type { Highlight, MotelSettings, Testimonial } from "@/lib/data/types";

function Feedback({ state }: { state: ActionState }) {
  if (!state) return null;
  return state.error ? <p role="alert" className="text-xs text-danger">{state.error}</p> : state.ok ? <p role="status" className="text-xs text-success">{state.ok}</p> : null;
}

function F({ id, label, children, className = "" }: { id: string; label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

let key = 0;
const newKey = () => `p${++key}`;

export function MotelSettingsForm({ settings }: { settings: MotelSettings }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveMotelSettings, null);
  const [policies, setPolicies] = useState(() => settings.policies.map((p) => ({ ...p, k: newKey() })));
  const s = settings;
  return (
    <form action={action} className="space-y-8 p-5">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 text-[0.65rem] uppercase tracking-[0.18em] text-gold">Identité</legend>
        <F id="s-name" label="Nom du motel *"><input id="s-name" name="name" required maxLength={80} defaultValue={s.name} className="field" /></F>
        <F id="s-tag" label="Slogan"><input id="s-tag" name="tagline" maxLength={160} defaultValue={s.tagline ?? ""} className="field" /></F>
        <F id="s-desc" label="Présentation (page d'accueil)" className="sm:col-span-2"><textarea id="s-desc" name="description" maxLength={4000} defaultValue={s.description ?? ""} className="field min-h-28" /></F>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 text-[0.65rem] uppercase tracking-[0.18em] text-gold">Contact & accès</legend>
        <F id="s-addr" label="Adresse"><input id="s-addr" name="address" maxLength={240} defaultValue={s.address ?? ""} className="field" /></F>
        <F id="s-city" label="Ville"><input id="s-city" name="city" maxLength={80} defaultValue={s.city ?? ""} className="field" /></F>
        <F id="s-phone" label="Téléphone"><input id="s-phone" name="phone" type="tel" maxLength={30} defaultValue={s.phone ?? ""} className="field" /></F>
        <F id="s-wa" label="WhatsApp (bouton « Contactez-nous »)"><input id="s-wa" name="whatsapp_number" type="tel" maxLength={30} defaultValue={s.whatsapp_number ?? ""} className="field" /></F>
        <F id="s-mail" label="E-mail"><input id="s-mail" name="email" type="email" maxLength={160} defaultValue={s.email ?? ""} className="field" /></F>
        <F id="s-maps" label="Lien Google Maps"><input id="s-maps" name="maps_url" type="url" maxLength={500} defaultValue={s.maps_url ?? ""} placeholder="https://maps.app.goo.gl/…" className="field" /></F>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <legend className="mb-4 text-[0.65rem] uppercase tracking-[0.18em] text-gold">Séjours</legend>
        <F id="s-in" label="Arrivée à partir de"><input id="s-in" name="check_in_time" type="time" defaultValue={s.check_in_time?.slice(0, 5) ?? ""} className="field" /></F>
        <F id="s-out" label="Départ avant"><input id="s-out" name="check_out_time" type="time" defaultValue={s.check_out_time?.slice(0, 5) ?? ""} className="field" /></F>
        <F id="s-min" label="Nuits minimum"><input id="s-min" name="min_nights" type="number" min={1} max={60} defaultValue={s.min_nights} className="field" /></F>
        <F id="s-max" label="Nuits maximum"><input id="s-max" name="max_nights" type="number" min={1} max={365} defaultValue={s.max_nights} className="field" /></F>
        <F id="s-hor" label="Réservable jusqu'à (jours)"><input id="s-hor" name="booking_horizon_days" type="number" min={1} max={1095} defaultValue={s.booking_horizon_days} className="field" /></F>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-[0.65rem] uppercase tracking-[0.18em] text-gold">Conditions affichées aux clients</legend>
        <p className="mb-4 text-xs text-mist">Annulation, pièces d&apos;identité, animaux… Rien n&apos;est affiché tant que vous n&apos;avez rien saisi.</p>
        <div className="space-y-3">
          {policies.map((p, i) => (
            <div key={p.k} className="grid gap-2 border border-gold/10 p-3 sm:grid-cols-[1fr_2fr_auto]">
              <input name="policy_title" defaultValue={p.title} maxLength={120} placeholder="Titre" aria-label={`Titre de la condition ${i + 1}`} className="field text-sm" />
              <textarea name="policy_body" defaultValue={p.body} maxLength={2000} placeholder="Texte" aria-label={`Texte de la condition ${i + 1}`} className="field min-h-12 text-sm" />
              <button type="button" onClick={() => setPolicies((l) => l.filter((x) => x.k !== p.k))} aria-label="Retirer" className="self-start p-2 text-mist hover:text-danger"><X size={15} /></button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setPolicies((l) => [...l, { title: "", body: "", k: newKey() }])} className="mt-3 inline-flex items-center gap-2 text-[0.65rem] uppercase tracking-[0.16em] text-gold hover:text-gold-light">
          <Plus size={14} /> Ajouter une condition
        </button>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4 border-t border-gold/10 pt-5">
        <button type="submit" disabled={pending} className="btn btn-gold min-h-11 px-6">{pending && <Loader2 size={14} className="animate-spin" />} Enregistrer</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function NotificationSettingsForm({ numbers, notify }: { numbers: string[]; notify: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveNotificationSettings, null);
  return (
    <form action={action} className="space-y-4 p-5">
      <F id="n-nums" label="Numéros WhatsApp du personnel (un par ligne)">
        <textarea id="n-nums" name="admin_whatsapp_numbers" defaultValue={numbers.join("\n")} className="field min-h-20 font-mono text-sm" placeholder="0555 12 34 56" />
      </F>
      <label className="flex items-center gap-3 text-sm text-sand">
        <input type="checkbox" name="notify" defaultChecked={notify} className="size-4 accent-gold" /> Prévenir ces numéros à chaque nouvelle réservation
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn btn-outline min-h-10 px-5 text-[0.65rem]">{pending && <Loader2 size={14} className="animate-spin" />} Enregistrer</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function AmenityForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(addAmenity, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
      <F id="am-label" label="Libellé"><input id="am-label" name="label" required minLength={2} maxLength={80} placeholder="ex. Climatisation, Parking" className="field text-sm" /></F>
      <F id="am-cat" label="Type">
        <select id="am-cat" name="category" defaultValue="room" className="field text-sm">
          <option value="room">Équipement de chambre</option>
          <option value="service">Service du motel</option>
        </select>
      </F>
      <button type="submit" disabled={pending} className="btn btn-gold min-h-12 px-5">{pending && <Loader2 size={14} className="animate-spin" />} Ajouter</button>
      <div className="sm:col-span-3"><Feedback state={state} /></div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Website content
// ---------------------------------------------------------------------------
type Storage = { url: string; key: string };

export function HeroImageForm({ current, storage }: { current: string | null; storage: Storage }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ActionState>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const blob = await prepareImage(file);
      if (blob.size > 10 * 1024 * 1024) throw new Error("Photo trop lourde (10 Mo maximum).");
      const ticket = await prepareHeroUpload(blob.type);
      if ("error" in ticket) throw new Error(ticket.error);
      const bucket = createClient(storage.url, storage.key, { auth: { persistSession: false } }).storage.from("room-photos");
      const { error } = await bucket.uploadToSignedUrl(ticket.path, ticket.token, blob, { contentType: blob.type });
      if (error) throw new Error("L'envoi de la photo a échoué.");
      setStatus(await setHeroImage(ticket.path));
      router.refresh();
    } catch (e) {
      setStatus({ error: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 p-5">
      <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-gold/15 bg-ink">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt="Photo d'accueil actuelle" className="h-full w-full object-cover" />
        ) : (
          <p className="flex h-full items-center justify-center px-6 text-center text-xs text-mist">
            Aucune photo choisie : le site utilise la première photo de chambre, sinon un fond aux couleurs MAKAREM.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <label className={`btn btn-gold min-h-10 cursor-pointer px-5 ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {current ? "Remplacer" : "Choisir une photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {current && (
          <button type="button" disabled={busy} onClick={async () => { setStatus(await setHeroImage(null)); router.refresh(); }} className="btn btn-outline min-h-10 px-5">
            Retirer
          </button>
        )}
      </div>
      <p className="text-xs text-mist">Utilisez la plus belle photo réelle du motel (façade, vue, chambre). Format paysage conseillé.</p>
      <Feedback state={status} />
    </div>
  );
}

export function SiteContentForm({ highlights, testimonials }: { highlights: Highlight[]; testimonials: Testimonial[] }) {
  const [state, action, pending] = useActionState(saveSiteContent, null);
  const [hs, setHs] = useState(() => highlights.map((h) => ({ ...h, k: newKey() })));
  const [ts, setTs] = useState(() => testimonials.map((t) => ({ ...t, k: newKey() })));

  return (
    <form action={action} className="space-y-8 p-5">
      <fieldset>
        <legend className="label">Chiffres clés (bandeau de l&apos;accueil)</legend>
        <p className="mb-3 text-xs text-mist">Laissez vide pour afficher les chiffres calculés automatiquement (nombre de chambres, catégories…). N&apos;indiquez que des informations exactes.</p>
        <div className="space-y-2">
          {hs.map((h) => (
            <div key={h.k} className="grid grid-cols-[6rem_1fr_auto] gap-2">
              <input name="highlight_value" defaultValue={h.value} placeholder="12" maxLength={12} className="field" aria-label="Valeur" />
              <input name="highlight_label" defaultValue={h.label} placeholder="Chambres" maxLength={60} className="field" aria-label="Libellé" />
              <button type="button" onClick={() => setHs((l) => l.filter((x) => x.k !== h.k))} aria-label="Retirer" className="p-2 text-mist hover:text-danger"><X size={15} /></button>
            </div>
          ))}
        </div>
        {hs.length < 4 && (
          <button type="button" onClick={() => setHs((l) => [...l, { value: "", label: "", k: newKey() }])} className="mt-3 inline-flex items-center gap-2 text-[0.65rem] uppercase tracking-[0.16em] text-gold hover:text-gold-light">
            <Plus size={13} /> Ajouter un chiffre
          </button>
        )}
      </fieldset>

      <fieldset>
        <legend className="label">Témoignages de clients</legend>
        <p className="mb-3 text-xs text-mist">Uniquement des avis réels, avec l&apos;accord du client. La section est masquée tant qu&apos;elle est vide.</p>
        <div className="space-y-4">
          {ts.map((t) => (
            <div key={t.k} className="space-y-2 rounded-2xl border border-gold/15 p-3">
              <div className="grid grid-cols-[1fr_1fr_5rem_auto] gap-2">
                <input name="testimonial_name" defaultValue={t.name} placeholder="Nom" maxLength={80} className="field" aria-label="Nom" />
                <input name="testimonial_origin" defaultValue={t.origin ?? ""} placeholder="Ville (facultatif)" maxLength={80} className="field" aria-label="Ville" />
                <select name="testimonial_rating" defaultValue={t.rating ? String(t.rating) : ""} className="field" aria-label="Note">
                  <option value="">—</option>
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
                </select>
                <button type="button" onClick={() => setTs((l) => l.filter((x) => x.k !== t.k))} aria-label="Retirer" className="p-2 text-mist hover:text-danger"><X size={15} /></button>
              </div>
              <textarea name="testimonial_text" defaultValue={t.text} placeholder="Texte de l'avis" maxLength={600} className="field min-h-20" aria-label="Texte" />
            </div>
          ))}
        </div>
        {ts.length < 12 && (
          <button type="button" onClick={() => setTs((l) => [...l, { name: "", text: "", k: newKey() }])} className="mt-3 inline-flex items-center gap-2 text-[0.65rem] uppercase tracking-[0.16em] text-gold hover:text-gold-light">
            <Plus size={13} /> Ajouter un témoignage
          </button>
        )}
      </fieldset>

      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className="btn btn-gold min-h-11">
          {pending && <Loader2 size={14} className="animate-spin" />} Enregistrer
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
