import { createRng, type Rng } from "./rng";
import { FORMATION_EDGE, formationRoles, OUT_OF_POSITION, PHASES, skillValue, type Phase, type Role } from "./strength";
import {
  CHUNK_MS,
  HALF_LENGTH_MS,
  MATCH_LENGTH_MS,
  type Command,
  type MatchEvent,
  type MatchInput,
  type MatchResult,
  type Line,
  type Player,
  type PlayerOrder,
  type Press,
  type ShootHabit,
  type Side,
  type Style,
  type Tactics,
  type TeamInput,
  type TeamStats,
  type Tempo,
  type Zone,
} from "./types";
import { validateTeam } from "./validate";

/**
 * Every number that decides how matches play out. Balancing changes this
 * object and never the logic. Values are logits unless noted.
 */
export const TUNING = {
  /** Weight of the strength ratio between the two units in a duel. */
  duel: 1.35,
  /** Base chance (logit) of each kind of action succeeding between equal units. */
  buildBase: 1.1,
  progressBase: 1.2,
  workBase: 0.6,
  longBase: -0.2,
  xgBase: -0.75,
  /** Weight of shooter vs keeper in a shot. */
  shooterVsKeeper: 1.6,
  /** Ms between actions, by the tempo of the team on the ball. */
  actionMs: { fast: [1700, 2600], normal: [2300, 3300], slow: [3000, 4300] } as Record<Tempo, [number, number]>,
  /** Chance to go long instead of passing short, by style, from own third / middle. */
  longChance: { short: [0.06, 0.03], mixed: [0.2, 0.1], long: [0.6, 0.4] } as Record<Style, [number, number]>,
  /** Chance to shoot when in the final third, by tempo. */
  shootChance: { fast: 0.55, normal: 0.45, slow: 0.35 } as Record<Tempo, number>,
  /** Chance of a long shot from the middle third, by the defending team's press. */
  longShotChance: { high: 0.03, mid: 0.05, low: 0.1 } as Record<Press, number>,
  longShotXg: -1.3,
  /** How hard the defending team presses: multiplies its press unit in the attacker's own third. */
  pressPower: { high: 1.45, mid: 1, low: 0.55 } as Record<Press, number>,
  /** Multiplies the defending team's block unit in the middle third. */
  blockPower: { high: 1.15, mid: 1, low: 0.9 } as Record<Press, number>,
  /** Multiplies the defending team's last line in the final third. */
  lastLinePower: { high: 0.9, mid: 1, low: 1.1 } as Record<Press, number>,
  /** Short build-up into each press: patient passing beats a low block, dies against a high press. */
  shortVsPress: { high: -0.85, mid: 0, low: 0.6 } as Record<Press, number>,
  /** Long balls into each press: space behind a high press, no space against a low block. */
  longVsPress: { high: 1.0, mid: 0, low: -1.0 } as Record<Press, number>,
  /** Share of failed build-ups that lose the ball (the rest are recycled), by defending press. */
  loseOnFail: { high: 0.75, mid: 0.55, low: 0.35 } as Record<Press, number>,
  /** Progress bonus for the tempo of the team on the ball. */
  tempoControl: { fast: -0.25, normal: 0, slow: 0.2 } as Record<Tempo, number>,
  /** Chance that a team winning the ball deep breaks at once, by its own tempo. */
  counterChance: { fast: 0.3, normal: 0.15, slow: 0.05 } as Record<Tempo, number>,
  /** Multiplies counter chance by how exposed the team that lost the ball is. */
  counterExposure: { high: 1.3, mid: 1, low: 0.6 } as Record<Press, number>,
  /** Shot bonus after winning the ball high, a counter, or a long ball behind a high line. */
  transitionXg: 0.7,
  /** Logit edge for a formation that beats the opponent's (see FORMATION_EDGE). */
  formationEdge: 0.3,
  /** Shot bonus per pass worked in the final third (capped at 3). */
  patienceXg: 0.15,
  /** A low block crowds the box. */
  lowBlockXg: -0.1,
  /** Energy lost per second on the pitch (before stamina, press and tempo). */
  drainPerSec: 0.003,
  pressDrain: { high: 1.2, mid: 1, low: 0.85 } as Record<Press, number>,
  tempoDrain: { fast: 1.2, normal: 1, slow: 0.85 } as Record<Tempo, number>,
  recoverPerSec: 0.006,
  /** Ratings at zero energy, as a share of full ratings. */
  exhaustedShare: 0.65,

  // Individual player orders (Tactics.orders).
  /** Weight in attacking phases (finish, target, press) by line. */
  lineAttack: { back: 0.75, normal: 1, forward: 1.25 } as Record<Line, number>,
  /** Weight in defending phases (block, lastLine) by line. */
  lineDefend: { back: 1.3, normal: 1, forward: 0.65 } as Record<Line, number>,
  lineDrain: { back: 0.92, normal: 1, forward: 1.1 } as Record<Line, number>,
  /** Added to the counter exposure of a team for each of its players on that line. */
  lineExposure: { back: -0.08, normal: 0, forward: 0.2 } as Record<Line, number>,
  /** Weight for being picked as the shooter. */
  shootPick: { less: 0.35, normal: 1, more: 2.2 } as Record<ShootHabit, number>,
  /** Added to the chance to shoot in the final third when this player has the ball. */
  shootHolder: { less: -0.2, normal: 0, more: 0.15 } as Record<ShootHabit, number>,
  /** Shot quality by habit: shooting more means more rushed shots, less means only clear chances. */
  shootXg: { less: 0.15, normal: 0, more: -0.1 } as Record<ShootHabit, number>,
  /** Share of rating a marked player loses, when marker and target are even. */
  markBase: 0.22,
  /** Weight of the marker in attacking phases: marking takes him out of the attack. */
  markerAttack: 0.7,
  /** Weight of a marked player for receiving the ball and for shooting. */
  markedPick: 0.5,
  markerDrain: 1.08,
  /** Weight of the marker in the block and last line: he follows one man and leaves his zone. */
  markerZone: 0.72,
} as const;

