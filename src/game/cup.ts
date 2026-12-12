/**
 * Fjordcupen: a knockout cup on Saturdays, one in every league. All ten
 * clubs take part. Four rounds over the month, the final on the last
 * Saturday. Seeded by squad strength before the season: the six strongest
 * skip the first round, the four weakest play each other for two places.
 *
 * A draw goes to penalties. The shootout is decided from the match seed and
 * the shooters' and keepers' ratings, so it is the same every time.
 */
import { prepareTeam, smartController, teamStrength } from "@/engine/ai";
import { createRng } from "@/engine/rng";
import { simulateMatch, type Controller } from "@/engine/simulate";
import type { MatchInput, MatchResult, Side, TeamInput } from "@/engine/types";
import { incomeFor } from "./economy";
import { awardRound, club, recordMatch, RECOVERY } from "./league";
import { normaliseRoles, teamInput, toEnginePlayer } from "./players";
import { recoveryFor } from "./training";
import { CUP_AFTER, CUP_ROUND_NAMES, cupDue, cupTieFor, draw, nextCupRound } from "./cupDraw";
import { book, type Club, type CupTie, type MatchRecord, type News, type World } from "./types";

export * from "./cupDraw";
/** Game-money prizes as a share of the division's season income. Human clubs only. */
export const CUP_PRIZE = { winner: 0.08, final: 0.04 };

export function cupSeed(w: World, i: number, t: CupTie): string {
  return `${w.seed}/s${w.season}/cup${i}/${t.home}-${t.away}`;
}

function aiCupTeam(c: Club, opp: Club, round: number, seed: string): TeamInput {
  const players = normaliseRoles(c.players, round).map(toEnginePlayer);
  const mine = teamStrength(players, players.slice(0, 5).map((p) => p.id));
  const theirs = teamStrength(opp.players.map(toEnginePlayer), opp.players.filter((p) => p.role === "start").map((p) => p.id));
  return prepareTeam(c.manager === "smart" ? "smart" : "habit", { team: { id: c.id, name: c.name, players }, favourite: c.tactics, scouted: opp.tactics, strengthGap: mine - theirs, seed });
}

/** Everything needed to play one cup tie. Players bought late may play in the cup. */
export function cupMatch(w: World, i: number, t: CupTie) {
  const seed = cupSeed(w, i, t);
  const h = club(w, t.home);
  const a = club(w, t.away);
  // Cup ties use the same squad rules as the next league round.
  const round = Math.min(w.round, 17);
  const team = (c: Club, o: Club) => (c.manager === "me" ? teamInput(c, round) : aiCupTeam(c, o, round, seed));
  const input: MatchInput = { home: team(h, a), away: team(a, h), seed };
  const controllers: Partial<Record<Side, Controller>> = {};
  for (const side of ["home", "away"] as const) {
    const c = side === "home" ? h : a;
    if (c.manager === "smart") {
      const o = side === "home" ? "away" : "home";
      controllers[side] = smartController({ strengthGap: teamStrength(input[side].players, input[side].lineup) - teamStrength(input[o].players, input[o].lineup) });
    }
  }
  return { input, controllers };
}

/**
 * Penalties after a draw: five each, then one each until it is decided.
 * Each kick scores with a chance from the shooter's shooting against the
 * keeper's goalkeeping. Deterministic for the seed.
 */
export function shootout(input: MatchInput): [number, number] {
  const rng = createRng(`${input.seed}/pens`);
  const takers = (s: Side) => {
    const on = input[s].players.filter((p) => input[s].lineup.includes(p.id));
    return [...on].sort((a, b) => b.ratings.shooting - a.ratings.shooting);
  };
  const keeper = (s: Side) => input[s].players.find((p) => p.id === input[s].lineup[0]) ?? input[s].players[0]!;
  const kick = (s: Side, n: number) => {
    const list = takers(s);
    const shooter = list[n % list.length]!;
    const k = keeper(s === "home" ? "away" : "home");
    const p = Math.max(0.55, Math.min(0.92, 0.74 + (shooter.ratings.shooting - k.ratings.goalkeeping) / 250));
    return rng.chance(p) ? 1 : 0;
  };
  let h = 0;
  let a = 0;
  for (let n = 0; n < 5; n++) {
    h += kick("home", n);
    if (h > a + (5 - n)) break;
    a += kick("away", n);
    if (a > h + (4 - n) || h > a + (4 - n)) break;
  }
  for (let n = 5; h === a && n < 40; n++) {
    h += kick("home", n);
    a += kick("away", n);
  }
  if (h === a) h++; // practically never; keeps the cup moving
  return [h, a];
}

/**
 * Plays a cup round. `played` holds ties already played live. Updates
 * players, recovery, pass XP, prize money and the draw for the next round.
 * Returns the new world. Pure: does not change `w`.
 */
