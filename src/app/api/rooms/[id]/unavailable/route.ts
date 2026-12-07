import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { roomUnavailableNights } from "@/lib/booking/service";

const query = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET(request: NextRequest, ctx: RouteContext<"/api/rooms/[id]/unavailable">) {
  await connection();
  const { id } = await ctx.params;
  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!z.uuid().safeParse(id).success || !parsed.success || parsed.data.to <= parsed.data.from) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  try {
    const nights = await roomUnavailableNights(id, parsed.data.from, parsed.data.to);
    return Response.json({ nights }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "generic" }, { status: 500 });
  }
}
