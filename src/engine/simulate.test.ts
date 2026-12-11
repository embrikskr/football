import { describe, expect, it } from "vitest";
import { makeTeam } from "./fixtures";
import { simulateMatch } from "./simulate";
import { HALF_LENGTH_MS, MATCH_LENGTH_MS, type MatchInput } from "./types";

const match = (seed: string, homeSkill = 70, awaySkill = 70): MatchInput => ({
  home: makeTeam("home", homeSkill),
  away: makeTeam("away", awaySkill),
  seed,
});

function runMany(n: number, homeSkill: number, awaySkill: number) {
  const tally = { home: 0, away: 0, draw: 0, goals: 0 };
  for (let i = 0; i < n; i++) {
    const { score } = simulateMatch(match(`s${i}`, homeSkill, awaySkill));
    tally.goals += score.home + score.away;
    if (score.home > score.away) tally.home++;
    else if (score.away > score.home) tally.away++;
    else tally.draw++;
  }
  return tally;
}

describe("determinism", () => {
  it("gives exactly the same match for the same input", () => {
    expect(simulateMatch(match("abc"))).toEqual(simulateMatch(match("abc")));
  });

  it("gives different matches for different seeds", () => {
    expect(simulateMatch(match("a")).events).not.toEqual(simulateMatch(match("b")).events);
  });

  it("does not mutate the input", () => {
    const input = match("x");
    const copy = structuredClone(input);
    simulateMatch(input);
    expect(input).toEqual(copy);
  });
});

describe("event stream", () => {
  const seeds = Array.from({ length: 50 }, (_, i) => `e${i}`);

  it("starts with kickoff, has halftime, ends with fulltime", () => {
    for (const seed of seeds) {
      const { events } = simulateMatch(match(seed));
      expect(events.slice(0, 2).map((e) => e.type)).toEqual(["tactics", "tactics"]);
      expect(events[2]).toMatchObject({ t: 0, type: "kickoff", half: 1, side: "home" });
      expect(events.filter((e) => e.type === "halftime")).toEqual([{ t: HALF_LENGTH_MS, type: "halftime" }]);
      const h = events.findIndex((e) => e.type === "halftime");
      expect(events[h + 1]).toMatchObject({ t: HALF_LENGTH_MS, type: "kickoff", half: 2, side: "away" });
      expect(events.at(-1)).toMatchObject({ t: MATCH_LENGTH_MS, type: "fulltime" });
    }
  });

  it("keeps time ordered and inside the match", () => {
    for (const seed of seeds) {
      const { events } = simulateMatch(match(seed));
      for (let i = 1; i < events.length; i++) {
        expect(events[i]!.t).toBeGreaterThanOrEqual(events[i - 1]!.t);
      }
      for (const e of events) {
        expect(e.t).toBeGreaterThanOrEqual(0);
        expect(e.t).toBeLessThanOrEqual(MATCH_LENGTH_MS);
      }
    }
  });

  it("score matches the goal events and the fulltime event", () => {
    for (const seed of seeds) {
      const { events, score } = simulateMatch(match(seed));
      const goals = events.filter((e) => e.type === "goal");
      expect(goals.filter((g) => g.side === "home").length).toBe(score.home);
      expect(goals.filter((g) => g.side === "away").length).toBe(score.away);
      expect(events.at(-1)).toEqual({ t: MATCH_LENGTH_MS, type: "fulltime", score });
    }
  });

  it("every goal is preceded by an on-target shot by the same player", () => {
    for (const seed of seeds) {
      const { events } = simulateMatch(match(seed));
      events.forEach((e, i) => {
        if (e.type !== "goal") return;
        expect(events[i - 1]).toMatchObject({ type: "shot", side: e.side, by: e.by, onTarget: true });
        if (e.assist) expect(e.assist).not.toBe(e.by);
      });
    }
  });

  it("only involves players who are on the pitch, and subs are valid", () => {
    for (const seed of seeds) {
      const input = match(seed);
      const { events } = simulateMatch(input);
      const onPitch = { home: new Set(input.home.lineup), away: new Set(input.away.lineup) };
      const bench = { home: new Set(input.home.bench), away: new Set(input.away.bench) };
      for (const e of events) {
        if (e.type === "substitution") {
          expect(onPitch[e.side].has(e.off)).toBe(true);
          expect(bench[e.side].has(e.on)).toBe(true);
          onPitch[e.side].delete(e.off);
          onPitch[e.side].add(e.on);
          bench[e.side].delete(e.on);
          bench[e.side].add(e.off);
          expect(onPitch[e.side].size).toBe(5);
        } else if (e.type === "pass") {
          expect(onPitch[e.side].has(e.from)).toBe(true);
          expect(onPitch[e.side].has(e.to)).toBe(true);
        } else if (e.type === "longball") {
          expect(onPitch[e.side].has(e.from)).toBe(true);
          expect(onPitch[e.side].has(e.to)).toBe(true);
        } else if (e.type === "shot" || e.type === "save" || e.type === "goal" || e.type === "counter") {
          expect(onPitch[e.side].has(e.by)).toBe(true);
        } else if (e.type === "tackle") {
          expect(onPitch[e.side].has(e.by)).toBe(true);
          expect(onPitch[e.side === "home" ? "away" : "home"].has(e.on)).toBe(true);
        }
      }
    }
  });

  it("uses flying substitutions in a normal match", () => {
    const subs = Array.from({ length: 20 }, (_, i) =>
      simulateMatch(match(`sub${i}`)).events.filter((e) => e.type === "substitution").length,
    );
    expect(subs.reduce((a, b) => a + b, 0) / subs.length).toBeGreaterThan(1);
  });
});

