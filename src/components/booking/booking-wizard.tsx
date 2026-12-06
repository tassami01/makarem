"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, BadgeCheck, BedDouble, CalendarDays, Check, Clock, CreditCard, Loader2, Lock, Mail, MessageSquare, Phone, User, Users } from "lucide-react";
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

type Details = { firstName: string; lastName: string; phone: string; email: string; note: string; arrival: string };
type FieldKey = keyof Details | "fullName" | "accept";
const ARRIVAL_KEYS = ["before_14", "14_18", "18_22", "after_22"] as const;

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
  const [details, setDetails] = useState<Details>({ firstName: "", lastName: "", phone: "", email: "", note: "", arrival: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [accept, setAccept] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const room = rooms.find((r) => r.id === roomId);
  const fullName = `${details.firstName.trim()} ${details.lastName.trim()}`.trim();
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
    if (!details.firstName.trim()) errs.firstName = dict.errors.first_name_required;
    if (!details.lastName.trim()) errs.lastName = dict.errors.last_name_required;
    if (fullName.length > 0 && fullName.length < 2) errs.lastName = dict.errors.name_too_short;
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
          fullName,
          phone: details.phone,
          email: details.email || undefined,
          note: details.note || undefined,
          arrivalWindow: details.arrival || undefined,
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

  const stepTotal = dict.booking.steps.length;
  const set = (k: keyof Details) => (v: string) => {
    setDetails((d) => ({ ...d, [k]: v }));
    setFieldErrors((f) => ({ ...f, [k]: undefined, fullName: undefined }));
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr] lg:gap-12">
      <div className="velvet border border-gold/20 shadow-[0_40px_90px_-40px_rgb(0_0_0/0.8)]">
        {/* Stepper */}
        <div className="border-b border-gold/15 px-6 pb-7 pt-8 md:px-10">
          <p className="text-[0.68rem] uppercase tracking-[0.22em] text-gold/80">{dict.booking.stepOf(step + 1, stepTotal)}</p>
          <ol className="mt-5 flex items-center" aria-label="Étapes">
            {dict.booking.steps.map((label, i) => {
              const done = i < step;
              const current = i === step;
              return (
                <li key={label} className="flex flex-1 items-center last:flex-none" aria-current={current ? "step" : undefined}>
                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => done && setStep(i)}
                    className="group flex items-center gap-3 disabled:cursor-default"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm transition-colors duration-500 ${
                        current
                          ? "border-gold bg-gold text-ink"
                          : done
                            ? "border-gold/60 text-gold group-hover:bg-gold/10"
                            : "border-line text-mist"
                      }`}
                    >
                      {done ? <Check size={15} strokeWidth={2} /> : <span className="font-display text-base">{i + 1}</span>}
                    </span>
                    <span className={`hidden text-[0.68rem] uppercase tracking-[0.18em] md:block ${current ? "text-ivory" : done ? "text-gold" : "text-mist"}`}>
                      {label}
                    </span>
                  </button>
                  {i < stepTotal - 1 && (
                    <span className="mx-3 h-px flex-1 bg-line">
                      <span className={`block h-px bg-gold transition-[width] duration-700 ease-[var(--ease-luxe)] ${i < step ? "w-full" : "w-0"}`} />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="px-6 py-9 md:px-10 md:py-11">
          {banner && (
            <div role="alert" className="mb-8 flex gap-3 border border-danger/40 bg-danger/10 px-5 py-4 text-sm text-ivory">
              <AlertCircle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-danger" />
              {banner}
            </div>
          )}

          <div key={step} className="animate-rise">
            {step === 0 && (
              <fieldset>
                <legend className="display mb-2 text-3xl text-ivory md:text-4xl">{dict.booking.chooseRoom}</legend>
                <span className="gold-rule mb-9 mt-5" />
                <div className="grid gap-4">
                  {rooms.map((r) => {
                    const selected = r.id === roomId;
                    return (
                      <label
                        key={r.id}
                        className={`group flex cursor-pointer gap-5 border p-4 transition-[border-color,background-color] duration-500 ${
                          selected ? "border-gold bg-ink/40" : "border-gold/15 bg-ink/20 hover:border-gold/40"
                        }`}
                      >
                        <input type="radio" name="room" value={r.id} checked={selected} onChange={() => setRoomId(r.id)} className="sr-only" />
                        <span className="relative block aspect-[4/3] w-28 shrink-0 overflow-hidden sm:w-44">
                          <span className="absolute inset-0 transition-transform duration-[1400ms] ease-[var(--ease-luxe)] group-hover:scale-105">
                            <RoomImage src={r.photos[0]?.url} alt={r.photos[0]?.alt ?? r.name} sizes="176px" placeholderLabel="" />
                          </span>
                        </span>
                        <span className="flex flex-1 flex-col justify-center">
                          <span className="display text-xl text-ivory sm:text-2xl">{r.name}</span>
                          <span className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-sand">
                            <span className="inline-flex items-center gap-1.5"><Users size={13} strokeWidth={1.25} className="text-gold" />{dict.rooms.capacity(r.capacity_adults, r.capacity_children)}</span>
                            {r.beds && <span className="inline-flex items-center gap-1.5"><BedDouble size={13} strokeWidth={1.25} className="text-gold" />{r.beds}</span>}
                          </span>
                          <span className="mt-3 text-sm text-gold-light">
                            {dict.rooms.from} <span className="font-display text-lg">{money(r.base_price)}</span> <span className="text-sand">{dict.rooms.perNight}</span>
                          </span>
                        </span>
                        <span className={`mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${selected ? "border-gold bg-gold text-ink" : "border-gold/30"}`}>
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
                <h2 className="display text-3xl text-ivory md:text-4xl">{dict.booking.chooseDates}</h2>
                <p className="mt-2 text-sm text-sand">{room.name}</p>
                <span className="gold-rule mb-9 mt-5" />
                <div className="border border-gold/15 bg-ink/30 p-5 md:p-7">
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
                <div className="mt-5 border border-gold/15 bg-ink/30 px-5 py-2 md:px-7">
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
                <h2 className="display text-3xl text-ivory md:text-4xl">{dict.booking.yourDetails}</h2>
                <span className="gold-rule mb-9 mt-5" />

                <FormGroup title={dict.booking.identitySection}>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field id="firstName" label={dict.booking.firstName} required={dict.booking.required} error={fieldErrors.firstName} icon={<User size={16} strokeWidth={1.25} />}>
                      <input id="firstName" className="field ps-11" autoComplete="given-name" value={details.firstName} aria-invalid={Boolean(fieldErrors.firstName)} onChange={(e) => set("firstName")(e.target.value)} />
                    </Field>
                    <Field id="lastName" label={dict.booking.lastName} required={dict.booking.required} error={fieldErrors.lastName ?? fieldErrors.fullName} icon={<User size={16} strokeWidth={1.25} />}>
                      <input id="lastName" className="field ps-11" autoComplete="family-name" value={details.lastName} aria-invalid={Boolean(fieldErrors.lastName ?? fieldErrors.fullName)} onChange={(e) => set("lastName")(e.target.value)} />
                    </Field>
                  </div>
                </FormGroup>

                <FormGroup title={dict.booking.contactSection}>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field id="phone" label={dict.booking.phone} required={dict.booking.required} hint={dict.booking.phoneHint} error={fieldErrors.phone} icon={<Phone size={16} strokeWidth={1.25} />}>
                      <input id="phone" className="field ps-11" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="0555 12 34 56" value={details.phone} aria-invalid={Boolean(fieldErrors.phone)} onChange={(e) => set("phone")(e.target.value)} />
                    </Field>
                    <Field id="email" label={dict.booking.email} error={fieldErrors.email} icon={<Mail size={16} strokeWidth={1.25} />}>
                      <input id="email" className="field ps-11" type="email" autoComplete="email" dir="ltr" placeholder="nom@exemple.com" value={details.email} aria-invalid={Boolean(fieldErrors.email)} onChange={(e) => set("email")(e.target.value)} />
                    </Field>
                  </div>
                </FormGroup>

                <FormGroup title={dict.booking.stayDetailsSection}>
                  <div role="radiogroup" aria-labelledby="arrival-label">
                    <p id="arrival-label" className="label flex items-center gap-2"><Clock size={14} strokeWidth={1.25} className="text-gold" /> {dict.booking.arrival}</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {[...ARRIVAL_KEYS, ""].map((k) => {
                        const on = details.arrival === k;
                        return (
                          <button
                            key={k || "unknown"}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => set("arrival")(k)}
                            className={`min-h-11 border px-4 text-xs tracking-[0.08em] transition-colors duration-300 ${
                              on ? "border-gold bg-gold text-ink" : "border-gold/25 text-sand hover:border-gold/60 hover:text-ivory"
                            }`}
                          >
                            {k ? dict.booking.arrivalOptions[k] : dict.booking.arrivalUnknown}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-xs text-mist">{dict.booking.arrivalHint}</p>
                  </div>
                  <div className="mt-7">
                    <Field id="note" label={dict.booking.requests} icon={<MessageSquare size={16} strokeWidth={1.25} />} iconTop>
                      <textarea id="note" className="field min-h-28 ps-11" maxLength={1000} placeholder={dict.booking.requestsPlaceholder} value={details.note} onChange={(e) => set("note")(e.target.value)} />
                    </Field>
                    <p className="mt-2 text-end text-[0.68rem] text-mist">{dict.booking.charsLeft(1000 - details.note.length)}</p>
                  </div>
                </FormGroup>

                <p className="mt-2 flex items-start gap-2.5 text-xs text-mist">
                  <Lock size={14} strokeWidth={1.25} className="mt-0.5 shrink-0 text-gold" />
                  {dict.booking.privacy}
                </p>
              </section>
            )}

            {step === 3 && room && range.checkIn && range.checkOut && (
              <section>
                <h2 className="display text-3xl text-ivory md:text-4xl">{dict.booking.review}</h2>
                <span className="gold-rule mb-9 mt-5" />
                <dl className="divide-y divide-gold/15 border-y border-gold/15 text-sm">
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
                    value={[fullName, details.phone, details.email].filter(Boolean).join(" · ")}
                    onEdit={() => setStep(2)}
                    editLabel={dict.booking.edit}
                  />
                  {details.arrival && (
                    <ReviewRow label={dict.booking.arrival} value={dict.booking.arrivalOptions[details.arrival]} onEdit={() => setStep(2)} editLabel={dict.booking.edit} />
                  )}
                  {details.note.trim() && (
                    <ReviewRow label={dict.booking.requests} value={details.note.trim()} onEdit={() => setStep(2)} editLabel={dict.booking.edit} />
                  )}
                </dl>

                <div className="mt-10 border border-gold/15 bg-ink/30 p-6">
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
                    <p className="mt-4 text-sm text-sand">{dict.booking.policiesSoon}</p>
                  )}
                  <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm text-ivory">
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
                <p className="mt-6 text-xs text-mist">{dict.booking.disclaimer}</p>
              </section>
            )}
          </div>

          {/* Navigation */}
          <div className="mt-10 flex items-center justify-between gap-4 border-t border-gold/15 pt-8">
            {step > 0 ? (
              <button type="button" onClick={back} className="btn btn-ghost">{dict.booking.back}</button>
            ) : (
              <span />
            )}
            {step < STEP_COUNT - 1 ? (
              <button type="button" onClick={next} disabled={!canContinue} className="btn btn-gold min-w-44">
                {dict.booking.continue}
              </button>
            ) : (
              <button type="button" onClick={submit} disabled={submitting || quote.state !== "ok"} className="btn btn-gold">
                {submitting ? (<><Loader2 size={16} className="animate-spin" /> {dict.booking.submitting}</>) : dict.booking.submit}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Summary */}
      <aside className="lg:sticky lg:top-28 lg:self-start">
        <div className="border border-gold/20 bg-night shadow-[0_40px_90px_-40px_rgb(0_0_0/0.8)]">
          <div className="relative aspect-[16/10] overflow-hidden">
            <RoomImage src={room?.photos[0]?.url} alt={room?.photos[0]?.alt ?? room?.name ?? ""} sizes="(min-width: 1024px) 35vw, 100vw" placeholderLabel={dict.rooms.photoSoon} />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,rgb(31_12_21/0.95))]" />
            <div className="absolute inset-x-0 bottom-0 p-6">
              <p className="eyebrow">{dict.booking.yourStay}</p>
              <p className="display mt-2 text-2xl text-ivory">{room?.name ?? "—"}</p>
            </div>
          </div>
          <div className="p-6 md:p-7">
            {!room && <p className="text-sm text-mist">{dict.booking.selectRoomFirst}</p>}
            <ul className="space-y-3 text-sm">
              {range.checkIn && (
                <li className="flex items-start gap-3 text-sand">
                  <CalendarDays size={16} strokeWidth={1.25} className="mt-0.5 shrink-0 text-gold" />
                  <span>
                    {formatDate(range.checkIn, locale, "short")}
                    {range.checkOut && ` → ${formatDate(range.checkOut, locale, "short")}`}
                    {range.checkOut && <span className="block text-xs text-mist">{dict.search.nights(nights)}</span>}
                  </span>
                </li>
              )}
              {room && (
                <li className="flex items-center gap-3 text-sand">
                  <Users size={16} strokeWidth={1.25} className="shrink-0 text-gold" />
                  {dict.search.guestsSummary(guests.adults, guests.children)}
                </li>
              )}
              {details.arrival && (
                <li className="flex items-center gap-3 text-sand">
                  <Clock size={16} strokeWidth={1.25} className="shrink-0 text-gold" />
                  {dict.booking.arrivalOptions[details.arrival]}
                </li>
              )}
            </ul>

            {quote.state === "ok" && (
              <div className="mt-6 border-t border-gold/15 pt-5">
                <p className="label">{dict.booking.priceDetail}</p>
                <ul className="max-h-48 space-y-2 overflow-auto text-sm">
                  {quote.nightly.map((n) => (
                    <li key={n.date} className="flex justify-between gap-4 text-sand">
                      <span>{dict.booking.night} {formatDate(n.date, locale, "short")}</span>
                      <span className="tabular-nums text-ivory">{money(n.price)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-5 flex items-baseline justify-between border-t border-gold/15 pt-5">
                  <span className="text-xs uppercase tracking-[0.18em] text-sand">{dict.booking.total}</span>
                  <span className="display text-3xl text-gold-light tabular-nums">{money(quote.total)}</span>
                </p>
              </div>
            )}

            <ul className="mt-6 space-y-2.5 border-t border-gold/15 pt-5 text-xs text-sand">
              <li className="flex items-center gap-2.5"><BadgeCheck size={15} strokeWidth={1.25} className="text-gold" />{dict.booking.savedInstantly}</li>
              <li className="flex items-center gap-2.5"><Check size={15} strokeWidth={1.25} className="text-gold" />{dict.booking.confirmedByHotel}</li>
              <li className="flex items-center gap-2.5"><CreditCard size={15} strokeWidth={1.25} className="text-gold" />{dict.booking.noOnlinePayment}</li>
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}

function FormGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-9">
      <p className="mb-5 flex items-center gap-4 text-[0.68rem] uppercase tracking-[0.22em] text-gold">
        {title}
        <span className="h-px flex-1 bg-gold/15" />
      </p>
      {children}
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  required,
  icon,
  iconTop,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: string;
  icon?: React.ReactNode;
  iconTop?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
        {required && <span className="ms-1 text-gold" aria-label={required}>*</span>}
      </label>
      <div className="relative">
        {icon && (
          <span className={`pointer-events-none absolute start-4 text-gold/70 ${iconTop ? "top-4" : "top-1/2 -translate-y-1/2"}`}>{icon}</span>
        )}
        {children}
      </div>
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
