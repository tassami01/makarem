"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Users } from "lucide-react";
import { addDays, formatDate, motelToday, nightsBetween } from "@/lib/booking/format";
import { useDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { DateRangeCalendar, type DateRange } from "./date-range-calendar";
import { GuestPicker } from "./guest-picker";
import { ArrowBadge } from "@/components/ui/arrow-badge";

type Panel = "dates" | "guests" | null;

export function BookingSearch({ locale, horizonDays }: { locale: Locale; horizonDays: number }) {
  const dict = useDictionary(locale);
  const router = useRouter();
  const [range, setRange] = useState<DateRange>({ checkIn: null, checkOut: null });
  const [guests, setGuests] = useState({ adults: 2, children: 0 });
  const [panel, setPanelState] = useState<Panel>(null);
  const [today, setToday] = useState<string | null>(null);
  const setPanel = (p: Panel) => {
    if (p) setToday(motelToday());
    setPanelState(p);
  };
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!panel) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setPanelState(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPanelState(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [panel]);

  function submit() {
    if (!range.checkIn || !range.checkOut) {
      setPanel("dates");
      return;
    }
    const q = new URLSearchParams({
      arrivee: range.checkIn,
      depart: range.checkOut,
      adultes: String(guests.adults),
      enfants: String(guests.children),
    });
    router.push(`/${locale}/reservation?${q}`);
  }

  const nights = range.checkIn && range.checkOut ? nightsBetween(range.checkIn, range.checkOut) : 0;

  return (
    <div ref={ref} className="relative">
      <div className="glass grid rounded-[1.75rem] p-2 md:grid-cols-[1fr_1fr_1fr_auto] md:rounded-full">
        <button type="button" onClick={() => setPanel(panel === "dates" ? null : "dates")} className="flex items-center gap-4 rounded-full px-5 py-3 text-start transition-colors hover:bg-white/70" aria-expanded={panel === "dates"}>
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wine/8 text-wine"><CalendarDays size={17} strokeWidth={1.4} /></span>
          <span>
            <span className="label mb-1">{dict.search.checkIn}</span>
            <span className="block text-sm text-ivory">{range.checkIn ? formatDate(range.checkIn, locale, "short") : dict.search.selectDates}</span>
          </span>
        </button>
        <button type="button" onClick={() => setPanel(panel === "dates" ? null : "dates")} className="flex items-center gap-4 rounded-full px-5 py-3 text-start transition-colors hover:bg-white/70" aria-expanded={panel === "dates"}>
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wine/8 text-wine"><CalendarDays size={17} strokeWidth={1.4} /></span>
          <span>
            <span className="label mb-1">{dict.search.checkOut}</span>
            <span className="block text-sm text-ivory">
              {range.checkOut ? `${formatDate(range.checkOut, locale, "short")} · ${dict.search.nights(nights)}` : "—"}
            </span>
          </span>
        </button>
        <button type="button" onClick={() => setPanel(panel === "guests" ? null : "guests")} className="flex items-center gap-4 rounded-full px-5 py-3 text-start transition-colors hover:bg-white/70" aria-expanded={panel === "guests"}>
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wine/8 text-wine"><Users size={17} strokeWidth={1.4} /></span>
          <span>
            <span className="label mb-1">{dict.search.guests}</span>
            <span className="block text-sm text-ivory">{dict.search.guestsSummary(guests.adults, guests.children)}</span>
          </span>
        </button>
        <button type="button" onClick={submit} className="btn btn-gold mt-2 min-h-14 pe-8 ps-7 md:mt-0">
          {dict.search.submit}
          <ArrowBadge />
        </button>
      </div>

      {panel === "dates" && today && (
        <div className="glass animate-rise absolute inset-x-0 top-full z-20 mt-3 rounded-[1.75rem] !bg-[#fffbf4]/95 p-6 md:inset-x-auto md:start-0 md:w-[640px]">
          <DateRangeCalendar
            value={range}
            onChange={(r) => {
              setRange(r);
              if (r.checkIn && r.checkOut) setPanel("guests");
            }}
            minDate={today}
            maxDate={addDays(today, horizonDays)}
            labels={dict.calendar}
          />
        </div>
      )}
      {panel === "guests" && (
        <div className="glass animate-rise absolute inset-x-0 top-full z-20 mt-3 rounded-[1.75rem] !bg-[#fffbf4]/95 px-6 py-3 md:inset-x-auto md:end-0 md:w-80">
          <GuestPicker adults={guests.adults} kids={guests.children} onChange={setGuests} labels={dict.search} />
        </div>
      )}
    </div>
  );
}
