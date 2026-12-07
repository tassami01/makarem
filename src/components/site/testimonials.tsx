"use client";

import { useRef } from "react";
import { ChevronLeft, ChevronRight, Quote, Star } from "lucide-react";
import type { Testimonial } from "@/lib/data/types";

/** Testimonials written by the hotel in the admin (never invented), as a swipeable row. */
export function Testimonials({ items, labels }: { items: Testimonial[]; labels: { previous: string; next: string } }) {
  const ref = useRef<HTMLUListElement>(null);
  const scroll = (d: number) => {
    const el = ref.current;
    if (!el) return;
    const dir = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollBy({ left: d * dir * Math.min(420, el.clientWidth * 0.85), behavior: "smooth" });
  };
  return (
    <div>
      <ul ref={ref} className="-mx-5 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 [scrollbar-width:none] md:mx-0 md:px-0">
        {items.map((t, i) => (
          <li key={`${t.name}-${i}`} className="card glass flex w-[85%] shrink-0 snap-start flex-col p-7 sm:w-[380px] md:p-8">
            <Quote size={28} strokeWidth={1} className="text-gold" />
            {t.rating ? (
              <p className="mt-4 flex gap-1 text-gold" aria-label={`${t.rating} / 5`}>
                {Array.from({ length: 5 }, (_, k) => (
                  <Star key={k} size={14} strokeWidth={1.25} className={k < (t.rating ?? 0) ? "fill-current" : "opacity-30"} />
                ))}
              </p>
            ) : null}
            <blockquote className="mt-4 flex-1 text-[0.98rem] leading-relaxed text-ivory">{t.text}</blockquote>
            <footer className="mt-6 flex items-center gap-3 border-t border-line pt-5">
              <span className="display flex h-10 w-10 items-center justify-center rounded-full bg-wine text-sm text-[#f8f2e7]">{t.name.slice(0, 1)}</span>
              <span>
                <span className="block text-sm text-ivory">{t.name}</span>
                {t.origin && <span className="block text-xs text-mist">{t.origin}</span>}
              </span>
            </footer>
          </li>
        ))}
      </ul>
      {items.length > 1 && (
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={() => scroll(-1)} aria-label={labels.previous} className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-line text-ivory transition-colors hover:border-wine hover:bg-wine hover:text-[#f8f2e7] rtl:rotate-180">
            <ChevronLeft size={18} strokeWidth={1.5} />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label={labels.next} className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-line text-ivory transition-colors hover:border-wine hover:bg-wine hover:text-[#f8f2e7] rtl:rotate-180">
            <ChevronRight size={18} strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  );
}
