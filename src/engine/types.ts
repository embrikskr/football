/** Core match engine types. No dependencies on rendering, database or UI. */

export const SKILL_MIN = 40;
export const SKILL_MAX = 99;

export const MATCH_LENGTH_MS = 5 * 60 * 1000;
export const HALF_LENGTH_MS = MATCH_LENGTH_MS / 2;
/** The engine advances in chunks of this length. Orders take effect at chunk boundaries. */
export const CHUNK_MS = 15_000;
export const CHUNKS_PER_MATCH = MATCH_LENGTH_MS / CHUNK_MS; // 20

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
  /** Energy carried into the match, 0..100. Players who play every match start tired. Default 100. */
  condition?: number;
}

/** Outfield shape. Numbers are defenders-midfielders-forwards; "2-2" and "3-1" have no midfielder. */
export type Formation = "2-2" | "1-2-1" | "2-1-1" | "1-1-2" | "3-1";
export const FORMATIONS: readonly Formation[] = ["2-2", "1-2-1", "2-1-1", "1-1-2", "3-1"];

/** Where the team wins the ball back. High: in the opponent's half. Low: deep, in front of goal. */
export type Press = "high" | "mid" | "low";
/** How the team moves the ball forward. */
export type Style = "short" | "mixed" | "long";
/** How quickly the team plays. Fast gives more chances for both teams, slow gives fewer. */
export type Tempo = "slow" | "normal" | "fast";

export const PRESSES: readonly Press[] = ["high", "mid", "low"];
export const STYLES: readonly Style[] = ["short", "mixed", "long"];
export const TEMPOS: readonly Tempo[] = ["slow", "normal", "fast"];

/** Where an outfield player plays within the formation. */
export type Line = "back" | "normal" | "forward";
/** How eagerly a player shoots when he has the ball near goal. */
export type ShootHabit = "less" | "normal" | "more";
export const LINES: readonly Line[] = ["back", "normal", "forward"];
export const SHOOT_HABITS: readonly ShootHabit[] = ["less", "normal", "more"];

/**
 * Individual instruction for one outfield player. Every option has a cost:
 * pushing forward leaves space behind, shooting more wastes possession for poor
 * finishers, and man-marking takes the marker out of the attack.
 */
export interface PlayerOrder {
  line?: Line;
  shoot?: ShootHabit;
  /** Id of an opponent to mark tightly. Only works while both are on the pitch. */
  mark?: string;
}

export interface Tactics {
  formation: Formation;
  press: Press;
  style: Style;
  tempo: Tempo;
  /** Preferred shooter. Gets most of the shots while on the pitch. */
  shooter?: string;
  /**
   * Automatic flying substitution: an outfield player whose energy drops below
   * this (0..100) is swapped for the freshest bench player. 0 turns it off.
   */
  subAtEnergy: number;
  /** Individual instructions by player id. Missing means normal. */
  orders?: Record<string, PlayerOrder>;
}

/** Pre-match instruction, checked at every chunk boundary. Later instructions win. */
export interface Instruction {
  when: {
    /** Our goals minus theirs is at least this. */
    leadAtLeast?: number;
    /** Our goals minus theirs is at most this (e.g. -1 = behind). */
    leadAtMost?: number;
    /** Match clock at or after this, in ms. */
    fromMs?: number;
  };
  set: Partial<Omit<Tactics, "shooter" | "orders">>;
}

export interface TeamInput {
  id: string;
  name: string;
  /**
   * Exactly ON_PITCH ids. Index 0 is the goalkeeper. The outfield players fill the
   * formation in order: defenders first, then midfielders, then forwards.
   */
  lineup: string[];
  /** Up to BENCH_SIZE ids, used for flying substitutions. */
  bench: string[];
  players: Player[];
  tactics: Tactics;
  instructions?: Instruction[];
}

export interface MatchInput {
  home: TeamInput;
  away: TeamInput;
  seed: string;
}

export type Side = "home" | "away";
/** Pitch third, seen from the team on the ball: 0 own third, 1 middle, 2 attacking third. */
export type Zone = 0 | 1 | 2;

export type MatchEvent =
  | { t: number; type: "kickoff"; half: 1 | 2; side: Side }
  | { t: number; type: "pass"; side: Side; from: string; to: string; zone: Zone }
  | { t: number; type: "longball"; side: Side; from: string; to: string; success: boolean }
  | { t: number; type: "tackle"; side: Side; by: string; on: string; zone: Zone }
  | { t: number; type: "counter"; side: Side; by: string }
  | { t: number; type: "shot"; side: Side; by: string; onTarget: boolean; xg: number; longRange: boolean }
  | { t: number; type: "save"; side: Side; by: string }
  | { t: number; type: "goal"; side: Side; by: string; assist?: string }
  | { t: number; type: "substitution"; side: Side; off: string; on: string }
  | { t: number; type: "tactics"; side: Side; tactics: Tactics }
  | { t: number; type: "halftime" }
  | { t: number; type: "fulltime"; score: { home: number; away: number } };

export interface TeamStats {
  shots: number;
  onTarget: number;
  xg: number;
  /** Ms with the ball. */
  possessionMs: number;
  turnoversWonHigh: number;
  counters: number;
  longBallsWon: number;
  longBallsLost: number;
}

export interface MatchResult {
  events: MatchEvent[];
  score: { home: number; away: number };
  stats: Record<Side, TeamStats>;
  /** Energy (0..100) of every player at full time, to carry into the next match. */
  energy: Record<string, number>;
}

/** An order from a manager, applied at the next chunk boundary. */
export type Command =
  | { type: "tactics"; tactics: Partial<Tactics> }
  | { type: "sub"; off: string; on: string };
