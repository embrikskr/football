import type { Formation, PlayerRatings } from "./types";


/**
 * Diminishing returns of skill. Maps a rating (40..99) to the value it has on
 * the pitch. Going from 55 to 65 is worth about twice as much as going from
 * 85 to 95, so a team of stars is never unbeatable.
 */
export function skillValue(rating: number): number {
  return 100 * (1 - Math.exp(-(rating - 20) / 40));
}

export type Role = "DEF" | "MID" | "FWD";

export function formationLines(f: Formation): { def: number; mid: number; fwd: number } {
  const [d, m, fw] = (
    {
      "2-2": [2, 0, 2],
      "1-2-1": [1, 2, 1],
      "2-1-1": [2, 1, 1],
      "1-1-2": [1, 1, 2],
      "3-1": [3, 0, 1],
    } as const
  )[f];
  return { def: d, mid: m, fwd: fw };
}

/** Role of each outfield slot (lineup index 1..4) for a formation. */
export function formationRoles(f: Formation): Role[] {
  const { def, mid, fwd } = formationLines(f);
  return [...Array<Role>(def).fill("DEF"), ...Array<Role>(mid).fill("MID"), ...Array<Role>(fwd).fill("FWD")];
}

/**
 * The phases of play. Each player adds to every phase according to the role
 * the formation gives them. Because the weights differ by role, the formation
 * decides where a team is strong and where it is thin.
 */
export type Phase = "build" | "progress" | "finish" | "press" | "block" | "lastLine" | "target";

type Attr = keyof PlayerRatings;

export const PHASES: Record<Phase, { attrs: Attr[]; weights: Record<Role, number> }> = {
  /** Playing out from the back (attacking, own third). */
  build: { attrs: ["passing"], weights: { DEF: 1.2, MID: 0.9, FWD: 0.8 } },
  /** Moving through the middle (attacking, middle third). */
  progress: { attrs: ["passing", "pace"], weights: { DEF: 1.0, MID: 1.2, FWD: 0.9 } },
  /** Creating and taking chances (attacking, final third). */
  finish: { attrs: ["shooting", "pace"], weights: { DEF: 0.8, MID: 0.9, FWD: 1.2 } },
  /** Winning the ball high up (defending the opponent's own third). */
  press: { attrs: ["defending", "pace"], weights: { DEF: 0.8, MID: 0.9, FWD: 1.2 } },
  /** Blocking the middle (defending the middle third). */
  block: { attrs: ["defending"], weights: { DEF: 1.0, MID: 1.2, FWD: 0.8 } },
  /** Protecting the goal (defending the final third). */
  lastLine: { attrs: ["defending", "pace"], weights: { DEF: 1.2, MID: 0.9, FWD: 0.8 } },
  /** Being the target of a long ball. */
  target: { attrs: ["pace", "shooting"], weights: { DEF: 0.8, MID: 0.9, FWD: 1.2 } },
};

/** Players out of their natural role lose this share of their rating. */
export const OUT_OF_POSITION = 0.12;

/**
 * Which formation beats which. Every formation beats two and loses to two, so
 * none is best against everything. +1 means the row formation has the edge.
 *
 * - 2-2 beats 1-2-1 and 1-1-2: two forwards against one defender.
 * - 1-2-1 beats 2-1-1 and 3-1: two midfielders win the middle.
 * - 2-1-1 beats 2-2 and 3-1: its midfielder controls a team that has none.
 * - 1-1-2 beats 1-2-1 and 2-1-1: two forwards pin the defence and the middle has to drop.
 * - 3-1 beats 2-2 and 1-1-2: three defenders swallow two forwards, then break into the space behind.
 */
export const FORMATION_EDGE: Record<Formation, Record<Formation, number>> = {
  "2-2": { "2-2": 0, "1-2-1": 1, "2-1-1": -1, "1-1-2": 1, "3-1": -1 },
  "1-2-1": { "2-2": -1, "1-2-1": 0, "2-1-1": 1, "1-1-2": -1, "3-1": 1 },
  "2-1-1": { "2-2": 1, "1-2-1": -1, "2-1-1": 0, "1-1-2": -1, "3-1": 1 },
  "1-1-2": { "2-2": -1, "1-2-1": 1, "2-1-1": 1, "1-1-2": 0, "3-1": -1 },
  "3-1": { "2-2": 1, "1-2-1": -1, "2-1-1": -1, "1-1-2": 1, "3-1": 0 },
};
