import { createRng } from "@/engine/rng";

/**
 * Double round robin: every club meets every other club home and away.
 * Ten clubs give 18 rounds of five matches. Deterministic for a seed.
 */
export function roundRobin(ids: string[], seed: string): [string, string][][] {
  if (ids.length % 2 !== 0) throw new Error("roundRobin needs an even number of clubs");
  const rng = createRng(`${seed}/schedule`);
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const n = order.length;
  const first: [string, string][][] = [];
  const rot = order.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const round: [string, string][] = [];
    const lineup = [order[0]!, ...rot];
    for (let i = 0; i < n / 2; i++) {
      const a = lineup[i]!;
      const b = lineup[n - 1 - i]!;
      // Alternate home and away so nobody plays many home games in a row.
      // Teams move one slot per round, so flipping by slot parity alternates home and away.
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      round.push(flip ? [b, a] : [a, b]);
    }
    first.push(round);
    rot.unshift(rot.pop()!);
  }
  const second = first.map((round) => round.map(([h, a]) => [a, h] as [string, string]));
  return [...first, ...second];
}

const DAYS = ["søn", "man", "tir", "ons", "tor", "fre", "lør"];
const MONTHS = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"];

/** Date of a round: league matches are played Monday to Friday, in order, from the season start. */
export function roundDate(seasonStart: string, round: number): Date {
  const d = new Date(`${seasonStart}T12:00:00`);
  let left = round;
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left--;
  }
  return d;
}

export function dayLabel(d: Date): string {
  const s = `${DAYS[d.getDay()]} ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
  return s[0]!.toUpperCase() + s.slice(1);
}

/** Monday of the week containing `d`, as yyyy-mm-dd. */
export function mondayOf(d: Date): string {
  const x = new Date(d);
  const dow = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dow);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}
