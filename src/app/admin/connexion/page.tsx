import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage({ searchParams }: PageProps<"/admin/connexion">) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-16">
      <div className="velvet w-full max-w-md border border-gold/20 p-9 shadow-[0_40px_90px_-40px_rgb(0_0_0/0.8)] md:p-11">
        <p className="display text-center text-2xl tracking-[0.32em] text-ivory">MAKAREM</p>
        <p className="mt-1 text-center text-[0.62rem] uppercase tracking-[0.4em] text-gold">Espace de gestion</p>
        <span className="gold-rule mx-auto mt-7" />
        <Suspense fallback={<div className="h-72" />}>
          <LoginNotice searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginNotice({ searchParams }: { searchParams: PageProps<"/admin/connexion">["searchParams"] }) {
  const sp = await searchParams;
  const refused = sp.acces === "refuse";
  return <LoginForm notice={refused ? "Ce compte n'a pas accès à l'espace de gestion." : undefined} />;
}
