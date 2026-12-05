import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BedDouble, Maximize2, Users } from "lucide-react";
import { getRoomType, getRoomTypes, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/booking/format";
import { whatsappLink } from "@/lib/booking/phone";
import { RoomGallery } from "@/components/rooms/room-gallery";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

export async function generateStaticParams() {
  try {
    const rooms = await getRoomTypes();
    return rooms.length ? rooms.map((r) => ({ locale: "fr", slug: r.slug })) : [{ locale: "fr", slug: "_" }];
  } catch {
    return [{ locale: "fr", slug: "_" }];
  }
}

export async function generateMetadata({ params }: PageProps<"/[locale]/chambres/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const room = await getRoomType(slug);
  return room ? { title: room.name, description: room.short_description ?? undefined } : {};
}

export default function RoomPage({ params }: PageProps<"/[locale]/chambres/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-[80vh]" />}>
      <RoomDetail params={params} />
    </Suspense>
  );
}

async function RoomDetail({ params }: { params: PageProps<"/[locale]/chambres/[slug]">["params"] }) {
  const { locale: raw, slug } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);
  const [room, settings] = await Promise.all([getRoomType(slug), getSettings()]);
  if (!room) notFound();

  const price = formatMoney(room.base_price, settings.currency, locale);
  const wa = whatsappLink(settings.whatsapp_number, `${dict.whatsapp.defaultMessage} (${room.name})`);

  return (
    <div className="mx-auto max-w-7xl px-5 pb-28 pt-32 md:px-8 md:pt-36">
      <nav className="mb-8 text-xs uppercase tracking-[0.18em] text-mist" aria-label="Fil d'Ariane">
        <Link href={`/${locale}/chambres`} className="hover:text-gold-light">{dict.nav.rooms}</Link>
        <span className="mx-3 text-line">/</span>
        <span className="text-sand">{room.name}</span>
      </nav>

      <div className="grid gap-12 lg:grid-cols-[1.6fr_1fr] lg:gap-16">
        <div>
          <RoomGallery
            photos={room.photos}
            name={room.name}
            labels={{
              previous: dict.rooms.previous,
              next: dict.rooms.next,
              photoSoon: dict.rooms.photoSoon,
              placeholder: dict.placeholder.badge,
              gallery: dict.rooms.gallery,
            }}
          />

          <div className="mt-14">
            <h1 className="display text-4xl text-ivory md:text-5xl">{room.name}</h1>
            <span className="gold-rule mt-6" />
            {room.description ? (
              <p className="mt-8 whitespace-pre-line text-sand">{room.description}</p>
            ) : room.short_description ? (
              <p className="mt-8 text-sand">{room.short_description}</p>
            ) : null}
          </div>

          <div className="mt-14">
            <h2 className="eyebrow">{dict.rooms.facilities}</h2>
            {room.amenities.length > 0 ? (
              <ul className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {room.amenities.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 border-b border-line pb-4 text-sm text-ivory">
                    <AmenityIcon name={a.icon} />
                    {a.label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 text-sm text-mist">{dict.rooms.noFacilities}</p>
            )}
          </div>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-line bg-coal/60 p-7 md:p-8">
            {price ? (
              <p className="text-sand">
                <span className="text-xs uppercase tracking-[0.18em]">{dict.rooms.from}</span>
                <span className="display mt-2 block text-4xl text-gold-light">{price}</span>
                <span className="text-sm">{dict.rooms.perNight}</span>
              </p>
            ) : (
              <p className="text-sm text-sand">{dict.rooms.priceOnRequest}</p>
            )}

            <ul className="mt-8 space-y-4 border-t border-line pt-6 text-sm text-ivory">
              <li className="flex items-center gap-3">
                <Users size={17} strokeWidth={1.25} className="text-gold" />
                {dict.rooms.capacity(room.capacity_adults, room.capacity_children)}
              </li>
              {room.beds && (
                <li className="flex items-center gap-3">
                  <BedDouble size={17} strokeWidth={1.25} className="text-gold" />
                  {room.beds}
                </li>
              )}
              {room.size_m2 && (
                <li className="flex items-center gap-3">
                  <Maximize2 size={17} strokeWidth={1.25} className="text-gold" />
                  {room.size_m2} m²
                </li>
              )}
            </ul>

            {price ? (
              <Link href={`/${locale}/reservation?chambre=${room.slug}`} className="btn btn-gold mt-8 w-full">
                {dict.rooms.book}
              </Link>
            ) : (
              <p className="mt-8 text-xs text-mist">{dict.rooms.notBookableYet}</p>
            )}
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-outline mt-3 w-full">
                <WhatsAppIcon size={15} /> {dict.whatsapp.short}
              </a>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
