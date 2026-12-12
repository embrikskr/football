import type { Instruction, Player, Position, Tactics, TeamInput } from "@/engine/types";
import { BENCH_SIZE } from "@/engine/types";
import type { Club, Pos, Ratings, SquadPlayer, TacticRule, ThenKey, WhenKey } from "./types";

export const POS_TO_ENGINE: Record<Pos, Position> = { K: "GK", FO: "DEF", MB: "MID", SP: "FWD" };
export const ENGINE_TO_POS: Record<Position, Pos> = { GK: "K", DEF: "FO", MID: "MB", FWD: "SP" };
export const POS_LABEL: Record<Pos, string> = { K: "Keeper", FO: "Forsvar", MB: "Midtbane", SP: "Spiss" };

export function toEnginePlayer(p: SquadPlayer): Player {
  const r = p.ratings;
  return {
    id: p.id,
    name: p.name,
    age: p.age,
    position: POS_TO_ENGINE[p.pos],
    ratings: {
      shooting: r.skudd,
      passing: r.pasning,
      defending: r.forsvar,
      pace: r.fart,
      stamina: r.utholdenhet,
      goalkeeping: r.keeper,
    },
    condition: Math.max(0, Math.min(100, Math.round(p.form))),
  };
}

/** The single "ferdighet" number: keepers by goalkeeping, others by their five outfield ratings. */
export function skillOf(pos: Pos, r: Ratings): number {
  if (pos === "K") return Math.round(r.keeper);
  return Math.round((r.skudd + r.pasning + r.forsvar + r.fart + r.utholdenhet) / 5);
}

/** Makes sure exactly five start (one keeper), up to three sit on the bench, the rest are reserves. */
export function normaliseRoles(players: SquadPlayer[], round = 0): SquadPlayer[] {
  const out = players.map((p) => ({ ...p }));
  const can = (p: SquadPlayer) => (p.eligibleFromRound ?? 0) <= round;
  const starters = out.filter((p) => p.role === "start" && can(p));
  let keepers = starters.filter((p) => p.pos === "K");
  // Exactly one keeper among the starters.
  for (const k of keepers.slice(1)) k.role = "bench";
  if (keepers.length === 0) {
    const k = out.filter((p) => p.pos === "K" && can(p)).sort((a, b) => b.skill - a.skill)[0];
    if (k) k.role = "start";
  }
  const byQuality = (a: SquadPlayer, b: SquadPlayer) => b.skill * (0.6 + b.form / 250) - a.skill * (0.6 + a.form / 250);
  let outfield = out.filter((p) => p.role === "start" && p.pos !== "K" && can(p));
  for (const p of outfield.sort(byQuality).slice(4)) p.role = "bench";
  outfield = out.filter((p) => p.role === "start" && p.pos !== "K");
  if (outfield.length < 4) {
    const fill = out.filter((p) => p.role !== "start" && p.pos !== "K" && can(p)).sort(byQuality);
    for (const p of fill.slice(0, 4 - outfield.length)) p.role = "start";
  }
  for (const p of out) if (!can(p) && p.role !== "reserve") p.role = "reserve";
  const bench = out.filter((p) => p.role === "bench");
  for (const p of bench.sort(byQuality).slice(BENCH_SIZE)) p.role = "reserve";
  return out;
}

/** Builds the engine input for a club's matchday squad, from its saved roles and tactics. */
export function teamInput(club: Club, round = 0): TeamInput {
  const players = normaliseRoles(club.players, round);
  const starters = players.filter((p) => p.role === "start");
  const gk = starters.find((p) => p.pos === "K") ?? starters[0]!;
  const lineup = [gk.id, ...starters.filter((p) => p !== gk).map((p) => p.id)];
  const bench = players.filter((p) => p.role === "bench").map((p) => p.id);
  const inSquad = new Set([...lineup, ...bench]);
  const shooter = club.tactics.shooter && lineup.includes(club.tactics.shooter) ? club.tactics.shooter : undefined;
  const tactics: Tactics = { ...club.tactics };
  if (shooter) tactics.shooter = shooter;
  else delete tactics.shooter;
  if (tactics.orders) {
    const orders = Object.fromEntries(Object.entries(tactics.orders).filter(([id]) => inSquad.has(id)));
    if (Object.keys(orders).length > 0) tactics.orders = orders;
    else delete tactics.orders;
  }
  return {
    id: club.id,
    name: club.name,
    lineup,
    bench,
    players: players.filter((p) => inSquad.has(p.id)).map(toEnginePlayer),
    tactics,
    instructions: rulesToInstructions(club.rules),
  };
}

