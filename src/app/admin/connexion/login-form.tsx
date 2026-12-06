"use client";

import { useActionState } from "react";
import { Loader2, Lock, Mail } from "lucide-react";
import { signIn, type ActionState } from "../actions";

export function LoginForm({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(signIn, null);
  const error = state?.error ?? notice;
  return (
    <form action={action} className="mt-9 space-y-5">
      <div>
        <label htmlFor="email" className="label">Adresse e-mail</label>
        <div className="relative">
          <Mail size={16} strokeWidth={1.25} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-gold/70" />
          <input id="email" name="email" type="email" autoComplete="username" required className="field ps-11" dir="ltr" />
        </div>
      </div>
      <div>
        <label htmlFor="password" className="label">Mot de passe</label>
        <div className="relative">
          <Lock size={16} strokeWidth={1.25} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-gold/70" />
          <input id="password" name="password" type="password" autoComplete="current-password" required minLength={6} className="field ps-11" dir="ltr" />
        </div>
      </div>
      {error && <p role="alert" className="border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-ivory">{error}</p>}
      <button type="submit" disabled={pending} className="btn btn-gold w-full">
        {pending ? <><Loader2 size={16} className="animate-spin" /> Connexion…</> : "Se connecter"}
      </button>
    </form>
  );
}
