import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Star, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/auth";
import { effectivePrice, getCategories, getManagedRoom, managedCapacity } from "@/lib/admin/data";
import { publicEnv } from "@/lib/env";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { Empty, PageHeader, Panel, StatusChip } from "@/components/admin/ui";
import { DeleteRoomForm, PhotoUploader, RateRuleForm, ReplacePhotoButton, RoomBlockForm, RoomForm } from "@/components/admin/room-forms";
import { RateRulesTable, RoomStatusChip } from "@/components/admin/room-ui";
import { deletePhoto, deleteRoomBlock, movePhoto, setCoverPhoto, setRoomAmenity, setRoomFlag, updatePhotoAlt } from "../../../room-actions";

export const metadata: Metadata = { title: "Chambre" };

export default function RoomPage({ params, searchParams }: PageProps<"/admin/chambres/[id]">) {
  return (
    <>
      <Link href="/admin/chambres" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Chambres
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl border border-gold/10 bg-night/60" />}>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Detail({ params, searchParams }: Pick<PageProps<"/admin/chambres/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireStaff();
  const today = motelToday();
  const [data, categories] = await Promise.all([getManagedRoom(supabase, id, today), getCategories(supabase)]);
  if (!data) notFound();
  const { room: r, status, rules, amenities, selectedAmenities, upcoming, blocks } = data;
  const storage = { url: publicEnv.supabaseUrl, key: publicEnv.supabasePublishableKey };
  const price = effectivePrice(r);

  return (
    <>
      <PageHeader eyebrow={`Chambre ${r.label} · ${r.room_type?.name ?? ""}`} title={r.title}>
        <RoomStatusChip status={status} />
        {r.is_active && (
          <Link href={`/fr/chambres/${r.slug}`} target="_blank" className="btn btn-outline min-h-10 px-4 text-[0.62rem]">
            Voir sur le site <ExternalLink size={13} />
          </Link>
        )}
      </PageHeader>
      {sp.cree && <p role="status" className="mb-6 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">Chambre créée. Ajoutez maintenant ses photos et équipements.</p>}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-gold/15 bg-night/70 px-5 py-4">
          <p className="text-[0.62rem] uppercase tracking-[0.18em] text-sand">Prix par nuit</p>
          <p className="mt-1 font-display text-3xl text-gold-light">{price === null ? "—" : formatMoney(price)}</p>
          {r.base_price === null && price !== null && <p className="text-xs text-mist">Prix de la catégorie</p>}
        </div>
        <div className="rounded-2xl border border-gold/15 bg-night/70 px-5 py-4">
          <p className="text-[0.62rem] uppercase tracking-[0.18em] text-sand">Capacité</p>
          <p className="mt-1 font-display text-3xl text-ivory">{managedCapacity(r)} pers.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gold/15 bg-night/70 px-5 py-4">
          <form action={setRoomFlag}>
            <input type="hidden" name="id" value={r.id} /><input type="hidden" name="flag" value="is_active" /><input type="hidden" name="value" value={r.is_active ? "0" : "1"} />
            <button type="submit" className={`rounded-full border px-3 py-1.5 text-[0.62rem] uppercase tracking-[0.12em] ${r.is_active ? "border-success/50 text-success hover:bg-success/10" : "border-mist/40 text-mist hover:border-gold hover:text-gold"}`}>
              {r.is_active ? "Active · désactiver" : "Inactive · activer"}
            </button>
          </form>
          <form action={setRoomFlag}>
            <input type="hidden" name="id" value={r.id} /><input type="hidden" name="flag" value="under_maintenance" /><input type="hidden" name="value" value={r.under_maintenance ? "0" : "1"} />
            <button type="submit" className={`rounded-full border px-3 py-1.5 text-[0.62rem] uppercase tracking-[0.12em] ${r.under_maintenance ? "border-warning/60 text-warning hover:bg-warning/10" : "border-gold/20 text-sand hover:border-warning hover:text-warning"}`}>
              {r.under_maintenance ? "En maintenance · terminer" : "Mettre en maintenance"}
            </button>
          </form>
          <p className="w-full text-[0.7rem] text-mist">« Occupée » et « Disponible » se calculent tout seuls à partir des réservations.</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Panel title="Informations">
          <RoomForm room={r} categories={categories} />
        </Panel>

        <div className="space-y-6">
          <Panel title={`Photos (${r.photos.length})`}>
            <div className="p-5"><PhotoUploader roomId={r.id} storage={storage} /></div>
            {r.photos.length === 0 ? (
              <Empty>Pas encore de photo : le site affiche un visuel neutre.</Empty>
            ) : (
              <ul className="grid gap-3 border-t border-gold/10 p-5 sm:grid-cols-2">
                {r.photos.map((p, i) => (
                  <li key={p.id} className="overflow-hidden rounded-2xl border border-gold/15 bg-ink/40">
                    <div className="relative aspect-[4/3]">
                      <Image src={p.url} alt={p.alt ?? ""} fill sizes="(min-width: 1280px) 240px, 50vw" className="object-cover" />
                      {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-gold px-2.5 py-1 text-[0.55rem] uppercase tracking-[0.12em] text-ink">Couverture</span>}
                    </div>
                    <div className="space-y-2 p-3">
                      <form action={updatePhotoAlt} className="flex gap-2">
                        <input type="hidden" name="id" value={p.id} />
                        <input name="alt" defaultValue={p.alt ?? ""} maxLength={200} placeholder="Description de la photo" aria-label="Description de la photo" className="field min-w-0 py-1.5 text-xs" />
                        <button type="submit" className="shrink-0 text-[0.6rem] uppercase tracking-[0.14em] text-gold hover:text-gold-light">OK</button>
                      </form>
                      <div className="flex items-center justify-between text-mist">
                        {i === 0 ? <span className="text-[0.6rem] uppercase tracking-[0.12em] text-gold">Photo principale</span> : (
                          <form action={setCoverPhoto}>
                            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="room_id" value={r.id} />
                            <button type="submit" className="inline-flex items-center gap-1 text-[0.6rem] uppercase tracking-[0.12em] hover:text-gold"><Star size={12} /> Couverture</button>
                          </form>
                        )}
                        <div className="flex items-center gap-1">
                          <form action={movePhoto}>
                            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="room_id" value={r.id} /><input type="hidden" name="dir" value="up" />
                            <button type="submit" disabled={i === 0} aria-label="Avancer" className="p-1 hover:text-ivory disabled:opacity-30"><ArrowUp size={14} /></button>
                          </form>
                          <form action={movePhoto}>
                            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="room_id" value={r.id} /><input type="hidden" name="dir" value="down" />
                            <button type="submit" disabled={i === r.photos.length - 1} aria-label="Reculer" className="p-1 hover:text-ivory disabled:opacity-30"><ArrowDown size={14} /></button>
                          </form>
                          <ReplacePhotoButton roomId={r.id} photoId={p.id} storage={storage} />
                          <form action={deletePhoto}>
                            <input type="hidden" name="id" value={p.id} />
                            <button type="submit" aria-label="Supprimer la photo" className="p-1 hover:text-danger"><Trash2 size={14} /></button>
                          </form>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Équipements & services">
            {amenities.filter((a) => a.is_active).length === 0 ? (
              <Empty>Aucun équipement défini. <Link href="/admin/reglages" className="text-gold hover:text-gold-light">Les ajouter dans Réglages</Link>.</Empty>
            ) : (
              <div className="flex flex-wrap gap-2 p-5">
                {amenities.filter((a) => a.is_active).map((a) => {
                  const on = selectedAmenities.has(a.id);
                  return (
                    <form key={a.id} action={setRoomAmenity}>
                      <input type="hidden" name="room_id" value={r.id} /><input type="hidden" name="amenity_id" value={a.id} /><input type="hidden" name="on" value={on ? "0" : "1"} />
                      <button type="submit" aria-pressed={on}
                        className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${on ? "border-gold bg-wine/40 text-ivory" : "border-gold/20 text-mist hover:border-gold/60 hover:text-sand"}`}>
                        {a.label}
                      </button>
                    </form>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel title="Prochaines réservations">
            {upcoming.length === 0 ? <Empty>Aucune réservation à venir.</Empty> : (
              <ul className="divide-y divide-gold/10">
                {upcoming.map((u) => (
                  <li key={u.id}>
                    <Link href={`/admin/reservations/${u.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm hover:bg-ivory/5">
                      <span className="text-ivory">{u.guest_name}</span>
                      <span className="text-sand">{formatDate(u.check_in, "fr", "short")} → {formatDate(u.check_out, "fr", "short")}</span>
                      <StatusChip status={u.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel title="Prix de saison & jours particuliers (cette chambre)" className="mt-6">
        <p className="px-5 pt-4 text-xs text-mist">
          Ordre appliqué pour chaque nuit : tarif de cette chambre, puis tarif de sa catégorie, puis prix par nuit de la chambre, puis prix de la catégorie.
        </p>
        <RateRulesTable rules={rules} />
        <div className="border-t border-gold/10 p-5"><RateRuleForm target="room" targetId={r.id} today={today} /></div>
      </Panel>

      <Panel title="Fermetures de cette chambre" className="mt-6">
        {blocks.length > 0 && (
          <ul className="divide-y divide-gold/10">
            {blocks.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="text-sand">{formatDate(b.start_date, "fr", "short")} → {formatDate(b.end_date, "fr", "short")}</span>
                <span className="flex-1 text-mist">{b.reason ?? "—"}</span>
                <form action={deleteRoomBlock}>
                  <input type="hidden" name="id" value={b.id} />
                  <button type="submit" aria-label="Rouvrir" className="text-mist hover:text-danger"><Trash2 size={14} /></button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-gold/10 p-5"><RoomBlockForm fixedRoom={r.id} today={today} /></div>
      </Panel>

      <Panel title="Supprimer la chambre" className="mt-6 border-danger/30">
        <div className="p-5"><DeleteRoomForm id={r.id} label={r.label} /></div>
      </Panel>
    </>
  );
}
