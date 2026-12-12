/**
 * The season pass: XP from playing matches and weekly quests, 30 tiers, and
 * rewards that only change how the club looks. Pure and deterministic; runs
 * after each match day, locally and on the server.
 *
 * Nothing here can make a team stronger. The premium track is shown but can
 * not be bought yet.
 */
import { teamStrength } from "@/engine/ai";
import { createRng } from "@/engine/rng";
import type { MatchInput, MatchResult, Side } from "@/engine/types";
import { PASSES, type PassContent, type PassReward } from "@/content/pass";
import type { Club, ClubPass, Quest, QuestKind } from "./types";

export const XP = {
  played: 40,
  win: 40,
  draw: 15,
  goal: 3,
  /** Goals that count for XP in one match. */
  goalCap: 10,
  cupPlayed: 60,
  cupWin: 40,
};

/** League rounds per pass week. Week 4 has three rounds and the cup final. */
export const WEEK_ROUNDS = 5;

export const passFor = (season: number): PassContent => PASSES[(season - 1) % PASSES.length]!;

export const weekOf = (round: number) => Math.min(3, Math.floor(round / WEEK_ROUNDS));

interface QuestDef {
  kind: QuestKind;
  target: number;
  xp: number;
  text: (n: number) => string;
}

export const QUESTS: QuestDef[] = [
  { kind: "wins", target: 3, xp: 200, text: (n) => `Vinn ${n} ligakamper` },
  { kind: "goals", target: 25, xp: 150, text: (n) => `Score ${n} mål` },
  { kind: "tight", target: 1, xp: 150, text: () => "Vinn en kamp og slipp inn 3 eller færre" },
  { kind: "lowPossession", target: 1, xp: 200, text: () => "Vinn en kamp med under 45 % ballbesittelse" },
  { kind: "underdog", target: 1, xp: 250, text: () => "Slå et lag som er sterkere på papiret" },
  { kind: "formations", target: 2, xp: 200, text: (n) => `Vinn med ${n} ulike formasjoner` },
  { kind: "cup", target: 1, xp: 150, text: () => "Spill en cupkamp" },
];

export const questText = (q: Quest) => QUESTS.find((d) => d.kind === q.kind)!.text(q.target);

/** Three quests for a week, the same for everyone who has the same seed. */
export function weekQuests(seed: string, season: number, week: number, clubId: string, cupWeek: boolean): Quest[] {
  const rng = createRng(`${seed}/s${season}/w${week}/${clubId}/quests`);
  const pool = QUESTS.filter((q) => q.kind !== "cup" || cupWeek);
  const out: Quest[] = [];
  while (out.length < 3 && pool.length) {
    const d = pool.splice(rng.int(0, pool.length - 1), 1)[0]!;
    out.push({ kind: d.kind, target: d.target, xp: d.xp, progress: 0 });
  }
  return out;
}

export function emptyPass(season: number): ClubPass {
  return { season, xp: 0, week: -1, quests: [] };
}

export function tierOf(xp: number, season: number): { tier: number; into: number; need: number; max: number } {
  const p = passFor(season);
  const tier = Math.min(p.tiers, Math.floor(xp / p.xpPerTier));
  return { tier, into: tier >= p.tiers ? p.xpPerTier : xp - tier * p.xpPerTier, need: p.xpPerTier, max: p.tiers };
}

/** What a club gets from one match, from its own side's point of view. */
export interface MatchFacts {
  cup: boolean;
  gf: number;
  ga: number;
  /** Share of the ball, 0..1. */
  possession: number;
  /** Own lineup minus the opponent's, in strength points. Negative = weaker on paper. */
  strengthGap: number;
  formation: string;
}

export function factsFor(input: MatchInput, result: MatchResult, side: Side, cup = false): MatchFacts {
  const opp: Side = side === "home" ? "away" : "home";
  const own = result.stats[side].possessionMs;
  const total = own + result.stats[opp].possessionMs;
  return {
    cup,
    gf: result.score[side],
    ga: result.score[opp],
    possession: total > 0 ? own / total : 0.5,
    strengthGap: teamStrength(input[side].players, input[side].lineup) - teamStrength(input[opp].players, input[opp].lineup),
    formation: input[side].tactics.formation,
  };
}

/** Gives XP for one match and moves the week's quests. Mutates the club. Returns rewards that were unlocked. */
export function awardMatch(c: Club, f: MatchFacts, ctx: { seed: string; season: number; round: number; cupWeek: boolean }): PassReward[] {
  if (c.ai) return [];
  const pass = c.pass?.season === ctx.season ? c.pass : emptyPass(ctx.season);
  const week = weekOf(ctx.round);
  if (pass.week !== week) {
    pass.week = week;
    pass.quests = weekQuests(ctx.seed, ctx.season, week, c.id, ctx.cupWeek);
  }
  const before = pass.xp;
  const won = f.gf > f.ga;
  let xp = f.cup ? XP.cupPlayed + (won ? XP.cupWin : 0) : XP.played + (won ? XP.win : f.gf === f.ga ? XP.draw : 0);
  xp += Math.min(XP.goalCap, f.gf) * XP.goal;

  for (const q of pass.quests) {
    if (q.progress >= q.target) continue;
    switch (q.kind) {
      case "wins":
        if (won && !f.cup) q.progress++;
        break;
      case "goals":
        q.progress = Math.min(q.target, q.progress + f.gf);
        break;
      case "tight":
        if (won && f.ga <= 3) q.progress++;
        break;
      case "lowPossession":
        if (won && f.possession < 0.45) q.progress++;
        break;
      case "underdog":
        if (won && f.strengthGap < -1) q.progress++;
        break;
      case "formations": {
        const seen = new Set(q.seen ?? []);
        if (won) seen.add(f.formation);
        q.seen = [...seen];
        q.progress = Math.min(q.target, seen.size);
        break;
      }
      case "cup":
        if (f.cup) q.progress++;
        break;
    }
    if (q.progress >= q.target) xp += q.xp;
  }
  pass.xp += xp;
  c.pass = pass;
  return unlock(c, before, pass.xp, ctx.season);
}

/** Free rewards between two XP totals go into the club's collection. */
function unlock(c: Club, fromXp: number, toXp: number, season: number): PassReward[] {
  const p = passFor(season);
  const a = tierOf(fromXp, season).tier;
  const b = tierOf(toXp, season).tier;
  if (b <= a) return [];
  const got = p.rewards.filter((r) => r.track === "free" && r.tier > a && r.tier <= b);
  const owned = new Set(c.cosmetics?.owned ?? []);
  for (const r of got) owned.add(r.id);
  c.cosmetics = { ...c.cosmetics, owned: [...owned] };
  return got;
}

/** Every reward that exists, from all passes, by id. */
export function rewardById(id: string): PassReward | undefined {
  for (const p of PASSES) {
    const r = p.rewards.find((x) => x.id === id);
    if (r) return r;
  }
  return undefined;
}

/** The kit the club wears: the equipped one, or null for the club's own colours. */
export function equippedKit(c: Club): string | null {
  const id = c.cosmetics?.kit;
  if (!id || !c.cosmetics?.owned?.includes(id)) return null;
  return rewardById(id)?.kitId ?? null;
}

export function equippedBadge(c: Club): PassReward | null {
  const id = c.cosmetics?.badge;
  if (!id || !c.cosmetics?.owned?.includes(id)) return null;
  return rewardById(id) ?? null;
}
