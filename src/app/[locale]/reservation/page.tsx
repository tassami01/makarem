import type { Metadata } from "next";
import { Suspense } from "react";
import { getRooms, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { whatsappLink } from "@/lib/booking/phone";
import { BookingWizard } from "@/components/booking/booking-wizard";
import { Headline } from "@/components/ui/headline";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { PageTransition } from "@/components/ui/page-transition";

export const metadata: Metadata = { title: "Réservation" };

type Props = PageProps<"/[locale]/reservation">;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}
function isoOrUndefined(v: string | undefined) {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}
function intOr(v: string | undefined, fallback: number) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 20 ? n : fallback;
}

export default async function BookingPage({ params, searchParams }: Props) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);

  return (
    <PageTransition>
    <div className="mx-auto max-w-7xl px-5 pb-28 pt-32 md:px-8 md:pt-40">
      <p className="eyebrow animate-rise">{dict.nav.book}</p>
      <Headline as="h1" a={dict.booking.title} className="animate-rise delay-1 mt-5 text-5xl text-ivory md:text-6xl" />
      <div className="mt-12">
        <Suspense fallback={<div className="min-h-[60vh]" />}>
          <Wizard locale={locale} searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
    </PageTransition>
  );
}

async function Wizard({ locale, searchParams }: { locale: Locale; searchParams: Props["searchParams"] }) {
  const dict = getDictionary(locale);
  const [sp, rooms, settings] = await Promise.all([searchParams, getRooms(), getSettings()]);
  const bookable = rooms.filter((r) => r.base_price !== null && !r.under_maintenance);

  if (bookable.length === 0) {
    const wa = whatsappLink(settings.whatsapp_number, dict.whatsapp.defaultMessage);
    return (
      <div className="card glass max-w-xl px-8 py-12">
        <p className="text-sand">{dict.rooms.empty}</p>
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold mt-8">
            <WhatsAppIcon size={16} /> {dict.rooms.emptyCta}
          </a>
        )}
      </div>
    );
  }

  const checkIn = isoOrUndefined(one(sp.arrivee));
  const checkOut = isoOrUndefined(one(sp.depart));
  return (
    <BookingWizard
      locale={locale}
      rooms={bookable}
      currency={settings.currency}
      horizonDays={settings.booking_horizon_days}
      policies={settings.policies}
      initial={{
        roomSlug: one(sp.chambre),
        checkIn,
        checkOut: checkIn && checkOut && checkOut > checkIn ? checkOut : undefined,
        adults: Math.max(1, intOr(one(sp.adultes), 2)),
        children: intOr(one(sp.enfants), 0),
      }}
    />
  );
}
