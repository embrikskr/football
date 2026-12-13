/**
 * Money rules. All numbers are starting values and will be tuned.
 *
 * A club's income has three parts:
 * - Sponsors and TV money: fixed per round, by division.
 * - Tickets: home matches only. Crowd = stadium capacity x how full it is,
 *   and a winning side fills more seats. The ticket price follows the division.
 * - Prize money at the end of the season, by table position.
 *
 * Wages and the upkeep of the stadium and training ground are paid every round.
 * The rule "wages can never pass income" uses the budget: the season's
 * expected income with a normal crowd, minus upkeep.
 */
import { ROUNDS, type Club, type Facilities, type Facility, type MatchRecord, type SquadPlayer, type World } from "./types";

/** Budgeted income per season by division (5 is the entry division, 1 the top), at stadium level 1. */
export const INCOME: Record<number, number> = { 5: 170_000, 4: 280_000, 3: 450_000, 2: 680_000, 1: 1_000_000 };

/** How the budget splits. Tickets are budgeted at a normal crowd in a level 1 stadium. */
export const INCOME_SHARE = { sponsor: 0.42, tv: 0.23, tickets: 0.35 };
/** Share of seats filled by an average side. */
export const NORMAL_FILL = 0.65;
export const HOME_GAMES = ROUNDS / 2;

export const AUCTION_FEE = 0.1;
export const SIGNING_BONUS = 0.05;
/** Lowest allowed start price, as a share of the computed value. */
export const MIN_PRICE_SHARE = 0.5;

/** Stadium levels 1..5: seats, cost to build that level, upkeep per round. */
export const STADIUM = [
  { level: 1, capacity: 700, cost: 0, upkeep: 0 },
  { level: 2, capacity: 875, cost: 30_000, upkeep: 250 },
  { level: 3, capacity: 1_050, cost: 70_000, upkeep: 600 },
  { level: 4, capacity: 1_250, cost: 140_000, upkeep: 1_100 },
  { level: 5, capacity: 1_500, cost: 260_000, upkeep: 1_800 },
] as const;

/** Training ground levels 1..5: development multiplier on training, cost, upkeep per round. */
export const TRAINING_GROUND = [
  { level: 1, dev: 1, cost: 0, upkeep: 0 },
  { level: 2, dev: 1.1, cost: 25_000, upkeep: 300 },
  { level: 3, dev: 1.2, cost: 60_000, upkeep: 700 },
  { level: 4, dev: 1.3, cost: 120_000, upkeep: 1_200 },
  { level: 5, dev: 1.4, cost: 220_000, upkeep: 1_900 },
] as const;

export const MAX_LEVEL = 5;
/** Rounds from starting an upgrade until it is ready. */
export const BUILD_ROUNDS = 3;

/** Prize money for a human club by final position, as a share of the division's budget. */
export const PRIZE_SHARE = [0.25, 0.18, 0.13, 0.1, 0.08, 0.06, 0.05, 0.04, 0.03, 0.02];

/** Wage per season, interpolated from the design doc's table. */
export function wageFor(skill: number): number {
  const pts: [number, number][] = [
    [40, 2_000], [50, 5_000], [60, 10_000], [70, 25_000], [80, 60_000], [85, 95_000], [90, 150_000], [95, 240_000], [99, 330_000],
  ];
  if (skill <= 40) return 2_000;
  for (let i = 1; i < pts.length; i++) {
    const [s1, w1] = pts[i]!;
    const [s0, w0] = pts[i - 1]!;
    if (skill <= s1) return Math.round((w0 + ((skill - s0) / (s1 - s0)) * (w1 - w0)) / 500) * 500;
  }
  return 330_000;
}

/** Market value: a multiple of the wage, higher for young players. */
export function valueFor(skill: number, age: number): number {
  const ageFactor = age < 22 ? 1.35 : age < 26 ? 1.15 : age < 30 ? 1 : age < 32 ? 0.7 : 0.45;
  return Math.round((wageFor(skill) * 2.2 * ageFactor) / 1000) * 1000;
}

/** Budgeted income per season at stadium level 1. */
export function incomeFor(division: number): number {
  return INCOME[division] ?? INCOME[5]!;
}

export function wageBill(skills: number[]): number {
  return skills.reduce((s, x) => s + wageFor(x), 0);
}

