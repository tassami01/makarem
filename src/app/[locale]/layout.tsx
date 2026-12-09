import type { Metadata, Viewport } from "next";
import { displayFont as display, sansFont as sans } from "../fonts";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { isLocale, locales, localeDirection } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { WhatsAppFloat } from "@/components/site/whatsapp-float";
import { MetaPixel } from "@/components/analytics/meta-pixel";
import { Suspense } from "react";
import "../globals.css";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const dict = getDictionary(isLocale(locale) ? locale : "fr");
  return {
    title: { default: dict.meta.title, template: "%s · MAKAREM" },
    description: dict.meta.description,
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  };
}

export const viewport: Viewport = { themeColor: "#f8f2e7" };

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);

  return (
    <html lang={locale} dir={localeDirection[locale]} className={`site ${display.variable} ${sans.variable}`}>
      <body className="min-h-dvh text-ivory">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-wine focus:px-4 focus:py-2 focus:text-cream">
          Aller au contenu
        </a>
        <ViewTransition name="site-header">
          <SiteHeader locale={locale} dict={dict} />
        </ViewTransition>
        <main id="contenu">{children}</main>
        <SiteFooter locale={locale} dict={dict} />
        <WhatsAppFloat dict={dict} />
        <Suspense fallback={null}>
          <MetaPixel />
        </Suspense>
      </body>
    </html>
  );
}
