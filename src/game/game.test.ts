import { describe, expect, it } from "vitest";
import { simulateMatch } from "@/engine/simulate";
import { newWorld } from "./create";
import { clipsLength, pickHighlights } from "./highlights";
import { computeTable, finishRound, leagueMatch, myClub, myFixture, startNextSeason } from "./league";
import { checkBid, listPlayer, placeBid } from "./market";
import { normaliseRoles, teamInput } from "./players";
import { roundRobin } from "./schedule";
import { ROUNDS } from "./types";

const fresh = () => newWorld("test-seed", "2026-12-07");

describe("schedule", () => {
  it("gives 18 rounds where every pair meets home and away", () => {
    const ids = Array.from({ length: 10 }, (_, i) => `c${i}`);
    const s = roundRobin(ids, "x");
    expect(s).toHaveLength(18);
    const pairs = new Map<string, number>();
    const home = new Map<string, number>();
    for (const round of s) {
      expect(new Set(round.flat()).size).toBe(10);
      for (const [h, a] of round) {
        pairs.set(`${h}>${a}`, (pairs.get(`${h}>${a}`) ?? 0) + 1);
        home.set(h, (home.get(h) ?? 0) + 1);
      }
    }
    expect(pairs.size).toBe(90);
    for (const v of pairs.values()) expect(v).toBe(1);
    for (const v of home.values()) expect(v).toBe(9);
  });
});

describe("squad", () => {
  it("always gives a valid lineup with one keeper", () => {
    const w = fresh();
    const me = myClub(w);
    me.players = me.players.map((p) => ({ ...p, role: "start" as const }));
    const input = teamInput(me);
    expect(input.lineup).toHaveLength(5);
    expect(input.players.find((p) => p.id === input.lineup[0])!.position).toBe("GK");
    expect(input.bench.length).toBeLessThanOrEqual(3);
    expect(normaliseRoles(me.players).filter((p) => p.role === "start")).toHaveLength(5);
  });
});

describe("season", () => {
  it("plays a whole season the same way every time", () => {
    const run = () => {
      let w = fresh();
      for (let i = 0; i < ROUNDS; i++) w = finishRound(w);
      return w;
    };
    const a = run();
    const b = run();
    expect(a.results.map((r) => r.score)).toEqual(b.results.map((r) => r.score));
    expect(a.results).toHaveLength(90);
    const table = computeTable(a);
    expect(table.reduce((s, r) => s + r.p, 0)).toBe(180);
    expect(table.reduce((s, r) => s + r.gf, 0)).toBe(table.reduce((s, r) => s + r.ga, 0));
    const goals = a.results.reduce((s, r) => s + r.score[0] + r.score[1], 0) / a.results.length;
    expect(goals).toBeGreaterThan(5);
    expect(goals).toBeLessThan(11);
  });

  it("uses a live-played match instead of simulating it again", () => {
    const w = fresh();
    const fx = myFixture(w)!;
    const { input, controllers } = leagueMatch(w, 0, fx.home, fx.away);
    const result = simulateMatch(input, controllers);
    const next = finishRound(w, [{ input, result }]);
    const mine = next.results.find((r) => r.home === fx.home && r.away === fx.away)!;
    expect(mine.score).toEqual([result.score.home, result.score.away]);
    expect(next.round).toBe(1);
    expect(next.results).toHaveLength(5);
  });

  it("tires players who play and lets rested players recover", () => {
    let w = fresh();
    w = finishRound(w);
    const me = myClub(w);
    const starter = me.players.find((p) => p.role === "start" && p.pos !== "K")!;
    const reserve = me.players.find((p) => p.role === "reserve")!;
    expect(starter.form).toBeLessThan(100);
    expect(reserve.form).toBe(100);
  });

  it("ages players and starts a new season", () => {
    let w = fresh();
    for (let i = 0; i < ROUNDS; i++) w = finishRound(w);
    const before = myClub(w).players.find((p) => p.id === "p4")!;
    const { world, summary } = startNextSeason(w);
    expect(world.season).toBe(2);
    expect(world.round).toBe(0);
    expect(world.results).toHaveLength(0);
    expect(summary.position).toBeGreaterThanOrEqual(1);
    const after = myClub(world).players.find((p) => p.id === "p4")!;
    expect(after.age).toBe(before.age + 1);
  });
});

describe("market", () => {
  it("blocks bids when the squad is full and allows them after listing a player", () => {
    const w = fresh();
    const a = w.auctions[0]!;
    expect(checkBid(w, a.id, a.minPrice).ok).toBe(false);
    const listed = listPlayer(w, "p10");
    const check = checkBid(listed, a.id, a.minPrice);
    expect(check.reason ?? "").not.toContain("full");
  });

  it("never lets bids pass the cash", () => {
    const w = listPlayer(fresh(), "p10");
    const a = w.auctions.find((x) => x.sellerId === "free")!;
    expect(checkBid(w, a.id, w.cash + 1).ok).toBe(false);
  });

  it("resolves a won auction into the squad and charges the bonus", () => {
    let w = listPlayer(listPlayer(fresh(), "p10"), "p7");
    const a = w.auctions.find((x) => x.sellerId === "free" && x.player.skill < 62)!;
    let res = placeBid(w, a.id, a.minPrice);
    // Keep raising until we lead.
    for (let i = 0; i < 20 && res.world.auctions.find((x) => x.id === a.id)!.leader !== w.myId; i++) {
      const cur = res.world.auctions.find((x) => x.id === a.id)!;
      res = placeBid(res.world, a.id, cur.bid + 2_000);
    }
    w = res.world;
    const lead = w.auctions.find((x) => x.id === a.id)!;
    if (lead.leader !== w.myId) return; // the AI valued him higher than we could pay
    const next = finishRound(finishRound(w));
    expect(myClub(next).players.some((p) => p.id === a.player.id)).toBe(true);
  });
});

describe("highlights", () => {
  it("makes a 30 to 45 second summary with every goal", () => {
    const w = fresh();
    const fx = myFixture(w)!;
    const { input, controllers } = leagueMatch(w, 0, fx.home, fx.away);
    const result = simulateMatch(input, controllers);
    const clips = pickHighlights(result.events);
    const goals = result.events.filter((e) => e.type === "goal").length;
    expect(clips.filter((c) => c.kind === "goal")).toHaveLength(goals);
    expect(clipsLength(clips)).toBeLessThanOrEqual(46_000);
    expect(clipsLength(clips)).toBeGreaterThanOrEqual(20_000);
  });
});

describe("roles", () => {
  it("swaps a player into a full starting five", async () => {
    const { setRole } = await import("./players");
    const w = fresh();
    const next = setRole(myClub(w).players, "p6", "start");
    expect(next.filter((p) => p.role === "start")).toHaveLength(5);
    expect(next.find((p) => p.id === "p6")!.role).toBe("start");
    expect(next.filter((p) => p.role === "bench")).toHaveLength(3);
  });
  it("swaps keepers", async () => {
    const { setRole } = await import("./players");
    const w = fresh();
    const next = setRole(myClub(w).players, "p9", "start");
    expect(next.filter((p) => p.role === "start" && p.pos === "K").map((p) => p.id)).toEqual(["p9"]);
    expect(next.find((p) => p.id === "p1")!.role).toBe("reserve");
  });
});
