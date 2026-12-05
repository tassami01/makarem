"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";

/** Fades/lifts its content in the first time it scrolls into view. `image` adds a slow zoom-out. */
export function Reveal({
  children,
  as: Tag = "div",
  className = "",
  delay = 0,
  image = false,
}: {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  delay?: number;
  image?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = () => {
      el.dataset.visible = "true";
    };
    if (typeof IntersectionObserver === "undefined") return show();
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          show();
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      data-visible="false"
      className={`${image ? "reveal-image" : "reveal"} ${className}`}
      style={delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
