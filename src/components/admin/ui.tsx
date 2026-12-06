import Link from "next/link";
import type { ReactNode } from "react";
import type { ReservationStatus } from "@/lib/data/types";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/admin/labels";

export function StatusChip({ status }: { status: ReservationStatus }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap border px-2 py-0.5 text-[0.62rem] uppercase tracking-[0.14em] ${STATUS_STYLE[status].chip}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PageHeader({ title, eyebrow, children }: { title: string; eyebrow?: string; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="display mt-2 text-3xl text-ivory md:text-4xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`border border-gold/15 bg-night/70 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-gold/10 px-5 py-3.5">
          {title && <h2 className="text-[0.7rem] uppercase tracking-[0.2em] text-gold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, tone = "default", href }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "default" | "gold" | "warning" | "success"; href?: string }) {
  const color = { default: "text-ivory", gold: "text-gold-light", warning: "text-warning", success: "text-success" }[tone];
  const body = (
    <>
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-sand">{label}</p>
      <p className={`mt-2 font-display text-4xl leading-none tabular-nums ${color}`}>{value}</p>
      {hint && <p className="mt-2 text-xs text-mist">{hint}</p>}
    </>
  );
  const cls = "block border border-gold/15 bg-night/70 px-5 py-5 transition-colors";
  return href ? <Link href={href} className={`${cls} hover:border-gold/50`}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-mist">{children}</p>;
}
