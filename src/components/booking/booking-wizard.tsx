"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { addDays, formatDate, formatMoney, motelToday, nightsBetween } from "@/lib/booking/format";
import { normalizePhone } from "@/lib/booking/phone";
import { useDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import type { AvailabilityResult, Policy, RoomType } from "@/lib/data/types";
import { DateRangeCalendar, type DateRange } from "./date-range-calendar";
import { GuestPicker } from "./guest-picker";
import { RoomImage } from "@/components/rooms/room-image";

type Initial = { roomSlug?: string; checkIn?: string; checkOut?: string; adults?: number; children?: number };

type Props = {
  locale: Locale;
  rooms: RoomType[];
  currency: string;
  horizonDays: number;
  policies: Policy[];
  initial: Initial;
};

type Quote =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ok"; total: number; nightly: { date: string; price: number | null }[]; available: number }
  | { state: "unavailable" }
  | { state: "error"; code: string };

type Details = { fullName: string; phone: string; email: string; note: string };

const STEP_COUNT = 4;

export function BookingWizard({ locale, rooms, currency, horizonDays, policies, initial }: Props) {
  const dict = useDictionary(locale);
  const router = useRouter();

  const initialRoom = rooms.find((r) => r.slug === initial.roomSlug) ?? (rooms.length === 1 ? rooms[0] : undefined);
  const [today, setToday] = useState<string | null>(null);
  const [step, setStep] = useState(initialRoom ? 1 : 0);
  const [roomId, setRoomId] = useState<string | undefined>(initialRoom?.id);
  const [range, setRange] = useState<DateRange>({
    checkIn: initial.checkIn ?? null,
    checkOut: initial.checkOut ?? null,
  });
  const [guests, setGuests] = useState({ adults: initial.adults ?? 2, children: initial.children ?? 0 });
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [quote, setQuote] = useState<Quote>({ state: "idle" });
  const [details, setDetails] = useState<Details>({ fullName: "", phone: "", email: "", note: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof Details | "accept", string>>>({});
  const [accept, setAccept] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const room = rooms.find((r) => r.id === roomId);
  const nights = range.checkIn && range.checkOut ? nightsBetween(range.checkIn, range.checkOut) : 0;
  const money = useCallback((n: number | null | undefined) => formatMoney(n, currency, locale) ?? "—", [currency, locale]);

  // "Today" is read in the browser, at the motel's timezone.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(motelToday());
  }, []);

  // Unavailable nights for the selected room type.
  useEffect(() => {
    if (!roomId || !today) return;
    const ctrl = new AbortController();
    const to = addDays(today, Math.min(horizonDays, 400));
    fetch(`/api/room-types/${roomId}/unavailable?from=${today}&to=${to}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { nights: [] }))
      .then((d: { nights: string[] }) => setBlocked(new Set(d.nights)))
      .catch(() => {});
    return () => ctrl.abort();
  }, [roomId, today, horizonDays]);

  // Live availability + price for the chosen room, dates and guests.
  const runQuote = useCallback(
    async (signal?: AbortSignal) => {
      if (!roomId || !range.checkIn || !range.checkOut) {
        setQuote({ state: "idle" });
        return;
      }
      setQuote({ state: "loading" });
      const q = new URLSearchParams({
        checkIn: range.checkIn,
        checkOut: range.checkOut,
        adults: String(guests.adults),
        children: String(guests.children),
        roomTypeId: roomId,
      });
      try {
        const res = await fetch(`/api/availability?${q}`, { signal });
        const data = (await res.json()) as {
          results?: AvailabilityResult[];
          nightly?: { date: string; price: number | null }[];
          error?: string;
        };
        if (!res.ok) {
          setQuote({ state: "error", code: data.error ?? "generic" });
          return;
        }
        const r = data.results?.find((x) => x.room_type_id === roomId);
        if (!r || !r.priced) setQuote({ state: "error", code: "MKR_PRICE_NOT_SET" });
        else if (!r.fits_guests) setQuote({ state: "error", code: "MKR_TOO_MANY_GUESTS" });
        else if (r.available_rooms < 1) setQuote({ state: "unavailable" });
        else setQuote({ state: "ok", total: Number(r.total_amount), nightly: data.nightly ?? [], available: r.available_rooms });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setQuote({ state: "error", code: "generic" });
      }
    },
    [roomId, range.checkIn, range.checkOut, guests.adults, guests.children],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runQuote(ctrl.signal);
    return () => ctrl.abort();
  }, [runQuote]);

  function validateDetails(): boolean {
    const errs: typeof fieldErrors = {};
    if (details.fullName.trim().length < 2) errs.fullName = dict.errors.name_too_short;
    if (!normalizePhone(details.phone)) errs.phone = dict.errors.invalid_phone;
    if (details.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(details.email.trim())) errs.email = dict.errors.invalid_email;
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function submit() {
    if (!accept) {
      setFieldErrors((e) => ({ ...e, accept: dict.errors.policies_required }));
      return;
    }
    if (!room || quote.state !== "ok" || !range.checkIn || !range.checkOut) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomTypeId: room.id,
          checkIn: range.checkIn,
          checkOut: range.checkOut,
          adults: guests.adults,
          children: guests.children,
          fullName: details.fullName,
          phone: details.phone,
          email: details.email || undefined,
          note: details.note || undefined,
          expectedTotal: quote.total,
          acceptPolicies: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reference?: string;
        error?: string;
        fields?: Record<string, string>;
      };
      if (res.ok && data.reference) {
        router.push(`/${locale}/reservation/${data.reference}`);
        return;
      }
      const code = data.error ?? "generic";
      if (code === "validation" && data.fields) {
        const map = dict.errors as Record<string, string>;
        setFieldErrors(
          Object.fromEntries(Object.entries(data.fields).map(([k, v]) => [k, map[v] ?? dict.errors.generic])),
        );
        setStep(2);
      } else if (code === "MKR_UNAVAILABLE") {
        setBanner(dict.errors.MKR_UNAVAILABLE);
        setStep(1);
        setRange({ checkIn: range.checkIn, checkOut: null });
      } else if (code === "MKR_PRICE_CHANGED") {
        setBanner(dict.errors.MKR_PRICE_CHANGED);
        await runQuote();
      } else {
        setBanner((dict.errors as Record<string, string>)[code] ?? dict.errors.generic);
      }
    } catch {
      setBanner(dict.errors.generic);
    } finally {
      setSubmitting(false);
    }
  }

  const canContinue = useMemo(() => {
    if (step === 0) return Boolean(room);
    if (step === 1) return quote.state === "ok";
    return true;
  }, [step, room, quote.state]);

  function next() {
    setBanner(null);
    if (step === 2 && !validateDetails()) return;
    setStep((s) => Math.min(STEP_COUNT - 1, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function back() {
    setBanner(null);
    setStep((s) => Math.max(0, s - 1));
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1.55fr_1fr] lg:gap-14">
      <div>
        {/* Steps */}
        <ol className="mb-10 grid grid-cols-4 gap-2" aria-label="Étapes">
          {dict.booking.steps.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined}>
              <span className={`block h-px ${i <= step ? "bg-gold" : "bg-line"}`} />
              <span className={`mt-3 hidden text-[0.65rem] uppercase tracking-[0.18em] sm:block ${i === step ? "text-gold-light" : "text-mist"}`}>
                {i + 1}. {label}
              </span>
            </li>
          ))}
        </ol>

        {banner && (
          <div role="alert" className="mb-8 flex gap-3 border border-danger/40 bg-danger/10 px-5 py-4 text-sm text-ivory">
            <AlertCircle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-danger" />
            {banner}
          </div>
        )}

        {step === 0 && (
          <fieldset>
            <legend className="display mb-8 text-3xl text-ivory">{dict.booking.chooseRoom}</legend>
            <div className="grid gap-4">
              {rooms.map((r) => {
                const selected = r.id === roomId;
                return (
                  <label
                    key={r.id}
                    className={`flex cursor-pointer gap-5 border p-4 transition-colors ${selected ? "border-gold bg-gold/5" : "border-line hover:border-smoke"}`}
                  >
                    <input type="radio" name="room" value={r.id} checked={selected} onChange={() => setRoomId(r.id)} className="sr-only" />
                    <span className="relative block aspect-[4/3] w-28 shrink-0 overflow-hidden sm:w-40">
                      <RoomImage src={r.photos[0]?.url} alt={r.photos[0]?.alt ?? r.name} sizes="160px" placeholderLabel="" />
                    </span>
                    <span className="flex flex-1 flex-col justify-center">
                      <span className="display text-xl text-ivory sm:text-2xl">{r.name}</span>
                      <span className="mt-1 text-xs text-sand">{dict.rooms.capacity(r.capacity_adults, r.capacity_children)}</span>
                      <span className="mt-3 text-sm text-gold-light">
                        {dict.rooms.from} {money(r.base_price)} <span className="text-sand">{dict.rooms.perNight}</span>
                      </span>
                    </span>
                    <span className={`mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${selected ? "border-gold bg-gold text-ink" : "border-line"}`}>
                      {selected && <Check size={14} strokeWidth={2} />}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        {step === 1 && room && (
          <section>
            <h2 className="display mb-2 text-3xl text-ivory">{dict.booking.chooseDates}</h2>
            <p className="mb-8 text-sm text-sand">{room.name}</p>
            <div className="border border-line bg-coal/40 p-5 md:p-7">
              {today ? (
                <DateRangeCalendar
                  value={range}
                  onChange={setRange}
                  minDate={today}
                  maxDate={addDays(today, horizonDays)}
                  unavailableNights={blocked}
                  labels={dict.calendar}
                />
              ) : (
                <div className="h-80" />
              )}
            </div>
            <div className="mt-6 border border-line px-5 py-2 md:px-7">
              <GuestPicker
                adults={guests.adults}
                kids={guests.children}
                onChange={setGuests}
                labels={dict.search}
                maxAdults={room.capacity_adults}
                maxChildren={room.capacity_children}
              />
            </div>
            <div className="mt-6 min-h-12 text-sm" aria-live="polite">
              {range.checkIn && !range.checkOut && <p className="text-sand">{dict.calendar.selectCheckOut}</p>}
              {quote.state === "loading" && (
                <p className="flex items-center gap-2 text-sand"><Loader2 size={16} className="animate-spin" /> {dict.booking.checking}</p>
              )}
              {quote.state === "ok" && (
                <p className="flex items-center gap-2 text-success"><Check size={16} /> {dict.booking.available}</p>
              )}
              {quote.state === "unavailable" && <p className="text-danger">{dict.booking.unavailable}</p>}
              {quote.state === "error" && (
                <p className="text-danger">{(dict.errors as Record<string, string>)[quote.code] ?? dict.errors.generic}</p>
              )}
            </div>
          </section>
        )}

        {step === 2 && (
          <section>
            <h2 className="display mb-8 text-3xl text-ivory">{dict.booking.yourDetails}</h2>
            <div className="grid gap-6">
              <Field id="fullName" label={dict.booking.fullName} error={fieldErrors.fullName}>
                <input id="fullName" className="field" autoComplete="name" value={details.fullName} aria-invalid={Boolean(fieldErrors.fullName)} onChange={(e) => setDetails({ ...details, fullName: e.target.value })} />
              </Field>
              <Field id="phone" label={dict.booking.phone} hint={dict.booking.phoneHint} error={fieldErrors.phone}>
                <input id="phone" className="field" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="0555 12 34 56" value={details.phone} aria-invalid={Boolean(fieldErrors.phone)} onChange={(e) => setDetails({ ...details, phone: e.target.value })} />
              </Field>
              <Field id="email" label={dict.booking.email} error={fieldErrors.email}>
                <input id="email" className="field" type="email" autoComplete="email" dir="ltr" value={details.email} aria-invalid={Boolean(fieldErrors.email)} onChange={(e) => setDetails({ ...details, email: e.target.value })} />
              </Field>
              <Field id="note" label={dict.booking.note}>
                <textarea id="note" className="field min-h-28" maxLength={1000} placeholder={dict.booking.notePlaceholder} value={details.note} onChange={(e) => setDetails({ ...details, note: e.target.value })} />
              </Field>
            </div>
          </section>
        )}

        {step === 3 && room && range.checkIn && range.checkOut && (
          <section>
            <h2 className="display mb-8 text-3xl text-ivory">{dict.booking.review}</h2>
            <dl className="divide-y divide-line border-y border-line text-sm">
              <ReviewRow label={dict.booking.room} value={room.name} onEdit={() => setStep(0)} editLabel={dict.booking.edit} />
              <ReviewRow
                label={dict.booking.dates}
                value={`${dict.booking.from} ${formatDate(range.checkIn, locale)} ${dict.booking.to} ${formatDate(range.checkOut, locale)} · ${dict.search.nights(nights)}`}
                onEdit={() => setStep(1)}
                editLabel={dict.booking.edit}
              />
              <ReviewRow label={dict.booking.guests} value={dict.search.guestsSummary(guests.adults, guests.children)} onEdit={() => setStep(1)} editLabel={dict.booking.edit} />
              <ReviewRow
                label={dict.booking.contact}
                value={[details.fullName, details.phone, details.email].filter(Boolean).join(" · ")}
                onEdit={() => setStep(2)}
                editLabel={dict.booking.edit}
              />
            </dl>

            <div className="mt-10">
              <h3 className="eyebrow">{dict.booking.policies}</h3>
              {policies.length > 0 ? (
                <ul className="mt-5 space-y-4 text-sm">
                  {policies.map((p) => (
                    <li key={p.title}>
                      <p className="text-ivory">{p.title}</p>
                      <p className="mt-1 whitespace-pre-line text-sand">{p.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-5 text-sm text-sand">{dict.booking.policiesSoon}</p>
              )}
              <label className="mt-7 flex cursor-pointer items-start gap-3 text-sm text-ivory">
                <input
                  type="checkbox"
                  checked={accept}
                  onChange={(e) => {
                    setAccept(e.target.checked);
                    setFieldErrors((f) => ({ ...f, accept: undefined }));
                  }}
                  className="mt-1 h-4 w-4 accent-[var(--color-gold)]"
                />
                {dict.booking.acceptPolicies}
              </label>
              {fieldErrors.accept && <p className="mt-2 text-xs text-danger">{fieldErrors.accept}</p>}
            </div>
            <p className="mt-8 text-xs text-mist">{dict.booking.disclaimer}</p>
          </section>
        )}

        {/* Navigation */}
        <div className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-8">
          {step > 0 ? (
            <button type="button" onClick={back} className="btn btn-ghost">{dict.booking.back}</button>
          ) : (
            <span />
          )}
          {step < STEP_COUNT - 1 ? (
            <button type="button" onClick={next} disabled={!canContinue} className="btn btn-gold">
              {dict.booking.continue}
            </button>
          ) : (
            <button type="button" onClick={submit} disabled={submitting || quote.state !== "ok"} className="btn btn-gold">
              {submitting ? (<><Loader2 size={16} className="animate-spin" /> {dict.booking.submitting}</>) : dict.booking.submit}
            </button>
          )}
        </div>
      </div>

      {/* Summary */}
      <aside className="lg:sticky lg:top-28 lg:self-start">
        <div className="border border-line bg-coal/60">
          {room && (
            <div className="relative aspect-[16/9] overflow-hidden">
              <RoomImage src={room.photos[0]?.url} alt={room.photos[0]?.alt ?? room.name} sizes="(min-width: 1024px) 35vw, 100vw" placeholderLabel={dict.rooms.photoSoon} />
            </div>
          )}
          <div className="p-6 md:p-7">
            <p className="eyebrow">{dict.booking.title}</p>
            <p className="display mt-3 text-2xl text-ivory">{room?.name ?? "—"}</p>
            {range.checkIn && (
              <p className="mt-3 text-sm text-sand">
                {formatDate(range.checkIn, locale, "short")}
                {range.checkOut && ` → ${formatDate(range.checkOut, locale, "short")} · ${dict.search.nights(nights)}`}
              </p>
            )}
            <p className="mt-1 text-sm text-sand">{dict.search.guestsSummary(guests.adults, guests.children)}</p>

            {quote.state === "ok" && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="label">{dict.booking.priceDetail}</p>
                <ul className="max-h-48 space-y-2 overflow-auto text-sm">
                  {quote.nightly.map((n) => (
                    <li key={n.date} className="flex justify-between gap-4 text-sand">
                      <span>{dict.booking.night} {formatDate(n.date, locale, "short")}</span>
                      <span className="tabular-nums text-ivory">{money(n.price)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-5 flex items-baseline justify-between border-t border-line pt-5">
                  <span className="text-xs uppercase tracking-[0.18em] text-sand">{dict.booking.total}</span>
                  <span className="display text-3xl text-gold-light tabular-nums">{money(quote.total)}</span>
                </p>
                <p className="mt-4 text-xs text-mist">{dict.booking.payOnSite}</p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {error ? <p className="mt-2 text-xs text-danger">{error}</p> : hint ? <p className="mt-2 text-xs text-mist">{hint}</p> : null}
    </div>
  );
}

function ReviewRow({ label, value, onEdit, editLabel }: { label: string; value: string; onEdit: () => void; editLabel: string }) {
  return (
    <div className="flex items-start justify-between gap-6 py-4">
      <div>
        <dt className="text-xs uppercase tracking-[0.18em] text-mist">{label}</dt>
        <dd className="mt-1 text-ivory">{value}</dd>
      </div>
      <button type="button" onClick={onEdit} className="shrink-0 text-xs uppercase tracking-[0.16em] text-gold hover:text-gold-light">
        {editLabel}
      </button>
    </div>
  );
}
