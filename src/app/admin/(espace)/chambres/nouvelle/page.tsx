import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getCategories } from "@/lib/admin/data";
import { Empty, PageHeader, Panel } from "@/components/admin/ui";
import { RoomForm } from "@/components/admin/room-forms";

export const metadata: Metadata = { title: "Nouvelle chambre" };

export default function NewRoomPage({ searchParams }: PageProps<"/admin/chambres/nouvelle">) {
  return (
    <>
      <Link href="/admin/chambres" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Chambres
      </Link>
      <PageHeader eyebrow="Gestion des chambres" title="Nouvelle chambre" />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl border border-gold/10 bg-night/60" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/admin/chambres/nouvelle">["searchParams"] }) {
  const { supabase } = await requireStaff();
  const sp = await searchParams;
  const categories = await getCategories(supabase);
  if (categories.length === 0) {
    return <Panel><Empty>Créez d’abord une catégorie. <Link href="/admin/chambres/categories/nouvelle" className="text-gold">Nouvelle catégorie</Link></Empty></Panel>;
  }
  return (
    <Panel title="Informations" className="max-w-4xl">
      <RoomForm categories={categories} defaultCategory={typeof sp.categorie === "string" ? sp.categorie : undefined} />
      <p className="px-5 pb-5 text-xs text-mist">Les photos, équipements et prix de saison s’ajoutent juste après la création.</p>
    </Panel>
  );
}
