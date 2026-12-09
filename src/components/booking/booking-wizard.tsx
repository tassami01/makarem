"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, BadgeCheck, BedDouble, CalendarDays, Check, Clock, CreditCard, Expand, Loader2, Lock, Mail,
  IdCard, Maximize2, MessageSquare, Phone, User, Users,
} from "lucide-react";
import { addDays, formatDate, formatMoney, motelToday, nightsBetween } from "@/lib/booking/format";
import { normalizePhone } from "@/lib/booking/phone";
import { useDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import type { Policy, Room, RoomSearchResult } from "@/lib/data/types";
import { DateRangeCalendar, type DateRange } from "./date-range-calendar";
import { GuestPicker } from "./guest-picker";
import { RoomImage } from "@/components/rooms/room-image";
import { PhotoLightbox } from "@/components/rooms/photo-lightbox";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { ArrowBadge } from "@/components/ui/arrow-badge";

type Initial = { roomSlug?: string; checkIn?: string; checkOut?: string; adults?: number; children?: number };

type Props = {
  locale: Locale;
  rooms: Room[];
  currency: string;
  horizonDays: number;
  policies: Policy[];
  initial: Initial;
};

type Search =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ok"; results: RoomSearchResult[] }
  | { state: "error"; code: string };

type Nightly = { date: string; price: number | null }[];
type Details = { firstName: string; lastName: string; idNumber: string; phone: string; email: string; note: string; arrival: string };
type FieldKey = keyof Details | "fullName" | "accept" | "adults";
const ARRIVAL_KEYS = ["before_14", "14_18", "18_22", "after_22"] as const;
const STEP_COUNT = 4;

export function BookingWizard({ locale, rooms, currency, horizonDays, policies, initial }: Props) {
  const dict = useDictionary(locale);
  const router = useRouter();
  const top = useRef<HTMLDivElement>(null);

  const preselected = rooms.find((r) => r.slug === initial.roomSlug);
  const startsWithDates = Boolean(initial.checkIn && initial.checkOut);
  const [today, setToday] = useState<string | null>(null);
  const [step, setStep] = useState(startsWithDates ? 1 : 0);
  const [range, setRange] = useState<DateRange>({ checkIn: initial.checkIn ?? null, checkOut: initial.checkOut ?? null });
  const [guests, setGuests] = useState({
    adults: Math.min(initial.adults ?? 1, preselected?.capacity ?? 20),
    children: initial.children ?? 0,
  });
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState<Search>({ state: "idle" });
  const [roomId, setRoomId] = useState<string | undefined>(preselected?.id);
  const [nightly, setNightly] = useState<Nightly>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ room: Room; index: number } | null>(null);
  const [details, setDetails] = useState<Details>({ firstName: "", lastName: "", idNumber: "", phone: "", email: "", note: "", arrival: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [accept, setAccept] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const byId = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const room = roomId ? byId.get(roomId) : undefined;
  const results = search.state === "ok" ? search.results : [];
  const selected = results.find((r) => r.room_id === roomId);
  const nights = range.checkIn && range.checkOut ? nightsBetween(range.checkIn, range.checkOut) : 0;
  const totalGuests = guests.adults + guests.children;
  const roomCapacity = room?.capacity ?? 20;
  const idNormalized = details.idNumber.replace(/[\s.-]/g, "").toUpperCase();
  const money = useCallback((n: number | null | undefined) => formatMoney(n, currency, locale) ?? "—", [currency, locale]);

  // "Today" is read in the browser, at the motel's timezone.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(motelToday());
  }, []);

  // A room chosen from its page: grey out the nights it is already taken.
  useEffect(() => {
    if (!preselected || !today) return;
    const ctrl = new AbortController();
    const to = addDays(today, Math.min(horizonDays, 400));
    fetch(`/api/rooms/${preselected.id}/unavailable?from=${today}&to=${to}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { nights: [] }))
      .then((d: { nights: string[] }) => setBlocked(new Set(d.nights)))
      .catch(() => {});
    return () => ctrl.abort();
  }, [preselected, today, horizonDays]);

  // Free rooms that fit the group, for the chosen dates.
  const runSearch = useCallback(
    async (signal?: AbortSignal) => {
      if (!range.checkIn || !range.checkOut) return;
      setSearch({ state: "loading" });
      const q = new URLSearchParams({
        checkIn: range.checkIn,
        checkOut: range.checkOut,
        adults: "1",
        children: "0",
      });
      try {
        const res = await fetch(`/api/availability?${q}`, { signal });
        const data = (await res.json()) as { results?: RoomSearchResult[]; error?: string };
        if (!res.ok) {
          setSearch({ state: "error", code: data.error ?? "generic" });
          return;
        }
        const list = (data.results ?? []).filter((r) => byId.has(r.room_id));
        setSearch({ state: "ok", results: list });
        setRoomId((current) => {
          if (current && list.some((r) => r.room_id === current)) return current;
          if (preselected && current === preselected.id) setBanner(dict.booking.preselectedGone);
          return undefined;
        });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setSearch({ state: "error", code: "generic" });
      }
    },
    [range.checkIn, range.checkOut, byId, preselected, dict.booking.preselectedGone],
  );

  useEffect(() => {
    if (step !== 1) return;
    const ctrl = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runSearch(ctrl.signal);
    return () => ctrl.abort();
  }, [step, runSearch]);

  // Night-by-night price of the selected room.
  useEffect(() => {
    if (!selected || !range.checkIn || !range.checkOut) return;
    const ctrl = new AbortController();
    const q = new URLSearchParams({
      checkIn: range.checkIn,
      checkOut: range.checkOut,
      adults: "1",
      children: "0",
      roomId: selected.room_id,
    });
    fetch(`/api/availability?${q}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: { nightly?: Nightly }) => setNightly(d.nightly ?? []))
      .catch(() => {});
    return () => ctrl.abort();
  }, [selected, range.checkIn, range.checkOut]);

  function validateDetails(): boolean {
    const errs: typeof fieldErrors = {};
    if (!details.firstName.trim()) errs.firstName = dict.errors.first_name_required;
    if (!details.lastName.trim()) errs.lastName = dict.errors.last_name_required;
    if (details.firstName.trim() && details.firstName.trim().length < 2) errs.firstName = dict.errors.first_name_too_short;
    if (details.lastName.trim() && details.lastName.trim().length < 2) errs.lastName = dict.errors.last_name_too_short;
    if (!/^[A-Z0-9]{6,20}$/.test(idNormalized)) errs.idNumber = details.idNumber.trim() ? dict.errors.invalid_id_number : dict.errors.id_number_required;
    if (totalGuests > roomCapacity) errs.adults = dict.errors.MKR_TOO_MANY_GUESTS;
    if (!normalizePhone(details.phone)) errs.phone = dict.errors.invalid_phone;
    if (details.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(details.email.trim())) errs.email = dict.errors.invalid_email;
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function goTo(s: number) {
    setStep(s);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submit() {
    if (!accept) {
      setFieldErrors((e) => ({ ...e, accept: dict.errors.policies_required }));
      return;
    }
    if (!room || !selected || !range.checkIn || !range.checkOut) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          checkIn: range.checkIn,
          checkOut: range.checkOut,
          adults: guests.adults,
          children: guests.children,
          lastName: details.lastName.trim(),
          firstName: details.firstName.trim(),
          idNumber: idNormalized,
          phone: details.phone,
          email: details.email || undefined,
          note: details.note || undefined,
          arrivalWindow: details.arrival || undefined,
          expectedTotal: selected.total_amount ?? undefined,
          acceptPolicies: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reference?: string; error?: string; fields?: Record<string, string> };
      if (res.ok && data.reference) {
        router.push(`/${locale}/reservation/${data.reference}`);
        return;
      }
      const code = data.error ?? "generic";
      if (code === "validation" && data.fields) {
        const map = dict.errors as Record<string, string>;
        setFieldErrors(Object.fromEntries(Object.entries(data.fields).map(([k, v]) => [k, map[v] ?? dict.errors.generic])));
        goTo(2);
      } else if (code === "MKR_UNAVAILABLE" || code === "MKR_MAINTENANCE" || code === "MKR_ROOM_TYPE_UNAVAILABLE") {
        setBanner(dict.errors.MKR_UNAVAILABLE);
        setRoomId(undefined);
        goTo(1);
        await runSearch();
      } else if (code === "MKR_PRICE_CHANGED") {
        setBanner(dict.errors.MKR_PRICE_CHANGED);
        await runSearch();
      } else {
        setBanner((dict.errors as Record<string, string>)[code] ?? dict.errors.generic);
      }
    } catch {
      setBanner(dict.errors.generic);
    } finally {
      setSubmitting(false);
    }
  }

  const canContinue = step === 0 ? Boolean(range.checkIn && range.checkOut) : step === 1 ? Boolean(selected) : true;

  function next() {
    setBanner(null);
    if (step === 2 && !validateDetails()) return;
    goTo(Math.min(STEP_COUNT - 1, step + 1));
  }
  function back() {
    setBanner(null);
    goTo(Math.max(0, step - 1));
  }

  const set = (k: keyof Details) => (v: string) => {
    setDetails((d) => ({ ...d, [k]: v }));
    setFieldErrors((f) => ({ ...f, [k]: undefined, fullName: undefined }));
  };

  const freeRooms = results.map((r) => ({ result: r, room: byId.get(r.room_id)! }));
  const freeCategories = [...new Map(freeRooms.map(({ room: r }) => [r.category.id, r.category])).values()];
  const visible = category ? freeRooms.filter((x) => x.room.category.id === category) : freeRooms;

  return (
    <div ref={top} className="grid scroll-mt-28 gap-8 lg:grid-cols-[1.65fr_1fr] lg:gap-10">
      <div className="card glass overflow-hidden">
        {/* Stepper */}
        <div className="border-b border-line px-6 pb-6 pt-7 md:px-10">
          <p className="text-[0.68rem] uppercase tracking-[0.22em] text-gold">{dict.booking.stepOf(step + 1, STEP_COUNT)}</p>
          <ol className="mt-5 flex items-center" aria-label="Étapes">
            {dict.booking.steps.map((label, i) => {
              const done = i < step;
              const current = i === step;
              return (
                <li key={label} className="flex flex-1 items-center last:flex-none" aria-current={current ? "step" : undefined}>
                  <button type="button" disabled={!done} onClick={() => done && goTo(i)} className="group flex items-center gap-3 disabled:cursor-default">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm transition-colors duration-500 ${
                        current ? "border-wine bg-wine text-[#f8f2e7]" : done ? "border-wine/40 text-wine group-hover:bg-wine/5" : "border-line text-mist"
                      }`}
                    >
                      {done ? <Check size={15} strokeWidth={2} /> : <span className="font-display text-base">{i + 1}</span>}
                    </span>
                    <span className={`hidden text-[0.68rem] uppercase tracking-[0.16em] md:block ${current ? "text-ivory" : done ? "text-wine" : "text-mist"}`}>{label}</span>
                  </button>
                  {i < STEP_COUNT - 1 && (
                    <span className="mx-3 h-px flex-1 bg-line">
                      <span className={`block h-px bg-wine transition-[width] duration-700 ease-[var(--ease-luxe)] ${i < step ? "w-full" : "w-0"}`} />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="px-5 py-8 md:px-10 md:py-10">
          {banner && (
            <div role="alert" className="mb-8 flex gap-3 rounded-2xl border border-danger/30 bg-danger/8 px-5 py-4 text-sm text-ivory">
              <AlertCircle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-danger" />
              {banner}
            </div>
          )}

          <div key={step} className="animate-rise">
            {/* Step 1: dates and guests */}
            {step === 0 && (
              <section>
                <h2 className="headline text-3xl text-ivory md:text-4xl">{dict.booking.whenWho}</h2>
                <p className="mt-3 max-w-xl text-sm text-sand">{dict.booking.whenWhoHint}</p>
                {preselected && (
                  <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-wine/8 px-4 py-1.5 text-xs text-wine">
                    <BedDouble size={14} /> {preselected.title} · n° {preselected.label}
                  </p>
                )}
                <div className="mt-8 rounded-[1.5rem] border border-line bg-coal/80 p-5 md:p-7">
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
                <p className="mt-4 min-h-6 text-sm text-sand" aria-live="polite">
                  {range.checkIn && !range.checkOut
                    ? dict.calendar.selectCheckOut
                    : range.checkIn && range.checkOut
                      ? `${formatDate(range.checkIn, locale, "short")} → ${formatDate(range.checkOut, locale, "short")} · ${dict.search.nights(nights)}`
                      : null}
                </p>
              </section>
            )}

            {/* Step 2: choose a free room */}
            {step === 1 && (
              <section>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="headline text-3xl text-ivory md:text-4xl">{dict.booking.chooseRoom}</h2>
                    {range.checkIn && range.checkOut && (
                      <p className="mt-3 text-sm text-sand">
                        {formatDate(range.checkIn, locale, "short")} → {formatDate(range.checkOut, locale, "short")} · {dict.search.nights(nights)}
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={() => goTo(0)} className="chip">
                    <CalendarDays size={13} /> {dict.booking.changeSearch}
                  </button>
                </div>

                {search.state === "loading" && (
                  <div className="mt-8 grid gap-4" aria-live="polite">
                    <p className="flex items-center gap-2 text-sm text-sand"><Loader2 size={16} className="animate-spin" /> {dict.booking.checking}</p>
                    {[0, 1].map((k) => <div key={k} className="h-44 animate-pulse rounded-[1.5rem] bg-smoke/60" />)}
                  </div>
                )}
                {search.state === "error" && (
                  <p className="mt-8 rounded-2xl bg-danger/8 px-5 py-4 text-sm text-danger">{(dict.errors as Record<string, string>)[search.code] ?? dict.errors.generic}</p>
                )}
                {search.state === "ok" && (
                  <>
                    <p className="mt-6 text-xs uppercase tracking-[0.18em] text-gold" aria-live="polite">{dict.booking.roomsFor(results.length)}</p>
                    {results.length === 0 ? (
                      <p className="mt-4 rounded-[1.5rem] border border-line bg-coal/80 px-6 py-10 text-center text-sm text-sand">{dict.booking.noRooms}</p>
                    ) : (
                      <>
                        {freeCategories.length > 1 && (
                          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={dict.rooms.filterLabel}>
                            <button type="button" className="chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
                              {dict.rooms.all} <span className="opacity-60">{freeRooms.length}</span>
                            </button>
                            {freeCategories.map((c) => (
                              <button key={c.id} type="button" className="chip" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                                {c.name} <span className="opacity-60">{freeRooms.filter((x) => x.room.category.id === c.id).length}</span>
                              </button>
                            ))}
                          </div>
                        )}
                        <ul className="mt-6 grid gap-4" role="radiogroup" aria-label={dict.booking.chooseRoom}>
                          {visible.map(({ result, room: r }) => {
                            const on = r.id === roomId;
                            return (
                              <li key={r.id}>
                                <div
                                  className={`group grid gap-4 rounded-[1.5rem] border p-3 transition-[border-color,background-color,box-shadow] duration-500 sm:grid-cols-[13rem_1fr] ${
                                    on ? "border-wine bg-coal shadow-[0_20px_50px_-30px_rgb(58_13_25/0.6)]" : "border-line bg-coal/70 hover:border-wine/40"
                                  }`}
                                >
                                  <div className="relative aspect-[4/3] overflow-hidden rounded-[1.1rem] sm:aspect-auto sm:min-h-44">
                                    <div className="zoom absolute inset-0">
                                      <div className="absolute inset-0">
                                        <RoomImage src={r.photos[0]?.url} alt={r.photos[0]?.alt ?? r.title} sizes="(min-width: 640px) 208px, 100vw" placeholderLabel={dict.rooms.photoSoon} />
                                      </div>
                                    </div>
                                    <span className="glass-dark absolute start-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[0.6rem] uppercase tracking-[0.16em]">{r.category.name}</span>
                                    {r.photos.length > 0 && (
                                      <button type="button" onClick={() => setLightbox({ room: r, index: 0 })} className="glass-dark absolute bottom-2.5 end-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem]">
                                        <Expand size={11} /> {r.photos.length}
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex flex-col px-1 pb-1 sm:py-1 sm:pe-2">
                                    <p className="text-[0.64rem] uppercase tracking-[0.2em] text-mist">N° {r.label}</p>
                                    <h3 className="display text-2xl leading-tight text-ivory">{r.title}</h3>
                                    {r.short_description && <p className="mt-1.5 line-clamp-2 text-sm text-sand">{r.short_description}</p>}
                                    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sand">
                                      <span className="inline-flex items-center gap-1.5"><Users size={13} strokeWidth={1.25} className="text-gold" />{dict.rooms.people(r.capacity)}</span>
                                      {r.beds && <span className="inline-flex items-center gap-1.5"><BedDouble size={13} strokeWidth={1.25} className="text-gold" />{r.beds}</span>}
                                      {r.size_m2 && <span className="inline-flex items-center gap-1.5"><Maximize2 size={12} strokeWidth={1.25} className="text-gold" />{r.size_m2} m²</span>}
                                    </p>
                                    {r.amenities.length > 0 && (
                                      <ul className="mt-3 flex flex-wrap gap-1.5">
                                        {r.amenities.slice(0, 6).map((a) => (
                                          <li key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-smoke/60 px-2.5 py-1 text-[0.68rem] text-sand">
                                            <AmenityIcon name={a.icon} label={a.label} size={12} className="text-wine" />
                                            {a.label}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                    <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
                                      <p className="text-sand">
                                        {result.total_amount === null ? (
                                          <span className="text-sm text-ivory">{dict.booking.priceByHotelShort}</span>
                                        ) : (
                                          <>
                                            <span className="display text-3xl text-wine tabular-nums">{money(result.total_amount)}</span>{" "}
                                            <span className="text-xs">{dict.booking.forStay(result.nights)}</span>
                                          </>
                                        )}
                                      </p>
                                      <button
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        onClick={() => {
                                        setRoomId(r.id);
                                        setGuests((g) => ({
                                          adults: Math.min(g.adults, r.capacity),
                                          children: Math.max(0, Math.min(g.children, r.capacity - Math.min(g.adults, r.capacity))),
                                        }));
                                      }}
                                        className={`btn min-h-11 ${on ? "btn-gold" : "btn-outline"}`}
                                      >
                                        {on ? (<><Check size={15} strokeWidth={2} /> {dict.booking.selected}</>) : dict.booking.chooseThis}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    )}
                  </>
                )}
              </section>
            )}

            {/* Step 3: guest details */}
            {step === 2 && (
              <section>
                <h2 className="headline text-3xl text-ivory md:text-4xl">{dict.booking.yourDetails}</h2>
                <div className="mt-8" />
                <FormGroup title={dict.booking.identitySection}>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field id="firstName" label={dict.booking.firstName} required={dict.booking.required} error={fieldErrors.firstName} icon={<User size={16} strokeWidth={1.25} />}>
                      <input id="firstName" className="field ps-11" autoComplete="given-name" value={details.firstName} aria-invalid={Boolean(fieldErrors.firstName)} onChange={(e) => set("firstName")(e.target.value)} />
                    </Field>
                    <Field id="lastName" label={dict.booking.lastName} required={dict.booking.required} error={fieldErrors.lastName ?? fieldErrors.fullName} icon={<User size={16} strokeWidth={1.25} />}>
                      <input id="lastName" className="field ps-11" autoComplete="family-name" value={details.lastName} aria-invalid={Boolean(fieldErrors.lastName ?? fieldErrors.fullName)} onChange={(e) => set("lastName")(e.target.value)} />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field id="idNumber" label={dict.booking.idNumber} required={dict.booking.required} hint={dict.booking.idNumberHint} error={fieldErrors.idNumber} icon={<IdCard size={16} strokeWidth={1.25} />}>
                        <input id="idNumber" className="field ps-11 uppercase" autoComplete="off" dir="ltr" inputMode="text" maxLength={30} value={details.idNumber} aria-invalid={Boolean(fieldErrors.idNumber)} onChange={(e) => set("idNumber")(e.target.value)} />
                      </Field>
                    </div>
                  </div>
                </FormGroup>

                <FormGroup title={dict.booking.guestsSection}>
                  <div className="rounded-[1.5rem] border border-line bg-coal/80 px-5 py-2 md:px-7">
                    <GuestPicker
                      adults={guests.adults}
                      kids={guests.children}
                      onChange={(g) => {
                        setGuests(g);
                        setFieldErrors((f) => ({ ...f, adults: undefined }));
                      }}
                      labels={dict.search}
                      maxAdults={Math.max(1, roomCapacity - guests.children)}
                      maxChildren={Math.max(0, roomCapacity - guests.adults)}
                    />
                  </div>
                  <p className={`mt-2 text-xs ${fieldErrors.adults ? "text-danger" : "text-mist"}`}>
                    {fieldErrors.adults ?? (room ? dict.booking.capacityHint(room.capacity) : null)}
                  </p>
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
                      {[...ARRIVAL_KEYS, ""].map((k) => (
                        <button key={k || "unknown"} type="button" role="radio" aria-checked={details.arrival === k} aria-pressed={details.arrival === k} onClick={() => set("arrival")(k)} className="chip min-h-11 px-4">
                          {k ? dict.booking.arrivalOptions[k] : dict.booking.arrivalUnknown}
                        </button>
                      ))}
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

            {/* Step 4: review */}
            {step === 3 && room && selected && range.checkIn && range.checkOut && (
              <section>
                <h2 className="headline text-3xl text-ivory md:text-4xl">{dict.booking.review}</h2>
                <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
                  <ReviewRow label={dict.booking.room} value={`${room.title} · n° ${room.label} · ${room.category.name}`} onEdit={() => goTo(1)} editLabel={dict.booking.edit} />
                  <ReviewRow
                    label={dict.booking.dates}
                    value={`${dict.booking.from} ${formatDate(range.checkIn, locale)} ${dict.booking.to} ${formatDate(range.checkOut, locale)} · ${dict.search.nights(nights)}`}
                    onEdit={() => goTo(0)}
                    editLabel={dict.booking.edit}
                  />
                  <ReviewRow label={dict.booking.guests} value={dict.search.guestsSummary(guests.adults, guests.children)} onEdit={() => goTo(2)} editLabel={dict.booking.edit} />
                  <ReviewRow label={dict.booking.idNumber} value={idNormalized} onEdit={() => goTo(2)} editLabel={dict.booking.edit} />
                  <ReviewRow label={dict.booking.contact} value={[`${details.lastName.trim()} ${details.firstName.trim()}`, details.phone, details.email].filter(Boolean).join(" · ")} onEdit={() => goTo(2)} editLabel={dict.booking.edit} />
                  {details.arrival && <ReviewRow label={dict.booking.arrival} value={dict.booking.arrivalOptions[details.arrival]} onEdit={() => goTo(2)} editLabel={dict.booking.edit} />}
                  {details.note.trim() && <ReviewRow label={dict.booking.requests} value={details.note.trim()} onEdit={() => goTo(2)} editLabel={dict.booking.edit} />}
                </dl>

                <div className="mt-8 rounded-[1.5rem] border border-line bg-coal/80 p-6">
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
                      className="mt-1 h-4 w-4 accent-[var(--color-wine)]"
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
          <div className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-7">
            {step > 0 ? <button type="button" onClick={back} className="btn btn-ghost">{dict.booking.back}</button> : <span />}
            {step < STEP_COUNT - 1 ? (
              <button type="button" onClick={next} disabled={!canContinue} className="btn btn-gold min-w-44 pe-7">
                {dict.booking.continue}
                <ArrowBadge />
              </button>
            ) : (
              <button type="button" onClick={submit} disabled={submitting || !selected} className="btn btn-gold">
                {submitting ? (<><Loader2 size={16} className="animate-spin" /> {dict.booking.submitting}</>) : dict.booking.submit}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Summary */}
      <aside className="lg:sticky lg:top-28 lg:self-start">
        <div className="card overflow-hidden p-2.5">
          <div className="relative aspect-[16/11] overflow-hidden rounded-[1.35rem]">
            <RoomImage src={room?.photos[0]?.url} alt={room?.photos[0]?.alt ?? room?.title ?? ""} sizes="(min-width: 1024px) 35vw, 100vw" placeholderLabel={dict.rooms.photoSoon} />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_35%,rgb(34_7_15/0.85))]" />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <p className="text-[0.68rem] uppercase tracking-[0.22em] text-[#e2c68e]">{dict.booking.yourStay}</p>
              <p className="display mt-1 text-2xl text-[#f8f2e7]">{room ? room.title : "—"}</p>
              {room && <p className="text-xs text-[#f8f2e7]/75">{room.category.name} · n° {room.label}</p>}
            </div>
          </div>
          <div className="px-4 pb-4 pt-5">
            <ul className="space-y-3 text-sm">
              {range.checkIn ? (
                <li className="flex items-start gap-3 text-sand">
                  <CalendarDays size={16} strokeWidth={1.25} className="mt-0.5 shrink-0 text-gold" />
                  <span>
                    {formatDate(range.checkIn, locale, "short")}
                    {range.checkOut && ` → ${formatDate(range.checkOut, locale, "short")}`}
                    {range.checkOut && <span className="block text-xs text-mist">{dict.search.nights(nights)}</span>}
                  </span>
                </li>
              ) : (
                <li className="text-sm text-mist">{dict.booking.chooseDates}</li>
              )}
              <li className="flex items-center gap-3 text-sand">
                <Users size={16} strokeWidth={1.25} className="shrink-0 text-gold" />
                {dict.search.guestsSummary(guests.adults, guests.children)}
                {room && totalGuests > room.capacity && <span className="text-xs text-danger">{dict.rooms.tooManyGuests}</span>}
              </li>
              {details.arrival && (
                <li className="flex items-center gap-3 text-sand">
                  <Clock size={16} strokeWidth={1.25} className="shrink-0 text-gold" />
                  {dict.booking.arrivalOptions[details.arrival]}
                </li>
              )}
            </ul>

            {selected && (
              <div className="mt-5 border-t border-line pt-5">
                {selected.total_amount !== null && nightly.length > 0 && nightly.every((n) => n.price !== null) && (
                  <>
                    <p className="label">{dict.booking.priceDetail}</p>
                    <ul className="max-h-48 space-y-2 overflow-auto text-sm">
                      {nightly.map((n) => (
                        <li key={n.date} className="flex justify-between gap-4 text-sand">
                          <span>{dict.booking.night} {formatDate(n.date, locale, "short")}</span>
                          <span className="tabular-nums text-ivory">{money(n.price)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
                  <span className="text-xs uppercase tracking-[0.18em] text-sand">{dict.booking.total}</span>
                  {selected.total_amount === null ? (
                    <span className="text-end text-sm text-ivory">{dict.booking.priceByHotel}</span>
                  ) : (
                    <span className="display text-3xl text-wine tabular-nums">{money(selected.total_amount)}</span>
                  )}
                </p>
              </div>
            )}

            <ul className="mt-5 space-y-2.5 border-t border-line pt-5 text-xs text-sand">
              <li className="flex items-center gap-2.5"><BadgeCheck size={15} strokeWidth={1.25} className="text-gold" />{dict.booking.savedInstantly}</li>
              <li className="flex items-center gap-2.5"><Check size={15} strokeWidth={1.25} className="text-gold" />{dict.booking.confirmedByHotel}</li>
              <li className="flex items-center gap-2.5"><CreditCard size={15} strokeWidth={1.25} className="text-gold" />{dict.booking.noOnlinePayment}</li>
            </ul>
          </div>
        </div>
      </aside>

      {lightbox && (
        <PhotoLightbox
          photos={lightbox.room.photos}
          index={lightbox.index}
          onIndex={(i) => setLightbox({ room: lightbox.room, index: i })}
          onClose={() => setLightbox(null)}
          name={lightbox.room.title}
          labels={{ previous: dict.rooms.previous, next: dict.rooms.next, close: dict.rooms.closeGallery }}
        />
      )}
    </div>
  );
}

function FormGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-9">
      <p className="mb-5 flex items-center gap-4 text-[0.68rem] uppercase tracking-[0.22em] text-gold">
        {title}
        <span className="h-px flex-1 bg-line" />
      </p>
      {children}
    </div>
  );
}

function Field({
  id, label, hint, error, required, icon, iconTop, children,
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
        {icon && <span className={`pointer-events-none absolute start-4 text-gold ${iconTop ? "top-4" : "top-1/2 -translate-y-1/2"}`}>{icon}</span>}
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
      <button type="button" onClick={onEdit} className="shrink-0 text-xs uppercase tracking-[0.16em] text-gold hover:text-wine">
        {editLabel}
      </button>
    </div>
  );
}
