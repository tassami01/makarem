import type { Metadata } from "next";
import { Suspense } from "react";
import { getCategories, getRooms, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { whatsappLink } from "@/lib/booking/phone";
import { RoomCard } from "@/components/rooms/room-card";
import { roomStyles } from "@/lib/data/styles";
import { Reveal } from "@/components/ui/reveal";
import { PageTransition } from "@/components/ui/page-transition";
import { Headline } from "@/components/ui/headline";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

export const metadata: Metadata = { title: "Chambres" };

type Props = PageProps<"/[locale]/chambres">;

export default async function RoomsPage({ params, searchParams }: Props) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);

  return (
    <PageTransition>
      <div className="mx-auto max-w-7xl px-5 pb-28 pt-32 md:px-8 md:pt-40">
        <div className="grid items-end gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="eyebrow animate-rise">{dict.rooms.eyebrow}</p>
            <Headline as="h1" a={dict.home.featuredTitleA} accent={dict.home.featuredAccent} className="animate-rise delay-1 mt-5 text-5xl text-ivory md:text-7xl" />
          </div>
          <p className="animate-rise delay-2 max-w-md text-sand">{dict.rooms.intro}</p>
        </div>
        <Suspense fallback={<div className="min-h-[60vh]" />}>
          <RoomsList locale={locale} searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

async function RoomsList({ locale, searchParams }: { locale: Locale; searchParams: Props["searchParams"] }) {
  const dict = getDictionary(locale);
  const [sp, rooms, categories, settings] = await Promise.all([searchParams, getRooms(), getCategories(), getSettings()]);
  const wanted = typeof sp.categorie === "string" ? sp.categorie : undefined;
  const active = categories.find((c) => c.slug === wanted);
  const styles = roomStyles(rooms);
  const shown = active ? styles.filter((s) => s.room.category.id === active.id) : styles;
  const wa = whatsappLink(settings.whatsapp_number, dict.whatsapp.defaultMessage);
  const base = `/${locale}/chambres`;

  if (rooms.length === 0) {
    return (
      <div className="card glass mx-auto mt-16 max-w-xl px-8 py-14 text-center">
        <p className="text-sand">{dict.rooms.empty}</p>
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold mt-8">
            <WhatsAppIcon size={16} /> {dict.rooms.emptyCta}
          </a>
        )}
      </div>
    );
  }

  return (
    <>

      {active?.description && <p className="mt-10 max-w-2xl text-sand">{active.description}</p>}

      {shown.length > 0 ? (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s, i) => (
            <Reveal as="li" key={s.room.category.id} delay={(i % 3) * 90}>
              <RoomCard room={s.room} count={s.count} minPrice={s.minPrice} locale={locale} dict={dict} currency={settings.currency} priority={i < 3} />
            </Reveal>
          ))}
        </ul>
      ) : (
        <p className="card glass mt-10 px-8 py-12 text-center text-sand">{dict.rooms.noneInCategory}</p>
      )}
    </>
  );
}
