import { describe, expect, it } from "vitest";
import { makeTeam } from "./fixtures";
import { createMatch, giveOrder, matchResult, playChunk } from "./match";
import { simulateMatch } from "./simulate";
import type { PlayerOrder, TeamInput } from "./types";

function withOrders(t: TeamInput, orders: Record<string, PlayerOrder>): TeamInput {
  return { ...t, tactics: { ...t.tactics, orders } };
}

function totals(make: () => { home: TeamInput; away: TeamInput }, n = 300) {
  let shots = 0, goalsFor = 0, goalsAgainst = 0, starShots = 0, counters = 0;
  for (let i = 0; i < n; i++) {
    const { home, away } = make();
    const m = simulateMatch({ home, away, seed: `orders${i}` });
    shots += m.stats.home.shots;
    goalsFor += m.score.home;
    goalsAgainst += m.score.away;
    counters += m.stats.away.counters;
    starShots += m.events.filter((e) => e.type === "shot" && e.by === away.lineup[4]).length;
  }
  return { shots: shots / n, goalsFor: goalsFor / n, goalsAgainst: goalsAgainst / n, starShots: starShots / n, counters: counters / n };
}

describe("player orders", () => {
  it("are deterministic, and no orders plays exactly as before", () => {
    const h = makeTeam("h", 70);
    const a = makeTeam("a", 68);
    const plain = simulateMatch({ home: h, away: a, seed: "x" });
    const empty = simulateMatch({ home: withOrders(h, {}), away: a, seed: "x" });
    const noTactics = (r: typeof plain) => r.events.filter((e) => e.type !== "tactics");
    expect(noTactics(empty)).toEqual(noTactics(plain));
    expect(empty.energy).toEqual(plain.energy);
    const ordered = withOrders(h, { [h.lineup[4]!]: { line: "forward", shoot: "more" }, [h.lineup[1]!]: { mark: a.lineup[4]! } });
    const one = simulateMatch({ home: ordered, away: a, seed: "x" });
    expect(simulateMatch({ home: ordered, away: a, seed: "x" })).toEqual(one);
    expect(one.events).not.toEqual(plain.events);
  });

  it("pushing everyone forward gives more goals for and more against", () => {
    const base = totals(() => ({ home: makeTeam("h", 68), away: makeTeam("a", 68) }));
    const up = totals(() => {
      const h = makeTeam("h", 68);
      return { home: withOrders(h, Object.fromEntries(h.lineup.slice(1).map((id) => [id, { line: "forward" as const }]))), away: makeTeam("a", 68) };
    });
    expect(up.goalsFor).toBeGreaterThan(base.goalsFor);
    expect(up.goalsAgainst).toBeGreaterThan(base.goalsAgainst);
    expect(up.counters).toBeGreaterThan(base.counters);
  });

  it("keeping everyone back gives fewer goals at both ends", () => {
    const base = totals(() => ({ home: makeTeam("h", 68), away: makeTeam("a", 68) }));
    const back = totals(() => {
      const h = makeTeam("h", 68);
      return { home: withOrders(h, Object.fromEntries(h.lineup.slice(1).map((id) => [id, { line: "back" as const }]))), away: makeTeam("a", 68) };
    });
    expect(back.goalsFor).toBeLessThan(base.goalsFor);
    expect(back.goalsAgainst).toBeLessThan(base.goalsAgainst);
  });

  it("marking a forward takes shots away from him", () => {
    const base = totals(() => ({ home: makeTeam("h", 68), away: makeTeam("a", 68) }));
    const marked = totals(() => {
      const h = makeTeam("h", 68);
      const a = makeTeam("a", 68);
      return { home: withOrders(h, { [h.lineup[1]!]: { mark: a.lineup[4]! } }), away: a };
    });
    expect(marked.starShots).toBeLessThan(base.starShots * 0.85);
  });

  it("shooting more gives more shots", () => {
    const base = totals(() => ({ home: makeTeam("h", 68), away: makeTeam("a", 68) }));
    const more = totals(() => {
      const h = makeTeam("h", 68);
      return { home: withOrders(h, Object.fromEntries(h.lineup.slice(1).map((id) => [id, { shoot: "more" as const }]))), away: makeTeam("a", 68) };
    });
    expect(more.shots).toBeGreaterThan(base.shots);
  });

  it("can be changed live and take effect from the next chunk", () => {
    const h = makeTeam("h", 70);
    const state = createMatch({ home: h, away: makeTeam("a", 70), seed: "live" });
    playChunk(state);
    giveOrder(state, "home", { type: "tactics", tactics: { orders: { [h.lineup[4]!]: { line: "forward" } } } });
    playChunk(state);
    const change = matchResult(state).events.find((e) => e.type === "tactics" && e.t === 15_000);
    expect(change).toMatchObject({ side: "home", tactics: { orders: { [h.lineup[4]!]: { line: "forward" } } } });
  });

  it("ignores marking a player who is not on the pitch", () => {
    const h = makeTeam("h", 70);
    const a = makeTeam("a", 70);
    const plain = simulateMatch({ home: h, away: a, seed: "y" });
    const ghost = simulateMatch({ home: withOrders(h, { [h.lineup[1]!]: { mark: "nobody" } }), away: a, seed: "y" });
    expect(ghost.score).toEqual(plain.score);
    expect(ghost.events.filter((e) => e.type !== "tactics")).toEqual(plain.events.filter((e) => e.type !== "tactics"));
  });
});
