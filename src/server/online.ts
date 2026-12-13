/**
 * The online league, as pure functions. The Supabase edge function only
 * loads rows, calls these, and saves the result, so everything that decides
 * something can be tested here without a database.
 *
 * A league is one World document shared by all clubs in it. Matches are
 * played from a frozen input, the managers' orders and the seed, so anyone
 * can recompute the same match at any time, but the server only ever hands
 * out events up to the current second.
 */
import { smartController, teamStrength } from "@/engine/ai";
import { createMatch, giveOrder, matchResult, playChunk, viewMatch, type MatchState } from "@/engine/match";
import type { Controller } from "@/engine/simulate";
import { CHUNK_MS, FORMATIONS, MATCH_LENGTH_MS, PRESSES, STYLES, TEMPOS, type Command, type MatchInput, type MatchResult, type Side } from "@/engine/types";
import { makeAiClubs, makeFreeAgents, makePlayers, DIVISION_LEVEL } from "@/game/create";
import { ageClub, computeTable, finishProjects, finishRound, leagueMatch, payPrizes } from "@/game/league";
import { roundRobin } from "@/game/schedule";
import { closeSeason } from "@/game/career";
import { relegationSupport, wageDemands, type WageDemand } from "@/game/economy";
import { CUP_AFTER, cupMatch, newCup, nextCupRound, playCupRound } from "@/game/cup";
import { draw } from "@/game/cupDraw";
import { normaliseRoles } from "@/game/players";
import { cleanOrders } from "@/game/orders";
import { membersOf, publicMembers, roleOf } from "@/game/members";
import { ROUNDS, type Club, type World } from "@/game/types";

export type LeagueMode = "normal" | "test";

export const START_CASH = 60_000;
/** Test leagues play a round every this many minutes. */
export const TEST_GAP_MIN = 10;
/** Normal leagues kick off at this hour, Norwegian time, Monday to Friday. */
export const KICKOFF_HOUR = 19;
/** A round is finished this long after kickoff. */
export const ROUND_MS = MATCH_LENGTH_MS + 2_000;

export interface LeagueRow {
  id: string;
  mode: LeagueMode;
  division: number;
  season: number;
  doc: World;
  /** Kickoff of each round, ms since epoch. */
  kickoffs: number[];
}

export interface MatchRow {
  id: string;
  league_id: string;
  round: number;
  home: string;
  away: string;
  kickoff_at: number;
  input: MatchInput;
  /** Strength gap for computer managers who react live. */
  ai: Partial<Record<Side, number>>;
  done: boolean;
  result?: MatchResult;
}

export interface OrderRow {
  match_id: string;
  club_id: string;
  chunk: number;
  command: Command;
}

// ---------------------------------------------------------------------------
// Time

/** Offset of Europe/Oslo from UTC at a given instant, in minutes. */
export function osloOffset(at: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at / 60_000) * 60_000) / 60_000);
}

/** Kickoff times for a season, starting after `from`. */
export function kickoffTimes(mode: LeagueMode, from: number, rounds = ROUNDS): number[] {
  const out: number[] = [];
  if (mode === "test") {
    const gap = TEST_GAP_MIN * 60_000;
    let t = Math.ceil((from + 3 * 60_000) / gap) * gap;
    for (let i = 0; i < rounds; i++, t += gap) {
      out.push(t);
      // Leave one slot free for the "Saturday" cup round.
      if ((CUP_AFTER as readonly number[]).includes(i)) t += gap;
    }
    return out;
  }
  // Weekdays at 19:00 Oslo time, starting with the first one at least an hour away.
  const day = new Date(from);
  day.setUTCHours(12, 0, 0, 0);
  while (out.length < rounds) {
    const dow = day.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      const local = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), KICKOFF_HOUR, 0);
      const at = local - osloOffset(local) * 60_000;
      if (at >= from + 60 * 60_000) out.push(at);
    }
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

