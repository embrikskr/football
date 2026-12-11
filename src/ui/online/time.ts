"use client";

import { useEffect, useState } from "react";

const fmt = new Intl.DateTimeFormat("nb-NO", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const fmtDay = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Oslo" });

/** "fre. 19:00" in Norwegian time. */
export const kickoffLabel = (ms: number) => fmt.format(new Date(ms));
export const dayName = (ms: number) => fmtDay.format(new Date(ms));

/** "4:05" or "2 t 10 min" until a time. */
export function untilLabel(ms: number): string {
  if (ms <= 0) return "nå";
  const s = Math.ceil(ms / 1000);
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const h = Math.floor(s / 3600);
  if (h < 48) return `${h} t ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(h / 24)} dager`;
}

/** Server time, ticking once a second. */
export function useServerNow(offset: number, every = 1000): number {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), every);
    return () => clearInterval(id);
  }, [offset, every]);
  return now;
}
