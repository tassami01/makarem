import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/auth";
import { getCategory } from "@/lib/admin/data";
import { motelToday } from "@/lib/booking/format";
import { PageHeader, Panel } from "@/components/admin/ui";
import { CategoryForm, RateRuleForm } from "@/components/admin/room-forms";
import { RateRulesTable } from "@/components/admin/room-ui";
import { deleteCategory } from "../../../../room-actions";

export const metadata: Metadata = { title: "Catégorie" };

export default function CategoryPage({ params }: PageProps<"/admin/chambres/categories/[id]">) {
  return (
    <>
      <Link href="/admin/chambres/categories" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Catégories
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl border border-gold/10 bg-night/60" />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}

async function Detail({ params }: { params: PageProps<"/admin/chambres/categories/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireStaff();
  const data = await getCategory(supabase, id);
  if (!data) notFound();
  const { category: c, rules } = data;
  return (
    <>
      <PageHeader eyebrow="Catégorie" title={c.name}>
        <Link href={`/admin/chambres/nouvelle?categorie=${c.id}`} className="btn btn-outline min-h-10 px-4 text-[0.62rem]"><Plus size={14} /> Chambre dans cette catégorie</Link>
      </PageHeader>
      <Panel title="Informations" className="max-w-4xl"><CategoryForm category={c} /></Panel>
      <Panel title="Prix de saison pour toutes les chambres de la catégorie" className="mt-6">
        <RateRulesTable rules={rules} />
        <div className="border-t border-gold/10 p-5"><RateRuleForm target="category" targetId={c.id} today={motelToday()} /></div>
      </Panel>
      <Panel title="Supprimer la catégorie" className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm text-sand">
          {c.rooms.length > 0 ? (
            <p>Cette catégorie contient {c.rooms.length} chambre{c.rooms.length > 1 ? "s" : ""} : déplacez-les ou supprimez-les d’abord.</p>
          ) : (
            <>
              <p>Aucune chambre n’utilise cette catégorie.</p>
              <form action={deleteCategory}>
                <input type="hidden" name="id" value={c.id} />
                <button type="submit" className="btn min-h-10 border border-danger/60 px-5 text-danger hover:bg-danger/10">Supprimer</button>
              </form>
            </>
          )}
        </div>
      </Panel>
    </>
  );
}
