import { prepareTeam, smartController, teamStrength } from "@/engine/ai";
import { createRng } from "@/engine/rng";
import { simulateMatch, type Controller } from "@/engine/simulate";
import type { MatchInput, MatchResult, Side, TeamInput } from "@/engine/types";
import { crowdFill, facilitiesOf, FACILITY_LABEL, gate, MINUS_ROUNDS, prizeFor, relegationSupport, recentPoints, sponsorPerRound, tvPerRound, upkeepPerRound, clubWages, wageDemands, wageLimit, type WageDemand } from "./economy";
import { manOfTheMatch, matchGrades } from "./grades";
import { normaliseRoles, toEnginePlayer, teamInput } from "./players";
import { makeAiClubs, makeFreeAgents, makePlayers, DIVISION_LEVEL } from "./create";
import { listPlayer, resolveAuctions } from "./market";
import { FOCUS_LABEL, minutesShare, recoveryFor, trainClub, type Growth } from "./training";
import { roundRobin } from "./schedule";
import { awardMatch, factsFor, weekOf } from "./pass";
import { newCup, playsCupWeek } from "./cupDraw";
import { addSeasonToCareer, closeSeason, retire } from "./career";
import { book, clubCash, ROUNDS, SQUAD_MAX, type Club, type MatchRecord, type News, type Scorer, type SquadPlayer, type World } from "./types";

export interface TableRow {
  id: string;
  name: string;
  short: string;
  color: string;
  ai: boolean;
  me: boolean;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  form: ("V" | "U" | "T")[];
}

