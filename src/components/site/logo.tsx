import Link from "next/link";

/** Text wordmark. Replace with the official MAKAREM logo file when provided. */
export function Logo({ href, compact = false }: { href: string; compact?: boolean }) {
  return (
    <Link href={href} className="group inline-flex flex-col items-start leading-none" aria-label="MAKAREM, accueil">
      <span className="display text-[1.55rem] tracking-[0.32em] text-ivory transition-colors group-hover:text-gold-light">
        MAKAREM
      </span>
      {!compact && (
        <span className="mt-1 text-[0.58rem] uppercase tracking-[0.42em] text-gold">Motel · Bouzaréah</span>
      )}
    </Link>
  );
}
