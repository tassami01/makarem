import Link from "next/link";
import { BedDouble, Users } from "lucide-react";
import type { RoomType } from "@/lib/data/types";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/booking/format";
import { RoomImage } from "./room-image";

export function RoomCard({
  room,
  locale,
  dict,
  currency,
  priority,
}: {
  room: RoomType;
  locale: Locale;
  dict: Dictionary;
  currency: string;
  priority?: boolean;
}) {
  const photo = room.photos[0];
  const price = formatMoney(room.base_price, currency, locale);
  const href = `/${locale}/chambres/${room.slug}`;

  return (
    <article className="group flex flex-col border border-line bg-coal/60 transition-colors duration-500 hover:border-gold/40">
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden" tabIndex={-1} aria-hidden="true">
        <RoomImage
          src={photo?.url}
          alt={photo?.alt ?? room.name}
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          priority={priority}
          placeholderLabel={dict.rooms.photoSoon}
          className="transition-transform duration-[1200ms] ease-[var(--ease-luxe)] group-hover:scale-[1.04]"
        />
        {price && (
          <span className="absolute end-0 top-5 bg-gold px-4 py-2 text-[0.68rem] font-medium uppercase tracking-[0.16em] text-ink">
            {price} <span className="opacity-70">{dict.rooms.perNight}</span>
          </span>
        )}
        {photo?.placeholder && (
          <span className="absolute bottom-3 start-3 bg-ink/70 px-2 py-1 text-[0.58rem] uppercase tracking-[0.2em] text-sand backdrop-blur">
            {dict.placeholder.badge}
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-6 md:p-7">
        <h3 className="display text-[1.6rem] text-ivory">
          <Link href={href} className="transition-colors hover:text-gold-light">{room.name}</Link>
        </h3>
        {room.short_description && <p className="mt-3 line-clamp-2 text-sm text-sand">{room.short_description}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-5 text-xs text-sand">
          <span className="inline-flex items-center gap-2">
            <Users size={15} strokeWidth={1.25} className="text-gold" />
            {dict.rooms.capacity(room.capacity_adults, room.capacity_children)}
          </span>
          {room.beds && (
            <span className="inline-flex items-center gap-2">
              <BedDouble size={15} strokeWidth={1.25} className="text-gold" />
              {room.beds}
            </span>
          )}
        </div>
        {!price && <p className="mt-4 text-xs text-mist">{dict.rooms.priceOnRequest}</p>}
        <div className="mt-auto flex items-center justify-between gap-4 pt-7">
          <Link href={href} className="text-[0.7rem] uppercase tracking-[0.2em] text-gold transition-colors hover:text-gold-light">
            {dict.rooms.details}
          </Link>
          {price && (
            <Link href={`/${locale}/reservation?chambre=${room.slug}`} className="btn btn-outline min-h-10 px-5 text-[0.65rem]">
              {dict.nav.book}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
