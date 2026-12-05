"use client";

import Image from "next/image";
import { useState } from "react";

type Props = {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
  placeholderLabel?: string;
  className?: string;
};

/** Photo with an elegant, honest fallback when no (or a broken) image is available. */
export function RoomImage({ src, alt, sizes, priority, placeholderLabel = "Photo à venir", className = "" }: Props) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_30%_20%,#2b261f,#131110_70%)] ${className}`}
      >
        <span className="display text-3xl tracking-[0.3em] text-gold/70">M</span>
        <span className="text-[0.62rem] uppercase tracking-[0.3em] text-mist">{placeholderLabel}</span>
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={`object-cover ${className}`}
      onError={() => setFailed(true)}
    />
  );
}