/** Cup kickoffs: test leagues use the free slot after the league round, normal leagues Saturday 13:00. */
export const CUP_HOUR = 13;
export function cupKickoffs(mode: LeagueMode, league: number[]): number[] {
  return CUP_AFTER.map((r) => {
    const after = league[r]!;
    if (mode === "test") return after + TEST_GAP_MIN * 60_000;
    const day = new Date(after);
    day.setUTCHours(12, 0, 0, 0);
    do day.setUTCDate(day.getUTCDate() + 1);
    while (day.getUTCDay() !== 6);
    const local = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), CUP_HOUR, 0);
    return local - osloOffset(local) * 60_000;
  });
}

const isoDay = (t: number) => {
  const d = new Date(t + osloOffset(t) * 60_000);
  return d.toISOString().slice(0, 10);
};

// ---------------------------------------------------------------------------
// Leagues and clubs

export function newLeague(args: { id: string; mode: LeagueMode; division: number; season: number; seed: string; now: number; keep?: Club[] }): LeagueRow {
  const kickoffs = kickoffTimes(args.mode, args.now);
  const keep = args.keep ?? [];
  const ai = makeAiClubs(args.seed, args.division, args.season, [], 10 - keep.length).map((c) => ({ ...c, id: `${args.id}-${c.id}` }));
  const clubs = [...keep, ...ai];
  const doc: World = {
    version: 1,
    seed: args.seed,
    season: args.season,
    division: args.division,
    seasonStart: isoDay(kickoffs[0]!),
    round: 0,
    myId: "",
    clubs,
    schedule: roundRobin(clubs.map((c) => c.id), `${args.seed}/s${args.season}`),
    results: [],
    cash: 0,
    trainingPlayed: 0,
    auctions: makeFreeAgents(args.seed, 0, args.season, DIVISION_LEVEL[args.division] ?? 60, 6),
    news: [],
    history: [],
  };
  doc.cup = newCup(doc, cupKickoffs(args.mode, kickoffs));
  return { id: args.id, mode: args.mode, division: args.division, season: args.season, doc, kickoffs };
}

/** Can a new club still join this league? Only before the first kickoff, and only in place of a computer club. */
export function canJoin(l: LeagueRow, now: number): boolean {
  return l.doc.round === 0 && now < l.kickoffs[0]! - 30_000 && l.doc.clubs.some((c) => c.ai);
}

const COLOR_RE = /^#[0-9a-f]{6}$/i;

export function cleanClubInput(name: string, short: string, color: string): { name: string; short: string; color: string } | string {
  const n = name.trim().replace(/\s+/g, " ").slice(0, 28);
  const s = short.trim().toUpperCase().replace(/[^A-ZÆØÅ]/g, "").slice(0, 3);
  if (n.length < 3) return "Navnet må ha minst tre tegn.";
  if (s.length < 2) return "Forkortelsen må ha to eller tre bokstaver.";
  if (!COLOR_RE.test(color)) return "Velg en farge.";
  return { name: n, short: s, color };
}

/** Puts a new human club in the league in place of a computer club. Mutates the document. */
export function addHuman(doc: World, club: { id: string; name: string; short: string; color: string; owner: string; managerName?: string }): Club {
  const slot = [...doc.clubs].reverse().find((c) => c.ai);
  if (!slot) throw new Error("League is full");
  if (doc.clubs.some((c) => c.name.toLowerCase() === club.name.toLowerCase() && !c.ai)) throw new Error("Name taken");
  const players = normaliseRoles(makePlayers(club.id, DIVISION_LEVEL[doc.division] ?? 60, `${doc.seed}/${club.id}`));
  const human: Club = {
    id: club.id,
    name: club.name,
    short: club.short,
    color: club.color,
    ai: false,
    manager: "me",
    players,
    tactics: { formation: "2-1-1", press: "mid", style: "mixed", tempo: "normal", subAtEnergy: 50 },
    rules: [
      { id: "r1", when: "lead2", then: "pressLow", on: true },
      { id: "r2", when: "behindAfterHalf", then: "f1-1-2", on: true },
    ],
    cash: START_CASH,
    owner: club.owner,
    members: [{ user: club.owner, name: club.managerName || "Manager", role: "owner", since: doc.season }],
  };
  doc.clubs = doc.clubs.map((c) => (c.id === slot.id ? human : c));
  doc.schedule = doc.schedule.map((r) => r.map(([h, a]) => [h === slot.id ? human.id : h, a === slot.id ? human.id : a] as [string, string]));
  // Draw the cup again with the new club in it, keeping the kickoffs.
  if (doc.cup) doc.cup = newCup(doc, doc.cup.rounds.map((r) => r.kickoff!));
  return human;
}

