"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { lookupReservation, type LookupState } from "@/app/[locale]/reservation/actions";
import { useDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";

export function LookupForm({ locale, reference = "" }: { locale: Locale; reference?: string }) {
  const dict = useDictionary(locale);
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupReservation, { reference });
  const error =
    state.error === "not_found"
      ? dict.confirmation.notFound
      : state.error === "invalid_phone"
        ? dict.errors.invalid_phone
        : state.error
          ? dict.errors.generic
          : null;

  return (
    <form action={action} className="grid gap-6">
      <input type="hidden" name="locale" value={locale} />
      <div>
        <label htmlFor="reference" className="label">{dict.confirmation.reference}</label>
        <input id="reference" name="reference" required className="field uppercase" dir="ltr" placeholder="MKR-2612-XXXXX" defaultValue={state.reference ?? reference} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="phone" className="label">{dict.booking.phone}</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" required className="field" dir="ltr" placeholder="0555 12 34 56" autoComplete="tel" />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" disabled={pending} className="btn btn-gold">
        {pending && <Loader2 size={16} className="animate-spin" />} {dict.confirmation.lookupSubmit}
      </button>
    </form>
  );
}