const HALF = 150_000;

export const WHEN_LABEL: Record<WhenKey, string> = {
  lead2: "Vi leder med 2 mål eller mer",
  lead1: "Vi leder",
  behind: "Vi ligger under",
  behindAfterHalf: "Vi ligger under etter pause",
  levelAfterHalf: "Det står likt etter pause",
  lastMinute: "Siste minutt",
};

export const THEN_LABEL: Record<ThenKey, string> = {
  pressLow: "Gå ned i lavt press",
  pressHigh: "Gå opp i høyt press",
  styleLong: "Spill lange baller",
  styleShort: "Spill korte pasninger",
  tempoSlow: "Senk tempoet",
  tempoFast: "Øk tempoet",
  subEarly: "Bytt slitne spillere tidligere (60 %)",
  "f2-2": "Bytt til 2-2",
  "f1-2-1": "Bytt til 1-2-1",
  "f2-1-1": "Bytt til 2-1-1",
  "f1-1-2": "Bytt til 1-1-2",
  "f3-1": "Bytt til 3-1",
};

const WHEN: Record<WhenKey, Instruction["when"]> = {
  lead2: { leadAtLeast: 2 },
  lead1: { leadAtLeast: 1 },
  behind: { leadAtMost: -1 },
  behindAfterHalf: { leadAtMost: -1, fromMs: HALF },
  levelAfterHalf: { leadAtLeast: 0, leadAtMost: 0, fromMs: HALF },
  lastMinute: { fromMs: 240_000 },
};

const THEN: Record<ThenKey, Instruction["set"]> = {
  pressLow: { press: "low" },
  pressHigh: { press: "high" },
  styleLong: { style: "long" },
  styleShort: { style: "short" },
  tempoSlow: { tempo: "slow" },
  tempoFast: { tempo: "fast" },
  subEarly: { subAtEnergy: 60 },
  "f2-2": { formation: "2-2" },
  "f1-2-1": { formation: "1-2-1" },
  "f2-1-1": { formation: "2-1-1" },
  "f1-1-2": { formation: "1-1-2" },
  "f3-1": { formation: "3-1" },
};

export function rulesToInstructions(rules: TacticRule[]): Instruction[] {
  return rules.filter((r) => r.on).map((r) => ({ when: { ...WHEN[r.when] }, set: { ...THEN[r.then] } }));
}

export const PRESS_LABEL = { high: "høyt press", mid: "middels press", low: "lavt press" } as const;
export const STYLE_LABEL = { short: "korte pasninger", mixed: "blandet spill", long: "lange baller" } as const;
export const TEMPO_LABEL = { slow: "rolig tempo", normal: "normalt tempo", fast: "høyt tempo" } as const;

export function tacticSummary(t: Tactics): string {
  return `${t.formation} · ${PRESS_LABEL[t.press]} · ${STYLE_LABEL[t.style]}`;
}

const LIMIT: Record<SquadPlayer["role"], number> = { start: 5, bench: BENCH_SIZE, reserve: 99 };

/**
 * Moves a player to a new group. If the group is full, the player there who
 * fits best (same position, then lowest form) swaps into the old group.
 * The starting five always keeps exactly one keeper.
 */
export function setRole(players: SquadPlayer[], id: string, role: SquadPlayer["role"]): SquadPlayer[] {
  const out = players.map((p) => ({ ...p }));
  const p = out.find((x) => x.id === id);
  if (!p || p.role === role) return out;
  const from = p.role;
  const group = out.filter((x) => x.role === role);
  const keeperSwap = role === "start" && p.pos === "K" ? group.find((x) => x.pos === "K") : undefined;
  const outfieldIntoStart = role === "start" && p.pos !== "K";
  if (keeperSwap) {
    keeperSwap.role = from;
  } else if (group.length >= LIMIT[role]) {
    const pool = group.filter((x) => (outfieldIntoStart ? x.pos !== "K" : true));
    const swap = [...pool].sort((a, b) => Number(b.pos === p.pos) - Number(a.pos === p.pos) || a.form - b.form)[0];
    if (swap) swap.role = from;
  }
  if (from === "start" && p.pos === "K") {
    // Taking the keeper out: bring in the best other keeper.
    const k = out.filter((x) => x.pos === "K" && x.id !== p.id).sort((a, b) => b.skill - a.skill)[0];
    if (k) {
      if (k.role === role) k.role = "start";
      else {
        const was = k.role;
        k.role = "start";
        p.role = was === "start" ? role : was;
        return out;
      }
    }
  }
  p.role = role;
  return out;
}
