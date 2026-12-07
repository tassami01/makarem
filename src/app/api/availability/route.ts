import { connection, type NextRequest } from "next/server";
import { availabilityQuery } from "@/lib/booking/schema";
import { BookingError, quoteRoom, searchRooms } from "@/lib/booking/service";

/** Rooms free for the stay that can host the guests, with their total price. */
export async function GET(request: NextRequest) {
  await connection();
  const parsed = availabilityQuery.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "invalid_dates" }, { status: 400 });
  }
  try {
    const { roomId, checkIn, checkOut, adults, children } = parsed.data;
    const results = await searchRooms({ checkIn, checkOut, guests: adults + children });
    const nightly = roomId && results.some((r) => r.room_id === roomId) ? await quoteRoom(roomId, checkIn, checkOut) : undefined;
    return Response.json({ results, nightly }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const code = e instanceof BookingError ? e.code : "generic";
    return Response.json({ error: code }, { status: code === "generic" ? 500 : 400 });
  }
}
