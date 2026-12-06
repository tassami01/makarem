import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getCalendar } from "@/lib/admin/data";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/admin/labels";
import { addDays, motelToday, nightsBetween, parseISODate } from "@/lib/booking/format";
import { AutoRefresh } from "@/components/admin/live";
import { Empty, PageHeader, Panel } from "@/components/admin/ui";
import type { ReservationStatus } from "@/lib/data/types";

export const metadata: Metadata = { title: "Calendrier" };

type SP = PageProps<"/admin/calendrier">["searchParams"];

export default function CalendarPage({ searchParams }: PageProps<"/admin/calendrier">) {
  return (
    <>
      <PageHeader eyebrow="Occupation" title="Calendrier">
        <AutoRefresh seconds={60} />
      </PageHeader>
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <CalendarGrid searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const WEEKDAY = new Intl.DateTimeFormat("fr-DZ", { timeZone: "UTC", weekday: "short" });
const MONTH = new Intl.DateTimeFormat("fr-DZ", { timeZone: "UTC", month: "long", year: "numeric" });

async function CalendarGrid({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const { supabase } = await requireStaff();
  const today = motelToday();
  const rawStart = typeof sp.debut === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.debut) ? sp.debut : addDays(today, -1);
  const span = sp.jours === "30" ? 30 : 14;
  const start = rawStart;
  const end = addDays(start, span);
  const days = Array.from({ length: span }, (_, i) => addDays(start, i));
  const { rooms, reservations, blocks } = await getCalendar(supabase, start, end);

  const col = (iso: string) => Math.min(Math.max(nightsBetween(start, iso), 0), span) + 2; // 1-based, col 1 = labels
  const template = { gridTemplateColumns: `minmax(120px, 150px) repeat(${span}, minmax(${span === 30 ? 34 : 56}px, 1fr))` };
  const link = (d: string, n: number) => `/admin/calendrier?debut=${d}&jours=${n}`;

  const occupiedOn = (d: string) =>
    reservations.filter((r) => ["confirmed", "checked_in", "checked_out"].includes(r.status) && r.check_in <= d && r.check_out > d).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={link(addDays(start, -span), span)} className="btn btn-outline min-h-10 px-3" aria-label="Période précédente"><ChevronLeft size={16} /></Link>
          <Link href={link(addDays(today, -1), span)} className="btn btn-outline min-h-10 px-4 text-[0.65rem]">Aujourd’hui</Link>
          <Link href={link(addDays(start, span), span)} className="btn btn-outline min-h-10 px-3" aria-label="Période suivante"><ChevronRight size={16} /></Link>
          <span className="ms-3 text-sm capitalize text-sand">{MONTH.format(parseISODate(start))}</span>
        </div>
        <div className="flex border border-gold/25 text-[0.65rem] uppercase tracking-[0.16em]">
          {[14, 30].map((n) => (
            <Link key={n} href={link(start, n)} className={`px-4 py-2 ${span === n ? "bg-gold text-ink" : "text-sand hover:text-ivory"}`}>{n} jours</Link>
          ))}
        </div>
      </div>

      <Panel>
        {rooms.length === 0 ? (
          <Empty>Aucune chambre n’est encore enregistrée.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-max">
              {/* Days header */}
              <div className="grid border-b border-gold/15" style={template}>
                <div className="sticky start-0 z-20 bg-night px-4 py-3 text-[0.62rem] uppercase tracking-[0.16em] text-mist">Chambre</div>
                {days.map((d) => {
                  const date = parseISODate(d);
                  const weekend = [5, 6].includes(date.getUTCDay()); // Fri/Sat weekend in Algeria
                  return (
                    <div key={d} className={`border-s border-gold/10 px-1 py-2 text-center ${d === today ? "bg-gold/15" : weekend ? "bg-ivory/[0.03]" : ""}`}>
                      <p className="text-[0.58rem] uppercase tracking-[0.1em] text-mist">{WEEKDAY.format(date)}</p>
                      <p className={`font-display text-lg leading-tight ${d === today ? "text-gold-light" : "text-ivory"}`}>{date.getUTCDate()}</p>
                    </div>
                  );
                })}
              </div>

              {/* Rooms */}
              {rooms.map((room) => (
                <div key={room.id} className="grid border-b border-gold/10" style={template}>
                  <div className="sticky start-0 z-20 col-start-1 row-start-1 flex flex-col justify-center bg-night px-4 py-2.5">
                    <span className="font-display text-xl leading-none text-ivory">{room.label}</span>
                    <span className="mt-1 truncate text-[0.62rem] text-mist">{room.room_type?.name}</span>
                  </div>
                  {days.map((d, i) => (
                    <Link
                      key={d}
                      href={`/admin/reservations/nouvelle?chambre=${room.id}&arrivee=${d}`}
                      title="Nouvelle réservation"
                      className={`row-start-1 min-h-14 border-s border-gold/10 transition-colors hover:bg-gold/10 ${d === today ? "bg-gold/[0.06]" : ""}`}
                      style={{ gridColumn: i + 2 }}
                    />
                  ))}
                  {blocks.filter((b) => b.room_id === room.id).map((b) => (
                    <div
                      key={b.id}
                      className="pointer-events-none row-start-1 z-10 my-2 flex items-center overflow-hidden border border-dashed border-danger/60 bg-danger/10 px-2 text-[0.65rem] text-sand"
                      style={{ gridColumn: `${col(b.start_date)} / ${col(b.end_date)}` }}
                    >
                      <span className="truncate">Bloquée{b.reason ? ` · ${b.reason}` : ""}</span>
                    </div>
                  ))}
                  {reservations.filter((r) => r.room_id === room.id).map((r) => {
                    const from = col(r.check_in);
                    const to = col(r.check_out);
                    if (to <= from) return null;
                    return (
                      <Link
                        key={r.id}
                        href={`/admin/reservations/${r.id}`}
                        title={`${r.guest_name} · ${STATUS_LABEL[r.status]}`}
                        className={`row-start-1 z-10 my-2 mx-0.5 flex items-center gap-2 overflow-hidden border-s-[3px] px-2 text-xs transition-[filter] hover:brightness-125 ${STATUS_STYLE[r.status].bar} ${r.check_in < start ? "rounded-none" : ""}`}
                        style={{ gridColumn: `${from} / ${to}` }}
                      >
                        <span className="truncate">{r.guest_name}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}

              {/* Occupancy */}
              <div className="grid" style={template}>
                <div className="sticky start-0 z-20 bg-night px-4 py-3 text-[0.62rem] uppercase tracking-[0.16em] text-mist">Occupées</div>
                {days.map((d) => {
                  const n = occupiedOn(d);
                  const pct = rooms.length ? n / rooms.length : 0;
                  return (
                    <div key={d} className="border-s border-gold/10 px-1 py-3 text-center text-xs tabular-nums">
                      <span className={pct >= 0.9 ? "text-danger" : pct >= 0.6 ? "text-warning" : "text-sand"}>{n}/{rooms.length}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Panel>

      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-sand">
        {(["pending", "confirmed", "checked_in", "checked_out"] as ReservationStatus[]).map((s) => (
          <li key={s} className="inline-flex items-center gap-2">
            <span className={`inline-block h-3 w-5 border-s-[3px] ${STATUS_STYLE[s].bar}`} /> {STATUS_LABEL[s]}
          </li>
        ))}
        <li className="inline-flex items-center gap-2"><span className="inline-block h-3 w-5 border border-dashed border-danger/60 bg-danger/10" /> Bloquée</li>
        <li className="text-mist">Cliquez sur une case vide pour créer une réservation.</li>
      </ul>
    </div>
  );
}