const ATTACK_PHASES: ReadonlySet<Phase> = new Set(["finish", "target", "press"]);
const DEFEND_PHASES: ReadonlySet<Phase> = new Set(["block", "lastLine"]);

interface TeamState {
  side: Side;
  input: TeamInput;
  tactics: Tactics;
  byId: Map<string, Player>;
  onPitch: string[];
  bench: string[];
  energy: Map<string, number>;
  /** Unit strength by phase, rebuilt when energy, lineup or tactics change. */
  units: Record<Phase, number>;
  /** Role of each outfield player on the pitch, from the formation. */
  roles: Map<string, Role>;
  stats: TeamStats;
  /** Indexes into input.instructions already applied. */
  applied: Set<number>;
  /** The other team, for man-marking. */
  opp?: TeamState;
  /** Share of rating lost by each of our players who is being marked. */
  marked: Map<string, number>;
}

interface Ball {
  side: Side;
  zone: Zone;
  holder: string;
  /** Set after a high turnover, counter or long ball in behind; boosts the next shot. */
  transition: boolean;
  patience: number;
  lastPass: { from: string; to: string } | null;
}

export interface MatchState {
  readonly seed: string;
  t: number;
  chunk: number;
  half: 1 | 2;
  score: { home: number; away: number };
  events: MatchEvent[];
  teams: Record<Side, TeamState>;
  ball: Ball;
  pending: Record<Side, Command[]>;
  finished: boolean;
}

