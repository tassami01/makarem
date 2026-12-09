import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import { getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { formatDate, formatMoney } from "@/lib/booking/format";
import { whatsappLink } from "@/lib/booking/phone";
import { provenPhoneFor } from "@/lib/booking/access";
import { getPublicReservation } from "@/lib/booking/service";
import type { ReservationStatus } from "@/lib/data/types";
import { LookupForm } from "@/components/booking/lookup-form";
import { SectionHeading } from "@/components/ui/section-heading";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { PageTransition } from "@/components/ui/page-transition";

export const metadata: Metadata = { title: "Ma réservation", robots: { index: false } };

type Props = PageProps<"/[locale]/reservation/[reference]">;

export default function ConfirmationPage({ params }: Props) {
  return (
    <PageTransition>
    <div className="mx-auto max-w-4xl px-5 pb-28 pt-32 md:px-8 md:pt-40">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <Confirmation params={params} />
      </Suspense>
    </div>
    </PageTransition>
  );
}

const STATUS_TONE: Record<ReservationStatus, "ok" | "wait" | "bad"> = {
  pending: "wait",
  confirmed: "ok",
  checked_in: "ok",
  checked_out: "ok",
  rejected: "bad",
  cancelled: "bad",
  no_show: "bad",
};

async function Confirmation({ params }: { params: Props["params"] }) {
  const { locale: raw, reference: rawRef } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);
  const reference = decodeURIComponent(rawRef).toUpperCase();

  const phone = await provenPhoneFor(reference);
  const reservation = phone ? await getPublicReservation(reference, phone) : null;

  if (!reservation) {
    return (
      <div className="mx-auto max-w-xl">
        <SectionHeading as="h1" eyebrow={dict.nav.myBooking} title={dict.confirmation.lookupTitle} intro={dict.confirmation.lookupIntro} align="start" />
        <div className="mt-12">
          <LookupForm locale={locale} reference={reference} />
        </div>
      </div>
    );
  }

  const settings = await getSettings();
  const tone = STATUS_TONE[reservation.status];
  const StatusIcon = tone === "ok" ? CheckCircle2 : tone === "bad" ? XCircle : Clock3;
  const wa = whatsappLink(settings.whatsapp_number, dict.whatsapp.bookingMessage(reservation.reference));
  const money = (n: number | null) => formatMoney(n, reservation.currency, locale) ?? "—";

  return (
    <>
      <div className="text-center">
        <StatusIcon size={44} strokeWidth={1} className={`mx-auto ${tone === "ok" ? "text-success" : tone === "bad" ? "text-danger" : "text-gold"}`} />
        <h1 className="headline mt-6 text-4xl text-ivory md:text-5xl">
          {reservation.status === "pending" ? dict.confirmation.title : dict.status[reservation.status]}
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-sand">{dict.confirmation.nextSteps[reservation.status]}</p>
      </div>

      <div className="card glass mt-14 overflow-hidden">
        <div className="grid gap-px bg-line sm:grid-cols-2">
          <div className="bg-coal/90 p-6 md:p-8">
            <p className="label">{dict.confirmation.reference}</p>
            <p className="display text-3xl tracking-[0.12em] text-wine" dir="ltr">{reservation.reference}</p>
            <p className="mt-2 text-xs text-mist">{dict.confirmation.intro}</p>
          </div>
          <div className="bg-coal/90 p-6 md:p-8">
            <p className="label">{dict.confirmation.status}</p>
            <p className={`inline-flex items-center gap-2 text-lg ${tone === "ok" ? "text-success" : tone === "bad" ? "text-danger" : "text-warning"}`}>
              <StatusIcon size={18} strokeWidth={1.5} /> {dict.status[reservation.status]}
            </p>
          </div>
        </div>

        <dl className="divide-y divide-line px-6 text-sm md:px-8">
          <Row label={dict.booking.room} value={reservation.room ? `${reservation.room.title} · n° ${reservation.room.label} · ${reservation.room_type.name}` : reservation.room_type.name} />
          <Row
            label={dict.confirmation.stay}
            value={`${dict.booking.from} ${formatDate(reservation.check_in, locale)} ${dict.booking.to} ${formatDate(reservation.check_out, locale)} · ${dict.search.nights(reservation.nights)}`}
          />
          <Row label={dict.booking.guests} value={dict.search.guestsSummary(reservation.adults, reservation.children)} />
          <Row
            label={dict.confirmation.customer}
            value={[reservation.guest_name, reservation.guest_phone, reservation.guest_email].filter(Boolean).join(" · ")}
          />
          {reservation.arrival_window && dict.booking.arrivalOptions[reservation.arrival_window] && (
            <Row label={dict.booking.arrival} value={dict.booking.arrivalOptions[reservation.arrival_window]} />
          )}
          {reservation.customer_note && <Row label={dict.booking.requests} value={reservation.customer_note} />}
        </dl>

        <div className="border-t border-line px-6 py-6 md:px-8">
          {reservation.total_amount === null ? (
            <p className="flex items-baseline justify-between gap-4">
              <span className="text-xs uppercase tracking-[0.18em] text-sand">{dict.confirmation.total}</span>
              <span className="text-end text-sm text-ivory">{dict.booking.priceByHotel}</span>
            </p>
          ) : (
          <>
          <p className="label">{dict.booking.priceDetail}</p>
          <ul className="space-y-2 text-sm">
            {reservation.nightly_prices.map((n) => (
              <li key={n.date} className="flex justify-between gap-4 text-sand">
                <span>{dict.booking.night} {formatDate(n.date, locale, "short")}</span>
                <span className="tabular-nums text-ivory">{money(Number(n.price))}</span>
              </li>
            ))}
          </ul>
          <p className="mt-5 flex items-baseline justify-between border-t border-line pt-5">
            <span className="text-xs uppercase tracking-[0.18em] text-sand">{dict.confirmation.total}</span>
            <span className="display text-3xl text-wine tabular-nums">{money(reservation.total_amount)}</span>
          </p>
          </>
          )}
        </div>
      </div>

      {wa && (
        <div className="mt-10 text-center">
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold">
            <WhatsAppIcon size={16} /> {dict.confirmation.contactUs}
          </a>
        </div>
      )}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
      <dt className="text-xs uppercase tracking-[0.18em] text-mist">{label}</dt>
      <dd className="text-ivory">{value}</dd>
    </div>
  );
}