/** What a player at the club costs per season: the normal wage for his skill plus any wage demand he has won. */
export function wageOf(p: Pick<SquadPlayer, "skill" | "raise">): number {
  const base = wageFor(p.skill);
  if (!p.raise) return base;
  return Math.round((base * (1 + p.raise)) / 500) * 500;
}

/** The club's wages per season, with wage demands. */
export function clubWages(players: readonly Pick<SquadPlayer, "skill" | "raise">[]): number {
  return players.reduce((s, p) => s + wageOf(p), 0);
}

/**
 * Wage demands at the end of a season. Success costs money: the design's
 * "winning sides get dearer and must sell".
 * - Promotion: every player wants more.
 * - League title: a little more on top.
 * - A strong season (good grades over enough games, or many goals): that player wants more.
 * Demands add up to at most RAISE.max. They stay while the player is at the club.
 */
export const RAISE = { promotion: 0.15, title: 0.05, strong: 0.1, max: 0.6, strongGrade: 7.5, strongGames: 9, strongGoals: 10 };

export interface WageDemand {
  id: string;
  name: string;
  /** Share added this season. */
  add: number;
  /** Extra wage per season from this demand. */
  extra: number;
  why: string;
}

/** Applies the season's wage demands to a human club, before ageing resets the season stats. Mutates the club. */
export function wageDemands(c: Club, ctx: { promoted: boolean; champion: boolean }): WageDemand[] {
  if (c.ai) return [];
  const out: WageDemand[] = [];
  c.players = c.players.map((p) => {
    let add = 0;
    const why: string[] = [];
    if (ctx.promoted) {
      add += RAISE.promotion;
      why.push("opprykk");
    }
    if (ctx.champion) {
      add += RAISE.title;
      why.push("seriemester");
    }
    const avg = p.grades.length ? p.grades.reduce((s, g) => s + g, 0) / p.grades.length : 0;
    if (((p.games ?? 0) >= RAISE.strongGames && avg >= RAISE.strongGrade) || p.goals >= RAISE.strongGoals) {
      add += RAISE.strong;
      why.push(p.goals >= RAISE.strongGoals ? `${p.goals} mål` : `snittkarakter ${avg.toFixed(1).replace(".", ",")}`);
    }
    const before = p.raise ?? 0;
    const raise = Math.min(RAISE.max, Math.round((before + add) * 100) / 100);
    if (raise <= before) return p;
    const next = { ...p, raise };
    out.push({ id: p.id, name: p.name, add: raise - before, extra: wageOf(next) - wageOf(p), why: why.join(", ") });
    return next;
  });
  return out;
}

export function facilitiesOf(c: Pick<Club, "facilities">): Facilities {
  return c.facilities ?? { stadium: 1, training: 1 };
}

export function stadiumLevel(c: Pick<Club, "facilities">) {
  return STADIUM[facilitiesOf(c).stadium - 1] ?? STADIUM[0];
}

export function trainingLevel(c: Pick<Club, "facilities">) {
  return TRAINING_GROUND[facilitiesOf(c).training - 1] ?? TRAINING_GROUND[0];
}

export function sponsorPerRound(division: number): number {
  return Math.round((incomeFor(division) * INCOME_SHARE.sponsor) / ROUNDS);
}

export function tvPerRound(division: number): number {
  return Math.round((incomeFor(division) * INCOME_SHARE.tv) / ROUNDS);
}

/** Ticket price, set so that a normal crowd in a level 1 stadium gives the tickets' share of the budget. */
export function ticketPrice(division: number): number {
  return Math.round((incomeFor(division) * INCOME_SHARE.tickets) / (HOME_GAMES * STADIUM[0].capacity * NORMAL_FILL));
}

/** Upkeep of the stadium and training ground per round. */
export function upkeepPerRound(c: Pick<Club, "facilities">): number {
  return stadiumLevel(c).upkeep + trainingLevel(c).upkeep;
}

/** Expected income for a whole season with a normal crowd, without prize money. */
export function seasonBudget(c: Pick<Club, "facilities">, division: number): number {
  const tickets = HOME_GAMES * stadiumLevel(c).capacity * NORMAL_FILL * ticketPrice(division);
  return Math.round(sponsorPerRound(division) * ROUNDS + tvPerRound(division) * ROUNDS + tickets);
}

