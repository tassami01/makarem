import Link from "next/link";
import { cacheLife } from "next/cache";
import { Mail, MapPin, Phone } from "lucide-react";
import { getSettings } from "@/lib/data/catalog";
import { whatsappLink } from "@/lib/booking/phone";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { Logo } from "./logo";
import { WhatsAppIcon } from "./whatsapp-icon";

async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function SiteFooter({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const s = await getSettings();
  const base = `/${locale}`;
  const wa = whatsappLink(s.whatsapp_number, dict.whatsapp.defaultMessage);
  const year = await currentYear();

  return (
    <footer className="border-t border-line bg-night">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:grid-cols-[1.4fr_1fr_1fr] md:px-8 md:py-20">
        <div>
          <Logo href={base} />
          <p className="mt-6 max-w-xs text-sm text-sand">{s.tagline ?? dict.footer.tagline}</p>
        </div>

        <div>
          <h2 className="eyebrow mb-5">{dict.footer.explore}</h2>
          <ul className="space-y-3 text-sm">
            <li><Link className="text-sand transition-colors hover:text-gold-light" href={`${base}/chambres`}>{dict.nav.rooms}</Link></li>
            <li><Link className="text-sand transition-colors hover:text-gold-light" href={`${base}/reservation`}>{dict.nav.book}</Link></li>
            <li><Link className="text-sand transition-colors hover:text-gold-light" href={`${base}/reservation/retrouver`}>{dict.nav.myBooking}</Link></li>
            <li><Link className="text-sand transition-colors hover:text-gold-light" href={`${base}#acces`}>{dict.nav.location}</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="eyebrow mb-5">{dict.footer.contact}</h2>
          <ul className="space-y-3 text-sm text-sand">
            {s.address && (
              <li className="flex gap-3"><MapPin size={16} strokeWidth={1.25} className="mt-1 shrink-0 text-gold" /><span>{s.address}{s.city ? `, ${s.city}` : ""}</span></li>
            )}
            {s.phone && (
              <li className="flex gap-3"><Phone size={16} strokeWidth={1.25} className="mt-1 shrink-0 text-gold" /><a className="hover:text-gold-light" href={`tel:${s.phone.replace(/\s/g, "")}`} dir="ltr">{s.phone}</a></li>
            )}
            {s.email && (
              <li className="flex gap-3"><Mail size={16} strokeWidth={1.25} className="mt-1 shrink-0 text-gold" /><a className="hover:text-gold-light" href={`mailto:${s.email}`}>{s.email}</a></li>
            )}
            {wa && (
              <li className="flex gap-3"><WhatsAppIcon size={16} className="mt-1 shrink-0 text-gold" /><a className="hover:text-gold-light" href={wa} target="_blank" rel="noopener noreferrer">{dict.whatsapp.button}</a></li>
            )}
            {!s.address && !s.phone && !s.email && !wa && <li>{dict.location.soon}</li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-7xl px-5 py-6 text-xs text-mist md:px-8">
          © {year} {s.name}. {dict.footer.rights}
        </p>
      </div>
    </footer>
  );
}
