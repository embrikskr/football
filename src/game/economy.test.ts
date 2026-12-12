import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { newWorld } from "./create";
import {
  canBuild,
  crowdFill,
  incomeFor,
  NORMAL_FILL,
  prizeFor,
  seasonBudget,
  STADIUM,
  TRAINING_GROUND,
  upkeepPerRound,
  wageBill,
  wageLimit,
} from "./economy";
import { finishRound, myClub, startNextSeason } from "./league";
import { cleanOrders } from "./orders";
import { teamInput } from "./players";
import { trainClub } from "./training";
import { ROUNDS, type World } from "./types";

const fresh = (): World => newWorld("eco-seed", "2026-12-07");

describe("income", () => {
  it("budget at stadium level 1 matches the division income", () => {
    for (const d of [5, 4, 3, 2, 1]) {
      expect(Math.abs(seasonBudget({}, d) - incomeFor(d)) / incomeFor(d)).toBeLessThan(0.02);
    }
  });

  it("a bigger stadium raises the budget and the upkeep", () => {
    const l1 = seasonBudget({ facilities: { stadium: 1, training: 1 } }, 5);
    const l3 = seasonBudget({ facilities: { stadium: 3, training: 1 } }, 5);
    expect(l3).toBeGreaterThan(l1);
    expect(upkeepPerRound({ facilities: { stadium: 3, training: 2 } })).toBe(STADIUM[2].upkeep + TRAINING_GROUND[1].upkeep);
    // An upgrade pays for itself within a few seasons, faster in higher divisions.
    const gain = (d: number) => seasonBudget({ facilities: { stadium: 2, training: 1 } }, d) - seasonBudget({}, d) - STADIUM[1].upkeep * ROUNDS;
    expect(STADIUM[1].cost / gain(5)).toBeLessThan(4);
    expect(gain(3)).toBeGreaterThan(gain(5));
  });

  it("a winning side fills more seats", () => {
    expect(crowdFill(7, 5, 5)).toBeCloseTo(NORMAL_FILL);
    expect(crowdFill(15, 5, 1)).toBeGreaterThan(crowdFill(3, 5, 8));
    expect(crowdFill(15, 5, 1)).toBeLessThanOrEqual(1);
  });

  it("pays sponsors, TV, wages and home tickets every round, and writes them in the ledger", () => {
    const w = fresh();
    const cash = w.cash;
    let n = finishRound(w);
    n = finishRound(n);
    const me = myClub(n);
    const kinds = new Set(me.ledger!.map((e) => e.kind));
    for (const k of ["sponsor", "tv", "wages", "tickets"]) expect(kinds.has(k as never)).toBe(true);
    const sum = me.ledger!.reduce((s, e) => s + e.amount, 0);
    expect(n.cash).toBe(cash + sum);
    // Exactly one home match in two rounds with alternating home and away is not guaranteed; at least one ticket entry.
    expect(me.ledger!.filter((e) => e.kind === "tickets").length).toBeGreaterThanOrEqual(1);
  });

  it("pays prize money by position at the end of the season, more for a better place", () => {
    expect(prizeFor(1, 5)).toBeGreaterThan(prizeFor(5, 5));
    expect(prizeFor(1, 1)).toBeGreaterThan(prizeFor(1, 5));
    let w = fresh();
    for (let r = 0; r < ROUNDS; r++) w = finishRound(w);
    const before = w.cash;
    const { world } = startNextSeason(w);
    const prize = myClub(world).ledger!.find((e) => e.kind === "prize");
    expect(prize).toBeDefined();
    expect(world.cash).toBe(before + prize!.amount);
  });

  it("keeps the rule that wages cannot pass income", () => {
    const w = fresh();
    const me = myClub(w);
    expect(wageBill(me.players.map((p) => p.skill))).toBeLessThanOrEqual(wageLimit(me, w.division));
  });
});

