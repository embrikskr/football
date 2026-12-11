/**
 * Game state outside a single match: clubs, squads, the league and the market.
 * Pure data, no React or browser APIs. In the prototype this lives in the
 * browser (localStorage); later the same functions run on the server.
 */
import type { Tactics } from "@/engine/types";

export type SquadRole = "start" | "bench" | "reserve";
/** Norwegian position labels used in the interface: keeper, forsvar, midtbane, spiss. */
export type Pos = "K" | "FO" | "MB" | "SP";
export type HairStyle = "short" | "buzz" | "curly" | "long" | "bald" | "mohawk";
export type Pose = "relaxed" | "hips" | "ball" | "crossed" | "wave";

export interface Ratings {
  skudd: number;
  pasning: number;
  forsvar: number;
  fart: number;
  utholdenhet: number;
  keeper: number;
}

export interface SquadPlayer {
  id: string;
  name: string;
  shirt: number;
  pos: Pos;
  age: number;
  /** The single number shown as "ferdighet". Derived from ratings. */
  skill: number;
  /** 0..100. Energy carried into the next match. */
  form: number;
  role: SquadRole;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  pose: Pose;
  ratings: Ratings;
  contract: number;
  /** Last five match grades, 1..10, newest last. */
  grades: number[];
  goals: number;
  assists: number;
  games?: number;
  captain?: boolean;
  trait?: string;
  /** Round number from which this player may play league matches. */
  eligibleFromRound?: number;
}

export type ManagerKind = "me" | "habit" | "smart";

export type WhenKey = "lead2" | "lead1" | "behind" | "behindAfterHalf" | "levelAfterHalf" | "lastMinute";
export type ThenKey =
  | "pressLow"
  | "pressHigh"
  | "styleLong"
  | "styleShort"
  | "tempoSlow"
  | "tempoFast"
  | "subEarly"
  | "f2-2"
  | "f1-2-1"
  | "f2-1-1"
  | "f1-1-2"
  | "f3-1";

export interface TacticRule {
  id: string;
  when: WhenKey;
  then: ThenKey;
  on: boolean;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  color: string;
  /** Run by the computer. Always shown with a KI badge; never wins money prizes. */
  ai: boolean;
  manager: ManagerKind;
  players: SquadPlayer[];
  tactics: Tactics;
  rules: TacticRule[];
}

export interface Scorer {
  id: string;
  name: string;
  side: "home" | "away";
  t: number;
  assist?: string;
}

export interface MatchRecord {
  id: string;
  round: number;
  home: string;
  away: string;
  score: [number, number];
  scorers: Scorer[];
  motm?: { id: string; name: string; club: string };
  /** Full event list and lineups, kept for recent matches so they can be watched again. */
  replay?: StoredReplay;
}

export interface StoredReplay {
  events: import("@/engine/types").MatchEvent[];
  lineups: { home: string[]; away: string[] };
  bench: { home: string[]; away: string[] };
  /** id -> display info, so a replay still works after a player has left. */
  people: Record<string, { name: string; shirt: number; pos: Pos }>;
  grades: Record<string, number>;
  stats?: import("@/engine/types").MatchResult["stats"];
}

export interface Auction {
  id: string;
  player: SquadPlayer;
  seller: string;
  /** Club id of the seller, or "free" for the game's own free agents. */
  sellerId: string;
  minPrice: number;
  bid: number;
  bids: number;
  /** Club id of the highest bidder. */
  leader?: string;
  /** Resolved after this round has been played. */
  endsAfterRound: number;
}

export interface News {
  id: string;
  kind: "kamp" | "marked" | "stall" | "liga" | "klubb";
  title: string;
  detail: string;
}

export interface World {
  version: 1;
  seed: string;
  season: number;
  division: number;
  /** ISO date (yyyy-mm-dd) of the season's first match evening. */
  seasonStart: string;
  /** Index of the next round to play, 0..ROUNDS. Equal to ROUNDS when the season is over. */
  round: number;
  myId: string;
  clubs: Club[];
  /** schedule[round] = list of [homeId, awayId]. */
  schedule: [string, string][][];
  results: MatchRecord[];
  cash: number;
  trainingPlayed: number;
  auctions: Auction[];
  news: News[];
  /** Ids of matches the manager has watched, so the hub can show "new result". */
  history: { season: number; division: number; position: number }[];
}

export const ROUNDS = 18;
export const SQUAD_MAX = 10;