/** What the club can spend on wages per season: the budget minus upkeep. */
export function wageLimit(c: Pick<Club, "facilities">, division: number): number {
  return seasonBudget(c, division) - upkeepPerRound(c) * ROUNDS;
}

/** Points from the club's last five league matches, newest last. */
export function recentPoints(results: readonly MatchRecord[], clubId: string, n = 5): number {
  const mine = results.filter((r) => r.home === clubId || r.away === clubId).slice(-n);
  return mine.reduce((s, r) => {
    const [h, a] = r.score;
    const d = r.home === clubId ? h - a : a - h;
    return s + (d > 0 ? 3 : d === 0 ? 1 : 0);
  }, 0);
}

/**
 * Share of seats filled for a home match. An average run of results (7 points
 * from 5) gives the normal 65 %; a winning run fills the stadium, a losing run
 * empties it. A top-three place brings more people.
 */
export function crowdFill(recent: number, games: number, position: number): number {
  const form = games === 0 ? 0 : ((recent / games) * 5 - 7) * 0.025;
  const top = position > 0 && position <= 3 ? 0.08 : 0;
  return Math.max(0.35, Math.min(1, NORMAL_FILL + form + top));
}

/** Crowd and ticket money for a home match. */
export function gate(c: Pick<Club, "facilities">, division: number, fill: number): { crowd: number; money: number } {
  const crowd = Math.round(stadiumLevel(c).capacity * fill);
  return { crowd, money: crowd * ticketPrice(division) };
}

export function prizeFor(position: number, division: number): number {
  const share = PRIZE_SHARE[position - 1] ?? 0;
  return Math.round((incomeFor(division) * share) / 1000) * 1000;
}

/** Next level of a facility, or null at the top. */
export function nextLevel(c: Pick<Club, "facilities">, kind: Facility) {
  const f = facilitiesOf(c);
  const table = kind === "stadium" ? STADIUM : TRAINING_GROUND;
  return table[(kind === "stadium" ? f.stadium : f.training)] ?? null;
}

/** Can the club start this upgrade now? */
export function canBuild(w: World, clubId: string, kind: Facility): { ok: boolean; reason?: string } {
  const c = w.clubs.find((x) => x.id === clubId);
  if (!c || c.ai) return { ok: false, reason: "Ukjent klubb." };
  const f = facilitiesOf(c);
  if (f.project) return { ok: false, reason: "Klubben bygger allerede. Ett prosjekt om gangen." };
  const next = nextLevel(c, kind);
  if (!next) return { ok: false, reason: "Høyeste nivå er nådd." };
  if (w.round >= ROUNDS) return { ok: false, reason: "Sesongen er over. Bygg når neste sesong starter." };
  const cash = c.cash ?? (clubId === w.myId ? w.cash : 0);
  if (cash < next.cost) return { ok: false, reason: `Det koster ${next.cost.toLocaleString("nb-NO")}. Kassa har ${cash.toLocaleString("nb-NO")}.` };
  // Upkeep is part of what wages are checked against, so the new level must still leave room for today's wages.
  const after = { facilities: { ...f, [kind]: next.level } };
  const wages = clubWages(c.players);
  if (wages > wageLimit(after, w.division)) return { ok: false, reason: "Vedlikeholdet ville gjort at lønn passerer inntekt." };
  return { ok: true };
}

export const FACILITY_LABEL: Record<Facility, string> = { stadium: "Stadion", training: "Treningsanlegg" };

export const LEDGER_LABEL: Record<import("./types").LedgerKind, string> = {
  tickets: "Billetter",
  sponsor: "Sponsorer",
  tv: "TV-penger",
  prize: "Premiepenger",
  wages: "Lønn",
  upkeep: "Vedlikehold",
  build: "Utbygging",
  sale: "Salg av spillere",
  purchase: "Kjøp av spillere",
  support: "Overgangsstøtte",
};

/** Rounds in a row with negative cash before the dearest player is put up for sale. */
export const MINUS_ROUNDS = 7;

/** Relegation support: half the drop in income, spread over the next season's rounds. */
export function relegationSupport(from: number, to: number): number {
  return Math.max(0, Math.round((incomeFor(from) - incomeFor(to)) / 2 / 18));
}
