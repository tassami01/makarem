import type { Room } from "./types";

export type RoomStyle = { room: Room; count: number; minPrice: number | null };

/**
 * One entry per room style (category), in the motel's room order. The cover
 * room is the first bookable one with photos; guests book a style and the
 * motel's first free room of that style is assigned.
 */
export function roomStyles(rooms: Room[]): RoomStyle[] {
  const groups = new Map<string, Room[]>();
  for (const r of rooms) {
    const list = groups.get(r.category.id) ?? [];
    list.push(r);
    groups.set(r.category.id, list);
  }
  return [...groups.values()].map((list) => {
    const open = list.filter((r) => !r.under_maintenance);
    const pool = open.length > 0 ? open : list;
    const prices = pool.map((r) => r.base_price).filter((p): p is number => p !== null && p !== undefined);
    return {
      room: pool.find((r) => r.photos.length > 0) ?? pool[0],
      count: open.length,
      minPrice: prices.length > 0 ? Math.min(...prices) : null,
    };
  });
}