describe("facilities", () => {
  it("building costs money, takes three match days, then raises the level", () => {
    let w = fresh();
    w.cash = 200_000;
    myClub(w).cash = 200_000;
    const r = applyAction(w, { type: "build", kind: "stadium" });
    expect(r.ok).toBe(true);
    w = r.world;
    expect(w.cash).toBe(200_000 - STADIUM[1].cost);
    expect(applyAction(w, { type: "build", kind: "training" }).ok).toBe(false); // one project at a time
    w = finishRound(w);
    w = finishRound(w);
    expect(myClub(w).facilities!.stadium).toBe(1);
    w = finishRound(w);
    expect(myClub(w).facilities!.stadium).toBe(2);
    expect(myClub(w).facilities!.project).toBeUndefined();
    expect(myClub(w).ledger!.some((e) => e.kind === "upkeep" && e.amount === -STADIUM[1].upkeep)).toBe(false); // upkeep starts next round
    w = finishRound(w);
    expect(myClub(w).ledger!.some((e) => e.kind === "upkeep" && e.amount === -STADIUM[1].upkeep)).toBe(true);
  });

  it("refuses to build without the money", () => {
    const w = fresh();
    w.cash = 1_000;
    myClub(w).cash = 1_000;
    expect(canBuild(w, w.myId, "stadium").ok).toBe(false);
    expect(applyAction(w, { type: "build", kind: "stadium" }).world).toBe(w);
  });

  it("a better training ground develops players faster", () => {
    const w = fresh();
    const a = structuredClone(myClub(w));
    const b = structuredClone(myClub(w));
    b.facilities = { stadium: 1, training: 5 };
    const young = a.players.reduce((x, y) => (y.age < x.age ? y : x));
    for (let i = 0; i < 10; i++) {
      trainClub(a, {});
      trainClub(b, {});
    }
    const sum = (c: typeof a) => c.players.find((p) => p.id === young.id)!.ratings;
    const total = (r: ReturnType<typeof sum>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(total(sum(b))).toBeGreaterThan(total(sum(a)));
  });
});

describe("player orders in the game layer", () => {
  it("cleans orders: own players only, known values, no marking own players", () => {
    const own = ["a", "b"];
    expect(cleanOrders({ a: { line: "forward", shoot: "x", mark: "opp1" }, b: { mark: "a" }, z: { line: "back" } }, own)).toEqual({ a: { line: "forward", mark: "opp1" } });
    expect(cleanOrders({ a: { line: "normal", shoot: "normal" } }, own)).toEqual({});
    expect(cleanOrders("nope", own)).toEqual({});
  });

  it("saves orders with the tactics and passes them to the match for players in the squad", () => {
    const w = fresh();
    const me = myClub(w);
    const fwd = me.players.find((p) => p.pos === "SP" && p.role === "start")!;
    const reserve = me.players.find((p) => p.role === "reserve" && p.pos !== "K")!;
    const r = applyAction(w, { type: "saveTactics", tactics: { ...me.tactics, orders: { [fwd.id]: { line: "forward" }, [reserve.id]: { shoot: "more" } } }, rules: me.rules, captain: fwd.id });
    expect(r.ok).toBe(true);
    const input = teamInput(myClub(r.world));
    expect(input.tactics.orders).toEqual({ [fwd.id]: { line: "forward" } });
  });
});

describe("money trouble", () => {
  it("puts the best player up for sale after seven rounds in the red", () => {
    let w = fresh();
    w.cash = -50_000;
    myClub(w).cash = -50_000;
    for (let r = 0; r < 7; r++) w = finishRound(w);
    const listed = w.auctions.filter((a) => a.sellerId === w.myId);
    expect(myClub(w).minusRounds).toBeGreaterThanOrEqual(7);
    expect(listed).toHaveLength(1);
    expect(listed[0]!.player.skill).toBe(Math.max(...myClub(w).players.map((p) => p.skill)));
  });

  it("pays relegation support for one season", async () => {
    const { relegationSupport } = await import("./economy");
    expect(relegationSupport(4, 5)).toBeGreaterThan(0);
    let w = fresh();
    myClub(w).support = { season: 1, perRound: 1234 };
    w = finishRound(w);
    expect((myClub(w).ledger ?? []).some((l) => l.kind === "support" && l.amount === 1234)).toBe(true);
  });
});
