import Link from "next/link";
import { BadgeCheck, CalendarCheck2, Clock, CreditCard, DoorOpen, Mail, MapPin, Phone, Users } from "lucide-react";
import { getCategories, getRooms, getServices, getSettings, storageUrl } from "@/lib/data/catalog";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { formatMoney, formatTime } from "@/lib/booking/format";
import { whatsappLink } from "@/lib/booking/phone";
import { BookingSearch } from "@/components/booking/booking-search";
import { RoomCard } from "@/components/rooms/room-card";
import { roomStyles } from "@/lib/data/styles";
import { RoomImage } from "@/components/rooms/room-image";
import { GalleryGrid } from "@/components/rooms/gallery-grid";
import { Testimonials } from "@/components/site/testimonials";
import { Reveal } from "@/components/ui/reveal";
import { PageTransition } from "@/components/ui/page-transition";
import { Headline } from "@/components/ui/headline";
import { ArrowBadge } from "@/components/ui/arrow-badge";
import { CountUp } from "@/components/ui/count-up";
import { Parallax } from "@/components/ui/parallax";
import { BrandBackdrop } from "@/components/ui/brand-backdrop";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

const WHY_ICONS = [DoorOpen, CalendarCheck2, BadgeCheck, CreditCard];

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "fr";
  const dict = getDictionary(locale);
  const h = dict.home;
  const [settings, rooms, categories, services] = await Promise.all([getSettings(), getRooms(), getCategories(), getServices()]);

  const roomPhotos = rooms.flatMap((r) => r.photos.map((p) => ({ ...p, caption: r.title })));
  const heroUrl = storageUrl(settings.hero_image) ?? roomPhotos[0]?.url ?? null;
  const aboutPhotos = roomPhotos.filter((p) => p.url !== heroUrl).slice(0, 2);
  const featured = roomStyles(rooms).filter((x) => x.count > 0).slice(0, 6);
  const wa = whatsappLink(settings.whatsapp_number, dict.whatsapp.defaultMessage);
  const checkIn = formatTime(settings.check_in_time);
  const checkOut = formatTime(settings.check_out_time);

  // Key figures: the hotel's own (admin), otherwise facts computed from the database.
  const stats =
    settings.highlights.length > 0
      ? settings.highlights.slice(0, 4)
      : [
          rooms.length > 0 ? { value: String(rooms.length), label: h.stats.rooms } : null,
          categories.length > 0 ? { value: String(categories.length), label: h.stats.categories } : null,
          rooms.length > 0 ? { value: String(Math.max(...rooms.map((r) => r.capacity))), label: h.stats.capacity } : null,
          { value: "24/7", label: h.stats.online },
        ].filter((s): s is { value: string; label: string } => s !== null);

  return (
    <PageTransition>
      <div>
        {/* ───────── Hero: one large rounded photo with glass panels ───────── */}
        <section className="px-3 pt-3 md:px-5 md:pt-4">
          <div className="relative isolate flex min-h-[94svh] flex-col overflow-hidden rounded-[2.25rem] md:rounded-[2.75rem]">
            {heroUrl ? (
              <Parallax strength={50}>
                <RoomImage src={heroUrl} alt="" sizes="100vw" priority placeholderLabel={dict.rooms.photoSoon} />
              </Parallax>
            ) : (
              <BrandBackdrop />
            )}
            <div className="absolute inset-0 -z-0 bg-[linear-gradient(180deg,rgb(34_7_15/0.45)_0%,rgb(34_7_15/0.05)_35%,rgb(34_7_15/0.25)_60%,rgb(34_7_15/0.85)_100%)]" />
            <div className="absolute inset-0 -z-0 bg-[linear-gradient(90deg,rgb(34_7_15/0.6)_0%,rgb(34_7_15/0.25)_40%,transparent_65%)]" />

            <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-5 pb-8 pt-32 md:px-10 md:pb-10">
              <div className="grid items-end gap-8 lg:block">
                <div>
                  <p className="animate-rise inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[0.68rem] uppercase tracking-[0.22em] text-[#f8f2e7] backdrop-blur">
                    <MapPin size={13} strokeWidth={1.5} /> {dict.hero.eyebrow}
                  </p>
                  <Headline
                    as="h1"
                    a={h.titleA}
                    accent={h.titleAccent}
                    b={h.titleB}
                    className="hero-head animate-rise delay-1 mt-6 max-w-3xl text-[2.9rem] text-[#f8f2e7] sm:text-7xl lg:text-[5.4rem]"
                  />
                </div>
                <div className="glass-dark animate-rise delay-2 rounded-[1.75rem] p-6 md:p-7 lg:absolute lg:end-10 lg:top-28 lg:w-[360px]">
                  <p className="text-[0.95rem] leading-relaxed text-[#f8f2e7]/90">{settings.tagline ?? h.panel}</p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href={`/${locale}/reservation`} className="btn btn-light pe-7 ps-6">
                      {h.cta}
                      <ArrowBadge />
                    </Link>
                    <Link href={`/${locale}/chambres`} className="btn btn-glass">
                      {h.discover}
                    </Link>
                  </div>
                </div>
              </div>
              <div className="animate-rise delay-3 mt-8">
                <BookingSearch locale={locale} horizonDays={settings.booking_horizon_days} />
              </div>
            </div>
          </div>
        </section>

        {/* ───────── Glass statistics strip ───────── */}
        {stats.length > 0 && (
          <section className="relative z-10 mx-auto -mt-2 max-w-6xl px-5 pt-10 md:px-8">
            <Reveal>
              <dl className={`glass grid grid-cols-2 gap-y-6 rounded-[2rem] px-6 py-7 md:px-10 ${stats.length >= 4 ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
                {stats.map((s, i) => (
                  <div key={s.label} className={`px-2 md:px-6 ${i > 0 ? "md:border-s md:border-line" : ""}`}>
                    <dt className="sr-only">{s.label}</dt>
                    <dd>
                      <span className="display block text-4xl text-wine md:text-5xl"><CountUp value={s.value} /></span>
                      <span className="mt-1 block text-xs uppercase tracking-[0.14em] text-sand">{s.label}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          </section>
        )}

        {/* ───────── Presentation (asymmetric) ───────── */}
        <section className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-32">
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
            <Reveal>
              <p className="eyebrow">{h.aboutEyebrow}</p>
              <Headline a={h.aboutTitleA} accent={settings.name || h.aboutAccent} className="mt-5 text-5xl text-ivory md:text-6xl" />
              <p className="mt-8 max-w-xl whitespace-pre-line text-[1.02rem] leading-relaxed text-sand">{settings.description ?? h.aboutFallback}</p>
              <div className="mt-10 flex flex-wrap gap-3">
                <Link href={`/${locale}/chambres`} className="btn btn-gold pe-7 ps-6">
                  {h.discover}
                  <ArrowBadge />
                </Link>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                    <WhatsAppIcon size={15} /> {dict.whatsapp.short}
                  </a>
                )}
              </div>
            </Reveal>
            <div className="relative grid grid-cols-[1.25fr_1fr] gap-4">
              <Reveal image className="relative aspect-[3/4] overflow-hidden rounded-[2rem]">
                <div className="absolute inset-0">
                  {aboutPhotos[0] ? (
                    <RoomImage src={aboutPhotos[0].url} alt={aboutPhotos[0].alt ?? aboutPhotos[0].caption} sizes="(min-width: 1024px) 30vw, 55vw" placeholderLabel={dict.rooms.photoSoon} />
                  ) : (
                    <BrandBackdrop />
                  )}
                </div>
              </Reveal>
              <div className="flex flex-col gap-4 pt-16">
                <Reveal image delay={120} className="relative aspect-square overflow-hidden rounded-[2rem]">
                  <div className="absolute inset-0">
                    {aboutPhotos[1] ? (
                      <RoomImage src={aboutPhotos[1].url} alt={aboutPhotos[1].alt ?? aboutPhotos[1].caption} sizes="(min-width: 1024px) 25vw, 45vw" placeholderLabel={dict.rooms.photoSoon} />
                    ) : (
                      <BrandBackdrop monogram={false} />
                    )}
                  </div>
                </Reveal>
                {(checkIn || checkOut) && (
                  <Reveal delay={200} className="card glass p-5">
                    <Clock size={18} strokeWidth={1.25} className="text-gold" />
                    {checkIn && <p className="mt-3 text-sm text-ivory">{dict.location.checkIn} <strong className="font-medium">{checkIn}</strong></p>}
                    {checkOut && <p className="text-sm text-ivory">{dict.location.checkOut} <strong className="font-medium">{checkOut}</strong></p>}
                  </Reveal>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ───────── Categories ───────── */}
        {categories.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pb-24 md:px-8 md:pb-32">
            <Reveal className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="eyebrow">{h.categoriesEyebrow}</p>
                <Headline a={h.categoriesTitleA} accent={h.categoriesAccent} className="mt-5 max-w-2xl text-5xl text-ivory md:text-6xl" />
              </div>
              <p className="max-w-sm text-sand">{dict.rooms.intro}</p>
            </Reveal>
            <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((c, i) => {
                const price = formatMoney(c.from_price, settings.currency, locale);
                return (
                  <Reveal as="li" key={c.id} delay={(i % 3) * 90} className={categorySpan(i, categories.length)}>
                    <Link href={`/${locale}/chambres?categorie=${c.slug}`} className="group on-dark relative flex h-full min-h-72 flex-col justify-end overflow-hidden rounded-[2rem] p-6 md:p-7">
                      <div className="zoom absolute inset-0">
                        <div className="absolute inset-0">
                          {c.cover ? <RoomImage src={c.cover.url} alt={c.cover.alt ?? c.name} sizes="(min-width: 1024px) 33vw, 50vw" placeholderLabel="" /> : <BrandBackdrop monogram={false} />}
                        </div>
                      </div>
                      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_30%,rgb(34_7_15/0.85))]" />
                      <span className="glass-dark absolute start-5 top-5 rounded-full px-3 py-1 text-[0.62rem] uppercase tracking-[0.18em]">{dict.rooms.count(c.rooms)}</span>
                      <span className="glass-dark absolute end-5 top-5 inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-500 group-hover:-rotate-45">→</span>
                      <div className="relative">
                        <h3 className={`display text-[#f8f2e7] ${i === 0 ? "text-4xl md:text-5xl" : "text-3xl"}`}>{c.name}</h3>
                        {c.description && <p className="mt-2 line-clamp-2 max-w-sm text-sm text-[#f8f2e7]/80">{c.description}</p>}
                        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#f8f2e7]/85">
                          <span className="inline-flex items-center gap-1.5"><Users size={14} strokeWidth={1.25} />{dict.rooms.people(c.capacity)}</span>
                          {price ? <span>{dict.rooms.from} <strong className="font-display text-lg font-medium text-[#e2c68e]">{price}</strong></span> : <span className="text-[#f8f2e7]/60">{dict.rooms.priceOnRequest}</span>}
                        </p>
                      </div>
                    </Link>
                  </Reveal>
                );
              })}
            </ul>
          </section>
        )}

        {/* ───────── Featured rooms ───────── */}
        <section className="bg-night/70 py-24 md:py-32">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <Reveal className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="eyebrow">{h.featuredEyebrow}</p>
                <Headline a={h.featuredTitleA} accent={h.featuredAccent} className="mt-5 text-5xl text-ivory md:text-6xl" />
              </div>
              {rooms.length > 0 && (
                <Link href={`/${locale}/chambres`} className="btn btn-outline pe-7 ps-6">
                  {dict.rooms.viewAll}
                  <ArrowBadge />
                </Link>
              )}
            </Reveal>
            {featured.length > 0 ? (
              <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {featured.map((x, i) => (
                  <Reveal as="li" key={x.room.category.id} delay={(i % 3) * 90}>
                    <RoomCard room={x.room} count={x.count} minPrice={x.minPrice} locale={locale} dict={dict} currency={settings.currency} />
                  </Reveal>
                ))}
              </ul>
            ) : (
              <Reveal className="card glass mx-auto mt-14 max-w-xl px-8 py-12 text-center">
                <p className="text-sand">{dict.rooms.empty}</p>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold mt-8">
                    <WhatsAppIcon size={16} /> {dict.rooms.emptyCta}
                  </a>
                )}
              </Reveal>
            )}
          </div>
        </section>

        {/* ───────── Services ───────── */}
        <section id="services" className="mx-auto max-w-7xl scroll-mt-28 px-5 py-24 md:px-8 md:py-32">
          <div className="grid gap-12 lg:grid-cols-[1fr_1.5fr] lg:gap-20">
            <Reveal>
              <p className="eyebrow">{dict.services.eyebrow}</p>
              <Headline a={dict.services.title} className="mt-5 text-5xl text-ivory md:text-6xl" />
            </Reveal>
            {services.length > 0 ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {services.map((s, i) => (
                  <Reveal as="li" key={s.id} delay={(i % 3) * 70} className="card card-hover flex flex-col gap-5 p-6">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-wine text-[#f8f2e7]">
                      <AmenityIcon name={s.icon} label={s.label} size={20} className="text-[#f8f2e7]" />
                    </span>
                    <span className="text-sm text-ivory">{s.label}</span>
                  </Reveal>
                ))}
              </ul>
            ) : (
              <p className="self-end text-sand">{dict.services.empty}</p>
            )}
          </div>
        </section>

        {/* ───────── Why MAKAREM (facts about the booking platform only) ───────── */}
        <section className="mx-auto max-w-7xl px-5 pb-24 md:px-8 md:pb-32">
          <Reveal className="text-center">
            <p className="eyebrow">{h.whyEyebrow}</p>
            <Headline a={h.whyTitleA} accent={h.whyAccent} className="mt-5 text-5xl text-ivory md:text-6xl" />
          </Reveal>
          <ul className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {h.why.map((w, i) => {
              const Icon = WHY_ICONS[i] ?? BadgeCheck;
              return (
                <Reveal as="li" key={w.title} delay={i * 90} className={`card glass p-7 ${i % 2 === 1 ? "lg:mt-10" : ""}`}>
                  <span className="display text-sm text-mist">0{i + 1}</span>
                  <Icon size={26} strokeWidth={1.1} className="mt-6 text-gold" />
                  <h3 className="display mt-5 text-2xl text-ivory">{w.title}</h3>
                  <p className="mt-3 text-sm text-sand">{w.text}</p>
                </Reveal>
              );
            })}
          </ul>
        </section>

        {/* ───────── Gallery (real photos only) ───────── */}
        {roomPhotos.length >= 3 && (
          <section className="mx-auto max-w-7xl px-5 pb-24 md:px-8 md:pb-32">
            <Reveal className="mb-12">
              <p className="eyebrow">{h.galleryEyebrow}</p>
              <Headline a={h.galleryTitleA} accent={h.galleryAccent} className="mt-5 text-5xl text-ivory md:text-6xl" />
            </Reveal>
            <Reveal>
              <GalleryGrid photos={roomPhotos.slice(0, 8)} labels={{ previous: dict.rooms.previous, next: dict.rooms.next, close: dict.rooms.closeGallery, open: dict.rooms.openGallery }} />
            </Reveal>
          </section>
        )}

        {/* ───────── Testimonials (entered by the hotel) ───────── */}
        {settings.testimonials.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pb-24 md:px-8 md:pb-32">
            <Reveal className="mb-12">
              <p className="eyebrow">{h.testimonialsEyebrow}</p>
              <Headline a={h.testimonialsTitleA} accent={h.testimonialsAccent} className="mt-5 text-5xl text-ivory md:text-6xl" />
            </Reveal>
            <Testimonials items={settings.testimonials} labels={{ previous: dict.rooms.previous, next: dict.rooms.next }} />
          </section>
        )}

        {/* ───────── Dark CTA banner ───────── */}
        <section className="px-3 pb-24 md:px-5 md:pb-32">
          <Reveal className="on-dark velvet-light relative mx-auto max-w-7xl overflow-hidden rounded-[2.5rem] px-7 py-16 md:px-16 md:py-20">
            <span aria-hidden="true" className="display pointer-events-none absolute -end-6 -top-16 select-none text-[16rem] leading-none text-gold/10">M</span>
            <div className="relative grid items-end gap-10 lg:grid-cols-[1.5fr_1fr]">
              <div>
                <Headline a={h.ctaTitleA} accent={h.ctaAccent} className="text-5xl text-ivory md:text-6xl" />
                <p className="mt-6 max-w-lg text-sand">{h.ctaText}</p>
              </div>
              <div className="flex flex-wrap gap-3 lg:justify-end">
                <Link href={`/${locale}/reservation`} className="btn btn-light pe-7 ps-6">
                  {h.cta}
                  <ArrowBadge />
                </Link>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                    <WhatsAppIcon size={15} /> {dict.whatsapp.short}
                  </a>
                )}
              </div>
            </div>
          </Reveal>
        </section>

        {/* ───────── Location & contact ───────── */}
        <section id="acces" className="mx-auto max-w-7xl scroll-mt-28 px-5 pb-24 md:px-8 md:pb-32">
          <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
            <Reveal className="card glass p-7 md:p-10">
              <p className="eyebrow">{dict.location.eyebrow}</p>
              <Headline a={dict.location.title} className="mt-5 text-5xl text-ivory" />
              <dl className="mt-10 space-y-6 text-sm">
                <ContactRow icon={<MapPin size={17} strokeWidth={1.4} />} label={dict.location.address}>
                  {settings.address ? `${settings.address}${settings.city ? `, ${settings.city}` : ""}` : dict.location.soon}
                </ContactRow>
                <ContactRow icon={<Phone size={17} strokeWidth={1.4} />} label={dict.location.phone}>
                  {settings.phone ? <a dir="ltr" className="hover:text-gold" href={`tel:${settings.phone.replace(/\s/g, "")}`}>{settings.phone}</a> : dict.location.soon}
                </ContactRow>
                {settings.email && (
                  <ContactRow icon={<Mail size={17} strokeWidth={1.4} />} label={dict.location.email}>
                    <a className="hover:text-gold" href={`mailto:${settings.email}`}>{settings.email}</a>
                  </ContactRow>
                )}
              </dl>
              <div className="mt-10 flex flex-wrap gap-3">
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold">
                    <WhatsAppIcon size={15} /> {dict.whatsapp.button}
                  </a>
                )}
                {settings.maps_url && (
                  <a href={settings.maps_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                    {dict.location.openMap}
                  </a>
                )}
              </div>
            </Reveal>
            <Reveal delay={120} className="relative min-h-96 overflow-hidden rounded-[2rem] border border-line">
              {/* Map of Bouzaréah (approximate area until the exact address is configured). */}
              <iframe
                title={dict.location.title}
                src={`https://www.google.com/maps?q=${encodeURIComponent(settings.address ? `${settings.address} ${settings.city ?? ""}` : "Bouzaréah, Alger")}&output=embed`}
                className="absolute inset-0 h-full w-full sepia-[0.25]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </Reveal>
          </div>
        </section>
      </div>
    </PageTransition>
  );
}

/** Asymmetric category grid on 3 columns that always ends with a full row. */
function categorySpan(i: number, n: number) {
  if (n < 3) return "";
  if (i === 0) return "lg:row-span-2";
  const rest = n % 3; // with the first card taking 2 cells
  if (i === n - 1 && rest === 0) return "lg:col-span-3 lg:min-h-64";
  if (i === n - 1 && rest === 1) return "lg:col-span-2";
  return "";
}

function ContactRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wine/8 text-wine">{icon}</span>
      <div>
        <dt className="label mb-1">{label}</dt>
        <dd className="text-ivory">{children}</dd>
      </div>
    </div>
  );
}