export const club = (w: World, id: string): Club => {
  const c = w.clubs.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown club ${id}`);
  return c;
};
export const myClub = (w: World) => club(w, w.myId);

/** League table from finished matches, plus optional live scores. */
export function computeTable(w: World, live: { home: string; away: string; score: [number, number] }[] = []): TableRow[] {
  const rows = new Map<string, TableRow>();
  for (const c of w.clubs) {
    rows.set(c.id, { id: c.id, name: c.name, short: c.short, color: c.color, ai: c.ai, me: c.id === w.myId, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
  }
  const all = [...w.results.map((r) => ({ home: r.home, away: r.away, score: r.score })), ...live];
  for (const m of all) {
    const h = rows.get(m.home);
    const a = rows.get(m.away);
    if (!h || !a) continue;
    const [hg, ag] = m.score;
    h.p++; a.p++;
    h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
    if (hg > ag) { h.w++; a.l++; h.form.push("V"); a.form.push("T"); }
    else if (hg < ag) { a.w++; h.l++; a.form.push("V"); h.form.push("T"); }
    else { h.d++; a.d++; h.form.push("U"); a.form.push("U"); }
  }
  const out = [...rows.values()].map((r) => ({ ...r, pts: r.w * 3 + r.d, form: r.form.slice(-5) }));
  return out.sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.name.localeCompare(y.name));
}

export function matchSeed(w: World, round: number, home: string, away: string): string {
  return `${w.seed}/s${w.season}/r${round}/${home}-${away}`;
}

/** Fixture of the manager's club in a round. */
export function myFixture(w: World, round = w.round): { home: string; away: string; side: Side } | null {
  const m = w.schedule[round]?.find(([h, a]) => h === w.myId || a === w.myId);
  if (!m) return null;
  return { home: m[0], away: m[1], side: m[0] === w.myId ? "home" : "away" };
}

function aiTeam(w: World, c: Club, opp: Club, round: number, seed: string): TeamInput {
  const players = normaliseRoles(c.players, round).map(toEnginePlayer);
  const mine = teamStrength(players, players.slice(0, 5).map((p) => p.id));
  const theirs = teamStrength(opp.players.map(toEnginePlayer), opp.players.filter((p) => p.role === "start").map((p) => p.id));
  return prepareTeam(c.manager === "smart" ? "smart" : "habit", {
    team: { id: c.id, name: c.name, players },
    favourite: c.tactics,
    scouted: opp.tactics,
    strengthGap: mine - theirs,
    seed,
  });
}

/** Everything needed to play one league match: input and the AI managers' live controllers. */
export function leagueMatch(w: World, round: number, home: string, away: string) {
  const seed = matchSeed(w, round, home, away);
  const h = club(w, home);
  const a = club(w, away);
  const team = (c: Club, o: Club) => (c.manager === "me" ? teamInput(c, round) : aiTeam(w, c, o, round, seed));
  const input: MatchInput = { home: team(h, a), away: team(a, h), seed };
  const controllers: Partial<Record<Side, Controller>> = {};
  for (const [side, c, o] of [["home", h, a], ["away", a, h]] as const) {
    if (c.manager === "smart") {
      const gap = teamStrength(input[side].players, input[side].lineup) - teamStrength(input[side === "home" ? "away" : "home"].players, input[side === "home" ? "away" : "home"].lineup);
      controllers[side] = smartController({ strengthGap: gap });
    }
    void o;
  }
  return { input, controllers };
}

/** Turns a finished match into a record and updates the players who took part. */
export function recordMatch(w: World, round: number, input: MatchInput, result: MatchResult, keepReplay: boolean): MatchRecord {
  const lineups = { home: input.home.lineup, away: input.away.lineup };
  const grades = matchGrades(result.events, lineups);
  const names = new Map<string, { name: string; club: string; shirt: number; pos: SquadPlayer["pos"] }>();
  for (const s of ["home", "away"] as const) {
    const c = club(w, input[s].id);
    for (const p of c.players) names.set(p.id, { name: p.name, club: c.name, shirt: p.shirt, pos: p.pos });
  }
  const scorers: Scorer[] = [];
  for (const e of result.events) {
    if (e.type === "goal") scorers.push({ id: e.by, name: names.get(e.by)?.name ?? e.by, side: e.side, t: e.t, ...(e.assist ? { assist: e.assist } : {}) });
  }
  const motmId = manOfTheMatch(grades, result.events);
  const motm = motmId ? { id: motmId, name: names.get(motmId)?.name ?? motmId, club: names.get(motmId)?.club ?? "" } : undefined;

  // Player updates: energy carries over, plus games, goals, assists and grades.
  for (const s of ["home", "away"] as const) {
    const c = club(w, input[s].id);
    c.players = c.players.map((p) => {
      const g = grades[p.id];
      const energy = result.energy[p.id];
      if (g === undefined) return { ...p, form: energy ?? p.form };
      return {
        ...p,
        form: energy ?? p.form,
        games: (p.games ?? 0) + 1,
        goals: p.goals + scorers.filter((x) => x.id === p.id).length,
        assists: p.assists + scorers.filter((x) => x.assist === p.id).length,
        grades: [...p.grades, g].slice(-5),
      };
    });
  }

  const people: Record<string, { name: string; shirt: number; pos: SquadPlayer["pos"] }> = {};
  for (const [id, v] of names) people[id] = { name: v.name, shirt: v.shirt, pos: v.pos };
  return {
    id: `s${w.season}-r${round}-${input.home.id}-${input.away.id}`,
    round,
    home: input.home.id,
    away: input.away.id,
    score: [result.score.home, result.score.away],
    scorers,
    ...(motm ? { motm } : {}),
    ...(keepReplay ? { replay: { events: result.events, lineups, bench: { home: input.home.bench, away: input.away.bench }, people, grades, stats: result.stats } } : {}),
  };
}

/**
 * Energy players get back before the next match day. Players who played get a
 * little back, players who rested a lot: starting every match wears a player
 * down over three or four rounds, one round of rest brings him back.
 */
export const RECOVERY = { played: 12, rested: 35 };

/**
 * Plays the rest of the current round and moves on to the next match day:
 * other matches are simulated, players recover, money comes in and goes out,
 * auctions close and new free agents appear. `played` holds matches that
 * were already played live (the manager's own match).
 */
export function finishRound(w: World, played: { input: MatchInput; result: MatchResult }[] = []): World {
  if (w.round >= ROUNDS) return w;
  const next: World = structuredClone(w);
  const round = next.round;
  const done = new Set(played.map((p) => `${p.input.home.id}-${p.input.away.id}`));
  const records: MatchRecord[] = [];
  const playedIds = new Set<string>();
  const minutes: Record<string, number> = {};
  const all: { input: MatchInput; result: MatchResult }[] = [...played];
  for (const p of played) {
    records.push(recordMatch(next, round, p.input, p.result, true));
    Object.assign(minutes, minutesShare(p.input, p.result));
    for (const s of ["home", "away"] as const) p.input[s].players.forEach((x) => playedIds.add(x.id));
  }
  for (const [h, a] of next.schedule[round] ?? []) {
    if (done.has(`${h}-${a}`)) continue;
    const { input, controllers } = leagueMatch(next, round, h, a);
    const result = simulateMatch(input, controllers);
    all.push({ input, result });
    records.push(recordMatch(next, round, input, result, true));
    Object.assign(minutes, minutesShare(input, result));
    for (const s of ["home", "away"] as const) input[s].players.forEach((x) => playedIds.add(x.id));
  }
  // Older replays are dropped to keep the saved game small.
  next.results = [...next.results.map((r) => (r.round < round - 1 ? { ...r, replay: undefined } : r)), ...records];

  // Recovery: everyone gets energy back before the next match day; players who rested are fully fresh.
  // The training plan moves this up or down (hard training costs energy, rest gives more).
  for (const c of next.clubs) {
    c.players = c.players.map((p) => {
      const base = playedIds.has(p.id) ? RECOVERY.played : RECOVERY.rested;
      return { ...p, form: Math.max(0, Math.min(100, Math.round(p.form + recoveryFor(c, p, base)))) };
    });
  }

  // Training: every club develops its players, with match minutes adding to it.
  const myGrowth: Growth[] = [];
  for (const c of next.clubs) {
    const g = trainClub(c, minutes);
    if (c.id === next.myId) myGrowth.push(...g);
  }

  // Money for every human club: sponsors, TV, tickets for a home match, wages and upkeep.
  const before = { ...next, results: next.results.filter((r) => r.round < round) };
  const table = computeTable(before);
  const crowds: Record<string, number> = {};
  for (const c of next.clubs.filter((x) => !x.ai)) {
    book(next, c.id, "sponsor", sponsorPerRound(next.division));
    book(next, c.id, "tv", tvPerRound(next.division));
    const home = records.find((r) => r.home === c.id);
    if (home) {
      const pts = recentPoints(before.results, c.id);
      const games = Math.min(5, before.results.filter((r) => r.home === c.id || r.away === c.id).length);
      const g = gate(c, next.division, crowdFill(pts, games, table.findIndex((r) => r.id === c.id) + 1));
      crowds[c.id] = g.crowd;
      book(next, c.id, "tickets", g.money, `${g.crowd.toLocaleString("nb-NO")} tilskuere`);
    }
    if (c.support?.season === next.season) book(next, c.id, "support", c.support.perRound);
    book(next, c.id, "wages", -Math.round(clubWages(c.players) / ROUNDS));
    book(next, c.id, "upkeep", -upkeepPerRound(c));
    c.minusRounds = clubCash(next, c.id) < 0 ? (c.minusRounds ?? 0) + 1 : 0;
  }
  const buildNews = finishProjects(next, round);
  const passNews = awardRound(next, all, round, false);

  const mine = records.find((r) => r.home === next.myId || r.away === next.myId);
  const news: News[] = [];
  if (mine) {
    const h = club(next, mine.home).name;
    const a = club(next, mine.away).name;
    news.push({ id: `n-${mine.id}`, kind: "kamp", title: `${h} ${mine.score[0]}–${mine.score[1]} ${a}`, detail: mine.motm ? `Kampens spiller: ${mine.motm.name}` : "" });
  }
  const me = next.clubs.find((c) => c.id === next.myId);
  const tired = me ? me.players.filter((p) => p.form < 60) : [];
  if (myGrowth.length) {
    const by = new Map<string, string[]>();
    for (const g of myGrowth) by.set(g.name, [...(by.get(g.name) ?? []), `${FOCUS_LABEL[g.rating].toLowerCase()} ${g.to}`]);
    news.push({
      id: `n-dev-${next.season}-${round}`,
      kind: "stall",
      title: `${[...by.keys()].map((n) => n.split(" ")[0]).join(", ")} ble bedre på trening`,
      detail: [...by.entries()].map(([n, l]) => `${n.split(" ")[0]}: ${l.join(", ")}`).join(" · "),
    });
  }
  if (mine && crowds[next.myId]) news[0]!.detail = `${news[0]!.detail ? `${news[0]!.detail} · ` : ""}${crowds[next.myId]!.toLocaleString("nb-NO")} tilskuere`;
  news.push(...buildNews, ...passNews);
  if (tired.length) news.push({ id: `n-tired-${round}`, kind: "stall", title: `${tired.map((p) => p.name.split(" ")[0]).join(", ")} er sliten`, detail: "Under 60 % form. Vurder å hvile før neste kamp." });

  next.round = round + 1;
  const marketNews = resolveAuctions(next, round);
  marketNews.push(...forcedSales(next));
  next.auctions.push(...makeFreeAgents(next.seed, next.round, next.season, DIVISION_LEVEL[next.division] ?? 60, 2));
  next.news = [...news, ...marketNews, ...next.news].slice(0, 12);
  return next;
}

/**
 * A club that has been in the red for MINUS_ROUNDS rounds in a row must sell:
 * its dearest player goes on auction. Mutates `w`, returns news for `w.myId`.
 */
export function forcedSales(w: World): News[] {
  const news: News[] = [];
  for (const c of w.clubs) {
    if (c.ai || (c.minusRounds ?? 0) < MINUS_ROUNDS) continue;
    if (w.auctions.some((a) => a.sellerId === c.id)) continue;
    const dearest = [...c.players].filter((p) => p.pos !== "K" || c.players.filter((x) => x.pos === "K").length > 1).sort((a, b) => b.skill - a.skill)[0];
    if (!dearest || c.players.length <= 8) continue;
    const listed = listPlayer({ ...w, myId: c.id }, dearest.id);
    w.auctions = listed.auctions;
    w.clubs = listed.clubs;
    if (c.id === w.myId) news.push({ id: `n-forced-${w.season}-${w.round}`, kind: "marked", title: `${dearest.name} er lagt ut for salg`, detail: `Klubben har vært i minus i ${MINUS_ROUNDS} runder. Den dyreste spilleren må selges.` });
  }
  return news;
}

/** Season pass XP for every human club that played. Returns news about unlocked rewards for `w.myId`. */
export function awardRound(w: World, matches: { input: MatchInput; result: MatchResult }[], round: number, cup: boolean): News[] {
  const news: News[] = [];
  for (const m of matches) {
    for (const side of ["home", "away"] as const) {
      const c = w.clubs.find((x) => x.id === m.input[side].id);
      if (!c || c.ai) continue;
      const got = awardMatch(c, factsFor(m.input, m.result, side, cup), { seed: w.seed, season: w.season, round, cupWeek: playsCupWeek(w, c.id, weekOf(round)) });
      if (c.id === w.myId && got.length) news.push({ id: `n-pass-${w.season}-${round}-${cup ? "c" : "l"}`, kind: "klubb", title: `Sesongpass: ${got.map((r) => r.name).join(", ")}`, detail: "Ny belønning låst opp. Ta den i bruk under Sesongpass." });
    }
  }
  return news;
}

/** Upgrades that are ready after `round` was played (or at the season's end) open. Mutates `w`, returns news for `w.myId`. */
export function finishProjects(w: World, round: number, seasonOver = false): News[] {
  const news: News[] = [];
  for (const c of w.clubs) {
    const pr = c.facilities?.project;
    if (!pr || (!seasonOver && round < pr.readyAfterRound)) continue;
    const f = facilitiesOf(c);
    c.facilities = { stadium: f.stadium, training: f.training, [pr.kind]: pr.level } as typeof f;
    if (c.id === w.myId) news.push({ id: `n-build-${w.season}-${pr.kind}-${pr.level}`, kind: "klubb", title: `${FACILITY_LABEL[pr.kind]} nivå ${pr.level} er ferdig`, detail: pr.kind === "stadium" ? "Flere plasser fra neste hjemmekamp." : "Spillerne utvikler seg raskere fra neste kampdag." });
  }
  return news;
}

/** Prize money by final position for every human club. Mutates `w`. AI clubs never win money prizes. */
export function payPrizes(w: World): void {
  const table = computeTable(w);
  table.forEach((row, i) => {
    const c = w.clubs.find((x) => x.id === row.id);
    if (!c || c.ai) return;
    book(w, c.id, "prize", prizeFor(i + 1, w.division), `${i + 1}. plass`, ROUNDS - 1);
  });
}

export interface SeasonSummary {
  position: number;
  promoted: boolean;
  relegated: boolean;
  retired: string[];
  academy?: string;
  demands: WageDemand[];
}

/** Closes the season: promotion or relegation, ageing, development, retirements, academy and a new schedule. */
export function startNextSeason(w: World): { world: World; summary: SeasonSummary } {
  const next: World = structuredClone(w);
  const table = computeTable(next);
  const position = table.findIndex((r) => r.me) + 1;
  const prize = prizeFor(position, next.division);
  payPrizes(next);
  const builtNews = finishProjects(next, ROUNDS, true);
  const promoted = position <= 2 && next.division > 1;
  const relegated = position >= 9 && next.division < 5;
  next.history.push({ season: next.season, division: next.division, position });
  closeSeason(myClub(next), table[position - 1], position, next.division, next.season);
  // Wage demands use this season's games, goals and grades, so they come before ageing resets them.
  const demands = wageDemands(myClub(next), { promoted, champion: position === 1 });
  if (promoted) next.division--;
  if (relegated) next.division++;
  next.season++;
  if (relegated) myClub(next).support = { season: next.season, perRound: relegationSupport(next.division - 1, next.division) };

  const me = myClub(next);
  const { retired, academy } = ageClub(me, next.seed, next.season, next.division);

  next.clubs = [me, ...makeAiClubs(next.seed, next.division, next.season)];
  next.schedule = roundRobin(next.clubs.map((c) => c.id), `${next.seed}/s${next.season}`);
  next.results = [];
  next.round = 0;
  next.cup = newCup(next);
  const start = new Date(`${next.seasonStart}T12:00:00`);
  start.setDate(start.getDate() + 28);
  next.seasonStart = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  next.auctions = next.auctions.filter((a) => a.sellerId === "free").map((a) => ({ ...a, endsAfterRound: 0, leader: undefined, bid: a.minPrice, bids: 0 }));
  const title = promoted ? `Opprykk til divisjon ${next.division}!` : relegated ? `Nedrykk til divisjon ${next.division}` : `Sesong ${next.season} starter`;
  next.news = [
    ...builtNews,
    ...demandNews(demands, me, next),
    { id: `n-season-${next.season}`, kind: "liga" as const, title, detail: `Endte på ${position}. plass og fikk ${prize.toLocaleString("nb-NO")} i premiepenger. ${retired.length ? `${retired.join(", ")} la opp. ` : ""}${academy ? `${academy} kommer fra akademiet.` : ""}` },
    ...next.news,
  ].slice(0, 12);
  return { world: next, summary: { position, promoted, relegated, retired, demands, ...(academy ? { academy } : {}) } };
}

/** News about the season's wage demands, with a warning when wages now pass the limit. */
export function demandNews(demands: WageDemand[], c: Club, w: Pick<World, "season" | "division">): News[] {
  if (!demands.length) return [];
  const extra = demands.reduce((s, d) => s + d.extra, 0);
  const names = demands.length > 3 ? `${demands.length} spillere` : demands.map((d) => d.name.split(" ")[0]).join(", ");
  const over = clubWages(c.players) - wageLimit(c, w.division);
  return [
    {
      id: `n-raise-${w.season}`,
      kind: "stall",
      title: `Lønnskrav: ${names} vil ha mer`,
      detail: `Lønna øker med ${extra.toLocaleString("nb-NO")} per sesong. ${over > 0 ? `Nå er lønn ${over.toLocaleString("nb-NO")} over det klubben tåler. Selg før du kan kjøpe.` : "Klubben har fortsatt lønnsrom."}`,
    },
  ];
}

/**
 * One season passes for a club: everyone is a year older, young players
 * improve and old ones decline, some retire, and the academy adds a player
 * if there is room. Mutates the club.
 */
export function ageClub(me: Club, seed: string, season: number, division: number): { retired: string[]; academy?: string } {
  const rng = createRng(`${seed}/s${season}/${me.id}/ageing`);
  const retired: string[] = [];
  me.players = me.players.flatMap((x) => {
    const p = addSeasonToCareer(x);
    const age = p.age + 1;
    if (age >= 35 || (age >= 33 && rng.chance(0.4))) {
      retired.push(p.name);
      retire(me, p, season - 1);
      return [];
    }
    // Growth happens through training during the season (training.ts). Here only decline from 30.
    const change = age <= 29 ? 0 : age <= 32 ? rng.int(-3, -1) : rng.int(-5, -3);
    const ratings = { ...p.ratings };
    for (const k of Object.keys(ratings) as (keyof typeof ratings)[]) {
      if (change === 0) break;
      if (k === "keeper" && p.pos !== "K") continue;
      ratings[k] = Math.max(40, Math.min(99, ratings[k] + change + rng.int(-1, 1)));
    }
    const skill = p.pos === "K" ? ratings.keeper : Math.round((ratings.skudd + ratings.pasning + ratings.forsvar + ratings.fart + ratings.utholdenhet) / 5);
    return [{ ...p, age, ratings, skill, form: 100, goals: 0, assists: 0, games: 0, grades: [], contract: Math.max(0, p.contract - 1), eligibleFromRound: 0, seasonGrowth: 0 }];
  });
  let academy: string | undefined;
  if (me.players.length < SQUAD_MAX) {
    const level = (DIVISION_LEVEL[division] ?? 60) - 8;
    const kid = makePlayers(`ak-${me.id}-s${season}`, level, seed)[rng.int(1, 7)]!;
    // Academy players are the club's long-term project: low today, a high ceiling.
    me.players.push({ ...kid, age: 16 + rng.int(0, 1), role: "reserve", trait: "Akademispiller", shirt: 20 + season, potential: Math.min(95, kid.skill + rng.int(16, 26)) });
    academy = kid.name;
  }
  me.players = normaliseRoles(me.players);
  return { retired, ...(academy ? { academy } : {}) };
}
