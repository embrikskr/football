/** Core match engine types. No dependencies on rendering, database or UI. */

export const SKILL_MIN = 40;
export const SKILL_MAX = 99;

export const MATCH_LENGTH_MS = 5 * 60 * 1000;
export const HALF_LENGTH_MS = MATCH_LENGTH_MS / 2;

export const ON_PITCH = 5; // goalkeeper + 4
export const BENCH_SIZE = 3;
export const RESERVES = 2;
export const SQUAD_SIZE = ON_PITCH + BENCH_SIZE + RESERVES; // 10

export type Position = "GK" | "DEF" | "MID" | "FWD";

export interface PlayerRatings {
  shooting: number;
  passing: number;
  defending: number;
  pace: number;
  stamina: number;
  goalkeeping: number;
}

export interface Player {
  id: string;
  name: string;
  age: number;
  position: Position;
  ratings: PlayerRatings;
}

export interface Tactics {
  /** 0 = park the bus, 100 = all-out attack. */
  mentality: number;
  /** 0 = sit deep, 100 = high press. */
  pressing: number;
  /** 0 = long and direct, 100 = short passing. */
  tempo: number;
}

export interface TeamInput {
  id: string;
  name: string;
  /** Exactly ON_PITCH ids; index 0 is the goalkeeper. */
  lineup: string[];
  /** Up to BENCH_SIZE ids, used for flying substitutions. */
  bench: string[];
  players: Player[];
  tactics: Tactics;
}

export interface MatchInput {
  home: TeamInput;
  away: TeamInput;
  seed: string;
}

export type Side = "home" | "away";

export type MatchEvent =
  | { t: number; type: "kickoff"; half: 1 | 2; side: Side }
  | { t: number; type: "pass"; side: Side; from: string; to: string }
  | { t: number; type: "tackle"; side: Side; by: string; on: string }
  | { t: number; type: "shot"; side: Side; by: string; onTarget: boolean }
  | { t: number; type: "save"; side: Side; by: string }
  | { t: number; type: "goal"; side: Side; by: string; assist?: string }
  | { t: number; type: "substitution"; side: Side; off: string; on: string }
  | { t: number; type: "halftime" }
  | { t: number; type: "fulltime"; score: { home: number; away: number } };

export interface MatchResult {
  events: MatchEvent[];
  score: { home: number; away: number };
}
