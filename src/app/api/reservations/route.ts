import { after, type NextRequest } from "next/server";
import { reservationInput } from "@/lib/booking/schema";
import { BookingError, createReservation } from "@/lib/booking/service";
import { grantBookingAccess } from "@/lib/booking/access";
import { processNotifications } from "@/lib/notifications/whatsapp";

export async function POST(request: NextRequest) {
  // Same-origin only: the booking form is the only legitimate caller.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = reservationInput.safeParse(body);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
    return Response.json({ error: "validation", fields }, { status: 400 });
  }

  try {
    const created = await createReservation(parsed.data);
    await grantBookingAccess(created.reference, parsed.data.phone);
    // Notify staff after the response is sent; outcomes are stored per message.
    after(async () => {
      try {
        await processNotifications({ reservationId: created.reservation_id });
      } catch (e) {
        console.error("[whatsapp] notification processing failed", e);
      }
    });
    return Response.json({ reference: created.reference, total: created.total_amount === null ? null : Number(created.total_amount) }, { status: 201 });
  } catch (e) {
    const code = e instanceof BookingError ? e.code : "generic";
    if (code === "generic") console.error("[booking] create failed", e);
    const status = code === "MKR_UNAVAILABLE" ? 409 : code === "generic" ? 500 : 400;
    return Response.json({ error: code }, { status });
  }
}
