/**
 * Fjordcupen: the draw and the bracket. See cup.ts for how a round is played.
 * Kept apart from league.ts so the league can ask about the cup without a cycle.
 */
import { teamStrength } from "@/engine/ai";
import { normaliseRoles, toEnginePlayer } from "./players";
import type { Club, CupRound, CupState, CupTie, World } from "./types";

export const CUP_NAME = "Fjordcupen";
/** The cup round is played after these league rounds (0-based): Saturdays of week 1 to 4. */
export const CUP_AFTER = [4, 9, 14, 17] as const;
export const CUP_ROUND_NAMES = ["1. runde", "Kvartfinale", "Semifinale", "Finale"] as const;

/** Strength of a squad's best five, used to seed the cup. */
function seedStrength(c: Club): number {
  const players = normaliseRoles(c.players).map(toEnginePlayer);
  return teamStrength(players, players.slice(0, 5).map((p) => p.id));
}

/** A new cup for a league of ten clubs. */
export function newCup(w: Pick<World, "clubs" | "season">, kickoffs?: number[]): CupState {
  const seeded = [...w.clubs].sort((a, b) => seedStrength(b) - seedStrength(a) || a.id.localeCompare(b.id)).map((c) => c.id);
  const rounds: CupRound[] = CUP_ROUND_NAMES.map((name, i) => ({ name, ties: [], done: false, ...(kickoffs?.[i] !== undefined ? { kickoff: kickoffs[i] } : {}) }));
  // Lower seed at home.
  rounds[0]!.ties = [tie(w.season, 0, seeded[9]!, seeded[6]!), tie(w.season, 0, seeded[8]!, seeded[7]!)];
  return { name: CUP_NAME, season: w.season, seeded, rounds };
}

function tie(season: number, round: number, home: string, away: string): CupTie {
  return { id: `s${season}-c${round}-${home}-${away}`, home, away };
}

/** Builds the ties of a round once the round before is played. Mutates the cup. */
export function draw(cup: CupState, i: number): void {
  const r = cup.rounds[i]!;
  if (r.ties.length) return;
  const s = cup.seeded;
  const win = (k: number, j: number) => cup.rounds[k]!.ties[j]!.winner!;
  // Fixed bracket, so everyone can see the road to the final from the start.
  const pairs: [string, string][] =
    i === 1
      ? [[win(0, 1), s[0]!], [s[4]!, s[3]!], [win(0, 0), s[1]!], [s[5]!, s[2]!]]
      : i === 2
        ? [[win(1, 1), win(1, 0)], [win(1, 3), win(1, 2)]]
        : [[win(2, 1), win(2, 0)]];
  r.ties = pairs.map(([h, a]) => tie(cup.season, i, h, a));
}

/** Index of the next cup round that is not played, or -1. */
export function nextCupRound(w: World): number {
  if (!w.cup || w.cup.season !== w.season) return -1;
  return w.cup.rounds.findIndex((r) => !r.done);
}

/** Local game: the cup round waiting to be played before the next league round, or -1. */
export function cupDue(w: World): number {
  const i = nextCupRound(w);
  if (i < 0) return -1;
  return w.round > CUP_AFTER[i]! ? i : -1;
}

/** Is the club still in the cup this season? */
export function inCup(w: World, clubId: string): boolean {
  const i = nextCupRound(w);
  if (i < 0) return false;
  if (i === 0) return true; // everyone is in until the first round is played (byes too)
  const prev = w.cup!.rounds[i - 1]!;
  return prev.ties.some((t) => t.winner === clubId) || (i === 1 && w.cup!.seeded.slice(0, 6).includes(clubId));
}

/** Does the club play a cup match in this pass week (0..3)? */
export function playsCupWeek(w: World, clubId: string, week: number): boolean {
  const r = w.cup?.season === w.season ? w.cup.rounds[week] : undefined;
  if (!r || r.done) return false;
  if (r.ties.length) return r.ties.some((t) => t.home === clubId || t.away === clubId);
  return inCup(w, clubId);
}

/** The club's tie in a cup round, building the draw if needed. */
export function cupTieFor(w: World, i: number, clubId: string): CupTie | null {
  if (!w.cup) return null;
  if (i > 0 && w.cup.rounds[i - 1]!.done) draw(w.cup, i);
  return w.cup.rounds[i]?.ties.find((t) => t.home === clubId || t.away === clubId) ?? null;
}

