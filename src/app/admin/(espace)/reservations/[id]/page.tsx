import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowLeft, IdCard, Mail, Phone, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getReservationDetail, getRooms, roomCapacity } from "@/lib/admin/data";
import { NEXT_ACTIONS, PAYMENT_METHOD_LABEL, SOURCE_LABEL, STATUS_LABEL } from "@/lib/admin/labels";
import { getSettings } from "@/lib/data/catalog";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { whatsappLink } from "@/lib/booking/phone";
import { Panel, StatusChip } from "@/components/admin/ui";
import { StatusButton } from "@/components/admin/status-button";
import { AdminNoteForm, ModifyReservationForm, PaymentForm } from "@/components/admin/forms";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { deletePayment } from "../../../actions";
import type { ReservationStatus } from "@/lib/data/types";

export const metadata: Metadata = { title: "Réservation" };

export default function ReservationPage({ params }: PageProps<"/admin/reservations/[id]">) {
  return (
    <>
      <Link href="/admin/reservations" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Réservations
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}

const EVENT_LABEL: Record<string, string> = {
  created: "Réservation créée",
  status_changed: "Statut modifié",
  modified: "Réservation modifiée",
  payment_payment: "Encaissement",
  payment_refund: "Remboursement",
  payment_deleted: "Paiement supprimé",
};

const DATETIME = new Intl.DateTimeFormat("fr-DZ", { timeZone: "Africa/Algiers", dateStyle: "medium", timeStyle: "short" });

async function Detail({ params }: { params: PageProps<"/admin/reservations/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStaff();
  const [detail, settings] = await Promise.all([getReservationDetail(supabase, id), getSettings()]);
  if (!detail) notFound();
  const { reservation: r, payments, paid, balance, events } = detail;
  const editable = ["pending", "confirmed", "checked_in"].includes(r.status);
  let roomChoices: { id: string; label: string; title: string; capacity: number; available: boolean }[] = [];
  if (editable) {
    const [rooms, busy, blocked] = await Promise.all([
      getRooms(supabase),
      supabase.from("reservations").select("room_id").neq("id", r.id).in("status", ["pending", "confirmed", "checked_in"])
        .lt("check_in", r.check_out).gt("check_out", r.check_in),
      supabase.from("room_blocks").select("room_id").lt("start_date", r.check_out).gt("end_date", r.check_in),
    ]);
    const taken = new Set([...(busy.data ?? []), ...(blocked.data ?? [])].map((x) => x.room_id as string));
    roomChoices = rooms
      .filter((x) => (x.is_active && !x.under_maintenance) || x.id === r.room_id)
      .map((x) => ({ id: x.id, label: x.label, title: x.title, capacity: roomCapacity(x), available: !taken.has(x.id) }));
  }
  const money = (n: number | null) => formatMoney(n, settings.currency) ?? "À définir";
  const today = motelToday();
  const wa = whatsappLink(r.guest_phone, `Bonjour ${r.guest_name}, ici le motel ${settings.name}. Votre réservation ${r.reference}`);
  const actions = NEXT_ACTIONS[r.status as ReservationStatus];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="font-mono text-sm text-gold-light">{r.reference}</p>
          <h1 className="display mt-2 text-3xl text-ivory md:text-4xl">{r.guest_name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-sand">
            <StatusChip status={r.status as ReservationStatus} />
            <span>{SOURCE_LABEL[r.source] ?? r.source}</span>
            <span>Créée le {DATETIME.format(new Date(r.created_at))}</span>
          </div>
        </div>
        {actions.length > 0 && (
          <div className="flex flex-wrap items-start gap-2">
            {actions.map((a) => (
              <StatusButton
                key={a.to}
                id={r.id}
                to={a.to}
                label={a.label}
                tone={a.tone}
                confirmText={["cancelled", "rejected", "no_show"].includes(a.to) ? `Confirmer : ${STATUS_LABEL[a.to]} ?` : undefined}
              />
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Panel title="Séjour">
            <dl className="grid gap-px bg-gold/10 sm:grid-cols-2">
              {[
                ["Chambre", <><span className="font-display text-xl">{r.room?.label}</span> <span className="text-sand">{r.room?.title ? `${r.room.title} · ` : ""}{r.room_type?.name}</span></>],
                ["Voyageurs", `${r.adults} adulte(s)${r.children ? `, ${r.children} enfant(s)` : ""}`],
                ["Arrivée", formatDate(r.check_in)],
                ["Départ", formatDate(r.check_out)],
                ["Durée", `${r.nights} nuit(s)`],
                ["Montant total", <span key="t" className="font-display text-2xl text-gold-light">{money(r.total_amount)}</span>],
              ].map(([label, value], i) => (
                <div key={i} className="bg-night px-5 py-4">
                  <dt className="text-[0.62rem] uppercase tracking-[0.16em] text-mist">{label}</dt>
                  <dd className="mt-1 text-ivory">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          {editable && (
            <Panel title="Modifier la réservation">
              <p className="px-5 pt-4 text-xs text-mist">Changer de chambre ou de dates : la disponibilité est revérifiée par la base, aucun chevauchement n’est possible. « (indisponible) » est calculé pour les dates actuelles.</p>
              <ModifyReservationForm
                r={{ id: r.id, room_id: r.room_id, check_in: r.check_in, check_out: r.check_out, adults: r.adults, children: r.children, total_amount: r.total_amount }}
                rooms={roomChoices}
              />
            </Panel>
          )}

          <Panel title="Paiements">
            <div className="grid grid-cols-3 gap-px border-b border-gold/10 bg-gold/10 text-center">
              <div className="bg-night px-3 py-4"><p className="text-[0.6rem] uppercase tracking-[0.16em] text-mist">Total</p><p className="mt-1 tabular-nums">{money(r.total_amount)}</p></div>
              <div className="bg-night px-3 py-4"><p className="text-[0.6rem] uppercase tracking-[0.16em] text-mist">Encaissé</p><p className="mt-1 tabular-nums text-success">{money(paid)}</p></div>
              <div className="bg-night px-3 py-4"><p className="text-[0.6rem] uppercase tracking-[0.16em] text-mist">Reste</p><p className={`mt-1 tabular-nums ${balance > 0 ? "text-warning" : "text-success"}`}>{balance > 0 ? money(balance) : balance < 0 ? `Trop-perçu ${money(-balance)}` : "Réglé"}</p></div>
            </div>
            {payments.length > 0 && (
              <ul className="divide-y divide-gold/10">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                    <div>
                      <p className={p.kind === "refund" ? "text-danger" : "text-ivory"}>
                        {p.kind === "refund" ? "Remboursement" : "Encaissement"} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method}
                      </p>
                      <p className="text-xs text-mist">{formatDate(p.paid_on, "fr", "short")}{p.note ? ` · ${p.note}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums">{p.kind === "refund" ? "−" : ""}{money(p.amount)}</span>
                      <form action={deletePayment}>
                        <input type="hidden" name="paymentId" value={p.id} />
                        <button type="submit" aria-label="Supprimer ce paiement" className="text-mist hover:text-danger"><Trash2 size={14} /></button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-gold/10 p-5">
              <p className="mb-4 text-[0.65rem] uppercase tracking-[0.18em] text-gold">Enregistrer un paiement</p>
              <PaymentForm id={r.id} today={today} suggested={balance} />
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Client">
            <div className="space-y-3 px-5 py-5 text-sm">
              <p className="text-lg text-ivory">{r.guest_name}</p>
              <a href={`tel:${r.guest_phone}`} className="flex items-center gap-2 text-sand hover:text-ivory" dir="ltr"><Phone size={14} className="text-gold" /> {r.guest_phone}</a>
              {r.guest_id_number && <p className="flex items-center gap-2 text-sand" dir="ltr"><IdCard size={14} className="text-gold" /> CNI {r.guest_id_number}</p>}
              {r.guest_email && <a href={`mailto:${r.guest_email}`} className="flex items-center gap-2 text-sand hover:text-ivory"><Mail size={14} className="text-gold" /> {r.guest_email}</a>}
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-outline mt-2 min-h-10 px-4 text-[0.62rem]">
                  <WhatsAppIcon size={14} /> Écrire sur WhatsApp
                </a>
              )}
            </div>
          </Panel>

          {r.customer_note && (
            <Panel title="Message du client">
              <p className="whitespace-pre-line px-5 py-4 text-sm text-sand">{r.customer_note}</p>
            </Panel>
          )}

          <Panel title="Note interne">
            <div className="p-5"><AdminNoteForm id={r.id} note={r.admin_note} /></div>
          </Panel>

          <Panel title="Historique">
            <ol className="space-y-4 px-5 py-5">
              {events.map((e) => (
                <li key={e.id} className="border-s border-gold/30 ps-4 text-sm">
                  <p className="text-ivory">
                    {EVENT_LABEL[e.event] ?? e.event}
                    {e.to_status && ` → ${STATUS_LABEL[e.to_status as ReservationStatus] ?? e.to_status}`}
                    {typeof e.details?.amount !== "undefined" && ` · ${money(Number(e.details.amount))}`}
                  </p>
                  <p className="text-xs text-mist">{DATETIME.format(new Date(e.created_at))} · {e.actor_label === "client" ? "Client" : "Personnel"}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
