import Link from "next/link";

/** Text wordmark. Replace with the official MAKAREM logo file when provided. */
export function Logo({ href, compact = false, light = false }: { href: string; compact?: boolean; light?: boolean }) {
  return (
    <Link href={href} className="group inline-flex flex-col items-start leading-none" aria-label="MAKAREM, accueil">
      <span className={`display text-[1.4rem] tracking-[0.3em] transition-colors md:text-[1.5rem] ${light ? "text-[#f8f2e7] group-hover:text-gold-light" : "text-wine group-hover:text-gold"}`}>
        MAKAREM
      </span>
      {!compact && (
        <span className={`mt-1 text-[0.58rem] uppercase tracking-[0.42em] ${light ? "text-[#e2c68e]" : "text-gold"}`}>Motel · Bouzaréah</span>
      )}
    </Link>
  );
}
