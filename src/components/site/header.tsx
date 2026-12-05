import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { Suspense } from "react";
import { HeaderShell, HeaderWithPath } from "./header-shell";

export function SiteHeader({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const base = `/${locale}`;
  const links = [
    { href: `${base}/chambres`, label: dict.nav.rooms },
    { href: `${base}#services`, label: dict.nav.services },
    { href: `${base}#acces`, label: dict.nav.location },
    { href: `${base}/reservation/retrouver`, label: dict.nav.myBooking },
  ];
  const props = {
    home: base,
    links,
    bookHref: `${base}/reservation`,
    labels: { book: dict.nav.book, menu: dict.nav.menu, close: dict.nav.close },
  };
  return (
    <Suspense fallback={<HeaderShell {...props} overHero={false} />}>
      <HeaderWithPath {...props} />
    </Suspense>
  );
}
