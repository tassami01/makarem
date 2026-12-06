"use client";

import { useActionState, useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { addExpense, recordPayment, updateAdminNote, type ActionState } from "@/app/admin/actions";
import { EXPENSE_CATEGORIES, PAYMENT_METHOD_LABEL } from "@/lib/admin/labels";

function Feedback({ state }: { state: ActionState }) {
  if (!state) return null;
  return state.error ? (
    <p role="alert" className="text-xs text-danger">{state.error}</p>
  ) : state.ok ? (
    <p role="status" className="text-xs text-success">{state.ok}</p>
  ) : null;
}

function useResetOnSuccess(state: ActionState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

export function AdminNoteForm({ id, note }: { id: string; note: string | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateAdminNote, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <textarea name="note" defaultValue={note ?? ""} maxLength={2000} placeholder="Visible uniquement par le personnel" className="field min-h-24 text-sm" />
      <div className="flex items-center justify-between gap-3">
        <Feedback state={state} />
        <button type="submit" disabled={pending} className="btn btn-outline ms-auto min-h-9 px-4 text-[0.62rem]">
          {pending && <Loader2 size={13} className="animate-spin" />} Enregistrer la note
        </button>
      </div>
    </form>
  );
}

export function PaymentForm({ id, today, suggested }: { id: string; today: string; suggested: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(recordPayment, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="label" htmlFor="pay-kind">Type</label>
        <select id="pay-kind" name="kind" className="field text-sm" defaultValue="payment">
          <option value="payment">Encaissement</option>
          <option value="refund">Remboursement</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="pay-amount">Montant (DA)</label>
        <input id="pay-amount" name="amount" inputMode="decimal" required placeholder={suggested > 0 ? String(Math.round(suggested)) : "0"} defaultValue={suggested > 0 ? Math.round(suggested) : undefined} className="field text-sm tabular-nums" />
      </div>
      <div>
        <label className="label" htmlFor="pay-method">Moyen de paiement</label>
        <select id="pay-method" name="method" className="field text-sm" defaultValue="cash">
          {Object.entries(PAYMENT_METHOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="pay-date">Date</label>
        <input id="pay-date" name="paidOn" type="date" max={today} defaultValue={today} className="field text-sm" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="pay-note">Note (facultatif)</label>
        <input id="pay-note" name="note" maxLength={500} placeholder="N° de reçu, acompte…" className="field text-sm" />
      </div>
      <div className="flex items-center justify-between gap-3 sm:col-span-2">
        <Feedback state={state} />
        <button type="submit" disabled={pending} className="btn btn-gold ms-auto min-h-10 px-5">
          {pending && <Loader2 size={14} className="animate-spin" />} Enregistrer
        </button>
      </div>
    </form>
  );
}

export function ExpenseForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addExpense, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1.3fr_1fr_1fr_1.4fr_auto] xl:items-end">
      <div>
        <label className="label" htmlFor="exp-date">Date</label>
        <input id="exp-date" name="spentOn" type="date" max={today} defaultValue={today} className="field text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="exp-cat">Catégorie</label>
        <input id="exp-cat" name="category" list="exp-categories" required maxLength={60} placeholder="Choisir ou saisir" className="field text-sm" />
        <datalist id="exp-categories">{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
      </div>
      <div>
        <label className="label" htmlFor="exp-amount">Montant (DA)</label>
        <input id="exp-amount" name="amount" inputMode="decimal" required placeholder="0" className="field text-sm tabular-nums" />
      </div>
      <div>
        <label className="label" htmlFor="exp-method">Payé par</label>
        <select id="exp-method" name="method" className="field text-sm" defaultValue="cash">
          {Object.entries(PAYMENT_METHOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="exp-note">Note</label>
        <input id="exp-note" name="note" maxLength={500} placeholder="Fournisseur, facture…" className="field text-sm" />
      </div>
      <button type="submit" disabled={pending} className="btn btn-gold min-h-12 px-5">
        {pending && <Loader2 size={14} className="animate-spin" />} Ajouter
      </button>
      <div className="sm:col-span-2 xl:col-span-6"><Feedback state={state} /></div>
    </form>
  );
}
