"use client";

import { Minus, Plus } from "lucide-react";

type Props = {
  adults: number;
  kids: number;
  onChange: (v: { adults: number; children: number }) => void;
  labels: { adults: string; children: string };
  maxAdults?: number;
  maxChildren?: number;
};

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <span className="text-sm text-ivory">{label}</span>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`${label} −`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line text-sand transition-colors hover:border-gold hover:text-gold-light disabled:opacity-30"
        >
          <Minus size={14} strokeWidth={1.5} />
        </button>
        <span className="w-5 text-center text-sm tabular-nums" aria-live="polite">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`${label} +`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line text-sand transition-colors hover:border-gold hover:text-gold-light disabled:opacity-30"
        >
          <Plus size={14} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}

export function GuestPicker({ adults, kids, onChange, labels, maxAdults = 10, maxChildren = 10 }: Props) {
  return (
    <div className="divide-y divide-line">
      <Stepper label={labels.adults} value={adults} min={1} max={maxAdults} onChange={(n) => onChange({ adults: n, children: kids })} />
      <Stepper label={labels.children} value={kids} min={0} max={maxChildren} onChange={(n) => onChange({ adults, children: n })} />
    </div>
  );
}
