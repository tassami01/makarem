import type { Metadata } from "next";
import { getRoomTypes, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { whatsappLink } from "@/lib/booking/phone";
import { RoomShowcase } from "@/components/rooms/room-showcase";
import { Reveal } from "@/components/ui/reveal";
import { PageTransition } from "@/components/ui/page-transition";
import { SectionHeading } from "@/components/ui/section-heading";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

export const metadata: Metadata = { title: "Chambres" };

export default async function RoomsPage({ params }: PageProps<"/[locale]/chambres">) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);
  const [rooms, settings] = await Promise.all([getRoomTypes(), getSettings()]);
  const wa = whatsappLink(settings.whatsapp_number, dict.whatsapp.defaultMessage);

  return (
    <PageTransition>
    <div className="mx-auto max-w-7xl px-5 pb-32 pt-40 md:px-8 md:pt-48">
      <Reveal>
        <SectionHeading as="h1" eyebrow={dict.rooms.eyebrow} title={dict.rooms.title} intro={dict.rooms.intro} />
      </Reveal>
      {rooms.length > 0 ? (
        <div className="mt-20 md:mt-28">
          <RoomShowcase rooms={rooms} locale={locale} dict={dict} currency={settings.currency} priorityFirst />
        </div>
      ) : (
        <div className="velvet mx-auto mt-14 max-w-xl border border-gold/20 px-8 py-14 text-center">
          <p className="text-sand">{dict.rooms.empty}</p>
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold mt-8">
              <WhatsAppIcon size={16} /> {dict.rooms.emptyCta}
            </a>
          )}
        </div>
      )}
    </div>
    </PageTransition>
  );
}
