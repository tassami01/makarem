import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, ViewTransition } from "react";
import { BedDouble, Maximize2, Users } from "lucide-react";
import { getRoomType, getRoomTypes, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/booking/format";
import { whatsappLink } from "@/lib/booking/phone";
import { RoomGallery } from "@/components/rooms/room-gallery";
import { RoomImage } from "@/components/rooms/room-image";
import { Reveal } from "@/components/ui/reveal";
import { PageTransition } from "@/components/ui/page-transition";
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
    <PageTransition>
      <Suspense fallback={<div className="min-h-[85svh]" />}>
        <RoomDetail params={params} />
      </Suspense>
    </PageTransition>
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

  const cover = room.photos[0];
  return (
    <div>
      <section className="relative flex min-h-[85svh] items-end overflow-hidden">
        <div className="absolute inset-0">
          <ViewTransition name={`room-photo-${room.slug}`} share="morph">
            <div className="absolute inset-0">
              <RoomImage src={cover?.url} alt={cover?.alt ?? room.name} sizes="100vw" priority placeholderLabel={dict.rooms.photoSoon} />
            </div>
          </ViewTransition>
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(23_9_16/0.55)_0%,rgb(46_10_22/0.2)_45%,rgb(23_9_16/0.96)_100%)]" />
        <div className="relative mx-auto w-full max-w-7xl px-5 pb-14 pt-40 md:px-8 md:pb-20">
          <nav className="animate-rise text-xs uppercase tracking-[0.18em] text-sand" aria-label="Fil d'Ariane">
            <Link href={`/${locale}/chambres`} transitionTypes={["room-close"]} className="hover:text-gold-light">{dict.nav.rooms}</Link>
            <span className="mx-3 text-gold/50">/</span>
            <span className="text-ivory">{room.name}</span>
          </nav>
          <h1 className="display animate-rise delay-1 mt-6 max-w-4xl text-5xl leading-[1.02] text-ivory md:text-7xl">{room.name}</h1>
          <div className="animate-rise delay-2 mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-sand">
            <span className="inline-flex items-center gap-2">
              <Users size={16} strokeWidth={1.25} className="text-gold" />
              {dict.rooms.capacity(room.capacity_adults, room.capacity_children)}
            </span>
            {price && (
              <span>
                <span className="display text-2xl text-gold-light">{price}</span> {dict.rooms.perNight}
              </span>
            )}
          </div>
        </div>
      </section>

    <div className="mx-auto max-w-7xl px-5 pb-28 pt-16 md:px-8 md:pt-24">
      <div className="grid gap-12 lg:grid-cols-[1.6fr_1fr] lg:gap-16">
        <div>
          {room.photos.length > 1 && (
          <Reveal className="mb-16">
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
          </Reveal>
          )}

          <Reveal>
            <span className="gold-rule" />
            {room.description ? (
              <p className="mt-8 whitespace-pre-line text-sand">{room.description}</p>
            ) : room.short_description ? (
              <p className="mt-8 text-sand">{room.short_description}</p>
            ) : null}
          </Reveal>

          <Reveal className="mt-14">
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
          </Reveal>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="velvet border border-gold/20 p-7 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)] md:p-9">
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
    </div>
  );
}
