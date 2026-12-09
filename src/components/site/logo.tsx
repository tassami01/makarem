import Image from "next/image";
import Link from "next/link";

/** Official MAKAREM badge (owner's file) with the wordmark beside it. */
export function Logo({ href, compact = false, light = false }: { href: string; compact?: boolean; light?: boolean }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-3 leading-none" aria-label="MAKAREM Motel, accueil">
      <Image
        src="/images/logo-makarem.webp"
        alt=""
        width={compact ? 44 : 64}
        height={compact ? 44 : 64}
        priority={compact}
        className={`shrink-0 rounded-full drop-shadow-[0_6px_14px_rgb(58_13_25/0.18)] transition-transform duration-500 group-hover:scale-105 ${compact ? "h-11 w-11" : "h-16 w-16"}`}
      />
      <span className="inline-flex flex-col items-start">
        <span className={`display text-[1.25rem] tracking-[0.28em] transition-colors md:text-[1.4rem] ${light ? "text-[#f8f2e7] group-hover:text-gold-light" : "text-wine group-hover:text-gold"}`}>
          MAKAREM
        </span>
        <span className={`mt-1 text-[0.56rem] uppercase tracking-[0.42em] ${light ? "text-[#e2c68e]" : "text-gold"}`}>
          {compact ? "Motel" : "Motel · Bouzaréah"}
        </span>
      </span>
    </Link>
  );
}
