/**
 * What a club has done over the years: a line per season, titles, and the
 * players who retired after a long time at the club (the hall of fame).
 */
import type { TableRow } from "./league";
import type { Club, SquadPlayer } from "./types";

/** Seasons at the club before a retiring player becomes a legend. */
export const LEGEND_SEASONS = 3;

/** Writes the season into the club's history and gives titles. Mutates the club. */
export function closeSeason(c: Club, row: TableRow | undefined, position: number, division: number, season: number): void {
  if (c.ai || !row) return;
  c.career = [...(c.career ?? []), { season, division, position, w: row.w, d: row.d, l: row.l, gf: row.gf, ga: row.ga }];
  const honours = [...(c.honours ?? [])];
  if (position === 1) honours.push({ season, kind: "league", name: `Seriemester divisjon ${division}`, detail: `${row.pts} poeng` });
  if (position <= 2 && division > 1) honours.push({ season, kind: "promotion", name: `Opprykk til divisjon ${division - 1}`, detail: `${position}. plass` });
  c.honours = honours;
}

/** Adds a season of games and goals to a player's time at the club. */
export function addSeasonToCareer(p: SquadPlayer): SquadPlayer {
  const k = p.career ?? { seasons: 0, games: 0, goals: 0 };
  return { ...p, career: { seasons: k.seasons + 1, games: k.games + (p.games ?? 0), goals: k.goals + p.goals } };
}

/** A retiring player joins the hall of fame after enough seasons. Mutates the club. */
export function retire(c: Club, p: SquadPlayer, season: number): boolean {
  const k = p.career;
  if (c.ai || !k || k.seasons < LEGEND_SEASONS) return false;
  c.legends = [...(c.legends ?? []), { name: p.name, pos: p.pos, seasons: k.seasons, games: k.games, goals: k.goals, retired: season }];
  return true;
}

/** All-time record of the club: past seasons plus the one being played. */
export function allTime(c: Club, current?: TableRow): { w: number; d: number; l: number; gf: number; ga: number; seasons: number } {
  const out = { w: 0, d: 0, l: 0, gf: 0, ga: 0, seasons: (c.career ?? []).length };
  for (const s of [...(c.career ?? []), ...(current ? [current] : [])]) {
    out.w += s.w;
    out.d += s.d;
    out.l += s.l;
    out.gf += s.gf;
    out.ga += s.ga;
  }
  return out;
}
