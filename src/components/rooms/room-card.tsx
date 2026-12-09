import Link from "next/link";
import { ViewTransition } from "react";
import { BedDouble, Maximize2, Users, Wrench } from "lucide-react";
import type { Room } from "@/lib/data/types";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/booking/format";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { RoomImage } from "./room-image";

/** Premium room card: real cover photo, category, capacity, equipment and price. */
export function RoomCard({
  room,
  locale,
  dict,
  currency,
  priority = false,
  tall = false,
  count,
  minPrice,
}: {
  room: Room;
  locale: Locale;
  dict: Dictionary;
  currency: string;
  priority?: boolean;
  tall?: boolean;
  /** Shown as a room style: category name, number of rooms of that style and lowest price. */
  count?: number;
  minPrice?: number | null;
}) {
  const asStyle = count !== undefined;
  const price = formatMoney(asStyle ? minPrice : room.base_price, currency, locale);
  const cover = room.photos[0];
  return (
    <Link href={`/${locale}/chambres/${room.slug}`} transitionTypes={["room-open"]} className="card card-hover group flex h-full flex-col overflow-hidden p-2.5">
      <div className={`relative overflow-hidden rounded-[1.35rem] ${tall ? "aspect-[4/5]" : "aspect-[4/3]"}`}>
        <ViewTransition name={`room-photo-${room.slug}`} share="morph">
          <div className="zoom absolute inset-0">
            <div className="absolute inset-0">
              <RoomImage src={cover?.url} alt={cover?.alt ?? room.title} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" priority={priority} placeholderLabel={dict.rooms.photoSoon} />
            </div>
          </div>
        </ViewTransition>
        {!asStyle && <span className="glass-dark absolute start-3 top-3 rounded-full px-3 py-1 text-[0.62rem] uppercase tracking-[0.18em]">{room.category.name}</span>}
        {!asStyle && room.under_maintenance && (
          <span className="absolute end-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#f8f2e7]/90 px-3 py-1 text-[0.62rem] uppercase tracking-[0.14em] text-wine">
            <Wrench size={11} /> {dict.rooms.maintenance}
          </span>
        )}
        {room.photos.length > 1 && (
          <span className="glass-dark absolute bottom-3 end-3 rounded-full px-2.5 py-0.5 text-[0.65rem] tabular-nums">{room.photos.length} photos</span>
        )}
      </div>
      <div className="flex flex-1 flex-col px-3.5 pb-3 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.66rem] uppercase tracking-[0.2em] text-mist">{asStyle ? dict.rooms.roomsOfStyle(count) : room.category.name}</p>
            <h3 className="display mt-1 text-2xl leading-tight text-ivory">{asStyle ? room.category.name : room.title}</h3>
          </div>
          <span className="btn btn-outline min-h-10 shrink-0 px-0 w-10 group-hover:border-wine group-hover:bg-wine group-hover:text-[#f8f2e7]" aria-hidden="true">
            <span className="transition-transform duration-500 group-hover:-rotate-45">→</span>
          </span>
        </div>
        {(asStyle ? room.category.description || room.short_description : room.short_description) && (
          <p className="mt-3 line-clamp-2 text-sm text-sand">{asStyle ? room.category.description || room.short_description : room.short_description}</p>
        )}
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-sand">
          <li className="inline-flex items-center gap-1.5"><Users size={14} strokeWidth={1.25} className="text-gold" />{dict.rooms.people(room.capacity)}</li>
          {room.beds && <li className="inline-flex items-center gap-1.5"><BedDouble size={14} strokeWidth={1.25} className="text-gold" />{room.beds}</li>}
          {room.size_m2 && <li className="inline-flex items-center gap-1.5"><Maximize2 size={13} strokeWidth={1.25} className="text-gold" />{room.size_m2} m²</li>}
        </ul>
        {room.amenities.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={dict.rooms.facilities}>
            {room.amenities.slice(0, 5).map((a) => (
              <li key={a.id} title={a.label} className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-smoke/60">
                <AmenityIcon name={a.icon} label={a.label} size={14} className="text-wine" />
                <span className="sr-only">{a.label}</span>
              </li>
            ))}
            {room.amenities.length > 5 && <li className="inline-flex h-8 items-center rounded-full bg-smoke/60 px-2.5 text-[0.65rem] text-sand">+{room.amenities.length - 5}</li>}
          </ul>
        )}
        <p className="mt-auto flex items-baseline gap-2 border-t border-line pt-4 text-sm text-sand">
          {price ? (
            <>
              <span className="text-xs">{dict.rooms.from}</span>
              <span className="display text-2xl text-ivory">{price}</span>
              <span className="text-xs">{dict.rooms.perNight}</span>
            </>
          ) : (
            <span className="text-xs">{dict.rooms.priceOnRequest}</span>
          )}
        </p>
      </div>
    </Link>
  );
}

