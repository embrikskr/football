import { teamColor } from "@/ui/kit/look";
import { cupDue, cupMatch, cupTieFor } from "@/game/cup";
import { smartController, teamStrength } from "@/engine/ai";
import { simulateMatch } from "@/engine/simulate";
import type { MatchInput, Side, Tactics } from "@/engine/types";
import { makePlayers } from "@/game/create";
import { club, leagueMatch, myClub, myFixture } from "@/game/league";
import { POS_TO_ENGINE, teamInput, toEnginePlayer, normaliseRoles } from "@/game/players";
import type { Club, World } from "@/game/types";
import type { PersonInfo } from "./replay";
import type { LiveSession, OtherMatch } from "./session";

export interface TrainingOpponent {
  name: string;
  short: string;
  color: string;
  level: number;
  tactics: Tactics;
  smart: boolean;
  note: string;
  label: string;
}

/** Computer teams for friendlies. They never count for anything. */
export const TRAINING: TrainingOpponent[] = [
  { name: "Granheim FK", short: "GFK", color: "#2f9e44", level: 56, smart: false, label: "Lett", note: "Lavt press, lange baller, 3-1", tactics: { formation: "3-1", press: "low", style: "long", tempo: "normal", subAtEnergy: 50 } },
  { name: "Kvitfjell IF", short: "KIF", color: "#94a3b8", level: 62, smart: false, label: "Middels", note: "Balansert 2-2, blandet spill", tactics: { formation: "2-2", press: "mid", style: "mixed", tempo: "normal", subAtEnergy: 50 } },
  { name: "Myrbakken SK", short: "MSK", color: "#8a4fff", level: 67, smart: true, label: "Vanskelig", note: "Høyt press, 1-1-2, svarer på endringene dine", tactics: { formation: "1-1-2", press: "high", style: "short", tempo: "fast", subAtEnergy: 55 } },
];

export function people(clubs: Club[]): Record<string, PersonInfo> {
  const out: Record<string, PersonInfo> = {};
  for (const c of clubs) for (const p of c.players) out[p.id] = { name: p.name, shirt: p.shirt, position: POS_TO_ENGINE[p.pos] };
  return out;
}

const KEEPER_ACCENT = "#ff9b45";

/** Picks a readable colour for the away side when the two clubs look alike. */
export function colours(home: string, away: string): Record<Side, string> {
  const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [a, b] = [hex(home), hex(away)];
  const d = Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  return { home, away: d < 90 ? "#e9ebee" : away };
}
export { KEEPER_ACCENT };

type SessionArgs = Omit<LiveSession, "state" | "timeline" | "clock" | "queued" | "applied"> & { speed: number };

export function leagueSession(w: World, speed: number): SessionArgs | null {
  const fx = myFixture(w);
  if (!fx) return null;
  const { input, controllers } = leagueMatch(w, w.round, fx.home, fx.away);
  const others: OtherMatch[] = [];
  for (const [h, a] of w.schedule[w.round] ?? []) {
    if (h === fx.home && a === fx.away) continue;
    const m = leagueMatch(w, w.round, h, a);
    others.push({ input: m.input, result: simulateMatch(m.input, m.controllers) });
  }
  const H = club(w, fx.home);
  const A = club(w, fx.away);
  return {
    key: `liga-${w.season}-${w.round}`,
    kind: "liga",
    round: w.round,
    input,
    mySide: fx.side,
    controllers,
    others,
    people: people(w.clubs),
    colors: colours(teamColor(H), teamColor(A)),
    names: { home: H.name, away: A.name },
    shorts: { home: H.short, away: A.short },
    speed,
  };
}

/** The manager's cup tie, with the round's other ties played at kickoff. */
export function cupSession(w: World, speed: number): SessionArgs | null {
  const i = cupDue(w);
  if (i < 0) return null;
  const t = cupTieFor(w, i, w.myId);
  if (!t) return null;
  const { input, controllers } = cupMatch(w, i, t);
  const others: OtherMatch[] = [];
  for (const o of w.cup!.rounds[i]!.ties) {
    if (o.id === t.id) continue;
    const m = cupMatch(w, i, o);
    others.push({ input: m.input, result: simulateMatch(m.input, m.controllers) });
  }
  const H = club(w, t.home);
  const A = club(w, t.away);
  return {
    key: `cup-${w.season}-${i}`,
    kind: "cup",
    round: i,
    input,
    mySide: t.home === w.myId ? "home" : "away",
    controllers,
    others,
    people: people(w.clubs),
    colors: colours(teamColor(H), teamColor(A)),
    names: { home: H.name, away: A.name },
    shorts: { home: H.short, away: A.short },
    speed,
  };
}

export function trainingSession(w: World, index: number, speed: number): SessionArgs {
  const o = TRAINING[index] ?? TRAINING[1]!;
  const me = myClub(w);
  const seed = `${w.seed}/trening/${w.trainingPlayed}/${index}`;
  const squad = makePlayers(`tr${index}`, o.level, `${w.seed}/trening`);
  const opp: Club = { id: `tr${index}`, name: o.name, short: o.short, color: o.color, ai: true, manager: o.smart ? "smart" : "habit", players: squad, tactics: o.tactics, rules: [] };
  // Friendlies use fresh legs: no form is used up.
  const home = teamInput({ ...me, players: me.players.map((p) => ({ ...p, form: 100 })) }, w.round);
  const oppPlayers = normaliseRoles(squad);
  const away = teamInput({ ...opp, players: oppPlayers });
  const input: MatchInput = { home, away, seed };
  const controllers = o.smart
    ? { away: smartController({ strengthGap: teamStrength(away.players, away.lineup) - teamStrength(home.players, home.lineup) }) }
    : {};
  void toEnginePlayer;
  return {
    key: `trening-${w.trainingPlayed}-${index}`,
    kind: "trening",
    round: w.round,
    input,
    mySide: "home",
    controllers,
    others: [],
    people: people([me, opp]),
    colors: colours(teamColor(me), o.color),
    names: { home: me.name, away: o.name },
    shorts: { home: me.short, away: o.short },
    speed,
  };
}
