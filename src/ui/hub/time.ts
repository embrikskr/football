/** Display helpers for kickoff times. Presentation only; the server owns the real schedule. */

const DAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];

export interface Clock {
  hour: number;
  minute: number;
}

/** Next time at `clock` on one of `weekdays` (0 = Sunday), strictly after `now`. */
export function nextKickoff(now: Date, clock: Clock, weekdays: number[]): Date {
  for (let add = 0; add < 8; add++) {
    const d = new Date(now);
    d.setDate(now.getDate() + add);
    d.setHours(clock.hour, clock.minute, 0, 0);
    if (weekdays.includes(d.getDay()) && d.getTime() > now.getTime()) return d;
  }
  return now;
}

export function dayLabel(now: Date, at: Date): string {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(at) - start(now)) / 86_400_000);
  const day = diff === 0 ? "I dag" : diff === 1 ? "I morgen" : capitalize(DAYS[at.getDay()] ?? "");
  const hh = String(at.getHours()).padStart(2, "0");
  const mm = String(at.getMinutes()).padStart(2, "0");
  return `${day} ${hh}:${mm}`;
}

export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}t ${m}m`;
  if (h > 0) return `${h}t ${m}m ${String(sec).padStart(2, "0")}s`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
