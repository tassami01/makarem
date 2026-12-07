"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { ArrowBadge } from "@/components/ui/arrow-badge";
import { Logo } from "./logo";

type Props = {
  home: string;
  links: { href: string; label: string }[];
  bookHref: string;
  labels: { book: string; menu: string; close: string };
};

/** Floating glass navigation bar. */
export function HeaderShell({ home, links, bookHref, labels }: Props) {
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

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 md:px-5 md:pt-4">
      <div
        className={`glass mx-auto flex h-16 max-w-7xl items-center justify-between rounded-full ps-6 pe-2 transition-[box-shadow,background-color] duration-500 md:h-[4.25rem] md:ps-8 ${
          scrolled || open ? "!bg-[#fffbf4]/80" : ""
        }`}
      >
        <Logo href={home} compact />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigation principale">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-full px-4 py-2 text-[0.72rem] uppercase tracking-[0.16em] text-sand transition-colors hover:bg-wine/5 hover:text-wine"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href={bookHref} className="btn btn-gold hidden min-h-12 pe-7 ps-6 sm:inline-flex">
            {labels.book}
            <ArrowBadge />
          </Link>
          <button
            type="button"
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-wine/5 text-ivory lg:hidden"
            aria-expanded={open}
            aria-controls="menu-mobile"
            aria-label={open ? labels.close : labels.menu}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} strokeWidth={1.5} /> : <Menu size={20} strokeWidth={1.5} />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="menu-mobile" className="glass animate-rise mx-auto mt-2 max-w-7xl rounded-[2rem] !bg-[#fffbf4]/95 px-6 pb-6 pt-4 lg:hidden" aria-label="Navigation mobile">
          <ul className="flex flex-col">
            {links.map((l) => (
              <li key={l.href} className="border-b border-line last:border-0">
                <Link href={l.href} onClick={() => setOpen(false)} className="display block py-4 text-2xl text-ivory transition-colors hover:text-gold">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={bookHref} onClick={() => setOpen(false)} className="btn btn-gold mt-5 w-full">
            {labels.book}
            <ArrowBadge />
          </Link>
        </nav>
      )}
    </header>
  );
}