/** Puts an existing club (back from a pause) in place of a computer club. Mutates the document. */
export function placeClub(doc: World, c: Club): void {
  const slot = [...doc.clubs].reverse().find((x) => x.ai);
  if (!slot) throw new Error("League is full");
  if (doc.clubs.some((x) => x.name.toLowerCase() === c.name.toLowerCase() && !x.ai)) throw new Error("Name taken");
  const back: Club = { ...c, players: normaliseRoles(c.players.map((p) => ({ ...p, form: 100, eligibleFromRound: 0 }))) };
  delete back.pause;
  doc.clubs = doc.clubs.map((x) => (x.id === slot.id ? back : x));
  doc.schedule = doc.schedule.map((r) => r.map(([h, a]) => [h === slot.id ? back.id : h, a === slot.id ? back.id : a] as [string, string]));
  if (doc.cup) doc.cup = newCup(doc, doc.cup.rounds.map((r) => r.kickoff!));
}

/** Months away cost divisions: the place is kept for one season, then one division down per extra season. */
export function divisionAfterPause(division: number, parkedAt: number, now: number): number {
  const seasons = Math.max(1, Math.ceil((now - parkedAt) / (30 * 86_400_000)));
  return Math.min(5, division + Math.max(0, seasons - 1));
}

/** Days without anyone from the club opening the game before it is paused automatically. */
export const AUTO_PAUSE_DAYS = 30;

/**
 * The league as one manager sees it: their club is "my club", their money is
 * the cash. The seed is hidden, since it would let anyone predict matches.
 */
export function viewFor(l: LeagueRow, clubId: string, user?: string): World {
  const c = l.doc.clubs.find((x) => x.id === clubId);
  const w = structuredClone(l.doc);
  w.seed = "";
  w.myId = clubId;
  w.cash = c?.cash ?? 0;
  if (c && user) {
    const role = roleOf(c, user);
    const self = membersOf(c).find((m) => m.user === user);
    if (role) w.me = { role, name: self?.name ?? "Manager", members: publicMembers(c, user), ...(role === "owner" && c.invite ? { invite: c.invite } : {}) };
  }
  for (const x of w.clubs) {
    delete x.owner;
    delete x.members;
    delete x.invite;
  }
  return w;
}

/** Fields of a club that only the server sees, kept when a manager's view is written back. */
const SERVER_ONLY = ["owner", "members", "invite"] as const;

/** Runs a manager action as that club, and writes the money back to the club. */
export function asClub<T extends { world: World }>(l: LeagueRow, clubId: string, fn: (w: World) => T): T {
  const w = viewFor(l, clubId);
  const r = fn(w);
  const doc = structuredClone(r.world);
  const before = new Map(l.doc.clubs.map((c) => [c.id, c]));
  for (const c of doc.clubs) {
    const old = before.get(c.id);
    if (!old) continue;
    for (const k of SERVER_ONLY) {
      if (old[k] !== undefined) (c as unknown as Record<string, unknown>)[k] = old[k];
    }
  }
  doc.myId = "";
  doc.cash = 0;
  delete doc.me;
  l.doc = doc;
  return r;
}

