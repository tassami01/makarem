"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { createDeskReservation, type ActionState } from "@/app/admin/actions";
import { addDays } from "@/lib/booking/format";

type Room = { id: string; label: string; typeName: string; capacity: number; basePrice: number | null };

const STATUS_OPTIONS = [
  { value: "confirmed", label: "Confirmée", hint: "Le client arrivera plus tard" },
  { value: "checked_in", label: "Arrivé maintenant", hint: "Le client est au comptoir" },
  { value: "pending", label: "En attente", hint: "À confirmer plus tard" },
];

export function DeskBookingForm({ rooms, today, initialRoom, initialCheckIn }: { rooms: Room[]; today: string; initialRoom?: string; initialCheckIn?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createDeskReservation, null);
  const [checkIn, setCheckIn] = useState(initialCheckIn && initialCheckIn >= today ? initialCheckIn : today);
  const [checkOut, setCheckOut] = useState(addDays(initialCheckIn && initialCheckIn >= today ? initialCheckIn : today, 1));
  const [status, setStatus] = useState("confirmed");
  const [roomId, setRoomId] = useState(initialRoom && rooms.some((r) => r.id === initialRoom) ? initialRoom : "");
  const room = rooms.find((r) => r.id === roomId);

  return (
    <form action={action} className="grid gap-8 xl:grid-cols-[1.4fr_1fr]">
      <div className="space-y-7">
        <fieldset className="border border-gold/15 bg-night/70 p-6">
          <legend className="px-2 text-[0.68rem] uppercase tracking-[0.2em] text-gold">Séjour</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="roomId">Chambre *</label>
              <select id="roomId" name="roomId" required value={roomId} onChange={(e) => setRoomId(e.target.value)} className="field text-sm">
                <option value="" disabled>Choisir une chambre</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>Ch. {r.label} · {r.typeName} · {r.capacity} pers. max</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="checkIn">Arrivée *</label>
              <input
                id="checkIn" name="checkIn" type="date" required value={checkIn}
                min={status === "checked_in" ? undefined : today}
                onChange={(e) => {
                  setCheckIn(e.target.value);
                  if (checkOut <= e.target.value) setCheckOut(addDays(e.target.value, 1));
                }}
                className="field text-sm"
              />
            </div>
            <div>
              <label className="label" htmlFor="checkOut">Départ *</label>
              <input id="checkOut" name="checkOut" type="date" required value={checkOut} min={addDays(checkIn, 1)} onChange={(e) => setCheckOut(e.target.value)} className="field text-sm" />
            </div>
            <div>
              <label className="label" htmlFor="adults">Adultes *</label>
              <input id="adults" name="adults" type="number" min={1} max={20} defaultValue={1} required className="field text-sm" />
            </div>
            <div>
              <label className="label" htmlFor="children">Enfants</label>
              <input id="children" name="children" type="number" min={0} max={20} defaultValue={0} className="field text-sm" />
            </div>
          </div>
        </fieldset>

        <fieldset className="border border-gold/15 bg-night/70 p-6">
          <legend className="px-2 text-[0.68rem] uppercase tracking-[0.2em] text-gold">Client</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="fullName">Nom et prénom *</label>
              <input id="fullName" name="fullName" required minLength={2} maxLength={120} autoComplete="off" className="field text-sm" />
            </div>
            <div>
              <label className="label" htmlFor="phone">Téléphone *</label>
              <input id="phone" name="phone" type="tel" required dir="ltr" placeholder="0555 12 34 56" autoComplete="off" className="field text-sm" />
            </div>
            <div>
              <label className="label" htmlFor="email">E-mail</label>
              <input id="email" name="email" type="email" dir="ltr" autoComplete="off" className="field text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="note">Note</label>
              <textarea id="note" name="note" maxLength={1000} placeholder="Pièce d'identité vue, demande particulière…" className="field min-h-20 text-sm" />
            </div>
          </div>
        </fieldset>
      </div>

      <div className="space-y-6 xl:sticky xl:top-28 xl:self-start">
        <fieldset className="border border-gold/15 bg-night/70 p-6">
          <legend className="px-2 text-[0.68rem] uppercase tracking-[0.2em] text-gold">Statut</legend>
          <div className="space-y-2">
            {STATUS_OPTIONS.map((o) => (
              <label key={o.value} className={`flex cursor-pointer items-start gap-3 border px-4 py-3 transition-colors ${status === o.value ? "border-gold bg-gold/10" : "border-gold/15 hover:border-gold/40"}`}>
                <input type="radio" name="status" value={o.value} checked={status === o.value} onChange={() => setStatus(o.value)} className="mt-1 accent-[var(--color-gold)]" />
                <span><span className="block text-sm text-ivory">{o.label}</span><span className="text-xs text-mist">{o.hint}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="velvet border border-gold/20 p-6">
          <legend className="px-2 text-[0.68rem] uppercase tracking-[0.2em] text-gold">Montant</legend>
          <label className="label" htmlFor="total">Montant total du séjour (DA)</label>
          <input id="total" name="total" inputMode="decimal" placeholder={room?.basePrice ? "Tarif automatique" : "Facultatif"} className="field text-sm tabular-nums" />
          <p className="mt-2 text-xs text-mist">
            Laissez vide pour appliquer le tarif de la chambre (ou « à définir » si elle n’en a pas). Saisissez un montant pour un prix convenu.
          </p>
          {state?.error && <p role="alert" className="mt-5 border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-ivory">{state.error}</p>}
          <button type="submit" disabled={pending} className="btn btn-gold mt-6 w-full">
            {pending && <Loader2 size={15} className="animate-spin" />} Créer la réservation
          </button>
        </fieldset>
      </div>
    </form>
  );
}
