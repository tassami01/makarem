"use client";

import Image from "next/image";
import { useEffect } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Photo } from "@/lib/data/types";

type Labels = { previous: string; next: string; close: string };

/** Full-screen photo viewer. Keyboard: ← → Échap. */
export function PhotoLightbox({
  photos,
  index,
  onIndex,
  onClose,
  labels,
  name,
}: {
  photos: Photo[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  labels: Labels;
  name: string;
}) {
  const count = photos.length;
  const current = photos[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndex((index + 1) % count);
      if (e.key === "ArrowLeft") onIndex((index - 1 + count) % count);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [index, count, onIndex, onClose]);

  if (!current) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={name} className="fixed inset-0 z-[80] flex items-center justify-center bg-[#1a0610]/92 p-4 backdrop-blur-md animate-rise">
      <button type="button" onClick={onClose} aria-label={labels.close} className="absolute end-5 top-5 inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20">
        <X size={20} strokeWidth={1.5} />
      </button>
      <div className="relative h-[78vh] w-full max-w-6xl">
        <Image key={current.id} src={current.url} alt={current.alt ?? name} fill sizes="100vw" className="animate-rise rounded-2xl object-contain" />
      </div>
      {count > 1 && (
        <>
          <button type="button" onClick={() => onIndex((index - 1 + count) % count)} aria-label={labels.previous} className="absolute start-4 top-1/2 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 rtl:rotate-180">
            <ChevronLeft size={22} strokeWidth={1.5} />
          </button>
          <button type="button" onClick={() => onIndex((index + 1) % count)} aria-label={labels.next} className="absolute end-4 top-1/2 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 rtl:rotate-180">
            <ChevronRight size={22} strokeWidth={1.5} />
          </button>
          <p className="absolute bottom-5 start-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-1.5 text-xs tabular-nums text-white">
            {index + 1} / {count}
          </p>
        </>
      )}
    </div>
  );
}