// ---------------------------------------------------------------------------
// Matches

/** Freezes the inputs of a round at kickoff: saved tactics, squads and form as they are now. */
export function freezeRound(l: LeagueRow, round: number): MatchRow[] {
  const at = l.kickoffs[round]!;
  return (l.doc.schedule[round] ?? []).map(([h, a]) => {
    const { input } = leagueMatch(l.doc, round, h, a);
    const ai: Partial<Record<Side, number>> = {};
    for (const side of ["home", "away"] as const) {
      const c = l.doc.clubs.find((x) => x.id === input[side].id)!;
      const opp = side === "home" ? "away" : "home";
      if (c.manager === "smart") ai[side] = teamStrength(input[side].players, input[side].lineup) - teamStrength(input[opp].players, input[opp].lineup);
    }
    return { id: `${l.id}-s${l.season}-r${round}-${h}-${a}`, league_id: l.id, round, home: h, away: a, kickoff_at: at, input, ai, done: false };
  });
}

/** Cup match rows use round numbers from 100 up, so they never mix with league rounds. */
export const CUP_ROW = 100;

/** Freezes a cup round at kickoff, like a league round. */
export function freezeCupRound(l: LeagueRow, i: number): MatchRow[] {
  const cup = l.doc.cup!;
  const r = cup.rounds[i]!;
  if (i > 0) draw(cup, i);
  return r.ties.map((t) => {
    const { input } = cupMatch(l.doc, i, t);
    const ai: Partial<Record<Side, number>> = {};
    for (const side of ["home", "away"] as const) {
      const c = l.doc.clubs.find((x) => x.id === input[side].id)!;
      const opp = side === "home" ? "away" : "home";
      if (c.manager === "smart") ai[side] = teamStrength(input[side].players, input[side].lineup) - teamStrength(input[opp].players, input[opp].lineup);
    }
    return { id: `${l.id}-s${l.season}-c${i}-${t.home}-${t.away}`, league_id: l.id, round: CUP_ROW + i, home: t.home, away: t.away, kickoff_at: r.kickoff!, input, ai, done: false };
  });
}

/** Plays a match from its frozen input up to `upToMs`, using the orders given for each chunk. */
export function replayMatch(row: MatchRow, orders: OrderRow[], upToMs: number): MatchState {
  const state = createMatch(row.input);
  const controllers: Partial<Record<Side, Controller>> = {};
  for (const side of ["home", "away"] as const) {
    const gap = row.ai[side];
    if (gap !== undefined) controllers[side] = smartController({ strengthGap: gap });
  }
  const sideOf = (clubId: string): Side | null => (row.home === clubId ? "home" : row.away === clubId ? "away" : null);
  const sorted = [...orders].sort((a, b) => a.chunk - b.chunk);
  while (!state.finished && state.chunk * CHUNK_MS <= upToMs) {
    for (const side of ["home", "away"] as const) {
      const c = controllers[side];
      if (c) for (const cmd of c(viewMatch(state), side)) giveOrder(state, side, cmd);
    }
    for (const o of sorted) {
      if (o.chunk !== state.chunk) continue;
      const side = sideOf(o.club_id);
      if (side) giveOrder(state, side, o.command);
    }
    playChunk(state);
  }
  return state;
}

export function fullResult(row: MatchRow, orders: OrderRow[]): MatchResult {
  return matchResult(replayMatch(row, orders, MATCH_LENGTH_MS));
}

/** The chunk an order given now takes effect from: the next one. */
export function orderChunk(row: MatchRow, now: number): number {
  const elapsed = now - row.kickoff_at;
  return Math.max(0, Math.floor(elapsed / CHUNK_MS) + 1);
}

