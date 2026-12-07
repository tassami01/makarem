import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { Empty, PageHeader, Panel } from "@/components/admin/ui";
import { AmenityForm, HeroImageForm, MotelSettingsForm, NotificationSettingsForm, SiteContentForm } from "@/components/admin/settings-forms";
import { storageUrl } from "@/lib/data/catalog";
import { publicEnv } from "@/lib/env";
import { deleteAmenity, setAmenityActive } from "../../settings-actions";
import type { MotelSettings } from "@/lib/data/types";

export const metadata: Metadata = { title: "Réglages" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Gestion" title="Réglages" />
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  await connection();
  const { supabase } = await requireStaff();
  const [settings, notif, amenities] = await Promise.all([
    supabase.from("motel_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("notification_settings").select("admin_whatsapp_numbers, notify_admin_on_booking").eq("id", 1).maybeSingle(),
    supabase.from("amenities").select("id, label, category, is_active, sort_order").order("category").order("sort_order"),
  ]);
  const s = settings.data as (MotelSettings & { policies: unknown }) | null;
  const motel: MotelSettings | null = s
    ? {
        ...s,
        policies: Array.isArray(s.policies) ? s.policies : [],
        highlights: Array.isArray(s.highlights) ? s.highlights : [],
        testimonials: Array.isArray(s.testimonials) ? s.testimonials : [],
      }
    : null;
  const storage = { url: publicEnv.supabaseUrl, key: publicEnv.supabasePublishableKey };
  const list = (amenities.data ?? []) as { id: string; label: string; category: "room" | "service"; is_active: boolean }[];

  return (
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
      <Panel title="Informations du motel (affichées sur le site)">
        {motel ? <MotelSettingsForm settings={motel} /> : <Empty>Réglages introuvables.</Empty>}
      </Panel>
      <div className="space-y-6">
        {motel && (
          <>
            <Panel title="Photo d'accueil du site">
              <HeroImageForm current={storageUrl(motel.hero_image)} storage={storage} />
            </Panel>
            <Panel title="Chiffres clés & témoignages">
              <SiteContentForm highlights={motel.highlights} testimonials={motel.testimonials} />
            </Panel>
          </>
        )}
        <Panel title="Équipements & services">
          {list.length === 0 ? (
            <Empty>Aucun équipement. Ajoutez seulement ce que le motel propose réellement.</Empty>
          ) : (
            <ul className="divide-y divide-gold/10">
              {list.map((a) => (
                <li key={a.id} className={`flex items-center gap-3 px-5 py-2.5 text-sm ${a.is_active ? "" : "opacity-50"}`}>
                  <span className="flex-1 text-ivory">{a.label}</span>
                  <span className="text-[0.6rem] uppercase tracking-[0.14em] text-mist">{a.category === "service" ? "Service" : "Chambre"}</span>
                  <form action={setAmenityActive}>
                    <input type="hidden" name="id" value={a.id} /><input type="hidden" name="active" value={a.is_active ? "0" : "1"} />
                    <button type="submit" className="text-[0.6rem] uppercase tracking-[0.14em] text-sand hover:text-gold">{a.is_active ? "Masquer" : "Afficher"}</button>
                  </form>
                  <form action={deleteAmenity}>
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" aria-label={`Supprimer ${a.label}`} className="text-mist hover:text-danger"><Trash2 size={14} /></button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-gold/10 p-5"><AmenityForm /></div>
          <p className="px-5 pb-5 text-xs text-mist">Les équipements de chambre se cochent ensuite sur chaque type de chambre.</p>
        </Panel>
        <Panel title="Alertes WhatsApp du personnel">
          <NotificationSettingsForm numbers={notif.data?.admin_whatsapp_numbers ?? []} notify={notif.data?.notify_admin_on_booking ?? true} />
          <p className="px-5 pb-5 text-xs text-mist">L&apos;envoi automatique fonctionnera une fois l&apos;API WhatsApp Business configurée. D&apos;ici là, aucun message n&apos;est envoyé.</p>
        </Panel>
      </div>
    </div>
  );
}
