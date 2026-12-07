import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireStaff } from "@/lib/admin/auth";
import { getRooms, roomCapacity } from "@/lib/admin/data";
import { motelToday } from "@/lib/booking/format";
import { Empty, PageHeader, Panel } from "@/components/admin/ui";
import { DeskBookingForm } from "@/components/admin/desk-booking-form";

export const metadata: Metadata = { title: "Nouvelle réservation" };

export default function NewReservationPage({ searchParams }: PageProps<"/admin/reservations/nouvelle">) {
  return (
    <>
      <PageHeader eyebrow="Comptoir · téléphone" title="Nouvelle réservation" />
      <Suspense fallback={<div className="h-96 animate-pulse border border-gold/10 bg-night/60" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/admin/reservations/nouvelle">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { supabase } = await requireStaff();
  const rooms = await getRooms(supabase);
  const list = rooms
    .filter((r) => r.is_active && !r.under_maintenance && r.room_type)
    .map((r) => ({
      id: r.id,
      label: r.label,
      typeName: r.room_type!.name,
      capacity: roomCapacity(r),
      basePrice: r.base_price ?? r.room_type!.base_price ?? null,
    }));
  if (list.length === 0) {
    return <Panel><Empty>Aucune chambre active. Ajoutez d’abord vos chambres.</Empty></Panel>;
  }
  const arrivee = typeof sp.arrivee === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.arrivee) ? sp.arrivee : undefined;
  return (
    <DeskBookingForm
      rooms={list}
      today={motelToday()}
      initialRoom={typeof sp.chambre === "string" ? sp.chambre : undefined}
      initialCheckIn={arrivee}
    />
  );
}