/** Checks an order from a manager. Returns a clean command or null. */
export function cleanCommand(c: unknown, ownIds: readonly string[] = []): Command | null {
  if (!c || typeof c !== "object") return null;
  const x = c as Record<string, unknown>;
  if (x.type === "sub" && typeof x.off === "string" && typeof x.on === "string") return { type: "sub", off: x.off.slice(0, 60), on: x.on.slice(0, 60) };
  if (x.type === "tactics" && x.tactics && typeof x.tactics === "object") {
    const t = x.tactics as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    if (FORMATIONS.includes(t.formation as never)) out.formation = t.formation;
    if (PRESSES.includes(t.press as never)) out.press = t.press;
    if (STYLES.includes(t.style as never)) out.style = t.style;
    if (TEMPOS.includes(t.tempo as never)) out.tempo = t.tempo;
    if (typeof t.subAtEnergy === "number" && t.subAtEnergy >= 0 && t.subAtEnergy <= 80) out.subAtEnergy = Math.round(t.subAtEnergy);
    // Orders replace the whole set, so an empty object clears them.
    if (t.orders && typeof t.orders === "object") out.orders = cleanOrders(t.orders, ownIds);
    return Object.keys(out).length ? { type: "tactics", tactics: out } : null;
  }
  return null;
}

/** What a viewer may see of a live match: events up to now, and their own side's state. */
export function liveView(row: MatchRow, orders: OrderRow[], now: number, clubId: string | null) {
  const elapsed = Math.max(0, Math.min(MATCH_LENGTH_MS, now - row.kickoff_at));
  const started = now >= row.kickoff_at;
  const state = started ? replayMatch(row, orders, elapsed) : null;
  const events = state ? state.events.filter((e) => e.t <= elapsed) : [];
  const side: Side | null = row.home === clubId ? "home" : row.away === clubId ? "away" : null;
  let mine = null;
  if (state && side) {
    const team = state.teams[side];
    const energy: Record<string, number> = {};
    for (const id of [...team.onPitch, ...team.bench]) energy[id] = Math.round((team.energy.get(id) ?? 1) * 100);
    const nextChunk = state.chunk;
    mine = {
      side,
      tactics: { ...team.tactics },
      onPitch: [...team.onPitch],
      bench: [...team.bench],
      energy,
      pending: orders.filter((o) => o.club_id === clubId && o.chunk >= nextChunk).map((o) => ({ chunk: o.chunk, command: o.command })),
      appliesFrom: nextChunk * CHUNK_MS,
    };
  }
  return {
    id: row.id,
    round: row.round,
    home: row.home,
    away: row.away,
    kickoffAt: row.kickoff_at,
    now,
    elapsed,
    started,
    finished: started && now >= row.kickoff_at + MATCH_LENGTH_MS,
    lineups: { home: row.input.home.lineup, away: row.input.away.lineup },
    events,
    stats: state && elapsed >= MATCH_LENGTH_MS ? matchResult(state).stats : null,
    energy: state && elapsed >= MATCH_LENGTH_MS ? matchResult(state).energy : null,
    mine,
  };
}

// ---------------------------------------------------------------------------
// Moving the league forward in time

export interface AdvanceResult {
  /** Matches to insert (the round that just kicked off). */
  started: MatchRow[];
  /** Matches to mark as done, with their results. */
  finished: { id: string; result: MatchResult }[];
  /** A new season row when the season rolled over (same id, new season). */
  seasonEnded: boolean;
}

/**
 * Brings a league up to `now`: freezes rounds that have kicked off, and
 * finishes rounds whose matches are over. `matches` holds this league's
 * existing match rows, `orders` their orders. Mutates `l`.
 */
/** When something next happens in the league (a league or cup kickoff), or Infinity. */
export function nextEventAt(l: LeagueRow): number {
  const r = l.doc.round;
  const ci = nextCupRound(l.doc);
  const leagueAt = r < ROUNDS ? l.kickoffs[r]! : Infinity;
  const cupAt = ci >= 0 && r > CUP_AFTER[ci]! ? l.doc.cup!.rounds[ci]!.kickoff ?? Infinity : Infinity;
  return Math.min(leagueAt, cupAt);
}

