/**
 * Training and player development. Pure functions, no randomness: a player
 * improves by the same amount every time for the same plan, age, minutes and
 * talent. That keeps development something the manager can plan and explain.
 *
 * Rules (starting values, to be tuned):
 * - Development happens once per match day, after the round is played.
 * - Young players develop fastest; from about 28 there is almost nothing left,
 *   and from 30 the season-end ageing takes ratings away (see ageClub).
 * - Every player has a talent ceiling ("potential"). The closer the skill is
 *   to it, the slower the gains, and the skill never passes it. This is the
 *   diminishing return that stops squads from growing without limit.
 * - Match minutes add to development on top of training.
 * - Intensity trades development against energy: hard training develops more
 *   but players recover less between matches.
 * - A focus moves most of the gain into one rating. "rest" skips training:
 *   no training gain, but more energy back.
 */
import { trainingLevel } from "./economy";
import { MATCH_LENGTH_MS, type MatchInput, type MatchResult } from "@/engine/types";
import { hashSeed } from "@/engine/rng";
import { skillOf } from "./players";
import type { Club, Focus, Intensity, Ratings, SquadPlayer } from "./types";

export type { Focus, Intensity };
export const INTENSITIES: readonly Intensity[] = ["light", "normal", "hard"];

export const INTENSITY_LABEL: Record<Intensity, string> = { light: "Rolig", normal: "Normal", hard: "Hard" };
export const FOCUS_LABEL: Record<Focus, string> = {
  balanced: "Allsidig",
  skudd: "Skudd",
  pasning: "Pasning",
  forsvar: "Forsvar",
  fart: "Fart",
  utholdenhet: "Utholdenhet",
  keeper: "Keeper",
  rest: "Hvile",
};
export const OUTFIELD_KEYS = ["skudd", "pasning", "forsvar", "fart", "utholdenhet"] as const;

/** Focus options that make sense for a position. */
export function focusOptions(pos: SquadPlayer["pos"]): Focus[] {
  return pos === "K" ? ["balanced", "rest"] : ["balanced", ...OUTFIELD_KEYS, "rest"];
}

export const TRAINING = {
  /** Development multiplier and extra energy recovered per match day, by intensity. */
  intensity: {
    light: { dev: 0.5, recovery: 8 },
    normal: { dev: 1, recovery: 0 },
    hard: { dev: 1.5, recovery: -8 },
  } as Record<Intensity, { dev: number; recovery: number }>,
  /** Extra energy for a player whose focus is "rest" (on top of intensity, which does not apply to him). */
  restRecovery: 12,
  /** Share of the gain on the focused rating, and on each of the other four. */
  focusShare: 2.5,
  otherShare: 0.5,
  /** A full match adds this share of the age rate, on top of training. */
  matchShare: 0.5,
  /** Gains taper off linearly over the last this many points below the ceiling. */
  taper: 10,
  /** A focused rating may go this far above the ceiling of the overall skill. */
  focusOvershoot: 6,
};

/** Rating points per match day at normal intensity, balanced focus and far from the ceiling. */
export function ageRate(age: number): number {
  if (age <= 18) return 0.32;
  if (age <= 21) return 0.24;
  if (age <= 24) return 0.14;
  if (age <= 27) return 0.06;
  if (age <= 29) return 0.02;
  return 0;
}

/**
 * The player's talent ceiling. Stored on the player once set; older saves
 * get one derived from the player id, so it is the same on every device.
 */
export function potentialOf(p: SquadPlayer): number {
  if (p.potential !== undefined) return p.potential;
  const room = p.age <= 18 ? 18 : p.age <= 21 ? 13 : p.age <= 24 ? 8 : p.age <= 27 ? 4 : 1;
  const spread = (hashSeed(`potential/${p.id}`) % 11) - 4; // -4..+6
  return Math.max(p.skill, Math.min(95, p.skill + Math.max(0, room + spread)));
}

/** Rough ceiling shown to the manager: rounded to 5, so it reads as a scouting estimate. */
export function potentialLabel(p: SquadPlayer): string {
  const pot = potentialOf(p);
  if (pot - p.skill <= 1) return "Nådd toppen";
  const lo = Math.floor(pot / 5) * 5;
  return `${lo}–${lo + 5}`;
}

