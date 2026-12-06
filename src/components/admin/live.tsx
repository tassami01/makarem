"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Maximize, Minimize, RefreshCw } from "lucide-react";

const TZ = "Africa/Algiers";

function subscribeClock(cb: () => void) {
  const t = setInterval(cb, 1000);
  return () => clearInterval(t);
}

/** Live clock at the motel's time zone. */
export function LiveClock() {
  const now = useSyncExternalStore(subscribeClock, () => Math.floor(Date.now() / 1000), () => 0);
  if (!now) return <span className="inline-block h-6 w-40" />;
  const d = new Date(now * 1000);
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  const date = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(d);
  return (
    <span className="flex items-baseline gap-3">
      <span className="font-display text-2xl tabular-nums text-ivory">{time}</span>
      <span className="text-xs capitalize text-sand">{date}</span>
    </span>
  );
}

/**
 * Keeps an always-open screen up to date: refreshes the server data every
 * `seconds`, and right away when the tab becomes visible again.
 */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  const [last, setLast] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      router.refresh();
      setLast(Date.now());
    };
    const t = setInterval(tick, seconds * 1000);
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, seconds]);
  return (
    <button
      type="button"
      onClick={() => {
        router.refresh();
        setLast(Date.now());
      }}
      className="inline-flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.16em] text-mist hover:text-ivory"
      title="Actualiser"
    >
      <RefreshCw size={13} strokeWidth={1.5} />
      {last ? `Actualisé à ${new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(last)}` : `Auto · ${seconds} s`}
    </button>
  );
}

function subscribeFullscreen(cb: () => void) {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
}

export function FullscreenToggle() {
  const on = useSyncExternalStore(subscribeFullscreen, () => Boolean(document.fullscreenElement), () => false);
  return (
    <button
      type="button"
      onClick={() => (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
      className="inline-flex items-center gap-2 border border-gold/25 px-3 py-2 text-[0.68rem] uppercase tracking-[0.16em] text-sand transition-colors hover:border-gold hover:text-ivory"
    >
      {on ? <Minimize size={14} strokeWidth={1.5} /> : <Maximize size={14} strokeWidth={1.5} />}
      {on ? "Quitter le plein écran" : "Plein écran"}
    </button>
  );
}