describe("balance", () => {
  it("gives 6 to 10 goals per match", () => {
    const { goals } = runMany(500, 70, 70);
    const avg = goals / 500;
    expect(avg).toBeGreaterThan(6);
    expect(avg).toBeLessThan(10);
  });

  it("lets the much stronger team win most of the time", () => {
    const r = runMany(500, 85, 55);
    expect(r.home / 500).toBeGreaterThan(0.7);
    expect(r.away / 500).toBeLessThan(0.1);
  });

  it("still lets the underdog win sometimes", () => {
    const r = runMany(500, 75, 65);
    expect(r.away).toBeGreaterThan(0);
    expect(r.home).toBeGreaterThan(r.away);
  });

  it("is roughly even between equal teams", () => {
    const r = runMany(1000, 70, 70);
    const decided = r.home + r.away;
    expect(r.home / decided).toBeGreaterThan(0.42);
    expect(r.home / decided).toBeLessThan(0.58);
  });
});

describe("validation", () => {
  it("rejects a lineup of the wrong size", () => {
    const input = match("v");
    input.home.lineup = input.home.lineup.slice(0, 4);
    expect(() => simulateMatch(input)).toThrow(/exactly 5/);
  });

  it("rejects unknown and duplicated players", () => {
    const a = match("v");
    a.home.lineup[1] = "nobody";
    expect(() => simulateMatch(a)).toThrow(/unknown player/);
    const b = match("v");
    b.home.bench[0] = b.home.lineup[1]!;
    expect(() => simulateMatch(b)).toThrow(/twice/);
  });

  it("rejects ratings and tactics out of range", () => {
    const a = match("v");
    a.away.players[0]!.ratings.shooting = 100;
    expect(() => simulateMatch(a)).toThrow(/between 40 and 99/);
    const b = match("v");
    (b.away.tactics as { press: string }).press = "ultra";
    expect(() => simulateMatch(b)).toThrow(/unknown press/);
    const c = match("v");
    c.away.tactics.subAtEnergy = 101;
    expect(() => simulateMatch(c)).toThrow(/subAtEnergy/);
  });
});
