import { Trash2 } from "lucide-react";
import type { RateRule, RoomStatus } from "@/lib/admin/data";
import { formatDate, formatMoney } from "@/lib/booking/format";
import { deleteRateRule, setRateRuleActive } from "@/app/admin/room-actions";
import { Empty } from "./ui";

export const ROOM_STATUS: Record<RoomStatus, { label: string; cls: string; dot: string }> = {
  available: { label: "Disponible", cls: "border-success/50 text-success", dot: "bg-success" },
  occupied: { label: "Occupée", cls: "border-gold/60 text-gold-light", dot: "bg-gold" },
  maintenance: { label: "Maintenance", cls: "border-warning/60 text-warning", dot: "bg-warning" },
  inactive: { label: "Inactive", cls: "border-mist/40 text-mist", dot: "bg-mist" },
};

export function RoomStatusChip({ status }: { status: RoomStatus }) {
  const s = ROOM_STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[0.62rem] uppercase tracking-[0.14em] ${s.cls}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} /> {s.label}
    </span>
  );
}

const DAY = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

export function RateRulesTable({ rules }: { rules: RateRule[] }) {
  if (rules.length === 0) return <Empty>Aucun tarif particulier.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="mt-3 w-full min-w-[44rem] text-sm">
        <thead className="text-left text-[0.62rem] uppercase tracking-[0.16em] text-mist">
          <tr><th className="px-5 py-3 font-normal">Nom</th><th className="px-3 py-3 font-normal">Période</th><th className="px-3 py-3 font-normal">Jours</th><th className="px-3 py-3 text-right font-normal">Prix / nuit</th><th className="px-3 py-3 text-right font-normal">Priorité</th><th className="px-5 py-3" /></tr>
        </thead>
        <tbody>
          {rules.map((r) => (
            <tr key={r.id} className={`border-t border-gold/10 ${r.is_active ? "" : "opacity-50"}`}>
              <td className="px-5 py-3 text-ivory">{r.name}</td>
              <td className="whitespace-nowrap px-3 py-3 text-sand">{formatDate(r.start_date, "fr", "short")} → {formatDate(r.end_date, "fr", "short")}</td>
              <td className="px-3 py-3 text-sand">{r.weekdays?.length ? r.weekdays.map((d) => DAY[d]).join(", ") : "Tous"}</td>
              <td className="px-3 py-3 text-right tabular-nums text-gold-light">{formatMoney(r.price)}</td>
              <td className="px-3 py-3 text-right tabular-nums text-sand">{r.priority}</td>
              <td className="px-5 py-3">
                <div className="flex items-center justify-end gap-3">
                  <form action={setRateRuleActive}>
                    <input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value={r.is_active ? "0" : "1"} />
                    <button type="submit" className="text-[0.6rem] uppercase tracking-[0.14em] text-sand hover:text-gold">{r.is_active ? "Suspendre" : "Activer"}</button>
                  </form>
                  <form action={deleteRateRule}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" aria-label="Supprimer ce tarif" className="text-mist hover:text-danger"><Trash2 size={14} /></button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
