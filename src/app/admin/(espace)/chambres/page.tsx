import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { connection } from "next/server";
import { BedDouble, Plus, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getAllRooms, getRoomTypesAdmin, getUpcomingBlocks } from "@/lib/admin/data";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { Empty, PageHeader, Panel } from "@/components/admin/ui";
import { AddRoomForm, RoomBlockForm, RoomRowForm } from "@/components/admin/room-forms";
import { deleteRoomBlock, setRoomTypeActive } from "../../room-actions";

export const metadata: Metadata = { title: "Chambres" };

export default function RoomsPage() {
  return (
    <>
      <PageHeader eyebrow="Gestion" title="Chambres & tarifs">
        <Link href="/admin/chambres/nouveau" className="btn btn-gold min-h-10 px-5"><Plus size={15} /> Nouveau type de chambre</Link>
      </PageHeader>
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <Rooms />
      </Suspense>
    </>
  );
}

async function Rooms() {
  await connection();
  const { supabase } = await requireStaff();
  const today = motelToday();
  const [types, rooms, blocks] = await Promise.all([getRoomTypesAdmin(supabase), getAllRooms(supabase), getUpcomingBlocks(supabase, today)]);
  const typeOptions = types.map((t) => ({ id: t.id, name: t.name }));

  return (
    <div className="space-y-8">
      <Panel title="Types de chambre (ce que les clients réservent)">
        {types.length === 0 ? (
          <Empty>Aucun type de chambre. Commencez par en créer un, puis ajoutez vos chambres numérotées.</Empty>
        ) : (
          <ul className="divide-y divide-gold/10">
            {types.map((t) => {
              const cover = t.photos[0];
              const activeRooms = t.rooms.filter((r) => r.is_active).length;
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-5 px-5 py-4">
                  <Link href={`/admin/chambres/${t.id}`} className="relative h-20 w-28 shrink-0 overflow-hidden border border-gold/15 bg-smoke/40">
                    {cover?.url ? (
                      <Image src={cover.url} alt={cover.alt ?? t.name} fill sizes="112px" className="object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-mist"><BedDouble size={22} /></span>
                    )}
                  </Link>
                  <div className="min-w-48 flex-1">
                    <Link href={`/admin/chambres/${t.id}`} className="font-display text-xl text-ivory hover:text-gold-light">{t.name}</Link>
                    <p className="mt-1 text-xs text-mist">
                      {t.photos.length} photo{t.photos.length > 1 ? "s" : ""}
                      {t.photos.some((p) => !p.uploaded) && " (dont exemples à remplacer)"} · {activeRooms} chambre{activeRooms > 1 ? "s" : ""} en service · {t.capacity_adults} adulte{t.capacity_adults > 1 ? "s" : ""}
                    </p>
                  </div>
                  <p className="w-36 text-right font-display text-xl tabular-nums text-gold-light">
                    {t.base_price === null ? <span className="font-sans text-xs uppercase tracking-[0.14em] text-warning">Prix non défini</span> : formatMoney(t.base_price)}
                  </p>
                  <form action={setRoomTypeActive} className="w-40 text-right">
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="active" value={t.is_active ? "0" : "1"} />
                    <button type="submit" disabled={!t.is_active && t.base_price === null}
                      title={!t.is_active && t.base_price === null ? "Définissez un prix pour mettre en ligne" : undefined}
                      className={`border px-3 py-1.5 text-[0.62rem] uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${t.is_active ? "border-success/50 text-success hover:bg-success/10" : "border-mist/40 text-mist hover:border-gold hover:text-gold"}`}>
                      {t.is_active ? "En ligne" : "Hors ligne"}
                    </button>
                  </form>
                  <Link href={`/admin/chambres/${t.id}`} className="btn btn-outline min-h-9 px-4 text-[0.6rem]">Gérer</Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title={`Chambres numérotées (${rooms.length})`}>
        {types.length === 0 ? (
          <Empty>Créez d&apos;abord un type de chambre.</Empty>
        ) : (
          <>
            {rooms.length > 0 && (
              <div className="divide-y divide-gold/10">
                {rooms.map((r) => <RoomRowForm key={r.id} room={r} types={typeOptions} />)}
              </div>
            )}
            <div className="border-t border-gold/10 p-5">
              <p className="mb-4 text-[0.65rem] uppercase tracking-[0.18em] text-gold">Ajouter une chambre</p>
              <AddRoomForm types={typeOptions} />
            </div>
          </>
        )}
      </Panel>

      <Panel title="Fermetures (travaux, chambre hors service)">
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