export function advance(l: LeagueRow, matches: MatchRow[], orders: OrderRow[], now: number): AdvanceResult {
  const out: AdvanceResult = { started: [], finished: [], seasonEnded: false };
  const rows = [...matches];
  const ofSeason = (m: MatchRow) => m.league_id === l.id && m.id.includes(`-s${l.season}-`);
  for (let guard = 0; guard < ROUNDS + 8; guard++) {
    const r = l.doc.round;
    const ci = nextCupRound(l.doc);
    const leagueAt = r < ROUNDS ? l.kickoffs[r]! : Infinity;
    const cupAt = ci >= 0 ? l.doc.cup!.rounds[ci]!.kickoff ?? Infinity : Infinity;
    // The cup round can only start once the league round before it is over.
    const cupReady = ci >= 0 && r > CUP_AFTER[ci]!;
    if (cupReady && cupAt <= leagueAt) {
      if (now < cupAt) break;
      let round = rows.filter((m) => m.round === CUP_ROW + ci && ofSeason(m));
      if (round.length === 0) {
        round = freezeCupRound(l, ci);
        rows.push(...round);
        out.started.push(...round);
      }
      if (now < cupAt + ROUND_MS) break;
      const played = round.map((m) => {
        const result = fullResult(m, orders.filter((o) => o.match_id === m.id));
        out.finished.push({ id: m.id, result });
        return { input: m.input, result };
      });
      const next = playCupRound(l.doc, played, false);
      for (const t of next.cup!.rounds[ci]!.ties) {
        t.stored = true;
        t.id = `${l.id}-s${l.season}-c${ci}-${t.home}-${t.away}`;
      }
      l.doc = next;
      continue;
    }
    if (r >= ROUNDS) break;
    if (now < leagueAt) break;
    let round = rows.filter((m) => m.round === r && ofSeason(m));
    if (round.length === 0) {
      round = freezeRound(l, r);
      rows.push(...round);
      out.started.push(...round);
    }
    if (now < leagueAt + ROUND_MS) break;
    const played = round.map((m) => {
      const result = fullResult(m, orders.filter((o) => o.match_id === m.id));
      out.finished.push({ id: m.id, result });
      return { input: m.input, result };
    });
    const next = finishRound(l.doc, played);
    // Replays live in the match rows; keep the league document small.
    next.results = next.results.map((x) => {
      if (!x.replay) return x;
      const { replay: _r, ...rest } = x;
      void _r;
      return { ...rest, stored: true, id: `${l.id}-s${l.season}-r${x.round}-${x.home}-${x.away}` };
    });
    l.doc = next;
  }
  if (l.doc.round >= ROUNDS && nextCupRound(l.doc) < 0) out.seasonEnded = true;
  return out;
}

/**
 * Season over: every human club ages a year and moves up, down or stays.
 * Returns the clubs grouped by their next division, ready to be placed in
 * new leagues.
 */
export function endSeason(l: LeagueRow): { division: number; club: Club; position: number; demands: WageDemand[] }[] {
  const table = computeTable(l.doc);
  const doc = structuredClone(l.doc);
  payPrizes(doc);
  finishProjects(doc, ROUNDS, true);
  return doc.clubs
    .filter((c) => !c.ai)
    .map((c) => {
      const position = table.findIndex((r) => r.id === c.id) + 1;
      const division = position <= 2 && l.division > 1 ? l.division - 1 : position >= 9 && l.division < 5 ? l.division + 1 : l.division;
      const club = structuredClone(c);
      closeSeason(club, table[position - 1], position, l.division, l.season);
      const demands = wageDemands(club, { promoted: division < l.division, champion: position === 1 });
      ageClub(club, l.doc.seed, l.season + 1, division);
      if (division > l.division) club.support = { season: l.season + 1, perRound: relegationSupport(l.division, division) };
      return { division, club, position, demands };
    });
}
