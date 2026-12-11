import { describe, expect, it } from "vitest";
import { prepareTeam, smartController } from "./ai";
import { makeTeam } from "./fixtures";
import { createMatch, giveOrder, matchResult, playChunk } from "./match";
import { simulateMatch } from "./simulate";
import { generateSquad } from "./squad";
import { FORMATION_EDGE, formationRoles, skillValue } from "./strength";
import { CHUNK_MS, CHUNKS_PER_MATCH, FORMATIONS, type Tactics, type TeamInput } from "./types";

/** A team whose outfield players fit the formation they play. */
function team(id: string, skill: number, t: Partial<Tactics> = {}): TeamInput {
  const tm = makeTeam(id, skill, t);
  formationRoles(tm.tactics.formation).forEach((r, i) => (tm.players[i + 1]!.position = r));
  return tm;
}

/** Wins minus losses for the first team, as a share of matches. */
function edge(a: () => TeamInput, b: () => TeamInput, n = 400): number {
  let s = 0;
  for (let i = 0; i < n; i++) {
    const home = i % 2 === 0;
    const m = simulateMatch({ home: home ? a() : b(), away: home ? b() : a(), seed: `edge${i}` });
    const d = home ? m.score.home - m.score.away : m.score.away - m.score.home;
    s += Math.sign(d);
  }
  return s / n;
}

describe("15-second chunks", () => {
  it("plays a match in 20 chunks of 15 seconds", () => {
    const state = createMatch({ home: makeTeam("h", 70), away: makeTeam("a", 70), seed: "c" });
    for (let i = 0; i < CHUNKS_PER_MATCH; i++) {
      expect(state.finished).toBe(false);
      for (const e of playChunk(state)) {
        expect(e.t).toBeGreaterThanOrEqual(i * CHUNK_MS);
        expect(e.t).toBeLessThanOrEqual((i + 1) * CHUNK_MS);
      }
      expect(state.t).toBe((i + 1) * CHUNK_MS);
    }
    expect(state.finished).toBe(true);
    expect(playChunk(state)).toEqual([]);
  });

  it("gives the same match chunk by chunk as in one go", () => {
    const input = { home: makeTeam("h", 70), away: makeTeam("a", 66), seed: "same" };
    const state = createMatch(input);
    while (!state.finished) playChunk(state);
    expect(matchResult(state)).toEqual(simulateMatch(input));
  });

  it("applies orders at the next chunk, and the same orders give the same match", () => {
    const run = () => {
      const state = createMatch({ home: makeTeam("h", 70), away: makeTeam("a", 70), seed: "orders" });
      for (let i = 0; i < 6; i++) playChunk(state);
      giveOrder(state, "home", { type: "tactics", tactics: { press: "high", formation: "1-1-2" } });
      giveOrder(state, "away", { type: "sub", off: "a-p2", on: "a-p6" });
      playChunk(state);
      return state;
    };
    const state = run();
    const t = 6 * CHUNK_MS;
    expect(state.events).toContainEqual(
      expect.objectContaining({ t, type: "tactics", side: "home", tactics: expect.objectContaining({ press: "high", formation: "1-1-2" }) }),
    );
    expect(state.events).toContainEqual({ t, type: "substitution", side: "away", off: "a-p2", on: "a-p6" });
    expect(run().events).toEqual(state.events);
  });

  it("follows pre-match instructions", () => {
    const home = makeTeam("h", 85);
    home.instructions = [{ when: { leadAtLeast: 2 }, set: { press: "low", tempo: "slow" } }];
    const away = makeTeam("a", 55);
    away.instructions = [{ when: { fromMs: 150_000, leadAtMost: -1 }, set: { formation: "1-1-2" } }];
    const { events } = simulateMatch({ home, away, seed: "ins" });
    const changes = events.filter((e) => e.type === "tactics" && e.t > 0);
    expect(changes).toContainEqual(expect.objectContaining({ side: "home", tactics: expect.objectContaining({ press: "low", tempo: "slow" }) }));
    expect(changes).toContainEqual(
      expect.objectContaining({ side: "away", t: 150_000, tactics: expect.objectContaining({ formation: "1-1-2" }) }),
    );
  });

  it("starts tired players tired and reports energy at full time", () => {
    const fresh = makeTeam("h", 70, { subAtEnergy: 0 });
    const tired = makeTeam("h", 70, { subAtEnergy: 0 });
    for (const p of tired.players) p.condition = 50;
    const a = simulateMatch({ home: fresh, away: makeTeam("a", 70), seed: "e" });
    const b = simulateMatch({ home: tired, away: makeTeam("a", 70), seed: "e" });
    expect(b.energy["h-p2"]!).toBeLessThan(a.energy["h-p2"]!);
    expect(a.energy["h-p10"]).toBe(100); // a reserve never plays
  });
});

