import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { BedDouble, Layers, Plus, Trash2, Users } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { effectivePrice, getCategories, getManagedRooms, getUpcomingBlocks, managedCapacity, type RoomStatus } from "@/lib/admin/data";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { Empty, Kpi, PageHeader, Panel } from "@/components/admin/ui";
import { RoomBlockForm } from "@/components/admin/room-forms";
import { ROOM_STATUS, RoomStatusChip } from "@/components/admin/room-ui";
import { deleteRoomBlock, setRoomFlag } from "../../room-actions";

export const metadata: Metadata = { title: "Gestion des chambres" };

type SP = PageProps<"/admin/chambres">["searchParams"];

export default function RoomsPage({ searchParams }: PageProps<"/admin/chambres">) {
  return (
    <>
      <PageHeader eyebrow="Gestion des chambres" title="Chambres">
        <Link href="/admin/chambres/categories" className="btn btn-outline min-h-10 px-4 text-[0.62rem]"><Layers size={14} /> Catégories</Link>
        <Link href="/admin/chambres/nouvelle" className="btn btn-gold min-h-10 px-5"><Plus size={15} /> Nouvelle chambre</Link>
      </PageHeader>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl border border-gold/10 bg-night/60" />}>
        <Rooms searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Rooms({ searchParams }: { searchParams: SP }) {
  const { supabase } = await requireStaff();
  const sp = await searchParams;
  const today = motelToday();
  const [rooms, categories, blocks] = await Promise.all([getManagedRooms(supabase, today), getCategories(supabase), getUpcomingBlocks(supabase, today)]);
  const cat = typeof sp.categorie === "string" ? sp.categorie : "";
  const st = typeof sp.statut === "string" ? (sp.statut as RoomStatus) : "";
  const list = rooms.filter((r) => (!cat || r.room_type_id === cat) && (!st || r.status === st));
  const count = (s: RoomStatus) => rooms.filter((r) => r.status === s).length;
  const href = (p: { categorie?: string; statut?: string }) => {
    const q = new URLSearchParams();
    const c = p.categorie ?? cat;
    const s = p.statut ?? st;
    if (c) q.set("categorie", c);
    if (s) q.set("statut", s);
    const qs = q.toString();
    return `/admin/chambres${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-8">
      {sp.supprimee && <p role="status" className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">Chambre supprimée.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(["available", "occupied", "maintenance", "inactive"] as RoomStatus[]).map((s) => (
          <Kpi key={s} label={ROOM_STATUS[s].label} value={count(s)} href={href({ statut: st === s ? "" : s })}
            tone={s === "available" ? "success" : s === "occupied" ? "gold" : s === "maintenance" ? "warning" : "default"} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={href({ categorie: "" })} className={`rounded-full border px-4 py-1.5 text-xs ${!cat ? "border-gold bg-gold/15 text-gold-light" : "border-gold/20 text-sand hover:border-gold/50"}`}>Toutes</Link>
        {categories.map((c) => (
          <Link key={c.id} href={href({ categorie: c.id })} className={`rounded-full border px-4 py-1.5 text-xs ${cat === c.id ? "border-gold bg-gold/15 text-gold-light" : "border-gold/20 text-sand hover:border-gold/50"}`}>
            {c.name} <span className="text-mist">· {rooms.filter((r) => r.room_type_id === c.id).length}</span>
          </Link>
        ))}
        {st && <Link href={href({ statut: "" })} className="ms-2 text-[0.65rem] uppercase tracking-[0.14em] text-gold hover:text-gold-light">Statut : {ROOM_STATUS[st]?.label} ✕</Link>}
      </div>

      <Panel title={`Chambres (${list.length})`}>
        {list.length === 0 ? (
          <Empty>{rooms.length === 0 ? "Aucune chambre. Créez votre première chambre avec le bouton « Nouvelle chambre »." : "Aucune chambre ne correspond à ces filtres."}</Empty>
        ) : (
          <ul className="divide-y divide-gold/10">
            {list.map((r) => {
              const cover = r.photos[0];
              const price = effectivePrice(r);
              return (
                <li key={r.id} className="grid items-center gap-4 px-5 py-4 md:grid-cols-[7rem_1fr_auto_auto_auto]">
                  <Link href={`/admin/chambres/${r.id}`} className="relative block aspect-[4/3] w-28 overflow-hidden rounded-xl border border-gold/15 bg-smoke/40">
                    {cover ? (
                      <Image src={cover.url} alt={cover.alt ?? r.title} fill sizes="112px" className="object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-mist"><BedDouble size={22} /></span>
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded-md bg-ink/80 px-1.5 py-0.5 font-display text-sm text-ivory">{r.label}</span>
                  </Link>
                  <div className="min-w-0">
                    <Link href={`/admin/chambres/${r.id}`} className="font-display text-xl text-ivory hover:text-gold-light">{r.title}</Link>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mist">
                      <span>{r.room_type?.name ?? "—"}</span>
                      <span className="inline-flex items-center gap-1"><Users size={12} /> {managedCapacity(r)} pers.</span>
                      <span>{r.photos.length} photo{r.photos.length > 1 ? "s" : ""}</span>
                      {r.occupant && <span className="text-sand">{r.occupant.guest_name} · jusqu’au {formatDate(r.occupant.check_out, "fr", "short")}</span>}
                    </p>
                  </div>
                  <p className="font-display text-xl tabular-nums text-gold-light md:w-32 md:text-right">
                    {price === null ? <span className="font-sans text-[0.65rem] uppercase tracking-[0.14em] text-warning">Prix non défini</span> : formatMoney(price)}
                  </p>
                  <RoomStatusChip status={r.status} />
                  <div className="flex items-center gap-2">
                    <form action={setRoomFlag}>
                      <input type="hidden" name="id" value={r.id} /><input type="hidden" name="flag" value="under_maintenance" />
                      <input type="hidden" name="value" value={r.under_maintenance ? "0" : "1"} />
                      <button type="submit" className="rounded-full border border-gold/20 px-3 py-1.5 text-[0.6rem] uppercase tracking-[0.12em] text-sand hover:border-warning hover:text-warning">
                        {r.under_maintenance ? "Fin maintenance" : "Maintenance"}
                      </button>
                    </form>
                    <Link href={`/admin/chambres/${r.id}`} className="btn btn-outline min-h-9 px-4 text-[0.6rem]">Gérer</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Fermetures programmées (travaux, hors service)">
        {blocks.length === 0 ? (
          <Empty>Aucune fermeture prévue.</Empty>
        ) : (
          <ul className="divide-y divide-gold/10">
            {blocks.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="text-ivory">Chambre {b.room?.label ?? "?"}</span>
                <span className="text-sand">{formatDate(b.start_date, "fr", "short")} → {formatDate(b.end_date, "fr", "short")}</span>
                <span className="flex-1 text-mist">{b.reason ?? "—"}</span>
                <form action={deleteRoomBlock}>
                  <input type="hidden" name="id" value={b.id} />
                  <button type="submit" aria-label="Rouvrir la chambre" className="text-mist hover:text-danger"><Trash2 size={14} /></button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {rooms.length > 0 && (
          <div className="border-t border-gold/10 p-5">
            <RoomBlockForm rooms={rooms.filter((r) => r.is_active)} today={today} />
          </div>
        )}
      </Panel>
    </div>
  );
}
