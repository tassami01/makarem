"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Photo } from "@/lib/data/types";
import { RoomImage } from "./room-image";

type Labels = { previous: string; next: string; photoSoon: string; placeholder: string; gallery: string };

export function RoomGallery({ photos, name, labels }: { photos: Photo[]; name: string; labels: Labels }) {
  const [index, setIndex] = useState(0);
  const count = photos.length;
  const current = photos[index];
  const go = (d: number) => setIndex((i) => (i + d + count) % count);

  return (
    <section aria-label={labels.gallery}>
      <div className="relative aspect-[16/10] overflow-hidden border border-line bg-coal">
        <RoomImage
          key={current?.id ?? "none"}
          src={current?.url}
          alt={current?.alt ?? name}
          sizes="(min-width: 1024px) 60vw, 100vw"
          priority
          placeholderLabel={labels.photoSoon}
        />
        {current?.placeholder && (
          <span className="absolute bottom-4 start-4 bg-ink/70 px-2 py-1 text-[0.6rem] uppercase tracking-[0.2em] text-sand backdrop-blur">
            {labels.placeholder}
          </span>
        )}
        {count > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={labels.previous} className="absolute start-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center bg-ink/70 text-ivory backdrop-blur transition-colors hover:text-gold-light rtl:rotate-180">
              <ChevronLeft size={20} strokeWidth={1.25} />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={labels.next} className="absolute end-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center bg-ink/70 text-ivory backdrop-blur transition-colors hover:text-gold-light rtl:rotate-180">
              <ChevronRight size={20} strokeWidth={1.25} />
            </button>
            <span className="absolute bottom-4 end-4 bg-ink/70 px-3 py-1 text-xs tabular-nums text-sand backdrop-blur">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6">
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`${i + 1} / ${count}`}
              aria-current={i === index}
              className={`relative aspect-square overflow-hidden border transition-colors ${i === index ? "border-gold" : "border-line opacity-60 hover:opacity-100"}`}
            >
              <RoomImage src={p.url} alt="" sizes="120px" placeholderLabel="" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
