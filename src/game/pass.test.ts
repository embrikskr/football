import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { newWorld } from "./create";
import { finishRound, leagueMatch, myClub } from "./league";
import { awardMatch, emptyPass, equippedKit, passFor, tierOf, weekQuests, XP } from "./pass";
import { teamInput } from "./players";
import { ROUNDS, type Club, type World } from "./types";

const fresh = (): World => newWorld("pass-seed", "2026-12-07");
const ctx = { seed: "s", season: 1, round: 0, cupWeek: false };
const facts = (gf: number, ga: number, extra: Partial<Parameters<typeof awardMatch>[1]> = {}) => ({ cup: false, gf, ga, possession: 0.5, strengthGap: 0, formation: "2-2", ...extra });

describe("season pass", () => {
  it("has 30 tiers with free and premium rewards that exist as content", () => {
    const p = passFor(1);
    expect(p.tiers).toBe(30);
    expect(p.rewards.filter((r) => r.track === "free").length).toBeGreaterThanOrEqual(10);
    expect(new Set(p.rewards.map((r) => r.id)).size).toBe(p.rewards.length);
    expect(tierOf(p.xpPerTier * 31, 1).tier).toBe(30);
  });

  it("gives XP for playing, winning and goals", () => {
    const c = myClub(fresh());
    awardMatch(c, facts(6, 4), ctx);
    const quests = c.pass!.quests.reduce((s, q) => s + (q.progress >= q.target ? q.xp : 0), 0);
    expect(c.pass!.xp).toBe(XP.played + XP.win + 6 * XP.goal + quests);
    const d = myClub(fresh());
    awardMatch(d, facts(3, 5), ctx);
    expect(d.pass!.xp).toBeLessThan(c.pass!.xp);
  });

  it("picks three weekly quests, the same for the same seed, and never a cup quest without a cup", () => {
    const a = weekQuests("x", 1, 0, "c1", false);
    expect(a).toHaveLength(3);
    expect(weekQuests("x", 1, 0, "c1", false)).toEqual(a);
    for (let w = 0; w < 30; w++) expect(weekQuests(`x${w}`, 1, 0, "c1", false).some((q) => q.kind === "cup")).toBe(false);
  });

  it("completes a quest once and pays its XP once", () => {
    const c: Club = { ...myClub(fresh()), pass: { ...emptyPass(1), week: 0, quests: [{ kind: "tight", target: 1, xp: 150, progress: 0 }] } };
    awardMatch(c, facts(4, 2), ctx);
    const after = c.pass!.xp;
    expect(after).toBe(XP.played + XP.win + 4 * XP.goal + 150);
    awardMatch(c, facts(4, 2), ctx);
    expect(c.pass!.xp - after).toBe(XP.played + XP.win + 4 * XP.goal);
  });

  it("unlocks free rewards and lets the club wear an owned kit, never a locked one", () => {
    let w = fresh();
    const me = myClub(w);
    me.pass = { ...emptyPass(1), xp: passFor(1).xpPerTier * 3 - 1, week: 0, quests: [] };
    w = finishRound(w);
    const owned = myClub(w).cosmetics?.owned ?? [];
    expect(owned).toContain("s1-f3");
    expect(applyAction(w, { type: "equip", slot: "kit", rewardId: "s1-p2" }).ok).toBe(false); // premium, not owned
    const r = applyAction(w, { type: "equip", slot: "kit", rewardId: "s1-f3" });
    expect(r.ok).toBe(true);
    expect(equippedKit(myClub(r.world))).toBe("fjordbla");
  });

  it("does not change the match: the same squad gives the same input with or without rewards", () => {
    const w = fresh();
    const a = teamInput(myClub(w), 0);
    myClub(w).cosmetics = { owned: ["s1-f3"], kit: "s1-f3" };
    expect(teamInput(myClub(w), 0)).toEqual(a);
    const fx = w.schedule[0]!.find((m) => m.includes(w.myId))!;
    expect(leagueMatch(w, 0, fx[0], fx[1]).input.seed).toBeTruthy();
  });

  it("resets each season but keeps owned rewards", () => {
    const c = myClub(fresh());
    c.cosmetics = { owned: ["s1-f3"] };
    c.pass = { ...emptyPass(1), xp: 999 };
    awardMatch(c, facts(1, 1), { ...ctx, season: 2, round: 0 });
    expect(c.pass!.season).toBe(2);
    expect(c.pass!.xp).toBeLessThan(999);
    expect(c.cosmetics!.owned).toContain("s1-f3");
    expect(ROUNDS).toBe(18);
  });
});
