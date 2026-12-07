"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import type { Photo } from "@/lib/data/types";
import { RoomImage } from "./room-image";
import { PhotoLightbox } from "./photo-lightbox";

type Labels = { previous: string; next: string; photoSoon: string; gallery: string; open: string; close: string };

export function RoomGallery({ photos, name, labels }: { photos: Photo[]; name: string; labels: Labels }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const count = photos.length;
  const current = photos[index];
  const go = (d: number) => setIndex((i) => (i + d + count) % count);

  return (
    <section aria-label={labels.gallery}>
      <div className="group relative aspect-[16/10] overflow-hidden rounded-[2rem] bg-smoke">
        <RoomImage key={current?.id ?? "none"} src={current?.url} alt={current?.alt ?? name} sizes="(min-width: 1024px) 60vw, 100vw" priority placeholderLabel={labels.photoSoon} className="animate-rise" />
        {current && (
          <button type="button" onClick={() => setOpen(true)} aria-label={labels.open} className="glass-dark absolute end-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100">
            <Expand size={17} strokeWidth={1.5} />
          </button>
        )}
        {count > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={labels.previous} className="glass-dark absolute start-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full rtl:rotate-180">
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={labels.next} className="glass-dark absolute end-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full rtl:rotate-180">
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
            <span className="glass-dark absolute bottom-4 end-4 rounded-full px-3 py-1 text-xs tabular-nums">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`${i + 1} / ${count}`}
              aria-current={i === index}
              className={`relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl ring-2 transition-[opacity,box-shadow] sm:w-28 ${i === index ? "ring-wine" : "opacity-60 ring-transparent hover:opacity-100"}`}
            >
              <RoomImage src={p.url} alt="" sizes="120px" placeholderLabel="" />
            </button>
          ))}
        </div>
      )}
      {open && (
        <PhotoLightbox photos={photos} index={index} onIndex={setIndex} onClose={() => setOpen(false)} name={name} labels={{ previous: labels.previous, next: labels.next, close: labels.close }} />
      )}
    </section>
  );
}
