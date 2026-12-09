import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Plus, Search } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getPaidByReservation, listReservations } from "@/lib/admin/data";
import { SOURCE_LABEL, STATUS_LABEL } from "@/lib/admin/labels";
import { getSettings } from "@/lib/data/catalog";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { Empty, PageHeader, Panel, StatusChip } from "@/components/admin/ui";
import type { ReservationStatus } from "@/lib/data/types";

export const metadata: Metadata = { title: "Réservations" };

type SP = PageProps<"/admin/reservations">["searchParams"];
const PAGE_SIZE = 25;
const FILTERS: { value: string; label: string }[] = [
  { value: "active", label: "À venir & en cours" },
  { value: "pending", label: STATUS_LABEL.pending },
  { value: "confirmed", label: STATUS_LABEL.confirmed },
  { value: "checked_in", label: STATUS_LABEL.checked_in },
  { value: "checked_out", label: STATUS_LABEL.checked_out },
  { value: "cancelled", label: STATUS_LABEL.cancelled },
  { value: "", label: "Toutes" },
];

export default function ReservationsPage({ searchParams }: PageProps<"/admin/reservations">) {
  return (
    <>
      <PageHeader eyebrow="Gestion" title="Réservations">
        <Link href="/admin/reservations/nouvelle" className="btn btn-gold min-h-10 px-5"><Plus size={15} /> Nouvelle réservation</Link>
      </PageHeader>
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function List({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const status = typeof sp.statut === "string" ? sp.statut : "active";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const { supabase } = await requireStaff();
  const today = motelToday();
  const [{ rows, count }, settings] = await Promise.all([
    listReservations(supabase, {
      status: status || undefined,
      q: q || undefined,
      from: status === "active" ? today : undefined,
      page,
      pageSize: PAGE_SIZE,
    }),
    getSettings(),
  ]);
  const paid = await getPaidByReservation(supabase, rows.map((r) => r.id));
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const qs = (p: Record<string, string | number>) => {
    const u = new URLSearchParams({ statut: status, ...(q ? { q } : {}), ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) });
    return `/admin/reservations?${u}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Link
              key={f.value || "all"}
              href={`/admin/reservations?statut=${f.value}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`border px-3 py-2 text-[0.65rem] uppercase tracking-[0.14em] transition-colors ${
                status === f.value ? "border-gold bg-gold text-ink" : "border-gold/20 text-sand hover:border-gold/60 hover:text-ivory"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <form action="/admin/reservations" className="relative w-full sm:w-72">
          <input type="hidden" name="statut" value={status} />
          <Search size={15} strokeWidth={1.4} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-gold/70" />
          <input name="q" defaultValue={q} placeholder="Nom, téléphone ou référence" className="field min-h-10 ps-10 text-sm" />
        </form>
      </div>

      <Panel>
        {rows.length === 0 ? (
          <Empty>Aucune réservation ne correspond.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="text-left text-[0.62rem] uppercase tracking-[0.16em] text-mist">
                <tr className="border-b border-gold/10">
                  <th className="px-5 py-3 font-normal">Référence</th>
                  <th className="px-5 py-3 font-normal">Client</th>
                  <th className="px-5 py-3 font-normal">Chambre</th>
                  <th className="px-5 py-3 font-normal">Séjour</th>
                  <th className="px-5 py-3 font-normal">Statut</th>
                  <th className="px-5 py-3 text-end font-normal">Total</th>
                  <th className="px-5 py-3 text-end font-normal">Reste</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/10">
                {rows.map((r) => {
                  const due = (r.total_amount ?? 0) - (paid.get(r.id) ?? 0);
                  const counts = ["confirmed", "checked_in", "checked_out"].includes(r.status);
                  return (
                    <tr key={r.id} className="hover:bg-ivory/5">
                      <td className="px-5 py-3">
                        <Link href={`/admin/reservations/${r.id}`} className="font-mono text-xs text-gold-light hover:underline">{r.reference}</Link>
                        <p className="mt-0.5 text-[0.62rem] text-mist">{SOURCE_LABEL[r.source] ?? r.source}</p>
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/admin/reservations/${r.id}`} className="text-ivory hover:text-gold-light">{r.guest_name}</Link>
                        <p className="text-xs text-mist" dir="ltr">{r.guest_phone}</p>
                      </td>
                      <td className="px-5 py-3"><span className="font-display text-lg">{r.room?.label}</span> <span className="text-xs text-mist">{r.room_type?.name}</span></td>
                      <td className="px-5 py-3 text-sand">{formatDate(r.check_in, "fr", "short")} → {formatDate(r.check_out, "fr", "short")}<p className="text-xs text-mist">{r.nights} nuit(s) · {r.adults + r.children} pers.</p></td>
                      <td className="px-5 py-3"><StatusChip status={r.status as ReservationStatus} /></td>
                      <td className="px-5 py-3 text-end tabular-nums">{formatMoney(r.total_amount, settings.currency) ?? <span className="text-warning">À définir</span>}</td>
                      <td className={`px-5 py-3 text-end tabular-nums ${!counts ? "text-mist" : due > 0 ? "text-warning" : "text-success"}`}>
                        {!counts ? "—" : due > 0 ? formatMoney(due, settings.currency) : "Réglé"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-sand">
          <span>{count} réservation(s) · page {page}/{pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className="btn btn-outline min-h-9 px-4 text-[0.62rem]" href={qs({ page: page - 1 })}>Précédent</Link>}
            {page < pages && <Link className="btn btn-outline min-h-9 px-4 text-[0.62rem]" href={qs({ page: page + 1 })}>Suivant</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
