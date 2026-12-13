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

/** How hard the club trains between match days. */
export type Intensity = "light" | "normal" | "hard";
/** What a player trains on. "rest" skips training to recover. */
export type Focus = "balanced" | keyof Ratings | "rest";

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
  /** Talent ceiling for the overall skill. Set the first time the player trains. */
  potential?: number;
  /** Training focus. Missing means balanced. */
  focus?: Focus;
  /** Progress towards the next point, per rating (0..1). */
  dev?: Partial<Record<keyof Ratings, number>>;
  /** Skill points gained this season, shown in the squad screen. */
  seasonGrowth?: number;
  /** Time at this club, counted at each season's end. */
  career?: { seasons: number; games: number; goals: number };
  /**
   * Wage demand won at this club, as a share on top of the normal wage for the
   * skill (0.15 = +15 %). Grows after a promotion or a strong season and is
   * dropped when the player changes club.
   */
  raise?: number;
  /** When the player was bought. He cannot be sold again until RESALE_ROUNDS match days have passed. */
  boughtAt?: { season: number; round: number };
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

export type Facility = "stadium" | "training";

export interface Facilities {
  /** 1..5. */
  stadium: number;
  /** 1..5. */
  training: number;
  /** An upgrade under construction. Paid when started, ready after the given round. */
  project?: { kind: Facility; level: number; season: number; readyAfterRound: number };
}

export type LedgerKind = "tickets" | "sponsor" | "tv" | "prize" | "wages" | "upkeep" | "build" | "sale" | "purchase" | "support";

export interface LedgerEntry {
  season: number;
  /** The round the money belongs to (0-based). */
  round: number;
  kind: LedgerKind;
  amount: number;
  note?: string;
}

/** Owner: everything. Coach: tactics, squad, training, live orders. Director: market and facilities. */
export type ClubRole = "owner" | "coach" | "director";

export interface Member {
  /** Signed-in user id. Server only: the browser sees publicMembers(). */
  user: string;
  name: string;
  role: ClubRole;
  /** Season the member joined. */
  since: number;
  /** Last time the member opened the game, ms since epoch. */
  seen?: number;
}

/** A member as the browser sees it. */
export interface PublicMember {
  id: string;
  name: string;
  role: ClubRole;
  since: number;
  me: boolean;
  seen?: number;
}

export type QuestKind = "wins" | "goals" | "tight" | "lowPossession" | "underdog" | "formations" | "cup";

export interface Quest {
  kind: QuestKind;
  target: number;
  xp: number;
  progress: number;
  /** Formations already won with (for "formations"). */
  seen?: string[];
}

/** The club's season pass for one season. */
export interface ClubPass {
  season: number;
  xp: number;
  /** Week of the current quests, 0..3; -1 before the first match. */
  week: number;
  quests: Quest[];
}

export interface Honour {
  season: number;
  kind: "league" | "cup" | "promotion";
  name: string;
  detail?: string;
}

export interface CupTie {
  id: string;
  home: string;
  away: string;
  score?: [number, number];
  /** Penalty shootout after a draw. */
  pens?: [number, number];
  winner?: string;
  scorers?: Scorer[];
  motm?: { id: string; name: string; club: string };
  replay?: StoredReplay;
  /** Online: the replay is kept on the server. */
  stored?: boolean;
}

export interface CupRound {
  name: string;
  ties: CupTie[];
  done: boolean;
  /** Online: kickoff, ms since epoch. */
  kickoff?: number;
}

export interface CupState {
  name: string;
  season: number;
  /** Club ids, strongest first. Seeds 1-6 skip the first round. */
  seeded: string[];
  rounds: CupRound[];
  winner?: string;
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
  /** Training plan. Missing means normal intensity. */
  training?: { intensity: Intensity };
  /** Money of a human club. For the club in `World.myId`, `World.cash` mirrors it. */
  cash?: number;
  /** Signed-in owner of a human club (server only). */
  owner?: string;
  /** Everyone who runs the club, with roles (server only; see World.me). */
  members?: Member[];
  /** Titles won: league, cup, promotion. */
  honours?: Honour[];
  /** One line per finished season. Human clubs only. */
  career?: { season: number; division: number; position: number; w: number; d: number; l: number; gf: number; ga: number }[];
  /** Hall of fame: players who retired after a long time at the club. */
  legends?: { name: string; pos: Pos; seasons: number; games: number; goals: number; retired: number }[];
  /** Season pass progress. Human clubs only. */
  pass?: ClubPass;
  /** Rewards the club owns (kept across seasons) and what it wears. Looks only. */
  cosmetics?: { owned: string[]; kit?: string; badge?: string };
  /** Online: the club sits out this season (asked for during the season before). */
  pause?: { season: number };
  /** Relegation support: extra income per round in the season after a relegation. */
  support?: { season: number; perRound: number };
  /** Rounds in a row the club has ended with negative cash. */
  minusRounds?: number;
  /** Open invite code and the role it gives (server only; the owner sees it in World.me). */
  invite?: { code: string; role: ClubRole };
  /** Stadium and training ground. Missing means level 1 of both. */
  facilities?: Facilities;
  /** Recent money in and out for a human club, newest last. */
  ledger?: LedgerEntry[];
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
  /** Online league: the replay is kept on the server and fetched when needed. */
  stored?: boolean;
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
  /** This season's cup. Missing in saves from before the cup existed. */
  cup?: CupState;
  /** Online: who is looking, their role and the club's members. Missing in the local game. */
  me?: { role: ClubRole; name: string; members: PublicMember[]; invite?: { code: string; role: ClubRole } };
}

export const ROUNDS = 18;

/** Money of a club: human clubs keep it on the club, the local game also mirrors it in World.cash. */
export function clubCash(w: World, id: string): number {
  const c = w.clubs.find((x) => x.id === id);
  return c?.cash ?? (id === w.myId ? w.cash : 0);
}

export function addCash(w: World, id: string, amount: number): void {
  const c = w.clubs.find((x) => x.id === id);
  if (!c) return;
  c.cash = clubCash(w, id) + amount;
  if (id === w.myId) w.cash = c.cash;
}

const LEDGER_MAX = 120;

/** Moves money for a club and writes it in the club's ledger. Only human clubs keep money. */
export function book(w: World, id: string, kind: LedgerKind, amount: number, note?: string, round = w.round): void {
  const c = w.clubs.find((x) => x.id === id);
  if (!c || c.ai || amount === 0) return;
  addCash(w, id, amount);
  const entry: LedgerEntry = { season: w.season, round, kind, amount, ...(note ? { note } : {}) };
  c.ledger = [...(c.ledger ?? []), entry].slice(-LEDGER_MAX);
}
export const SQUAD_MAX = 10;
