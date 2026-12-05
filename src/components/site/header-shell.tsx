"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "./logo";

type Props = {
  home: string;
  links: { href: string; label: string }[];
  bookHref: string;
  labels: { book: string; menu: string; close: string };
};

/** Reads the current path (runtime-only), so it must render inside <Suspense>. */
export function HeaderWithPath(props: Props) {
  const pathname = usePathname();
  return <HeaderShell {...props} overHero={pathname === props.home} />;
}

export function HeaderShell({ home, links, bookHref, labels, overHero }: Props & { overHero: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const solid = scrolled || !overHero || open;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-500 ${
        solid ? "border-b border-line bg-ink/85 backdrop-blur-md" : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 md:px-8">
        <Logo href={home} />

        <nav className="hidden items-center gap-9 lg:flex" aria-label="Navigation principale">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-[0.72rem] uppercase tracking-[0.2em] text-sand transition-colors hover:text-gold-light"
            >
              {l.label}
            </Link>
          ))}
          <Link href={bookHref} className="btn btn-outline min-h-11 px-6">
            {labels.book}
          </Link>
        </nav>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center text-ivory lg:hidden"
          aria-expanded={open}
          aria-controls="menu-mobile"
          aria-label={open ? labels.close : labels.menu}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={22} strokeWidth={1.25} /> : <Menu size={22} strokeWidth={1.25} />}
        </button>
      </div>

      {open && (
        <nav
          id="menu-mobile"
          className="h-[calc(100dvh-5rem)] border-t border-line bg-ink px-6 pb-10 pt-8 lg:hidden"
          aria-label="Navigation mobile"
        >
          <ul className="flex flex-col">
            {links.map((l) => (
              <li key={l.href} className="border-b border-line">
                <Link
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="display block py-5 text-2xl text-ivory transition-colors hover:text-gold-light"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={bookHref} onClick={() => setOpen(false)} className="btn btn-gold mt-10 w-full">
            {labels.book}
          </Link>
        </nav>
      )}
    </header>
  );
}
