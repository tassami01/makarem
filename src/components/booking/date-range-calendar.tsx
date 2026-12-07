"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, parseISODate, toISODate } from "@/lib/booking/format";

export type DateRange = { checkIn: string | null; checkOut: string | null };

type Labels = {
  weekdays: string[];
  previousMonth: string;
  nextMonth: string;
  unavailable: string;
};

type Props = {
  value: DateRange;
  onChange: (range: DateRange) => void;
  minDate: string;
  maxDate: string;
  /** Nights (YYYY-MM-DD) that cannot be booked. A checkout on that date is fine. */
  unavailableNights?: Set<string>;
  labels: Labels;
  locale?: string;
  months?: 1 | 2;
};

function monthStart(iso: string) {
  return `${iso.slice(0, 7)}-01`;
}
function addMonths(iso: string, n: number) {
  const d = parseISODate(iso);
  d.setUTCMonth(d.getUTCMonth() + n, 1);
  return toISODate(d);
}

function monthGrid(first: string): (string | null)[] {
  const d = parseISODate(first);
  const offset = (d.getUTCDay() + 6) % 7; // Monday-first
  const days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let i = 0; i < days; i++) cells.push(addDays(first, i));
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function DateRangeCalendar({
  value,
  onChange,
  minDate,
  maxDate,
  unavailableNights,
  labels,
  locale = "fr-DZ",
  months = 2,
}: Props) {
  const [view, setView] = useState(() => monthStart(value.checkIn ?? minDate));
  const blocked = useMemo(() => unavailableNights ?? new Set<string>(), [unavailableNights]);
  const selectingCheckOut = Boolean(value.checkIn && !value.checkOut);

  // When choosing a checkout, the stay cannot run past the first unavailable night.
  const latestCheckOut = useMemo(() => {
    if (!selectingCheckOut || !value.checkIn) return null;
    const sorted = [...blocked].filter((n) => n > value.checkIn!).sort();
    return sorted[0] ?? null;
  }, [blocked, selectingCheckOut, value.checkIn]);

  const monthFmt = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayFmt = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  function isDisabled(day: string) {
    if (day < minDate || day > maxDate) return true;
    if (selectingCheckOut && value.checkIn && day > value.checkIn) {
      return latestCheckOut !== null && day > latestCheckOut;
    }
    return blocked.has(day);
  }

  function pick(day: string) {
    if (isDisabled(day)) return;
    if (!value.checkIn || value.checkOut || day <= value.checkIn) {
      if (blocked.has(day)) return;
      onChange({ checkIn: day, checkOut: null });
    } else {
      onChange({ checkIn: value.checkIn, checkOut: day });
    }
  }

  const canPrev = view > monthStart(minDate);
  const canNext = addMonths(view, months) <= monthStart(maxDate);

  return (
    <div className="select-none">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setView(addMonths(view, -1))}
          disabled={!canPrev}
          aria-label={labels.previousMonth}
          className="inline-flex h-9 w-9 items-center justify-center text-sand transition-colors hover:text-gold-light disabled:opacity-25 rtl:rotate-180"
        >
          <ChevronLeft size={18} strokeWidth={1.25} />
        </button>
        <button
          type="button"
          onClick={() => setView(addMonths(view, 1))}
          disabled={!canNext}
          aria-label={labels.nextMonth}
          className="inline-flex h-9 w-9 items-center justify-center text-sand transition-colors hover:text-gold-light disabled:opacity-25 rtl:rotate-180"
        >
          <ChevronRight size={18} strokeWidth={1.25} />
        </button>
      </div>

      <div className={`grid gap-8 ${months === 2 ? "md:grid-cols-2" : ""}`}>
        {Array.from({ length: months }, (_, m) => {
          const first = addMonths(view, m);
          return (
            <div key={first} className={m === 1 ? "hidden md:block" : ""}>
              <p className="display mb-4 text-center text-lg capitalize text-ivory">
                {monthFmt.format(parseISODate(first))}
              </p>
              <div className="grid grid-cols-7 text-center text-[0.62rem] uppercase tracking-[0.12em] text-mist">
                {labels.weekdays.map((w) => (
                  <span key={w} className="pb-2">{w}</span>
                ))}
              </div>
              <div className="grid grid-cols-7" role="grid">
                {monthGrid(first).map((day, i) => {
                  if (!day) return <span key={`e${i}`} />;
                  const disabled = isDisabled(day);
                  const isStart = day === value.checkIn;
                  const isEnd = day === value.checkOut;
                  const inRange = Boolean(value.checkIn && value.checkOut && day > value.checkIn && day < value.checkOut);
                  const unavailable = blocked.has(day) && !(selectingCheckOut && day > (value.checkIn ?? ""));
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => pick(day)}
                      disabled={disabled}
                      aria-pressed={isStart || isEnd}
                      aria-label={`${dayFmt.format(parseISODate(day))}${unavailable ? `, ${labels.unavailable}` : ""}`}
                      className={[
                        "relative h-10 rounded-full text-sm transition-colors",
                        isStart || isEnd
                          ? "cal-sel font-medium"
                          : inRange
                            ? "rounded-none bg-gold/15 text-ivory"
                            : "text-ivory hover:bg-smoke",
                        disabled ? "cursor-not-allowed text-mist/40 hover:bg-transparent" : "",
                        unavailable && !isStart && !isEnd ? "line-through decoration-mist/60" : "",
                      ].join(" ")}
                    >
                      {Number(day.slice(8))}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
