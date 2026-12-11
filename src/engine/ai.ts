import { createRng } from "./rng";
import { FORMATION_EDGE, formationRoles, skillValue } from "./strength";
import type { Controller } from "./simulate";
import {
  BENCH_SIZE,
  FORMATIONS,
  PRESSES,
  STYLES,
  TEMPOS,
  type Command,
  type Formation,
  type Player,
  type PlayerOrder,
  type Press,
  type Style,
  type Tactics,
  type TeamInput,
} from "./types";

/**
 * Computer managers. Used for AI clubs in the league and to prove that good
 * decisions win matches: a smart manager must beat a random one clearly, also
 * with a slightly weaker squad.
 */

/** What beats what. Kept next to the engine numbers they come from (see match.ts TUNING). */
export const COUNTERS = {
  /** Their press -> the style that beats it. Long balls go behind a high press; patience breaks a low block. */
  styleVsPress: { high: "long", mid: "mixed", low: "short" } as Record<Press, Style>,
  /** Their style -> the press that beats it. Press short build-up high; sit deep against long balls. */
  pressVsStyle: { short: "high", mixed: "mid", long: "low" } as Record<Style, Press>,
  /** Their formation -> the formation that does best against it. */
  formation: {
    "2-2": "1-2-1",
    "1-2-1": "2-1-1",
    "2-1-1": "2-2",
    "1-1-2": "2-2",
    "3-1": "1-2-1",
  } as Record<Formation, Formation>,
};

/** The best tactics against an opponent's tactics. */
export function counterTactics(opp: Tactics, base: Tactics): Tactics {
  return {
    ...base,
    formation: COUNTERS.formation[opp.formation],
    press: COUNTERS.pressVsStyle[opp.style],
    style: COUNTERS.styleVsPress[opp.press],
  };
}

/** Average rating of a player, the number shown as "ferdighet". */
export function overall(p: Player): number {
  const r = p.ratings;
  return p.position === "GK"
    ? r.goalkeeping
    : (r.shooting + r.passing + r.defending + r.pace + r.stamina) / 5;
}

function value(p: Player): number {
  return skillValue(overall(p)) * (0.65 + 0.35 * ((p.condition ?? 100) / 100));
}

/**
 * Picks keeper, four outfield players that fit the formation, and the bench.
 * Rested players are preferred over tired ones.
 */
export function pickSquad(players: Player[], formation: Formation): { lineup: string[]; bench: string[] } {
  const free = [...players].sort((a, b) => value(b) - value(a));
  const take = (pred: (p: Player) => boolean): Player | undefined => {
    const i = free.findIndex(pred);
    return i < 0 ? undefined : free.splice(i, 1)[0];
  };
  const gk = take((p) => p.position === "GK") ?? take(() => true)!;
  const outfield = formationRoles(formation).map((role) => take((p) => p.position === role) ?? take((p) => p.position !== "GK") ?? take(() => true)!);
  const bench: Player[] = [];
  for (let i = 0; i < BENCH_SIZE; i++) {
    const p = take((x) => x.position !== "GK" && !bench.some((b) => b.position === x.position)) ?? take((x) => x.position !== "GK");
    if (p) bench.push(p);
  }
  return { lineup: [gk.id, ...outfield.map((p) => p.id)], bench: bench.map((p) => p.id) };
}

function bestShooter(players: Player[], lineup: string[]): string | undefined {
  const outfield = players.filter((p) => lineup.slice(1).includes(p.id));
  return outfield.sort((a, b) => b.ratings.shooting - a.ratings.shooting)[0]?.id;
}

export function teamStrength(players: Player[], lineup: string[]): number {
  const on = players.filter((p) => lineup.includes(p.id));
  return on.reduce((s, p) => s + overall(p), 0) / on.length;
}

export type ManagerKind = "random" | "habit" | "smart";

export interface PrepareArgs {
  team: Omit<TeamInput, "lineup" | "bench" | "tactics"> & { tactics?: Tactics };
  /** The club's usual tactics. */
  favourite: Tactics;
  /** What scouting shows: the tactics the opponent usually plays. */
  scouted?: Tactics;
  /** Our strength minus theirs, in rating points. */
  strengthGap?: number;
  seed: string;
}

