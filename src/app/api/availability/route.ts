import { connection, type NextRequest } from "next/server";
import { availabilityQuery } from "@/lib/booking/schema";
import { BookingError, quoteStay, searchAvailability } from "@/lib/booking/service";

export async function GET(request: NextRequest) {
  await connection();
  const parsed = availabilityQuery.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "invalid_dates" }, { status: 400 });
  }
  try {
    const { roomTypeId, ...q } = parsed.data;
    const results = await searchAvailability(q);
    // Only quote room types that are publicly listed (active).
    const nightly =
      roomTypeId && results.some((r) => r.room_type_id === roomTypeId)
        ? await quoteStay(roomTypeId, q.checkIn, q.checkOut)
        : undefined;
    return Response.json({ results, nightly }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const code = e instanceof BookingError ? e.code : "generic";
    return Response.json({ error: code }, { status: code === "generic" ? 500 : 400 });
  }
}
