import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { getCategories } from "@/lib/admin/data";
import { formatMoney } from "@/lib/booking/format";
import { Empty, PageHeader, Panel } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Catégories de chambres" };

export default function CategoriesPage() {
  return (
    <>
      <Link href="/admin/chambres" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Chambres
      </Link>
      <PageHeader eyebrow="Gestion des chambres" title="Catégories">
        <Link href="/admin/chambres/categories/nouvelle" className="btn btn-gold min-h-10 px-5"><Plus size={15} /> Nouvelle catégorie</Link>
      </PageHeader>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl border border-gold/10 bg-night/60" />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  const { supabase } = await requireStaff();
  const categories = await getCategories(supabase);
  return (
    <Panel>
      {categories.length === 0 ? <Empty>Aucune catégorie.</Empty> : (
        <ul className="divide-y divide-gold/10">
          {categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-5 px-5 py-4">
              <div className="min-w-48 flex-1">
                <Link href={`/admin/chambres/categories/${c.id}`} className="font-display text-xl text-ivory hover:text-gold-light">{c.name}</Link>
                <p className="mt-1 text-xs text-mist">
                  {c.capacity_adults + c.capacity_children} pers. par défaut · {c.rooms.length} chambre{c.rooms.length > 1 ? "s" : ""}
                  {!c.is_active && <span className="ms-2 text-warning">· masquée du site</span>}
                </p>
              </div>
              <p className="w-40 text-right text-sm tabular-nums text-gold-light">{c.base_price === null ? <span className="text-mist">Pas de prix par défaut</span> : `${formatMoney(c.base_price)} / nuit`}</p>
              <Link href={`/admin/chambres?categorie=${c.id}`} className="text-[0.62rem] uppercase tracking-[0.14em] text-sand hover:text-gold">Voir les chambres</Link>
              <Link href={`/admin/chambres/categories/${c.id}`} className="btn btn-outline min-h-9 px-4 text-[0.6rem]">Modifier</Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
