import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { PageHeader, Panel } from "@/components/admin/ui";
import { CategoryForm } from "@/components/admin/room-forms";

export const metadata: Metadata = { title: "Nouvelle catégorie" };

export default function NewCategoryPage() {
  return (
    <>
      <Link href="/admin/chambres/categories" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Catégories
      </Link>
      <PageHeader eyebrow="Gestion des chambres" title="Nouvelle catégorie" />
      <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl border border-gold/10 bg-night/60" />}>
        <Guarded />
      </Suspense>
    </>
  );
}

async function Guarded() {
  await requireStaff();
  return <Panel title="Informations" className="max-w-3xl"><CategoryForm /></Panel>;
}