/** Sets up the team before kickoff. */
export function prepareTeam(kind: ManagerKind, args: PrepareArgs): TeamInput {
  const rng = createRng(`${args.seed}/${args.team.id}/prepare`);
  let tactics: Tactics;
  if (kind === "random") {
    tactics = {
      formation: FORMATIONS[rng.int(0, FORMATIONS.length - 1)]!,
      press: PRESSES[rng.int(0, 2)]!,
      style: STYLES[rng.int(0, 2)]!,
      tempo: TEMPOS[rng.int(0, 2)]!,
      subAtEnergy: rng.int(0, 60),
    };
  } else if (kind === "habit" || !args.scouted) {
    tactics = { ...args.favourite };
  } else {
    tactics = counterTactics(args.scouted, args.favourite);
    tactics.tempo = tempoFor(args.strengthGap ?? 0, tacticalEdge(tactics, args.scouted));
    tactics.subAtEnergy = 55;
  }
  const { lineup, bench } = kind === "random" ? pickRandomSquad(args.team.players, rng) : pickSquad(args.team.players, tactics.formation);
  const shooter = kind === "random" ? undefined : bestShooter(args.team.players, lineup);
  return { ...args.team, lineup, bench, tactics: { ...tactics, ...(shooter ? { shooter } : {}) } };
}

function pickRandomSquad(players: Player[], rng: ReturnType<typeof createRng>) {
  const gk = players.find((p) => p.position === "GK") ?? players[0]!;
  const rest = players.filter((p) => p !== gk);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  return { lineup: [gk.id, ...rest.slice(0, 4).map((p) => p.id)], bench: rest.slice(4, 4 + BENCH_SIZE).map((p) => p.id) };
}

const BEATS_STYLE: Record<Press, Style> = { high: "short", mid: "mixed", low: "long" };

/**
 * How many of the three matchups (formation, our style against their press,
 * our press against their style) we win, minus how many we lose.
 */
export function tacticalEdge(mine: Tactics, theirs: Tactics): number {
  let edge = FORMATION_EDGE[mine.formation][theirs.formation];
  if (COUNTERS.styleVsPress[theirs.press] === mine.style && mine.style !== "mixed") edge++;
  if (BEATS_STYLE[theirs.press] === mine.style && mine.style !== "mixed") edge--;
  if (COUNTERS.pressVsStyle[theirs.style] === mine.press && mine.press !== "mid") edge++;
  if (BEATS_STYLE[mine.press] === theirs.style && mine.press !== "mid") edge++;
  return edge;
}

/**
 * The side expected to win each attack wants many attacks: over many chances
 * the better side wins more often. The side expected to lose wants few.
 * Expectation counts both squad strength and the tactical matchup.
 */
export function tempoFor(strengthGap: number, edge = 0): Tactics["tempo"] {
  const expected = strengthGap / 5 + edge;
  return expected >= 1 ? "fast" : expected <= -1 ? "slow" : "normal";
}

/**
 * A manager watching the match live. Every 15 seconds it reads the opponent's
 * tactics and switches to the counter, and manages the game state late on.
 */
export function smartController(opts: { strengthGap: number }): Controller {
  return (view, side) => {
    const opp = side === "home" ? "away" : "home";
    const mine = view.tactics[side];
    const theirs = view.tactics[opp];
    const want: Tactics = counterTactics(theirs, mine);
    const lead = view.score[side] - view.score[opp];
    const left = 300_000 - view.t;
    want.tempo = tempoFor(opts.strengthGap, tacticalEdge(want, theirs));
    // Late on: protect a lead with fewer chances, chase a deficit with more.
    if (left <= 60_000 && lead > 0) want.tempo = "slow";
    if (left <= 90_000 && lead < 0) want.tempo = "fast";
    const change: Partial<Tactics> = {};
    for (const k of ["formation", "press", "style", "tempo"] as const) {
      if (want[k] !== mine[k]) (change as Record<string, unknown>)[k] = want[k];
    }
    // Player orders late on: everyone back to protect a lead, forwards up to chase.
    const outfield = view.onPitch[side].slice(1);
    const line = left <= 60_000 && lead > 0 ? "back" : left <= 90_000 && lead < 0 ? "forward" : undefined;
    const orders: Record<string, PlayerOrder> = {};
    if (line) {
      const roleOf = (id: string) => view.players[side].find((p) => p.id === id)?.position;
      for (const id of outfield) if (line === "back" || roleOf(id) !== "DEF") orders[id] = { line };
    }
    if (JSON.stringify(orders) !== JSON.stringify(mine.orders ?? {})) change.orders = orders;
    const cmds: Command[] = [];
    if (Object.keys(change).length > 0) cmds.push({ type: "tactics", tactics: change });
    return cmds;
  };
}