export function playCupRound(w: World, played: { input: MatchInput; result: MatchResult }[] = [], keepReplays = true): World {
  const i = nextCupRound(w);
  if (i < 0) return w;
  const next: World = structuredClone(w);
  const cup = next.cup!;
  if (i > 0) draw(cup, i);
  const round = cup.rounds[i]!;
  const all: { input: MatchInput; result: MatchResult }[] = [];
  const playedIds = new Set<string>();
  for (const t of round.ties) {
    const live = played.find((p) => p.input.home.id === t.home && p.input.away.id === t.away);
    const { input, controllers } = live ? { input: live.input, controllers: {} } : cupMatch(next, i, t);
    const result = live ? live.result : simulateMatch(input, controllers);
    all.push({ input, result });
    const rec = recordMatch(next, next.round, input, result, keepReplays);
    t.score = rec.score;
    t.scorers = rec.scorers;
    if (rec.motm) t.motm = rec.motm;
    if (rec.replay) t.replay = rec.replay;
    if (t.score[0] === t.score[1]) t.pens = shootout(input);
    const homeWins = t.score[0] > t.score[1] || (t.score[0] === t.score[1] && t.pens![0] > t.pens![1]);
    t.winner = homeWins ? t.home : t.away;
    for (const s of ["home", "away"] as const) input[s].players.forEach((p) => playedIds.add(p.id));
  }
  round.done = true;

  // A weekend between Friday and Monday: those who played get a little back, the rest a lot.
  for (const c of next.clubs) {
    c.players = c.players.map((p) => {
      const base = playedIds.has(p.id) ? RECOVERY.played : RECOVERY.rested;
      return { ...p, form: Math.max(0, Math.min(100, Math.round(p.form + recoveryFor(c, p, base)))) };
    });
  }

  const news: News[] = awardRound(next, all, CUP_AFTER[i]!, true);
  const mine = round.ties.find((t) => t.home === next.myId || t.away === next.myId);
  if (mine) {
    const h = club(next, mine.home).name;
    const a = club(next, mine.away).name;
    const pens = mine.pens ? ` (${mine.pens[0]}–${mine.pens[1]} på straffer)` : "";
    const won = mine.winner === next.myId;
    const title = `${cup.name}, ${round.name.toLowerCase()}: ${h} ${mine.score![0]}–${mine.score![1]} ${a}${pens}`;
    const detail = i === 3 ? (won ? "Cupmestere!" : "Tap i finalen.") : won ? `Videre til ${CUP_ROUND_NAMES[i + 1]!.toLowerCase()}.` : "Ute av cupen.";
    news.push({ id: `n-cup-${next.season}-${i}`, kind: "kamp", title, detail });
  }

  if (i === 3) {
    const final = round.ties[0]!;
    cup.winner = final.winner;
    const loser = final.winner === final.home ? final.away : final.home;
    const income = incomeFor(next.division);
    for (const [id, share, place] of [[final.winner!, CUP_PRIZE.winner, "Vinner"], [loser, CUP_PRIZE.final, "Finalist"]] as const) {
      const c = next.clubs.find((x) => x.id === id);
      if (!c || c.ai) continue;
      book(next, id, "prize", Math.round(income * share), `${cup.name}: ${place.toLowerCase()}`, Math.max(0, next.round - 1));
      if (place === "Vinner") c.honours = [...(c.honours ?? []), { season: next.season, kind: "cup", name: cup.name, detail: `Divisjon ${next.division}` }];
    }
  } else {
    draw(cup, i + 1);
  }
  next.news = [...news, ...next.news].slice(0, 12);
  return next;
}

/** Local game: finish a league round and play any cup round the manager's club is not part of. */
export function finishLocal(w: World, after: (x: World) => World): World {
  let next = after(w);
  for (let guard = 0; guard < 4; guard++) {
    const i = cupDue(next);
    if (i < 0) break;
    if (cupTieFor(next, i, next.myId)) break; // the manager plays this one
    next = playCupRound(next);
  }
  return next;
}

/** A played match by id: a league result or a cup tie, in the same shape. */
export function findRecord(w: World, id: string): MatchRecord | undefined {
  const rec = w.results.find((r) => r.id === id);
  if (rec) return rec;
  for (const [i, r] of (w.cup?.rounds ?? []).entries()) {
    const t = r.ties.find((x) => x.id === id);
    if (t?.score) return { id: t.id, round: CUP_AFTER[i]!, home: t.home, away: t.away, score: t.score, scorers: t.scorers ?? [], ...(t.motm ? { motm: t.motm } : {}), ...(t.replay ? { replay: t.replay } : {}), ...(t.stored ? { stored: true } : {}) };
  }
  return undefined;
}
