import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { LookupForm } from "@/components/booking/lookup-form";
import { SectionHeading } from "@/components/ui/section-heading";
import { PageTransition } from "@/components/ui/page-transition";

export const metadata: Metadata = { title: "Retrouver ma réservation", robots: { index: false } };

export default async function LookupPage({ params }: PageProps<"/[locale]/reservation/retrouver">) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);
  return (
    <PageTransition>
    <div className="mx-auto max-w-xl px-5 pb-28 pt-36 md:px-8 md:pt-44">
      <SectionHeading as="h1" eyebrow={dict.nav.myBooking} title={dict.confirmation.lookupTitle} intro={dict.confirmation.lookupIntro} align="start" />
      <div className="card glass mt-12 p-7 md:p-9">
        <LookupForm locale={locale} />
      </div>
    </div>
    </PageTransition>
  );
}
