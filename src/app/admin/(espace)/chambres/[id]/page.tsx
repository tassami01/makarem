import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/auth";
import { getRoomTypeAdmin } from "@/lib/admin/data";
import { publicEnv } from "@/lib/env";
import { formatDate, formatMoney, motelToday } from "@/lib/booking/format";
import { Empty, PageHeader, Panel } from "@/components/admin/ui";
import { PhotoUploader, RateRuleForm, RoomTypeForm } from "@/components/admin/room-forms";
import { deletePhoto, deleteRateRule, movePhoto, setRateRuleActive, updatePhotoAlt } from "../../../room-actions";
import { setTypeAmenity } from "../../../settings-actions";

export const metadata: Metadata = { title: "Type de chambre" };

const DAY = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

export default function RoomTypePage({ params }: PageProps<"/admin/chambres/[id]">) {
  return (
    <>
      <Link href="/admin/chambres" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Chambres
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}

async function Detail({ params }: { params: PageProps<"/admin/chambres/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireStaff();
  const data = await getRoomTypeAdmin(supabase, id);
  if (!data) notFound();
  const { type: t, rules, amenities, selectedAmenities } = data;
  const today = motelToday();

  return (
    <>
      <PageHeader eyebrow={t.is_active ? "En ligne" : "Hors ligne"} title={t.name}>
        {t.is_active && (
          <Link href={`/fr/chambres/${t.slug}`} target="_blank" className="btn btn-outline min-h-10 px-4 text-[0.62rem]">
            Voir sur le site <ExternalLink size={13} />
          </Link>
        )}
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Panel title="Informations & prix de base">
          <RoomTypeForm type={t} />
        </Panel>

        <div className="space-y-6">
          <Panel title={`Photos (${t.photos.length})`}>
            <div className="p-5">
              <PhotoUploader roomTypeId={t.id} supabaseUrl={publicEnv.supabaseUrl} supabaseKey={publicEnv.supabasePublishableKey} />
            </div>
            {t.photos.length === 0 ? (
              <Empty>Pas encore de photo : le site affiche un visuel neutre.</Empty>
            ) : (
              <ul className="divide-y divide-gold/10 border-t border-gold/10">
                {t.photos.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-4 px-5 py-3">
                    <div className="relative h-16 w-24 shrink-0 overflow-hidden border border-gold/15 bg-smoke/40">
                      {p.url && <Image src={p.url} alt={p.alt ?? ""} fill sizes="96px" className="object-cover" />}
                      {i === 0 && <span className="absolute left-0 top-0 bg-gold px-1.5 py-0.5 text-[0.55rem] uppercase tracking-[0.12em] text-ink">Couverture</span>}
                    </div>
                    <div className="min-w-0 flex-1">
                      {!p.uploaded && <p className="mb-1 text-[0.6rem] uppercase tracking-[0.14em] text-warning">Photo d&apos;exemple à remplacer</p>}
                      <form action={updatePhotoAlt} className="flex gap-2">
                        <input type="hidden" name="id" value={p.id} />
                        <input name="alt" defaultValue={p.alt ?? ""} maxLength={200} placeholder="Description (accessibilité)" aria-label="Description de la photo" className="field min-w-0 py-1.5 text-xs" />
                        <button type="submit" className="shrink-0 text-[0.6rem] uppercase tracking-[0.14em] text-gold hover:text-gold-light">OK</button>
                      </form>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-mist">
                      <form action={movePhoto}>
                        <input type="hidden" name="id" value={p.id} /><input type="hidden" name="dir" value="up" />
                        <button type="submit" disabled={i === 0} aria-label="Monter" className="p-1 hover:text-ivory disabled:opacity-30"><ArrowUp size={14} /></button>
                      </form>
                      <form action={movePhoto}>
                        <input type="hidden" name="id" value={p.id} /><input type="hidden" name="dir" value="down" />
                        <button type="submit" disabled={i === t.photos.length - 1} aria-label="Descendre" className="p-1 hover:text-ivory disabled:opacity-30"><ArrowDown size={14} /></button>
                      </form>
                      <form action={deletePhoto}>
                        <input type="hidden" name="id" value={p.id} />
                        <button type="submit" aria-label="Supprimer la photo" className="p-1 hover:text-danger"><Trash2 size={14} /></button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Équipements">
            {amenities.length === 0 ? (
              <Empty>Aucun équipement défini. <Link href="/admin/reglages" className="text-gold hover:text-gold-light">Les ajouter dans Réglages</Link>.</Empty>
            ) : (
              <div className="flex flex-wrap gap-2 p-5">
                {amenities.filter((a) => a.is_active).map((a) => {
                  const on = selectedAmenities.has(a.id);
                  return (
                    <form key={a.id} action={setTypeAmenity}>
                      <input type="hidden" name="room_type_id" value={t.id} />
                      <input type="hidden" name="amenity_id" value={a.id} />
                      <input type="hidden" name="on" value={on ? "0" : "1"} />
                      <button type="submit" aria-pressed={on}
                        className={`border px-3 py-1.5 text-xs transition-colors ${on ? "border-gold bg-wine/40 text-ivory" : "border-gold/20 text-mist hover:border-gold/60 hover:text-sand"}`}>
                        {a.label}
                      </button>
                    </form>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel title="Chambres de ce type">
            <p className="px-5 py-4 text-sm text-sand">
              {t.rooms.filter((r) => r.is_active).length} en service sur {t.rooms.length}.{" "}
              <Link href="/admin/chambres" className="text-gold hover:text-gold-light">Gérer les numéros</Link>
            </p>
          </Panel>
        </div>
      </div>

      <Panel title="Tarifs saisonniers & jours particuliers" className="mt-6">
        <p className="px-5 pt-4 text-xs text-mist">
          Sans tarif particulier, le prix de base s&apos;applique{t.base_price !== null ? ` (${formatMoney(t.base_price)} / nuit)` : ""}.
          Si plusieurs tarifs couvrent une même nuit, la priorité la plus haute l&apos;emporte.
        </p>
        {rules.length === 0 ? (
          <Empty>Aucun tarif particulier.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="mt-3 w-full min-w-[44rem] text-sm">
              <thead className="text-left text-[0.62rem] uppercase tracking-[0.16em] text-mist">
                <tr><th className="px-5 py-3 font-normal">Nom</th><th className="px-3 py-3 font-normal">Période</th><th className="px-3 py-3 font-normal">Jours</th><th className="px-3 py-3 text-right font-normal">Prix / nuit</th><th className="px-3 py-3 text-right font-normal">Priorité</th><th className="px-5 py-3" /></tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id} className={`border-t border-gold/10 ${r.is_active ? "" : "opacity-50"}`}>
                    <td className="px-5 py-3 text-ivory">{r.name}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-sand">{formatDate(r.start_date, "fr", "short")} → {formatDate(r.end_date, "fr", "short")}</td>
                    <td className="px-3 py-3 text-sand">{r.weekdays?.length ? r.weekdays.map((d) => DAY[d]).join(", ") : "Tous"}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-gold-light">{formatMoney(r.price)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-sand">{r.priority}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-3">
                        <form action={setRateRuleActive}>
                          <input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value={r.is_active ? "0" : "1"} />
                          <button type="submit" className="text-[0.6rem] uppercase tracking-[0.14em] text-sand hover:text-gold">{r.is_active ? "Suspendre" : "Activer"}</button>
                        </form>
                        <form action={deleteRateRule}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" aria-label="Supprimer ce tarif" className="text-mist hover:text-danger"><Trash2 size={14} /></button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-gold/10 p-5">
          <RateRuleForm roomTypeId={t.id} today={today} />
        </div>
      </Panel>
    </>
  );
}
