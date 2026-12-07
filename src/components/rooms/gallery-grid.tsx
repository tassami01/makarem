"use client";

import { useState } from "react";
import type { Photo } from "@/lib/data/types";
import { RoomImage } from "./room-image";
import { PhotoLightbox } from "./photo-lightbox";

const SHAPES = ["md:col-span-2 md:row-span-2", "", "md:row-span-2", "", "", "md:col-span-2", "", "md:col-span-4"];

/** Asymmetric photo mosaic of the motel's real photos, with a lightbox. */
export function GalleryGrid({ photos, labels }: { photos: (Photo & { caption?: string })[]; labels: { previous: string; next: string; close: string; open: string } }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <div className="grid grid-flow-dense auto-rows-[160px] grid-cols-2 gap-3 md:auto-rows-[200px] md:grid-cols-4 md:gap-4">
        {photos.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`${labels.open} ${i + 1}`}
            className={`group relative overflow-hidden rounded-[1.5rem] ${SHAPES[i % SHAPES.length]}`}
          >
            <span className="zoom absolute inset-0 block">
              <span className="absolute inset-0">
                <RoomImage src={p.url} alt={p.alt ?? ""} sizes="(min-width: 768px) 25vw, 50vw" placeholderLabel="" />
              </span>
            </span>
            {p.caption && (
              <span className="glass-dark absolute bottom-3 start-3 rounded-full px-3 py-1 text-[0.65rem] uppercase tracking-[0.16em] opacity-0 transition-opacity duration-500 group-hover:opacity-100">
                {p.caption}
              </span>
            )}
          </button>
        ))}
      </div>
      {open !== null && <PhotoLightbox photos={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} name="MAKAREM" labels={labels} />}
    </>
  );
}
