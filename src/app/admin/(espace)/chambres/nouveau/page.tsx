import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { PageHeader, Panel } from "@/components/admin/ui";
import { RoomTypeForm } from "@/components/admin/room-forms";

export const metadata: Metadata = { title: "Nouveau type de chambre" };

export default function NewRoomTypePage() {
  return (
    <>
      <Link href="/admin/chambres" className="mb-6 inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand hover:text-ivory">
        <ArrowLeft size={14} /> Chambres
      </Link>
      <PageHeader eyebrow="Chambres" title="Nouveau type de chambre" />
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <Guarded />
      </Suspense>
    </>
  );
}

async function Guarded() {
  await connection();
  await requireStaff();
  return (
    <Panel title="Informations" className="max-w-4xl">
      <RoomTypeForm />
      <p className="px-5 pb-5 text-xs text-mist">Vous pourrez ajouter les photos et les tarifs saisonniers juste après la création.</p>
    </Panel>
  );
}