/** A read-only view of a running match, for managers and AI. */
export interface MatchView {
  t: number;
  score: { home: number; away: number };
  tactics: Record<Side, Tactics>;
  onPitch: Record<Side, readonly string[]>;
  bench: Record<Side, readonly string[]>;
  energy: Readonly<Record<string, number>>;
  stats: Record<Side, TeamStats>;
  players: Record<Side, readonly Player[]>;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
export const other = (side: Side): Side => (side === "home" ? "away" : "home");

export function createMatch(input: MatchInput): MatchState {
  validateTeam(input.home);
  validateTeam(input.away);
  const teams = { home: initTeam("home", input.home), away: initTeam("away", input.away) };
  teams.home.opp = teams.away;
  teams.away.opp = teams.home;
  rebuildUnits(teams.home);
  rebuildUnits(teams.away);
  const state: MatchState = {
    seed: input.seed,
    t: 0,
    chunk: 0,
    half: 1,
    score: { home: 0, away: 0 },
    events: [],
    teams,
    ball: { side: "home", zone: 1, holder: "", transition: false, patience: 0, lastPass: null },
    pending: { home: [], away: [] },
    finished: false,
  };
  const rng = createRng(`${input.seed}/kickoff`);
  for (const side of ["home", "away"] as const) {
    state.events.push({ t: 0, type: "tactics", side, tactics: { ...teams[side].tactics } });
  }
  kickoff(state, rng, "home");
  return state;
}

/** Queues an order. It is applied at the start of the next chunk. */
export function giveOrder(state: MatchState, side: Side, command: Command): void {
  state.pending[side].push(command);
}

export function viewMatch(state: MatchState): MatchView {
  const energy: Record<string, number> = {};
  for (const team of Object.values(state.teams)) {
    for (const [id, e] of team.energy) energy[id] = Math.round(e * 100);
  }
  return {
    t: state.t,
    score: { ...state.score },
    tactics: { home: { ...state.teams.home.tactics }, away: { ...state.teams.away.tactics } },
    onPitch: { home: [...state.teams.home.onPitch], away: [...state.teams.away.onPitch] },
    bench: { home: [...state.teams.home.bench], away: [...state.teams.away.bench] },
    energy,
    stats: { home: { ...state.teams.home.stats }, away: { ...state.teams.away.stats } },
    players: { home: state.teams.home.input.players, away: state.teams.away.input.players },
  };
}

/**
 * Plays the next 15 seconds. Applies queued orders and pre-match instructions
 * first. Each chunk draws from its own seed, so a match is fully decided by its
 * seed, its input and the orders given at each chunk.
 */
export function playChunk(state: MatchState): MatchEvent[] {
  if (state.finished) return [];
  const rng = createRng(`${state.seed}/${state.chunk}`);
  const firstEvent = state.events.length;

  for (const side of ["home", "away"] as const) {
    applyInstructions(state, side);
    for (const cmd of state.pending[side]) applyCommand(state, side, cmd);
    state.pending[side] = [];
    autoSubstitute(state, side);
  }

  const end = (state.chunk + 1) * CHUNK_MS;
  while (state.t < end) {
    const team = state.teams[state.ball.side];
    const [lo, hi] = TUNING.actionMs[team.tactics.tempo];
    const dt = rng.int(lo, hi);
    if (state.t + dt > end) {
      tick(state, end - state.t);
      break;
    }
    tick(state, dt);
    act(state, rng);
  }

  state.chunk++;
  if (state.t === HALF_LENGTH_MS) {
    state.events.push({ t: state.t, type: "halftime" });
    state.half = 2;
    kickoff(state, rng, "away");
  } else if (state.t >= MATCH_LENGTH_MS) {
    state.events.push({ t: MATCH_LENGTH_MS, type: "fulltime", score: { ...state.score } });
    state.finished = true;
  }
  return state.events.slice(firstEvent);
}

export function matchResult(state: MatchState): MatchResult {
  const energy: Record<string, number> = {};
  for (const team of Object.values(state.teams)) {
    for (const [id, e] of team.energy) energy[id] = Math.round(e * 100);
  }
  return {
    events: state.events,
    score: { ...state.score },
    stats: { home: { ...state.teams.home.stats }, away: { ...state.teams.away.stats } },
    energy,
  };
}

// ---------------------------------------------------------------------------
// Play

function act(state: MatchState, rng: Rng) {
  const ball = state.ball;
  const att = state.teams[ball.side];
  const def = state.teams[other(ball.side)];
  const at = att.tactics;
  const dp = def.tactics.press;

  if (ball.zone === 0) {
    if (rng.chance(TUNING.longChance[at.style][0])) return longBall(state, rng);
    const logit =
      TUNING.buildBase +
      TUNING.duel * Math.log(att.units.build / (def.units.press * TUNING.pressPower[dp])) +
      styleVsPress(at.style, dp);
    if (rng.chance(sigmoid(logit))) return pass(state, rng, 1);
    if (rng.chance(TUNING.loseOnFail[dp])) return turnover(state, rng, 2);
    return pass(state, rng, 0);
  }

  if (ball.zone === 1) {
    if (rng.chance(TUNING.longShotChance[dp])) return shoot(state, rng, true);
    if (rng.chance(TUNING.longChance[at.style][1])) return longBall(state, rng);
    const logit =
      TUNING.progressBase +
      TUNING.duel * Math.log(att.units.progress / (def.units.block * TUNING.blockPower[dp])) +
      TUNING.tempoControl[at.tempo] +
      styleVsPress(at.style, dp) +
      midfieldEdge(att, def);
    if (rng.chance(sigmoid(logit))) return pass(state, rng, 2);
    if (rng.chance(TUNING.loseOnFail[dp])) return turnover(state, rng, 1);
    return pass(state, rng, 1);
  }

  // Final third: shoot, or work the ball for a better chance.
  const shootChance =
    TUNING.shootChance[at.tempo] +
    (ball.transition ? 0.25 : 0) +
    ball.patience * 0.1 +
    TUNING.shootHolder[orderOf(att, ball.holder).shoot ?? "normal"];
  if (rng.chance(shootChance)) return shoot(state, rng, false);
  const logit =
    TUNING.workBase +
    TUNING.duel * Math.log(att.units.finish / (def.units.lastLine * TUNING.lastLinePower[dp])) +
    TUNING.tempoControl[at.tempo] +
    styleVsPress(at.style, dp) +
    finalThirdEdge(att, def);
  if (rng.chance(sigmoid(logit))) {
    pass(state, rng, 2);
    ball.patience = Math.min(3, ball.patience + 1);
    return;
  }
  turnover(state, rng, 0);
}

/** Formation matchup for the team on the ball, in the final third. */
function finalThirdEdge(att: TeamState, def: TeamState): number {
  return FORMATION_EDGE[att.tactics.formation][def.tactics.formation] * TUNING.formationEdge;
}

/** Formation matchup for the team on the ball, in the middle third. */
function midfieldEdge(att: TeamState, def: TeamState): number {
  return FORMATION_EDGE[att.tactics.formation][def.tactics.formation] * TUNING.formationEdge * 0.5;
}

/** Short passing into a press: punished by a high press, rewarded against a low block. */
function styleVsPress(style: Style, press: Press): number {
  return style === "short" ? TUNING.shortVsPress[press] : style === "mixed" ? TUNING.shortVsPress[press] / 2 : 0;
}

function pass(state: MatchState, rng: Rng, zone: Zone) {
  const ball = state.ball;
  const team = state.teams[ball.side];
  const to = pickPlayer(rng, team, zone === 0 ? "build" : zone === 1 ? "progress" : "finish", ball.holder);
  state.events.push({ t: state.t, type: "pass", side: ball.side, from: ball.holder, to, zone });
  ball.lastPass = { from: ball.holder, to };
  ball.holder = to;
  if (zone !== ball.zone) {
    ball.transition = false;
    ball.patience = 0;
  }
  ball.zone = zone;
}

function longBall(state: MatchState, rng: Rng) {
  const ball = state.ball;
  const att = state.teams[ball.side];
  const def = state.teams[other(ball.side)];
  const dp = def.tactics.press;
  const passer = att.byId.get(ball.holder)!;
  const passerValue = skillValue(rating(att, passer, "passing"));
  const to = pickPlayer(rng, att, "target", ball.holder);
  const logit =
    TUNING.longBase +
    TUNING.duel *
      Math.log((att.units.target * (0.5 + passerValue / 140)) / (def.units.lastLine * TUNING.lastLinePower[dp])) +
    TUNING.longVsPress[dp];
  const success = rng.chance(sigmoid(logit));
  state.events.push({ t: state.t, type: "longball", side: ball.side, from: ball.holder, to, success });
  if (success) {
    att.stats.longBallsWon++;
    ball.lastPass = { from: ball.holder, to };
    ball.holder = to;
    ball.zone = 2;
    ball.patience = 0;
    ball.transition = dp === "high";
  } else {
    att.stats.longBallsLost++;
    turnover(state, rng, 0, false);
  }
}

/** The defending team wins the ball in `zone` (seen from the defending team). */
function turnover(state: MatchState, rng: Rng, zone: Zone, logTackle = true) {
  const ball = state.ball;
  const lost = state.teams[ball.side];
  const won = state.teams[other(ball.side)];
  const phase: Phase = zone === 2 ? "press" : zone === 1 ? "block" : "lastLine";
  const by = pickPlayer(rng, won, phase);
  if (logTackle) state.events.push({ t: state.t, type: "tackle", side: won.side, by, on: ball.holder, zone });
  ball.side = won.side;
  ball.holder = by;
  ball.zone = zone;
  ball.patience = 0;
  ball.lastPass = null;
  ball.transition = zone === 2;
  if (zone === 2) won.stats.turnoversWonHigh++;

  if (zone < 2) {
    const p = TUNING.counterChance[won.tactics.tempo] * Math.max(0.3, TUNING.counterExposure[lost.tactics.press] + lineExposure(lost));
    if (rng.chance(p)) {
      state.events.push({ t: state.t, type: "counter", side: won.side, by });
      won.stats.counters++;
      ball.zone = 2;
      ball.transition = true;
    }
  }
}

function shoot(state: MatchState, rng: Rng, longRange: boolean) {
  const ball = state.ball;
  const att = state.teams[ball.side];
  const def = state.teams[other(ball.side)];
  const by = pickShooter(rng, att, ball.holder);
  const keeperId = def.onPitch[0]!;
  const shooter = skillValue(rating(att, att.byId.get(by)!, "shooting"));
  const keeper = skillValue(rating(def, def.byId.get(keeperId)!, "goalkeeping"));
  const logit =
    (longRange ? TUNING.longShotXg : TUNING.xgBase) +
    TUNING.duel * 0.5 * Math.log(att.units.finish / (def.units.lastLine * TUNING.lastLinePower[def.tactics.press])) +
    TUNING.shooterVsKeeper * Math.log(shooter / keeper) +
    (ball.transition && !longRange ? TUNING.transitionXg : 0) +
    (longRange ? 0 : ball.patience * TUNING.patienceXg) +
    (def.tactics.press === "low" && !longRange ? TUNING.lowBlockXg : 0) +
    (longRange ? 0 : finalThirdEdge(att, def) / 2) +
    TUNING.shootXg[orderOf(att, by).shoot ?? "normal"];
  const xg = sigmoid(logit);
  const goal = rng.chance(xg);
  const onTarget = goal || rng.chance(0.45);
  att.stats.shots++;
  att.stats.xg += xg;
  if (onTarget) att.stats.onTarget++;
  state.events.push({
    t: state.t,
    type: "shot",
    side: ball.side,
    by,
    onTarget,
    xg: Math.round(xg * 1000) / 1000,
    longRange,
  });
  if (goal) {
    state.score[ball.side]++;
    const assist = ball.lastPass && ball.lastPass.to === by ? ball.lastPass.from : undefined;
    state.events.push({ t: state.t, type: "goal", side: ball.side, by, ...(assist ? { assist } : {}) });
    kickoff(state, rng, def.side);
    return;
  }
  if (onTarget) state.events.push({ t: state.t, type: "save", side: def.side, by: keeperId });
  ball.side = def.side;
  ball.holder = keeperId;
  ball.zone = 0;
  ball.transition = false;
  ball.patience = 0;
  ball.lastPass = null;
}

function kickoff(state: MatchState, rng: Rng, side: Side) {
  state.events.push({ t: state.t, type: "kickoff", half: state.half, side });
  const team = state.teams[side];
  state.ball = {
    side,
    zone: 1,
    holder: pickPlayer(rng, team, "progress"),
    transition: false,
    patience: 0,
    lastPass: null,
  };
}

/** Passes time: possession, energy drain on the pitch and recovery on the bench. */
function tick(state: MatchState, ms: number) {
  state.teams[state.ball.side].stats.possessionMs += ms;
  state.t += ms;
  const secs = ms / 1000;
  for (const team of Object.values(state.teams)) {
    const drain =
      TUNING.drainPerSec * TUNING.pressDrain[team.tactics.press] * TUNING.tempoDrain[team.tactics.tempo] * secs;
    team.onPitch.forEach((id, i) => {
      const p = team.byId.get(id)!;
      const rate = drain * (1.35 - p.ratings.stamina / 100) * (i === 0 ? 0.25 : orderDrain(team, id));
      team.energy.set(id, clamp(team.energy.get(id)! - rate, 0, 1));
    });
    for (const id of team.bench) {
      team.energy.set(id, clamp(team.energy.get(id)! + TUNING.recoverPerSec * secs, 0, 1));
    }
    rebuildUnits(team);
  }
}

// ---------------------------------------------------------------------------
// Teams

function initTeam(side: Side, input: TeamInput): TeamState {
  const team: TeamState = {
    side,
    input,
    tactics: { ...input.tactics },
    byId: new Map(input.players.map((p) => [p.id, p])),
    onPitch: [...input.lineup],
    bench: [...input.bench],
    energy: new Map(input.players.map((p) => [p.id, clamp((p.condition ?? 100) / 100, 0, 1)])),
    units: { build: 0, progress: 0, finish: 0, press: 0, block: 0, lastLine: 0, target: 0 },
    roles: new Map(),
    stats: {
      shots: 0,
      onTarget: 0,
      xg: 0,
      possessionMs: 0,
      turnoversWonHigh: 0,
      counters: 0,
      longBallsWon: 0,
      longBallsLost: 0,
    },
    applied: new Set(),
    marked: new Map(),
  };
  assignRoles(team);
  rebuildUnits(team);
  return team;
}

/** A player's rating after energy and playing out of position. */
function rating(team: TeamState, p: Player, key: keyof Player["ratings"], role?: Role): number {
  const marked = key === "goalkeeping" ? 0 : (team.marked.get(p.id) ?? 0);
  return Math.max(20, freshRating(team, p, key, role) * (1 - marked));
}

/** Rating after energy and position, before man-marking. */
function freshRating(team: TeamState, p: Player, key: keyof Player["ratings"], role?: Role): number {
  const energy = team.energy.get(p.id) ?? 1;
  const energyShare = TUNING.exhaustedShare + (1 - TUNING.exhaustedShare) * energy;
  const outOfPosition = role && p.position !== role ? 1 - OUT_OF_POSITION : 1;
  return Math.max(20, p.ratings[key] * energyShare * outOfPosition);
}

const NO_ORDER: PlayerOrder = {};

function orderOf(team: TeamState, id: string): PlayerOrder {
  return team.tactics.orders?.[id] ?? NO_ORDER;
}

/** The opponent this player is marking, if both are on the pitch. */
function markTarget(team: TeamState, id: string): string | undefined {
  const target = orderOf(team, id).mark;
  if (!target || !team.opp) return undefined;
  return team.opp.onPitch.indexOf(target) > 0 ? target : undefined;
}

/**
 * Works out who on this team is being marked, and how hard. A good defender
 * with energy left marks better; a quick target is harder to mark.
 */
function updateMarks(team: TeamState) {
  team.marked = new Map();
  const opp = team.opp;
  if (!opp?.tactics.orders) return;
  for (const markerId of opp.onPitch.slice(1)) {
    const target = markTarget(opp, markerId);
    if (!target) continue;
    const marker = skillValue(freshRating(opp, opp.byId.get(markerId)!, "defending", opp.roles.get(markerId)));
    const runner = skillValue(freshRating(team, team.byId.get(target)!, "pace", team.roles.get(target)));
    const share = TUNING.markBase * clamp(marker / runner, 0.6, 1.4);
    team.marked.set(target, Math.max(team.marked.get(target) ?? 0, share));
  }
}

/** How much a player adds to a phase: his role, his line and whether he is marking. */
function phaseWeight(team: TeamState, id: string, phase: Phase): number {
  let w = PHASES[phase].weights[team.roles.get(id)!];
  const order = orderOf(team, id);
  if (order === NO_ORDER) return w;
  const line = order.line ?? "normal";
  if (ATTACK_PHASES.has(phase)) w *= TUNING.lineAttack[line];
  if (DEFEND_PHASES.has(phase)) w *= TUNING.lineDefend[line];
  if (markTarget(team, id)) {
    if (phase === "finish" || phase === "target" || phase === "progress") w *= TUNING.markerAttack;
    if (DEFEND_PHASES.has(phase)) w *= TUNING.markerZone;
  }
  return w;
}

function orderDrain(team: TeamState, id: string): number {
  const order = orderOf(team, id);
  if (order === NO_ORDER) return 1;
  return TUNING.lineDrain[order.line ?? "normal"] * (markTarget(team, id) ? TUNING.markerDrain : 1);
}

/** Extra counter exposure from players pushed forward (or kept back). */
function lineExposure(team: TeamState): number {
  if (!team.tactics.orders) return 0;
  let x = 0;
  for (const id of team.onPitch.slice(1)) x += TUNING.lineExposure[orderOf(team, id).line ?? "normal"];
  return x;
}

/**
 * Gives each outfield player a role in the formation, natural positions first,
 * then in lineup order. A player in a role that is not their position plays
 * below their rating.
 */
function assignRoles(team: TeamState) {
  const slots = formationRoles(team.tactics.formation);
  const ids = team.onPitch.slice(1);
  const roles = new Map<string, Role>();
  const open: Role[] = [];
  for (const role of slots) {
    const id = ids.find((x) => !roles.has(x) && team.byId.get(x)!.position === role);
    if (id) roles.set(id, role);
    else open.push(role);
  }
  for (const id of ids) if (!roles.has(id)) roles.set(id, open.shift()!);
  team.roles = roles;
}

function rebuildUnits(team: TeamState) {
  updateMarks(team);
  for (const phase of Object.keys(PHASES) as Phase[]) {
    const { attrs } = PHASES[phase];
    let sum = 0;
    team.onPitch.slice(1).forEach((id) => {
      const role = team.roles.get(id)!;
      const p = team.byId.get(id)!;
      let v = 0;
      for (const a of attrs) v += skillValue(rating(team, p, a, role));
      sum += phaseWeight(team, id, phase) * (v / attrs.length);
    });
    team.units[phase] = sum;
  }
}

function pickPlayer(rng: Rng, team: TeamState, phase: Phase, not?: string): string {
  const ids = team.onPitch.slice(1);
  const w = ids.map((id) =>
    id === not ? 0 : (phaseWeight(team, id, phase) + 0.05) * (team.marked.has(id) ? TUNING.markedPick : 1),
  );
  return ids[rng.weightedIndex(w)]!;
}

function pickShooter(rng: Rng, team: TeamState, holder: string): string {
  const ids = team.onPitch.slice(1);
  const w = ids.map((id) => {
    const base = phaseWeight(team, id, "finish");
    return (
      base *
      (id === holder ? 3 : 1) *
      (id === team.tactics.shooter ? 4 : 1) *
      TUNING.shootPick[orderOf(team, id).shoot ?? "normal"] *
      (team.marked.has(id) ? TUNING.markedPick : 1)
    );
  });
  return ids[rng.weightedIndex(w)]!;
}

function applyCommand(state: MatchState, side: Side, cmd: Command) {
  const team = state.teams[side];
  if (cmd.type === "tactics") {
    setTactics(state, team, cmd.tactics);
    return;
  }
  substitute(state, team, cmd.off, cmd.on);
}

function setTactics(state: MatchState, team: TeamState, change: Partial<Tactics>) {
  const next = { ...team.tactics, ...change };
  const changed = (Object.keys(next) as (keyof Tactics)[]).some((k) =>
    k === "orders" ? JSON.stringify(next.orders ?? {}) !== JSON.stringify(team.tactics.orders ?? {}) : next[k] !== team.tactics[k],
  );
  if (!changed) return;
  team.tactics = next;
  assignRoles(team);
  rebuildUnits(team);
  if (team.opp) rebuildUnits(team.opp);
  state.events.push({ t: state.t, type: "tactics", side: team.side, tactics: { ...next } });
}

function substitute(state: MatchState, team: TeamState, off: string, on: string): boolean {
  const slot = team.onPitch.indexOf(off);
  const benchSlot = team.bench.indexOf(on);
  if (slot < 1 || benchSlot < 0) return false; // keepers are never swapped by a flying sub
  if (state.ball.side === team.side && state.ball.holder === off) state.ball.holder = on;
  team.onPitch[slot] = on;
  team.bench[benchSlot] = off;
  assignRoles(team);
  rebuildUnits(team);
  if (team.opp) rebuildUnits(team.opp);
  state.events.push({ t: state.t, type: "substitution", side: team.side, off, on });
  return true;
}

function autoSubstitute(state: MatchState, side: Side) {
  const team = state.teams[side];
  const limit = team.tactics.subAtEnergy / 100;
  if (limit <= 0 || team.bench.length === 0) return;
  const off = team.onPitch
    .slice(1)
    .reduce((a, b) => (team.energy.get(b)! < team.energy.get(a)! ? b : a));
  if (team.energy.get(off)! >= limit) return;
  const on = team.bench.reduce((a, b) => (team.energy.get(b)! > team.energy.get(a)! ? b : a));
  if (team.energy.get(on)! <= team.energy.get(off)! + 0.15) return;
  substitute(state, team, off, on);
}

function applyInstructions(state: MatchState, side: Side) {
  const team = state.teams[side];
  const list = team.input.instructions ?? [];
  const lead = state.score[side] - state.score[other(side)];
  list.forEach((ins, i) => {
    const w = ins.when;
    const holds =
      (w.leadAtLeast === undefined || lead >= w.leadAtLeast) &&
      (w.leadAtMost === undefined || lead <= w.leadAtMost) &&
      (w.fromMs === undefined || state.t >= w.fromMs);
    if (holds && !team.applied.has(i)) {
      team.applied.add(i);
      setTactics(state, team, ins.set);
    } else if (!holds && team.applied.has(i) && w.fromMs === undefined) {
      // Score-based instructions can fire again if the score changes back and forth.
      team.applied.delete(i);
    }
  });
}
