import Link from "next/link";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { getRoomTypes, getServices, getSettings } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { formatTime } from "@/lib/booking/format";
import { whatsappLink } from "@/lib/booking/phone";
import { PLACEHOLDER_ABOUT, PLACEHOLDER_HERO } from "@/lib/placeholders";
import { BookingSearch } from "@/components/booking/booking-search";
import { RoomShowcase } from "@/components/rooms/room-showcase";
import { Reveal } from "@/components/ui/reveal";
import { PageTransition } from "@/components/ui/page-transition";
import { RoomImage } from "@/components/rooms/room-image";
import { SectionHeading } from "@/components/ui/section-heading";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);
  const [settings, rooms, services] = await Promise.all([getSettings(), getRoomTypes(), getServices()]);
  const featured = rooms.slice(0, 3);
  const heroPhoto = PLACEHOLDER_HERO;
  const wa = whatsappLink(settings.whatsapp_number, dict.whatsapp.defaultMessage);
  const checkIn = formatTime(settings.check_in_time);
  const checkOut = formatTime(settings.check_out_time);

  return (
    <PageTransition>
    <div>
      {/* Hero */}
      <section className="relative flex min-h-[100svh] flex-col justify-end overflow-hidden">
        <RoomImage src={heroPhoto} alt="" sizes="100vw" priority placeholderLabel={dict.rooms.photoSoon} />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(23_9_16/0.6)_0%,rgb(46_10_22/0.3)_42%,rgb(23_9_16/0.95)_100%)]" />
        <div className="relative mx-auto w-full max-w-7xl px-5 pb-10 pt-40 md:px-8 md:pb-16">
          <div className="max-w-3xl">
            <p className="eyebrow animate-rise">{dict.hero.eyebrow}</p>
            <h1 className="display animate-rise delay-1 mt-6 text-[2.6rem] leading-[1.05] text-ivory sm:text-6xl lg:text-7xl">
              {settings.tagline ?? dict.hero.title}
            </h1>
            <p className="animate-rise delay-2 mt-6 max-w-xl text-base text-sand md:text-lg">{dict.hero.subtitle}</p>
            <Link href={`/${locale}/chambres`} className="btn btn-outline animate-rise delay-3 mt-9">
              {dict.hero.cta}
            </Link>
          </div>
          <div className="animate-rise delay-3 mt-14">
            <BookingSearch locale={locale} horizonDays={settings.booking_horizon_days} />
          </div>
        </div>
      </section>

      {/* Rooms */}
      <section className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-36">
        <Reveal>
          <SectionHeading eyebrow={dict.rooms.eyebrow} title={dict.rooms.title} intro={dict.rooms.intro} />
        </Reveal>
        {featured.length > 0 ? (
          <>
            <div className="mt-20">
              <RoomShowcase rooms={featured} locale={locale} dict={dict} currency={settings.currency} />
            </div>
            {rooms.length > featured.length && (
              <div className="mt-14 text-center">
                <Link href={`/${locale}/chambres`} className="btn btn-outline">{dict.rooms.viewAll}</Link>
              </div>
            )}
          </>
        ) : (
          <Reveal className="velvet mx-auto mt-14 max-w-xl border border-gold/20 px-8 py-14 text-center">
            <p className="text-sand">{dict.rooms.empty}</p>
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold mt-8">
                <WhatsAppIcon size={16} /> {dict.rooms.emptyCta}
              </a>
            )}
          </Reveal>
        )}
      </section>

      {/* About */}
      <section className="section-cream">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-24 md:px-8 lg:grid-cols-2 lg:gap-20 lg:py-36">
          <Reveal image className="relative aspect-[4/5] lg:order-2">
            <div className="absolute inset-0">
              <RoomImage src={PLACEHOLDER_ABOUT} alt="" sizes="(min-width: 1024px) 50vw, 100vw" placeholderLabel={dict.rooms.photoSoon} />
            </div>
            <div className="pointer-events-none absolute inset-4 border border-gold/50" />
          </Reveal>
          <Reveal delay={120}>
            <p className="eyebrow">{settings.name}</p>
            <h2 className="display mt-4 text-4xl text-ivory md:text-5xl">{dict.hero.title}</h2>
            <span className="gold-rule mt-6" />
            <p className="mt-8 whitespace-pre-line text-sand">{settings.description ?? dict.hero.subtitle}</p>
            <Link href={`/${locale}/reservation`} className="btn mt-10 bg-wine text-cream hover:bg-wine-light">{dict.nav.book}</Link>
          </Reveal>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 md:px-8 md:py-32">
        <Reveal>
          <SectionHeading eyebrow={dict.services.eyebrow} title={dict.services.title} />
        </Reveal>
        {services.length > 0 ? (
          <ul className="mt-16 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {services.map((s) => (
              <li key={s.id} className="flex flex-col items-center gap-4 bg-ink px-6 py-10 text-center transition-colors duration-500 hover:bg-coal">
                <AmenityIcon name={s.icon} size={26} />
                <span className="text-sm uppercase tracking-[0.16em] text-ivory">{s.label}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mx-auto mt-12 max-w-xl text-center text-sand">{dict.services.empty}</p>
        )}
      </section>

      {/* Location & contact */}
      <section id="acces" className="velvet scroll-mt-24 border-t border-gold/15">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 py-24 md:px-8 lg:grid-cols-[1fr_1.2fr] lg:py-32">
          <div>
            <SectionHeading eyebrow={dict.location.eyebrow} title={dict.location.title} align="start" />
            <dl className="mt-12 space-y-7 text-sm">
              <div className="flex gap-4">
                <MapPin size={18} strokeWidth={1.25} className="mt-0.5 shrink-0 text-gold" />
                <div>
                  <dt className="label">{dict.location.address}</dt>
                  <dd className="text-ivory">{settings.address ? `${settings.address}${settings.city ? `, ${settings.city}` : ""}` : dict.location.soon}</dd>
                </div>
              </div>
              <div className="flex gap-4">
                <Phone size={18} strokeWidth={1.25} className="mt-0.5 shrink-0 text-gold" />
                <div>
                  <dt className="label">{dict.location.phone}</dt>
                  <dd className="text-ivory" dir="ltr">
                    {settings.phone ? <a className="hover:text-gold-light" href={`tel:${settings.phone.replace(/\s/g, "")}`}>{settings.phone}</a> : dict.location.soon}
                  </dd>
                </div>
              </div>
              {settings.email && (
                <div className="flex gap-4">
                  <Mail size={18} strokeWidth={1.25} className="mt-0.5 shrink-0 text-gold" />
                  <div>
                    <dt className="label">{dict.location.email}</dt>
                    <dd><a className="text-ivory hover:text-gold-light" href={`mailto:${settings.email}`}>{settings.email}</a></dd>
                  </div>
                </div>
              )}
              {(checkIn || checkOut) && (
                <div className="flex gap-4">
                  <Clock size={18} strokeWidth={1.25} className="mt-0.5 shrink-0 text-gold" />
                  <div className="space-y-1 text-ivory">
                    {checkIn && <p>{dict.location.checkIn} {checkIn}</p>}
                    {checkOut && <p>{dict.location.checkOut} {checkOut}</p>}
                  </div>
                </div>
              )}
            </dl>
            <div className="mt-12 flex flex-wrap gap-4">
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold">
                  <WhatsAppIcon size={16} /> {dict.whatsapp.button}
                </a>
              )}
              {settings.maps_url && (
                <a href={settings.maps_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                  {dict.location.openMap}
                </a>
              )}
            </div>
          </div>
          <div className="relative min-h-80 overflow-hidden border border-line">
            {/* Map of Bouzaréah (approximate area until the exact address is configured). */}
            <iframe
              title={dict.location.title}
              src={`https://www.google.com/maps?q=${encodeURIComponent(settings.address ? `${settings.address} ${settings.city ?? ""}` : "Bouzaréah, Alger")}&output=embed`}
              className="absolute inset-0 h-full w-full grayscale invert-[0.92] hue-rotate-180"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </section>
    </div>
    </PageTransition>
  );
}
