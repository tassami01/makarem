import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, ViewTransition } from "react";
import { BedDouble, ChevronLeft, Maximize2, Users, Wrench } from "lucide-react";
import { getRoom, getRooms, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/booking/format";
import { whatsappLink } from "@/lib/booking/phone";
import { RoomGallery } from "@/components/rooms/room-gallery";
import { RoomImage } from "@/components/rooms/room-image";
import { RoomCard } from "@/components/rooms/room-card";
import { roomStyles } from "@/lib/data/styles";
import { PixelEvent } from "@/components/analytics/meta-pixel";
import { Reveal } from "@/components/ui/reveal";
import { PageTransition } from "@/components/ui/page-transition";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { ArrowBadge } from "@/components/ui/arrow-badge";
import { BrandBackdrop } from "@/components/ui/brand-backdrop";
import { Parallax } from "@/components/ui/parallax";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

export async function generateStaticParams() {
  try {
    const rooms = await getRooms();
    return rooms.length ? rooms.map((r) => ({ locale: "fr", slug: r.slug })) : [{ locale: "fr", slug: "_" }];
  } catch {
    return [{ locale: "fr", slug: "_" }];
  }
}

export async function generateMetadata({ params }: PageProps<"/[locale]/chambres/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const room = await getRoom(slug);
  return room ? { title: `${room.title} · ${room.category.name}`, description: room.short_description ?? undefined } : {};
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
  const [room, rooms, settings] = await Promise.all([getRoom(slug), getRooms(), getSettings()]);
  if (!room) notFound();

  const price = formatMoney(room.base_price, settings.currency, locale);
  const wa = whatsappLink(settings.whatsapp_number, `${dict.whatsapp.defaultMessage} (${room.category.name})`);
  const others = roomStyles(rooms).filter((x) => x.count > 0 && x.room.category.id !== room.category.id).slice(0, 3);
  const cover = room.photos[0];
  const bookable = !room.under_maintenance;

  return (
    <div>
      <PixelEvent event="ViewContent" params={{ content_name: room.category.name, content_category: "chambre" }} />
      {/* Hero */}
      <section className="px-3 pt-3 md:px-5 md:pt-4">
        <div className="relative isolate flex min-h-[78svh] items-end overflow-hidden rounded-[2.25rem] md:rounded-[2.75rem]">
          <ViewTransition name={`room-photo-${room.slug}`} share="morph">
            <div className="absolute inset-0">
              {cover ? (
                <Parallax strength={40}>
                  <RoomImage src={cover.url} alt={cover.alt ?? room.title} sizes="100vw" priority placeholderLabel={dict.rooms.photoSoon} />
                </Parallax>
              ) : (
                <BrandBackdrop />
              )}
            </div>
          </ViewTransition>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(34_7_15/0.45)_0%,transparent_35%,rgb(34_7_15/0.85)_100%)]" />
          <div className="relative mx-auto w-full max-w-7xl px-5 pb-8 pt-32 md:px-10 md:pb-10">
            <Link href={`/${locale}/chambres?categorie=${room.category.slug}`} transitionTypes={["room-close"]} className="btn btn-glass animate-rise min-h-10 px-4 text-[0.66rem]">
              <ChevronLeft size={14} className="rtl:rotate-180" /> {room.category.name}
            </Link>
            <div className="mt-6 grid items-end gap-6 lg:grid-cols-[1.5fr_1fr]">
              <div>
                <p className="animate-rise delay-1 text-xs uppercase tracking-[0.24em] text-[#e2c68e]">{dict.rooms.roomsOfStyle(rooms.filter((r) => r.category.id === room.category.id && !r.under_maintenance).length)}</p>
                <h1 className="headline animate-rise delay-1 mt-3 text-5xl text-[#f8f2e7] md:text-7xl">{room.category.name}</h1>
              </div>
              <div className="glass-dark animate-rise delay-2 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[1.5rem] px-6 py-5 text-sm text-[#f8f2e7]/90">
                <span className="inline-flex items-center gap-2"><Users size={16} strokeWidth={1.4} />{dict.rooms.people(room.capacity)}</span>
                {room.beds && <span className="inline-flex items-center gap-2"><BedDouble size={16} strokeWidth={1.4} />{room.beds}</span>}
                {room.size_m2 && <span className="inline-flex items-center gap-2"><Maximize2 size={15} strokeWidth={1.4} />{room.size_m2} m²</span>}
                {price && <span className="ms-auto"><span className="display text-2xl text-[#e2c68e]">{price}</span> {dict.rooms.perNight}</span>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 pb-24 pt-14 md:px-8 md:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.6fr_1fr] lg:gap-14">
          <div>
            {room.photos.length > 0 && (
              <Reveal className="mb-14">
                <RoomGallery
                  photos={room.photos}
                  name={room.title}
                  labels={{
                    previous: dict.rooms.previous,
                    next: dict.rooms.next,
                    photoSoon: dict.rooms.photoSoon,
                    gallery: dict.rooms.gallery,
                    open: dict.rooms.openGallery,
                    close: dict.rooms.closeGallery,
                  }}
                />
              </Reveal>
            )}

            <Reveal>
              <p className="eyebrow">{room.category.name}</p>
              <p className="mt-5 whitespace-pre-line text-[1.02rem] leading-relaxed text-sand">
                {room.description ?? room.short_description ?? dict.rooms.descriptionSoon}
              </p>
            </Reveal>

            <Reveal className="mt-14">
              <h2 className="eyebrow">{dict.rooms.facilities}</h2>
              {room.amenities.length > 0 ? (
                <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                  {room.amenities.map((a) => (
                    <li key={a.id} className="card flex items-center gap-4 rounded-2xl px-5 py-4 text-sm text-ivory">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wine/8">
                        <AmenityIcon name={a.icon} label={a.label} className="text-wine" />
                      </span>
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
            <div className="card glass p-7 md:p-8">
              {room.under_maintenance && (
                <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-wine/8 px-4 py-1.5 text-xs text-wine">
                  <Wrench size={13} /> {dict.rooms.maintenance}
                </p>
              )}
              {price ? (
                <p className="text-sand">
                  <span className="text-xs uppercase tracking-[0.18em]">{dict.rooms.from}</span>
                  <span className="display mt-2 block text-5xl text-wine">{price}</span>
                  <span className="text-sm">{dict.rooms.perNight}</span>
                </p>
              ) : (
                <p className="text-sm text-sand">{dict.rooms.priceOnRequest}</p>
              )}

              <ul className="mt-7 space-y-3.5 border-t border-line pt-6 text-sm text-ivory">
                <li className="flex items-center gap-3"><Users size={17} strokeWidth={1.25} className="text-gold" />{dict.rooms.people(room.capacity)}</li>
                {room.beds && <li className="flex items-center gap-3"><BedDouble size={17} strokeWidth={1.25} className="text-gold" />{room.beds}</li>}
                {room.size_m2 && <li className="flex items-center gap-3"><Maximize2 size={17} strokeWidth={1.25} className="text-gold" />{room.size_m2} m²</li>}
              </ul>

              {bookable ? (
                <Link href={`/${locale}/reservation?chambre=${room.slug}`} className="btn btn-gold mt-8 w-full pe-7">
                  {dict.rooms.book}
                  <ArrowBadge />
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

        {others.length > 0 && (
          <section className="mt-24">
            <Reveal>
              <p className="eyebrow">{dict.rooms.explore}</p>
              <h2 className="headline mt-4 text-4xl text-ivory md:text-5xl">{dict.rooms.otherStyles}</h2>
            </Reveal>
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((x, i) => (
                <Reveal as="li" key={x.room.category.id} delay={i * 90}>
                  <RoomCard room={x.room} count={x.count} minPrice={x.minPrice} locale={locale} dict={dict} currency={settings.currency} />
                </Reveal>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
