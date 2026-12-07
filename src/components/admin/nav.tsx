"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BedDouble, BookOpen, CalendarRange, ConciergeBell, ExternalLink, Plus, Settings, Wallet } from "lucide-react";

export const ADMIN_NAV = [
  { href: "/admin", label: "Réception", icon: ConciergeBell, exact: true },
  { href: "/admin/calendrier", label: "Calendrier", icon: CalendarRange },
  { href: "/admin/reservations", label: "Réservations", icon: BookOpen },
  { href: "/admin/reservations/nouvelle", label: "Nouvelle réservation", icon: Plus, exact: true },
  { href: "/admin/finances", label: "Finances", icon: Wallet },
  { href: "/admin/chambres", label: "Gestion des chambres", icon: BedDouble },
  { href: "/admin/reglages", label: "Réglages", icon: Settings },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  if (href === "/admin/reservations") return pathname.startsWith(href) && pathname !== "/admin/reservations/nouvelle";
  return pathname.startsWith(href);
}

export function AdminNavLinks({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  return (
    <>
      {ADMIN_NAV.map(({ href, label, icon: Icon, exact }) => {
        const active = isActive(pathname, href, exact);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 border-s-2 px-4 py-3 text-[0.78rem] uppercase tracking-[0.14em] transition-colors ${
              active ? "border-gold bg-gold/10 text-gold-light" : "border-transparent text-sand hover:bg-ivory/5 hover:text-ivory"
            } ${compact ? "shrink-0 border-s-0 border-b-2" : ""}`}
          >
            <Icon size={17} strokeWidth={1.4} />
            <span className={compact ? "hidden sm:inline" : ""}>{label}</span>
          </Link>
        );
      })}
    </>
  );
}

/** Fallback while the current path is read (static shell). */
export function AdminNavStatic({ compact = false }: { compact?: boolean }) {
  return (
    <>
      {ADMIN_NAV.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={`flex items-center gap-3 border-s-2 border-transparent px-4 py-3 text-[0.78rem] uppercase tracking-[0.14em] text-sand ${compact ? "shrink-0" : ""}`}>
          <Icon size={17} strokeWidth={1.4} />
          <span className={compact ? "hidden sm:inline" : ""}>{label}</span>
        </Link>
      ))}
    </>
  );
}

export function PublicSiteLink() {
  return (
    <a href="/fr" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-3 text-[0.72rem] uppercase tracking-[0.14em] text-mist hover:text-ivory">
      <ExternalLink size={15} strokeWidth={1.4} /> Voir le site
    </a>
  );
}
