import type { Metadata } from "next";
import { getRoomTypes, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { whatsappLink } from "@/lib/booking/phone";
import { RoomCard } from "@/components/rooms/room-card";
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
    <div className="mx-auto max-w-7xl px-5 pb-28 pt-40 md:px-8">
      <SectionHeading as="h1" eyebrow={dict.rooms.eyebrow} title={dict.rooms.title} intro={dict.rooms.intro} />
      {rooms.length > 0 ? (
        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room, i) => (
            <RoomCard key={room.id} room={room} locale={locale} dict={dict} currency={settings.currency} priority={i < 3} />
          ))}
        </div>
      ) : (
        <div className="mx-auto mt-14 max-w-xl border border-line px-8 py-12 text-center">
          <p className="text-sand">{dict.rooms.empty}</p>
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold mt-8">
              <WhatsAppIcon size={16} /> {dict.rooms.emptyCta}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