/** Minutes played (0..1 of a full match) for everyone who was on the pitch. */
export function minutesShare(input: MatchInput, result: MatchResult): Record<string, number> {
  const on = new Map<string, number>();
  const out: Record<string, number> = {};
  for (const s of ["home", "away"] as const) for (const id of input[s].lineup) on.set(id, 0);
  const end = MATCH_LENGTH_MS;
  for (const e of result.events) {
    if (e.type !== "substitution") continue;
    const from = on.get(e.off);
    if (from !== undefined) {
      out[e.off] = (out[e.off] ?? 0) + (e.t - from) / end;
      on.delete(e.off);
    }
    on.set(e.on, e.t);
  }
  for (const [id, from] of on) out[id] = (out[id] ?? 0) + (end - from) / end;
  for (const id of Object.keys(out)) out[id] = Math.max(0, Math.min(1, out[id]!));
  return out;
}

export interface Growth {
  playerId: string;
  name: string;
  rating: keyof Ratings;
  to: number;
}

/**
 * One match day of training for a club. Adds gains to each player's progress
 * and turns whole points into rating increases. Returns the rating changes.
 */
export function trainClub(c: Club, minutes: Record<string, number>): Growth[] {
  const intensity = c.training?.intensity ?? "normal";
  // The training ground multiplies training, not match minutes.
  const mult = TRAINING.intensity[intensity].dev * trainingLevel(c).dev;
  const growth: Growth[] = [];
  c.players = c.players.map((p) => {
    const pot = potentialOf(p);
    const focus = p.focus ?? "balanced";
    const rate = ageRate(p.age);
    const room = Math.max(0, Math.min(1, (pot - p.skill) / TRAINING.taper));
    const train = focus === "rest" ? 0 : rate * mult;
    const match = rate * TRAINING.matchShare * (minutes[p.id] ?? 0);
    const keys: (keyof Ratings)[] = p.pos === "K" ? ["keeper"] : [...OUTFIELD_KEYS];
    const dev = { ...(p.dev ?? {}) };
    const ratings = { ...p.ratings };
    for (const k of keys) {
      let share = 1;
      if (p.pos !== "K" && focus !== "balanced" && focus !== "rest") share = k === focus ? TRAINING.focusShare : TRAINING.otherShare;
      // Match minutes are spread evenly; only the training part follows the focus.
      const gain = room * (train * share + match);
      const cap = Math.min(99, k === focus ? pot + TRAINING.focusOvershoot : Math.max(pot, ratings[k]));
      if (ratings[k] >= cap) {
        delete dev[k];
        continue;
      }
      let acc = (dev[k] ?? 0) + gain;
      while (acc >= 1 && ratings[k] < cap) {
        ratings[k] += 1;
        acc -= 1;
        growth.push({ playerId: p.id, name: p.name, rating: k, to: ratings[k] });
      }
      dev[k] = Math.round(acc * 1000) / 1000;
    }
    const skill = skillOf(p.pos, ratings);
    return { ...p, potential: pot, ratings, skill, dev, seasonGrowth: (p.seasonGrowth ?? 0) + (skill - p.skill) };
  });
  return growth;
}

/** Energy a player gets back before the next match day, given the club's plan. */
export function recoveryFor(c: Club, p: SquadPlayer, base: number): number {
  if (p.focus === "rest") return base + TRAINING.restRecovery;
  return base + TRAINING.intensity[c.training?.intensity ?? "normal"].recovery;
}

/** Expected skill gain per match day for a player who plays every minute (for the interface). */
export function expectedPerRound(c: Club, p: SquadPlayer, minutes = 0): number {
  const pot = potentialOf(p);
  const room = Math.max(0, Math.min(1, (pot - p.skill) / TRAINING.taper));
  const rate = ageRate(p.age);
  const train = p.focus === "rest" ? 0 : rate * TRAINING.intensity[c.training?.intensity ?? "normal"].dev * trainingLevel(c).dev;
  const match = rate * TRAINING.matchShare * minutes;
  if (p.pos === "K") return room * (train + match);
  // Skill is the mean of five ratings; balanced spreads equally, a focus gives 2.5 + 4 × 0.5 = 4.5 of 5 shares.
  const shares = p.focus && p.focus !== "balanced" && p.focus !== "rest" ? (TRAINING.focusShare + 4 * TRAINING.otherShare) / 5 : 1;
  return room * (train * shares + match);
}
