"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { setReservationStatus, type ActionState } from "@/app/admin/actions";
import type { ReservationStatus } from "@/lib/data/types";

const TONE = {
  gold: "btn btn-gold",
  outline: "btn btn-outline",
  danger: "btn border border-danger/50 text-danger hover:bg-danger/10",
};

/** One-click status change (confirm, check-in, check-out…). */
export function StatusButton({
  id,
  to,
  label,
  tone = "outline",
  size = "md",
  confirmText,
}: {
  id: string;
  to: ReservationStatus;
  label: string;
  tone?: keyof typeof TONE;
  size?: "sm" | "md";
  confirmText?: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setReservationStatus, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
      className="inline-flex flex-col"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" disabled={pending} className={`${TONE[tone]} ${size === "sm" ? "min-h-9 px-3 text-[0.62rem]" : ""}`}>
        {pending && <Loader2 size={14} className="animate-spin" />}
        {label}
      </button>
      {state?.error && <span className="mt-1 max-w-48 text-[0.68rem] text-danger">{state.error}</span>}
    </form>
  );
}
