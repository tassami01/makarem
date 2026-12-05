import Link from "next/link";
import { ViewTransition } from "react";
import { ArrowUpRight, BedDouble, Maximize2, Users } from "lucide-react";
import type { RoomType } from "@/lib/data/types";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/booking/format";
import { Reveal } from "@/components/ui/reveal";
import { RoomImage } from "./room-image";

/**
 * Immersive room presentation: each room gets a large, slowly revealed photo
 * with an overlapping bordeaux panel, alternating sides as you scroll.
 */
export function RoomShowcase({
  rooms,
  locale,
  dict,
  currency,
  priorityFirst,
}: {
  rooms: RoomType[];
  locale: Locale;
  dict: Dictionary;
  currency: string;
  priorityFirst?: boolean;
}) {
  const total = String(rooms.length).padStart(2, "0");
  return (
    <div className="space-y-24 md:space-y-36">
      {rooms.map((room, i) => {
        const flip = i % 2 === 1;
        const photo = room.photos[0];
        const price = formatMoney(room.base_price, currency, locale);
        const href = `/${locale}/chambres/${room.slug}`;
        return (
          <article key={room.id} className="group relative grid items-center lg:grid-cols-12">
            <Link
              href={href}
              transitionTypes={["room-open"]}
              tabIndex={-1}
              aria-hidden="true"
              className={`relative block lg:col-span-8 lg:row-start-1 ${flip ? "lg:col-start-5" : "lg:col-start-1"}`}
            >
              <Reveal image className="relative aspect-[4/5] sm:aspect-[16/11] lg:aspect-[16/10]">
                <div className="absolute inset-0">
                  <ViewTransition name={`room-photo-${room.slug}`} share="morph">
                    <div className="absolute inset-0 transition-transform duration-[1800ms] ease-[var(--ease-luxe)] group-hover:scale-[1.035]">
                      <RoomImage
                        src={photo?.url}
                        alt={photo?.alt ?? room.name}
                        sizes="(min-width: 1024px) 66vw, 100vw"
                        priority={priorityFirst && i === 0}
                        placeholderLabel={dict.rooms.photoSoon}
                      />
                    </div>
                  </ViewTransition>
                </div>
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgb(23_9_16/0.55))]" />
                <div className="pointer-events-none absolute inset-5 border border-gold/25 transition-[inset,border-color] duration-700 ease-[var(--ease-luxe)] group-hover:inset-7 group-hover:border-gold/50" />
                {photo?.placeholder && (
                  <span className="absolute bottom-4 start-4 bg-ink/70 px-2 py-1 text-[0.58rem] uppercase tracking-[0.2em] text-sand backdrop-blur">
                    {dict.placeholder.badge}
                  </span>
                )}
              </Reveal>
            </Link>

            <Reveal
              delay={180}
              className={`relative z-10 -mt-20 mx-4 sm:mx-10 lg:mx-0 lg:mt-0 lg:col-span-5 lg:row-start-1 ${
                flip ? "lg:col-start-1" : "lg:col-start-8"
              }`}
            >
              <div className="velvet border border-gold/20 p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)] md:p-11">
                <p className="flex items-baseline gap-3 font-display text-gold">
                  <span className="text-3xl">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-sm text-gold/60">/ {total}</span>
                </p>
                <h3 className="display mt-5 text-3xl leading-tight text-ivory md:text-[2.6rem]">
                  <Link href={href} transitionTypes={["room-open"]} className="transition-colors hover:text-gold-light">
                    {room.name}
                  </Link>
                </h3>
                <span className="gold-rule mt-6" />
                {room.short_description && <p className="mt-6 text-sm leading-relaxed text-sand md:text-[0.95rem]">{room.short_description}</p>}

                <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs text-sand">
                  <li className="inline-flex items-center gap-2">
                    <Users size={15} strokeWidth={1.25} className="text-gold" />
                    {dict.rooms.capacity(room.capacity_adults, room.capacity_children)}
                  </li>
                  {room.beds && (
                    <li className="inline-flex items-center gap-2">
                      <BedDouble size={15} strokeWidth={1.25} className="text-gold" />
                      {room.beds}
                    </li>
                  )}
                  {room.size_m2 && (
                    <li className="inline-flex items-center gap-2">
                      <Maximize2 size={15} strokeWidth={1.25} className="text-gold" />
                      {room.size_m2} m²
                    </li>
                  )}
                </ul>

                <div className="mt-9 flex flex-wrap items-end justify-between gap-5 border-t border-gold/20 pt-7">
                  {price ? (
                    <p className="text-sand">
                      <span className="block text-[0.65rem] uppercase tracking-[0.2em]">{dict.rooms.from}</span>
                      <span className="display text-3xl text-gold-light">{price}</span>{" "}
                      <span className="text-xs">{dict.rooms.perNight}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-mist">{dict.rooms.priceOnRequest}</p>
                  )}
                  <div className="flex flex-wrap gap-3">
                    <Link href={href} transitionTypes={["room-open"]} className="btn btn-ghost px-0">
                      {dict.rooms.details} <ArrowUpRight size={15} strokeWidth={1.25} className="rtl:-scale-x-100" />
                    </Link>
                    {price && (
                      <Link href={`/${locale}/reservation?chambre=${room.slug}`} className="btn btn-gold min-h-11 px-6">
                        {dict.nav.book}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </Reveal>
          </article>
        );
      })}
    </div>
  );
}
