import { createRng, type Rng } from "./rng";
import {
  BENCH_SIZE,
  HALF_LENGTH_MS,
  MATCH_LENGTH_MS,
  ON_PITCH,
  SKILL_MAX,
  SKILL_MIN,
  type MatchEvent,
  type MatchInput,
  type MatchResult,
  type Player,
  type Side,
  type TeamInput,
} from "./types";

/** Tunable constants. Kept in one place so balancing never touches the logic. */
const TUNING = {
  actionMinMs: 2000,
  actionMaxMs: 4500,
  /** Fatigue gained per second on the pitch, before stamina and pressing modifiers. */
  fatiguePerSec: 0.004,
  /** Fatigue recovered per second on the bench. */
  recoveryPerSec: 0.006,
  /** How much full fatigue (1.0) reduces a player's effective ratings. */
  fatiguePenalty: 0.3,
  subCheckIntervalMs: 20_000,
  subOffFatigue: 0.3,
  subOnMaxFatigue: 0.15,
} as const;

type Zone = 0 | 1 | 2; // relative to the side in possession: own third, middle, attacking third

interface TeamState {
  side: Side;
  input: TeamInput;
  byId: Map<string, Player>;
  onPitch: string[]; // index 0 is the goalkeeper
  bench: string[];
  fatigue: Map<string, number>;
  lastSubCheck: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const other = (side: Side): Side => (side === "home" ? "away" : "home");

/**
 * Simulates a full match. Pure and deterministic: the same input always
 * returns the same events. Never mutates the input.
 */
export function simulateMatch(input: MatchInput): MatchResult {
  validateTeam(input.home);
  validateTeam(input.away);

  const rng = createRng(input.seed);
  const teams: Record<Side, TeamState> = {
    home: initTeam("home", input.home),
    away: initTeam("away", input.away),
  };
  const events: MatchEvent[] = [];
  const score = { home: 0, away: 0 };

  let t = 0;
  let half: 1 | 2 = 1;
  let possession: Side = "home";
  let zone: Zone = 1;
  let holder = pickOutfield(rng, teams.home);
  let lastPass: { side: Side; from: string; to: string } | null = null;

  const kickoff = (side: Side) => {
    events.push({ t, type: "kickoff", half, side });
    possession = side;
    zone = 1;
    holder = pickOutfield(rng, teams[side]);
    lastPass = null;
  };

  kickoff("home");

  for (;;) {
    const dt = rng.int(TUNING.actionMinMs, TUNING.actionMaxMs);
    const limit = half === 1 ? HALF_LENGTH_MS : MATCH_LENGTH_MS;
    if (t + dt >= limit) {
      updateFatigue(teams, limit - t);
      t = limit;
      if (half === 2) break;
      events.push({ t, type: "halftime" });
      half = 2;
      kickoff("away");
      continue;
    }
    updateFatigue(teams, dt);
    t += dt;

    for (const side of ["home", "away"] as const) {
      const sub = maybeSubstitute(teams[side], t, holder);
      if (sub) events.push({ t, type: "substitution", side, ...sub });
    }

    const att: TeamState = teams[possession];
    const def: TeamState = teams[other(possession)];
    const p = att.byId.get(holder)!;
    const shooting = effective(att, p, "shooting");
    const mentality = att.input.tactics.mentality;

    const wantsShot =
      (zone === 2 && rng.chance(0.3 + mentality / 400)) || (zone === 1 && rng.chance(0.04));

    if (wantsShot) {
      const longShot = zone === 1;
      const onTarget = rng.chance(clamp(0.35 + (shooting - 60) / 120, 0.15, 0.75));
      events.push({ t, type: "shot", side: possession, by: holder, onTarget });
      const keeperId = def.onPitch[0]!;
      const keeping = effective(def, def.byId.get(keeperId)!, "goalkeeping");
      if (onTarget) {
        const goalChance = clamp(0.45 + (shooting - keeping) / 150 - (longShot ? 0.15 : 0), 0.1, 0.8);
        if (rng.chance(goalChance)) {
          score[possession]++;
          const assist =
            lastPass && lastPass.side === possession && lastPass.to === holder ? lastPass.from : undefined;
          events.push({
            t,
            type: "goal",
            side: possession,
            by: holder,
            ...(assist ? { assist } : {}),
          });
          kickoff(other(possession));
          continue;
        }
        events.push({ t, type: "save", side: def.side, by: keeperId });
      }
      // Saved or missed: the defending keeper restarts.
      possession = def.side;
      holder = keeperId;
      zone = 0;
      lastPass = null;
      continue;
    }

    // Pass attempt.
    const passing = effective(att, p, "passing");
    const defending = averageOutfield(def, "defending");
    const passChance = clamp(
      0.6 +
        (passing - defending) / 150 +
        (att.input.tactics.tempo - 50) / 500 -
        (def.input.tactics.pressing - 50) / 400 -
        (zone === 2 ? 0.08 : 0),
      0.25,
      0.92,
    );

    if (rng.chance(passChance)) {
      const to = pickReceiver(rng, att, holder, zone);
      events.push({ t, type: "pass", side: possession, from: holder, to });
      lastPass = { side: possession, from: holder, to };
      holder = to;
      if (zone < 2 && rng.chance(0.35 + mentality / 250)) zone = (zone + 1) as Zone;
    } else {
      const outfield = def.onPitch.slice(1);
      const by = outfield[rng.weightedIndex(outfield.map((id) => effective(def, def.byId.get(id)!, "defending")))]!;
      events.push({ t, type: "tackle", side: def.side, by, on: holder });
      possession = def.side;
      holder = by;
      zone = (2 - zone) as Zone;
      lastPass = null;
    }
  }

  events.push({ t: MATCH_LENGTH_MS, type: "fulltime", score: { ...score } });
  return { events, score };
}

function initTeam(side: Side, input: TeamInput): TeamState {
  return {
    side,
    input,
    byId: new Map(input.players.map((p) => [p.id, p])),
    onPitch: [...input.lineup],
    bench: [...input.bench],
    fatigue: new Map(input.players.map((p) => [p.id, 0])),
    lastSubCheck: 0,
  };
}

function effective(team: TeamState, p: Player, key: keyof Player["ratings"]): number {
  const fatigue = team.fatigue.get(p.id) ?? 0;
  return p.ratings[key] * (1 - TUNING.fatiguePenalty * fatigue);
}

function averageOutfield(team: TeamState, key: keyof Player["ratings"]): number {
  const ids = team.onPitch.slice(1);
  return ids.reduce((sum, id) => sum + effective(team, team.byId.get(id)!, key), 0) / ids.length;
}

function updateFatigue(teams: Record<Side, TeamState>, ms: number) {
  const secs = ms / 1000;
  for (const team of Object.values(teams)) {
    const pressing = team.input.tactics.pressing;
    for (const id of team.onPitch) {
      const p = team.byId.get(id)!;
      const isKeeper = id === team.onPitch[0];
      const rate =
        TUNING.fatiguePerSec * (1.3 - p.ratings.stamina / 100) * (0.8 + pressing / 250) * (isKeeper ? 0.3 : 1);
      team.fatigue.set(id, clamp(team.fatigue.get(id)! + rate * secs, 0, 1));
    }
    for (const id of team.bench) {
      team.fatigue.set(id, clamp(team.fatigue.get(id)! - TUNING.recoveryPerSec * secs, 0, 1));
    }
  }
}

/** Flying substitution: swaps the most tired outfield player for the freshest bench player. */
function maybeSubstitute(team: TeamState, t: number, ballHolder: string): { off: string; on: string } | null {
  if (t - team.lastSubCheck < TUNING.subCheckIntervalMs || team.bench.length === 0) return null;
  team.lastSubCheck = t;

  const candidatesOff = team.onPitch.slice(1).filter((id) => id !== ballHolder);
  if (candidatesOff.length === 0) return null;
  const off = candidatesOff.reduce((a, b) => (team.fatigue.get(b)! > team.fatigue.get(a)! ? b : a));
  const on = team.bench.reduce((a, b) => (team.fatigue.get(b)! < team.fatigue.get(a)! ? b : a));
  if (team.fatigue.get(off)! < TUNING.subOffFatigue || team.fatigue.get(on)! > TUNING.subOnMaxFatigue) return null;

  team.onPitch[team.onPitch.indexOf(off)] = on;
  team.bench[team.bench.indexOf(on)] = off;
  return { off, on };
}

function pickOutfield(rng: Rng, team: TeamState): string {
  return team.onPitch[rng.int(1, team.onPitch.length - 1)]!;
}

function pickReceiver(rng: Rng, team: TeamState, from: string, zone: Zone): string {
  const options = team.onPitch.filter((id) => id !== from);
  const keeperWeight = zone === 0 ? 0.3 : 0.05;
  const weights = options.map((id) => (id === team.onPitch[0] ? keeperWeight : 1));
  return options[rng.weightedIndex(weights)]!;
}

export function validateTeam(team: TeamInput): void {
  const fail = (msg: string): never => {
    throw new Error(`Invalid team ${team.id}: ${msg}`);
  };
  const ids = new Set(team.players.map((p) => p.id));
  if (ids.size !== team.players.length) fail("duplicate player ids");
  if (team.lineup.length !== ON_PITCH) fail(`lineup must have exactly ${ON_PITCH} players`);
  if (team.bench.length > BENCH_SIZE) fail(`bench can have at most ${BENCH_SIZE} players`);
  const used = [...team.lineup, ...team.bench];
  if (new Set(used).size !== used.length) fail("a player is listed twice in lineup/bench");
  for (const id of used) if (!ids.has(id)) fail(`unknown player ${id}`);
  for (const p of team.players) {
    for (const [key, value] of Object.entries(p.ratings)) {
      if (!Number.isFinite(value) || value < SKILL_MIN || value > SKILL_MAX) {
        fail(`${p.id}.${key} must be between ${SKILL_MIN} and ${SKILL_MAX}`);
      }
    }
  }
  for (const [key, value] of Object.entries(team.tactics)) {
    if (!Number.isFinite(value) || value < 0 || value > 100) fail(`tactics.${key} must be between 0 and 100`);
  }
}