describe("skill", () => {
  it("has diminishing returns: 55 to 65 is worth far more than 85 to 95", () => {
    expect(skillValue(65) - skillValue(55)).toBeGreaterThan(1.8 * (skillValue(95) - skillValue(85)));
  });
});

describe("tactics as counters", () => {
  it("every formation beats two and loses to two", () => {
    for (const f of FORMATIONS) {
      const row = FORMATIONS.map((g) => FORMATION_EDGE[f][g]);
      expect(row.filter((x) => x > 0)).toHaveLength(2);
      expect(row.filter((x) => x < 0)).toHaveLength(2);
      for (const g of FORMATIONS) expect(FORMATION_EDGE[g][f] + FORMATION_EDGE[f][g]).toBe(0);
    }
  });

  it("long balls beat a high press, and short passing loses to it", () => {
    const high = () => team("b", 67, { press: "high" });
    expect(edge(() => team("a", 67, { style: "long" }), high)).toBeGreaterThan(0.2);
    expect(edge(() => team("a", 67, { style: "short" }), high)).toBeLessThan(-0.2);
  });

  it("short passing beats a low block, and long balls lose to it", () => {
    const low = () => team("b", 67, { press: "low" });
    expect(edge(() => team("a", 67, { style: "short" }), low)).toBeGreaterThan(0.1);
    expect(edge(() => team("a", 67, { style: "long" }), low)).toBeLessThan(-0.2);
  });

  it("the right formation beats the wrong one", () => {
    expect(edge(() => team("a", 67, { formation: "2-2" }), () => team("b", 67, { formation: "1-2-1" }))).toBeGreaterThan(0.1);
    expect(edge(() => team("a", 67, { formation: "3-1" }), () => team("b", 67, { formation: "2-2" }))).toBeGreaterThan(0.1);
  });

  it("lets a 10% weaker team with the right counter beat a stronger one", () => {
    const strong = () => team("b", 70, { formation: "1-2-1", press: "high", style: "short" });
    const weak = () => team("a", 63, { formation: "1-1-2", press: "high", style: "long", tempo: "fast" });
    expect(edge(weak, strong)).toBeGreaterThan(0.15);
  });
});

describe("computer managers", () => {
  it("a smart manager beats a random one clearly, also 10% weaker", () => {
    let wins = 0;
    let losses = 0;
    const n = 300;
    for (let i = 0; i < n; i++) {
      const seed = `ai${i}`;
      const smart = prepareTeam("smart", {
        team: { id: "s", name: "S", players: generateSquad("s", 63, seed) },
        favourite: makeTeam("s", 63).tactics,
        strengthGap: -7,
        seed,
      });
      const random = prepareTeam("random", {
        team: { id: "r", name: "R", players: generateSquad("r", 70, seed) },
        favourite: makeTeam("r", 70).tactics,
        seed,
      });
      const m = simulateMatch({ home: smart, away: random, seed }, { home: smartController({ strengthGap: -7 }) });
      if (m.score.home > m.score.away) wins++;
      else if (m.score.home < m.score.away) losses++;
    }
    expect(wins).toBeGreaterThan(losses * 1.5);
  });
});
