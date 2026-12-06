import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getFinance, type FinanceSummary } from "@/lib/admin/data";
import { PAYMENT_METHOD_LABEL } from "@/lib/admin/labels";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { Empty, Kpi, PageHeader, Panel } from "@/components/admin/ui";
import { ExpenseForm } from "@/components/admin/forms";
import { deleteExpense } from "../../actions";

export const metadata: Metadata = { title: "Finances" };

type SP = PageProps<"/admin/finances">["searchParams"];

const money = (n: number) => formatMoney(n);
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const from = `${y}-${String(m).padStart(2, "0")}-01`;
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const to = `${ny}-${String(nm).padStart(2, "0")}-01`;
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = `${ny}-${String(nm).padStart(2, "0")}`;
  return { from, to, prev, next, label: `${MONTHS[m - 1]} ${y}` };
}

export default function FinancesPage({ searchParams }: PageProps<"/admin/finances">) {
  return (
    <>
      <PageHeader eyebrow="Gestion" title="Finances" />
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <Finance searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Finance({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const today = motelToday();
  const current = today.slice(0, 7);
  const ym = typeof sp.mois === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mois) ? sp.mois : current;
  const range = monthRange(ym);
  const { supabase } = await requireStaff();
  const { summary: s, payments, expenses } = await getFinance(supabase, range.from, range.to);
  const net = s.collected - s.expenses;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/admin/finances?mois=${range.prev}`} aria-label="Mois précédent" className="btn btn-ghost min-h-10 px-3"><ChevronLeft size={16} /></Link>
        <p className="min-w-44 text-center font-display text-2xl capitalize text-ivory">{range.label}</p>
        <Link href={`/admin/finances?mois=${range.next}`} aria-label="Mois suivant" className="btn btn-ghost min-h-10 px-3"><ChevronRight size={16} /></Link>
        {ym !== current && (
          <Link href="/admin/finances" className="text-[0.68rem] uppercase tracking-[0.16em] text-gold hover:text-gold-light">Mois en cours</Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Chiffre d'affaires chambres" value={money(s.room_revenue)} tone="gold"
          hint={`${s.occupied_room_nights} nuitée${s.occupied_room_nights > 1 ? "s" : ""} · ${s.stays} séjour${s.stays > 1 ? "s" : ""}`} />
        <Kpi label="Taux d'occupation" value={`${Math.round(s.occupancy_rate * 100)} %`}
          hint={s.active_rooms ? `${s.active_rooms} chambre${s.active_rooms > 1 ? "s" : ""} active${s.active_rooms > 1 ? "s" : ""}` : "Aucune chambre active"} />
        <Kpi label="Encaissé" value={money(s.collected)} tone="success" hint={`Dépenses ${money(s.expenses)}`} />
        <Kpi label="Résultat de caisse" value={money(net)} tone={net < 0 ? "warning" : "default"} hint="Encaissé moins dépenses" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Kpi label="Reste à encaisser" value={money(s.outstanding)} tone={s.outstanding > 0 ? "warning" : "default"}
          hint={s.outstanding_count ? `${s.outstanding_count} réservation${s.outstanding_count > 1 ? "s" : ""} avec un solde` : "Aucun solde ouvert"}
          href="/admin/reservations" />
        <Kpi label="En attente de confirmation" value={money(s.pending_value)} hint="Valeur des demandes non confirmées"
          href="/admin/reservations?statut=pending" />
      </div>

      <Panel title="Chiffre d'affaires par jour">
        <DailyChart daily={s.daily} />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Encaissements par moyen">
          <Breakdown rows={Object.entries(s.collected_by_method ?? {}).map(([k, v]) => [PAYMENT_METHOD_LABEL[k] ?? k, Number(v)])} empty="Aucun encaissement ce mois-ci." />
        </Panel>
        <Panel title="Dépenses par catégorie">
          <Breakdown rows={Object.entries(s.expenses_by_category ?? {}).map(([k, v]) => [k, Number(v)])} empty="Aucune dépense ce mois-ci." />
        </Panel>
      </div>

      <Panel title="Dépenses">
        <div className="border-b border-gold/10 p-5">
          <ExpenseForm today={today} />
        </div>
        {expenses.length === 0 ? (
          <Empty>Aucune dépense enregistrée pour {range.label}.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="text-left text-[0.62rem] uppercase tracking-[0.16em] text-mist">
                <tr><th className="px-5 py-3 font-normal">Date</th><th className="px-3 py-3 font-normal">Catégorie</th><th className="px-3 py-3 font-normal">Note</th><th className="px-3 py-3 font-normal">Payé par</th><th className="px-3 py-3 text-right font-normal">Montant</th><th className="w-12" /></tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id} className="border-t border-gold/10">
                    <td className="whitespace-nowrap px-5 py-3 text-sand">{formatDate(e.spent_on, "fr", "short")}</td>
                    <td className="px-3 py-3 text-ivory">{e.category}</td>
                    <td className="px-3 py-3 text-mist">{e.note || "—"}</td>
                    <td className="px-3 py-3 text-sand">{PAYMENT_METHOD_LABEL[e.method] ?? e.method}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-ivory">{money(e.amount)}</td>
                    <td className="px-3 py-3 text-right">
                      <form action={deleteExpense}>
                        <input type="hidden" name="expenseId" value={e.id} />
                        <button type="submit" aria-label="Supprimer cette dépense" className="text-mist hover:text-danger"><Trash2 size={14} /></button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Encaissements">
        {payments.length === 0 ? (
          <Empty>Aucun encaissement pour {range.label}. Les paiements s&apos;enregistrent depuis la fiche d&apos;une réservation.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="text-left text-[0.62rem] uppercase tracking-[0.16em] text-mist">
                <tr><th className="px-5 py-3 font-normal">Date</th><th className="px-3 py-3 font-normal">Réservation</th><th className="px-3 py-3 font-normal">Client</th><th className="px-3 py-3 font-normal">Moyen</th><th className="px-5 py-3 text-right font-normal">Montant</th></tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-t border-gold/10">
                    <td className="whitespace-nowrap px-5 py-3 text-sand">{formatDate(p.paid_on, "fr", "short")}</td>
                    <td className="px-3 py-3">
                      {p.reservation ? (
                        <Link href={`/admin/reservations/${p.reservation.id}`} className="font-mono text-xs text-gold hover:text-gold-light">{p.reservation.reference}</Link>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-3 text-ivory">{p.reservation?.guest_name ?? "—"}</td>
                    <td className="px-3 py-3 text-sand">{PAYMENT_METHOD_LABEL[p.method] ?? p.method}{p.kind === "refund" && <span className="ml-2 text-warning">Remboursement</span>}</td>
                    <td className={`px-5 py-3 text-right tabular-nums ${p.kind === "refund" ? "text-warning" : "text-ivory"}`}>{p.kind === "refund" ? "−" : ""}{money(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function Breakdown({ rows, empty }: { rows: [string, number][]; empty: string }) {
  const sorted = rows.filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return <Empty>{empty}</Empty>;
  const max = Math.max(...sorted.map(([, v]) => Math.abs(v)));
  return (
    <ul className="space-y-4 p-5">
      {sorted.map(([label, v]) => (
        <li key={label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-sand">{label}</span>
            <span className="tabular-nums text-ivory">{money(v)}</span>
          </div>
          <div className="mt-1.5 h-1.5 bg-smoke/60">
            <div className="h-full rounded-r-sm bg-gold" style={{ width: `${Math.max(2, (Math.abs(v) / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function DailyChart({ daily }: { daily: FinanceSummary["daily"] }) {
  const max = Math.max(0, ...daily.map((d) => d.revenue));
  if (!daily.length || max === 0) return <Empty>Aucune nuitée sur cette période.</Empty>;
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const lastDay = daily[daily.length - 1].date;
  return (
    <div className="p-5">
      <div className="flex gap-3">
        <div className="relative h-56 w-16 shrink-0 text-right text-[0.62rem] tabular-nums text-mist">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0" style={{ bottom: `${(t / top) * 100}%`, transform: "translateY(50%)" }}>
              {t >= 1000 ? `${Math.round(t / 1000)} k` : t}
            </span>
          ))}
        </div>
        <div className="relative h-56 flex-1">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-gold/10" style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {daily.map((d) => (
              <div key={d.date} className="group relative flex h-full flex-1 items-end" tabIndex={0}>
                <div className="w-full rounded-t-[3px] bg-gold transition-colors group-hover:bg-gold-light group-focus:bg-gold-light"
                  style={{ height: d.revenue > 0 ? `max(2px, ${(d.revenue / top) * 100}%)` : 0 }} />
                <div role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden w-44 -translate-x-1/2 border border-gold/30 bg-ink px-3 py-2 text-xs shadow-xl group-hover:block group-focus:block">
                  <p className="text-gold">{formatDate(d.date, "fr", "short")}</p>
                  <p className="mt-1 flex justify-between gap-2 text-sand">CA <span className="tabular-nums text-ivory">{money(d.revenue)}</span></p>
                  <p className="flex justify-between gap-2 text-sand">Chambres <span className="tabular-nums text-ivory">{d.occupied}</span></p>
                  <p className="flex justify-between gap-2 text-sand">Encaissé <span className="tabular-nums text-ivory">{money(d.collected)}</span></p>
                  <p className="flex justify-between gap-2 text-sand">Dépenses <span className="tabular-nums text-ivory">{money(d.expenses)}</span></p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-[4.75rem] mt-2 flex justify-between text-[0.62rem] text-mist">
        <span>{formatDate(daily[0].date, "fr", "short")}</span>
        <span>{formatDate(lastDay, "fr", "short")}</span>
      </div>
      <details className="mt-5 text-sm">
        <summary className="cursor-pointer text-[0.65rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">Voir le tableau jour par jour</summary>
        <div className="mt-3 max-h-80 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-night text-left uppercase tracking-[0.14em] text-mist">
              <tr><th className="py-2 font-normal">Jour</th><th className="py-2 text-right font-normal">CA</th><th className="py-2 text-right font-normal">Chambres</th><th className="py-2 text-right font-normal">Encaissé</th><th className="py-2 text-right font-normal">Dépenses</th></tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.date} className="border-t border-gold/10 tabular-nums">
                  <td className="py-1.5 text-sand">{formatDate(d.date, "fr", "short")}</td>
                  <td className="py-1.5 text-right text-ivory">{money(d.revenue)}</td>
                  <td className="py-1.5 text-right text-ivory">{d.occupied}</td>
                  <td className="py-1.5 text-right text-ivory">{money(d.collected)}</td>
                  <td className="py-1.5 text-right text-ivory">{money(d.expenses)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function niceStep(max: number) {
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}
