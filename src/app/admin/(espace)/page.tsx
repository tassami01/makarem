import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { BedDouble, LogIn, LogOut, Phone, Plus } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getBoard, getPaidByReservation, type AdminReservation } from "@/lib/admin/data";
import { getSettings } from "@/lib/data/catalog";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { AutoRefresh } from "@/components/admin/live";
import { Empty, Kpi, PageHeader, Panel, StatusChip } from "@/components/admin/ui";
import { StatusButton } from "@/components/admin/status-button";

export const metadata: Metadata = { title: "Réception" };

export default function ReceptionPage() {
  return (
    <>
      <PageHeader eyebrow="Tableau de bord" title="Réception">
        <AutoRefresh seconds={30} />
        <Link href="/admin/reservations/nouvelle" className="btn btn-gold min-h-10 px-5">
          <Plus size={15} /> Réservation au comptoir
        </Link>
      </PageHeader>
      <Suspense fallback={<BoardSkeleton />}>
        <Board />
      </Suspense>
    </>
  );
}

function BoardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-28 animate-pulse border border-gold/10 bg-night/60" />
      ))}
    </div>
  );
}

type RoomState = "free" | "occupied" | "arriving" | "departing" | "blocked" | "pending";

async function Board() {
  await connection();
  const { supabase } = await requireStaff();
  const today = motelToday();
  const [board, settings] = await Promise.all([getBoard(supabase, today), getSettings()]);
  const money = (n: number | null) => formatMoney(n, settings.currency) ?? "prix à définir";
  const paid = await getPaidByReservation(supabase, [...board.inHouse, ...board.departures].map((r) => r.id));

  // State of each room tonight.
  const byRoom = new Map<string, AdminReservation>();
  for (const r of board.tonight) {
    const prev = byRoom.get(r.room_id);
    if (!prev || r.status === "checked_in") byRoom.set(r.room_id, r);
  }
  const departingRooms = new Set(board.departures.filter((r) => r.status === "checked_in").map((r) => r.room_id));
  const blocked = new Set(board.blocks.map((b) => b.room_id));
  const roomState = (roomId: string): RoomState => {
    if (blocked.has(roomId)) return "blocked";
    const r = byRoom.get(roomId);
    if (r?.status === "checked_in") return "occupied";
    if (r?.status === "confirmed") return "arriving";
    if (r?.status === "pending") return "pending";
    if (departingRooms.has(roomId)) return "departing";
    return "free";
  };
  const freeTonight = board.rooms.filter((r) => ["free", "departing"].includes(roomState(r.id))).length;

  const STATE: Record<RoomState, { label: string; cls: string }> = {
    free: { label: "Libre", cls: "border-gold/15 bg-ink/40 text-sand" },
    occupied: { label: "Occupée", cls: "border-success/60 bg-success/10 text-ivory" },
    arriving: { label: "Arrivée prévue", cls: "border-gold/70 bg-gold/10 text-ivory" },
    pending: { label: "Demande en attente", cls: "border-warning/60 bg-warning/10 text-ivory" },
    departing: { label: "Départ aujourd'hui", cls: "border-ivory/30 bg-ivory/5 text-ivory" },
    blocked: { label: "Bloquée", cls: "border-danger/50 bg-danger/10 text-sand" },
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Arrivées aujourd'hui" value={board.arrivals.length} hint={`${board.arrivals.filter((r) => r.status === "checked_in").length} déjà arrivé(s)`} tone="gold" />
        <Kpi label="Départs aujourd'hui" value={board.departures.length} hint={`${board.departures.filter((r) => r.status === "checked_out").length} déjà parti(s)`} />
        <Kpi label="Clients présents" value={board.inHouse.length} tone="success" />
        <Kpi label="Demandes en attente" value={board.pending.length} tone={board.pending.length ? "warning" : "default"} href="/admin/reservations?statut=pending" />
        <Kpi label="Chambres libres ce soir" value={`${freeTonight}/${board.rooms.length}`} hint={formatDate(today, "fr", "short")} />
      </div>

      <Panel title="Plan des chambres · ce soir" action={<Link href="/admin/calendrier" className="text-[0.68rem] uppercase tracking-[0.16em] text-gold hover:text-gold-light">Calendrier</Link>}>
        {board.rooms.length === 0 ? (
          <Empty>Aucune chambre n’est encore enregistrée.</Empty>
        ) : (
          <ul className="grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {board.rooms.map((room) => {
              const st = roomState(room.id);
              const r = byRoom.get(room.id);
              const inner = (
                <>
                  <span className="flex items-center justify-between">
                    <span className="font-display text-2xl">{room.label}</span>
                    <BedDouble size={16} strokeWidth={1.25} className="opacity-60" />
                  </span>
                  <span className="mt-1 block truncate text-[0.68rem] text-mist">{room.room_type?.name}</span>
                  <span className="mt-3 block text-[0.62rem] uppercase tracking-[0.16em]">{STATE[st].label}</span>
                  {r && <span className="mt-1 block truncate text-xs text-sand">{r.guest_name} · jusqu’au {formatDate(r.check_out, "fr", "short")}</span>}
                </>
              );
              return (
                <li key={room.id}>
                  {r ? (
                    <Link href={`/admin/reservations/${r.id}`} className={`block h-full border p-4 transition-colors hover:border-gold ${STATE[st].cls}`}>{inner}</Link>
                  ) : (
                    <div className={`h-full border p-4 ${STATE[st].cls}`}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title={`Arrivées · ${board.arrivals.length}`}>
          {board.arrivals.length === 0 ? <Empty>Aucune arrivée prévue aujourd’hui.</Empty> : (
            <ul className="divide-y divide-gold/10">
              {board.arrivals.map((r) => (
                <GuestRow key={r.id} r={r} meta={`${r.nights} nuit(s) · ${money(r.total_amount)}`}>
                  {r.status === "confirmed" && <StatusButton id={r.id} to="checked_in" label="Arrivée" tone="gold" size="sm" />}
                  {r.status === "pending" && <StatusButton id={r.id} to="confirmed" label="Confirmer" tone="gold" size="sm" />}
                </GuestRow>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={`Départs · ${board.departures.length}`}>
          {board.departures.length === 0 ? <Empty>Aucun départ prévu aujourd’hui.</Empty> : (
            <ul className="divide-y divide-gold/10">
              {board.departures.map((r) => {
                const due = (r.total_amount ?? 0) - (paid.get(r.id) ?? 0);
                return (
                  <GuestRow key={r.id} r={r} meta={due > 0 ? <span className="text-warning">Reste à payer : {money(due)}</span> : <span className="text-success">Réglé</span>}>
                    {r.status === "checked_in" && <StatusButton id={r.id} to="checked_out" label="Départ" tone="gold" size="sm" />}
                  </GuestRow>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title={`Demandes en attente · ${board.pending.length}`} action={<Link href="/admin/reservations?statut=pending" className="text-[0.68rem] uppercase tracking-[0.16em] text-gold hover:text-gold-light">Tout voir</Link>}>
          {board.pending.length === 0 ? <Empty>Aucune demande à traiter.</Empty> : (
            <ul className="divide-y divide-gold/10">
              {board.pending.map((r) => (
                <GuestRow key={r.id} r={r} meta={`${formatDate(r.check_in, "fr", "short")} → ${formatDate(r.check_out, "fr", "short")} · ${money(r.total_amount)}`}>
                  <StatusButton id={r.id} to="confirmed" label="Confirmer" tone="gold" size="sm" />
                </GuestRow>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title={`Clients présents · ${board.inHouse.length}`}>
        {board.inHouse.length === 0 ? <Empty>Aucun client enregistré comme présent.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-[0.62rem] uppercase tracking-[0.16em] text-mist">
                <tr className="border-b border-gold/10">
                  <th className="px-5 py-3 font-normal">Chambre</th>
                  <th className="px-5 py-3 font-normal">Client</th>
                  <th className="px-5 py-3 font-normal">Départ</th>
                  <th className="px-5 py-3 text-end font-normal">Reste à payer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/10">
                {board.inHouse.map((r) => {
                  const due = (r.total_amount ?? 0) - (paid.get(r.id) ?? 0);
                  return (
                    <tr key={r.id} className="hover:bg-ivory/5">
                      <td className="px-5 py-3 font-display text-lg">{r.room?.label}</td>
                      <td className="px-5 py-3"><Link href={`/admin/reservations/${r.id}`} className="text-ivory hover:text-gold-light">{r.guest_name}</Link></td>
                      <td className="px-5 py-3 text-sand">{formatDate(r.check_out, "fr", "short")}</td>
                      <td className={`px-5 py-3 text-end tabular-nums ${due > 0 ? "text-warning" : "text-success"}`}>{due > 0 ? money(due) : "Réglé"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function GuestRow({ r, meta, children }: { r: AdminReservation; meta: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-4">
      <div className="min-w-0">
        <Link href={`/admin/reservations/${r.id}`} className="flex items-center gap-2 text-ivory hover:text-gold-light">
          <span className="truncate">{r.guest_name}</span>
          <StatusChip status={r.status} />
        </Link>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sand">
          <span className="inline-flex items-center gap-1">{r.status === "checked_in" ? <LogOut size={12} /> : <LogIn size={12} />} Ch. {r.room?.label ?? "—"}</span>
          <a href={`tel:${r.guest_phone}`} className="inline-flex items-center gap-1 hover:text-ivory" dir="ltr"><Phone size={12} /> {r.guest_phone}</a>
          <span>{meta}</span>
        </p>
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}
