import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { newWorld } from "./create";
import { finishRound, myClub, startNextSeason } from "./league";
import { expectedPerRound, minutesShare, potentialOf, trainClub } from "./training";
import type { Club, SquadPlayer } from "./types";
import { ROUNDS } from "./types";

const fresh = () => newWorld("train-seed", "2026-12-07");

function youngster(over: Partial<SquadPlayer> = {}): SquadPlayer {
  const base = myClub(fresh()).players.find((p) => p.pos === "MB")!;
  return { ...base, id: "kid", age: 17, potential: 80, ratings: { skudd: 55, pasning: 55, forsvar: 55, fart: 55, utholdenhet: 55, keeper: 40 }, skill: 55, dev: {}, ...over };
}

function clubWith(p: SquadPlayer, intensity: "light" | "normal" | "hard" = "normal"): Club {
  const c = structuredClone(myClub(fresh()));
  c.players = [p];
  c.training = { intensity };
  return c;
}

function season(c: Club, minutes = 0): Club {
  for (let r = 0; r < ROUNDS; r++) trainClub(c, { [c.players[0]!.id]: minutes });
  return c;
}

describe("training", () => {
  it("is deterministic", () => {
    const a = season(clubWith(youngster()), 1);
    const b = season(clubWith(youngster()), 1);
    expect(a.players[0]).toEqual(b.players[0]);
  });

  it("develops young players a few points per season, old ones not at all", () => {
    const kid = season(clubWith(youngster())).players[0]!;
    expect(kid.skill - 55).toBeGreaterThanOrEqual(3);
    expect(kid.skill - 55).toBeLessThanOrEqual(8);
    const vet = season(clubWith(youngster({ age: 31 }))).players[0]!;
    expect(vet.skill).toBe(55);
  });

  it("gives more with hard training and match minutes", () => {
    const light = season(clubWith(youngster(), "light")).players[0]!.skill;
    const normal = season(clubWith(youngster(), "normal")).players[0]!.skill;
    const hard = season(clubWith(youngster(), "hard")).players[0]!.skill;
    const playing = season(clubWith(youngster(), "normal"), 1).players[0]!.skill;
    expect(light).toBeLessThan(normal);
    expect(normal).toBeLessThan(hard);
    expect(normal).toBeLessThan(playing);
  });

  it("slows down near the ceiling and never passes it", () => {
    let c = clubWith(youngster({ potential: 62 }), "hard");
    for (let s = 0; s < 5; s++) c = season(c, 1);
    expect(c.players[0]!.skill).toBe(62);
    // Diminishing returns: the second season gives less than the first.
    const c2 = clubWith(youngster({ potential: 64 }), "normal");
    season(c2, 1);
    const first = c2.players[0]!.skill - 55;
    season(c2, 1);
    const second = c2.players[0]!.skill - 55 - first;
    expect(second).toBeLessThan(first);
  });

  it("moves gains into the focused rating", () => {
    const c = season(clubWith(youngster({ focus: "skudd" })), 1);
    const r = c.players[0]!.ratings;
    expect(r.skudd).toBeGreaterThan(r.pasning + 3);
  });

  it("rest skips training but still counts match minutes", () => {
    const rest = season(clubWith(youngster({ focus: "rest" }))).players[0]!;
    expect(rest.skill).toBe(55);
    expect(expectedPerRound(clubWith(youngster({ focus: "rest" })), youngster({ focus: "rest" }), 1)).toBeGreaterThan(0);
  });

  it("gives every player a stable ceiling at or above today's skill", () => {
    for (const p of myClub(fresh()).players) {
      const { potential: _, ...noPot } = p;
      void _;
      expect(potentialOf(noPot)).toBeGreaterThanOrEqual(p.skill);
      expect(potentialOf(noPot)).toBe(potentialOf({ ...noPot }));
    }
  });
});

describe("training in the league", () => {
  it("counts minutes from substitutions", () => {
    const input = { home: { lineup: ["a", "b"] }, away: { lineup: ["c"] } } as never;
    const result = { events: [{ t: 60_000, type: "substitution", side: "home", off: "b", on: "d" }] } as never;
    const m = minutesShare(input, result);
    expect(m.a).toBe(1);
    expect(m.b).toBeCloseTo(0.2);
    expect(m.d).toBeCloseTo(0.8);
  });

  it("hard training costs energy between matches", () => {
    let w = fresh();
    w = applyAction(w, { type: "setTraining", intensity: "hard" }).world;
    const hard = finishRound(w);
    let w2 = fresh();
    w2 = applyAction(w2, { type: "setTraining", intensity: "light" }).world;
    const light = finishRound(w2);
    const sum = (x: typeof w) => myClub(x).players.reduce((s, p) => s + p.form, 0);
    expect(sum(hard)).toBeLessThan(sum(light));
  });

  it("checks focus actions", () => {
    const w = fresh();
    const k = myClub(w).players.find((p) => p.pos === "K")!;
    expect(applyAction(w, { type: "setFocus", playerId: k.id, focus: "skudd" }).ok).toBe(false);
    const m = myClub(w).players.find((p) => p.pos === "MB")!;
    const r = applyAction(w, { type: "setFocus", playerId: m.id, focus: "fart" });
    expect(r.ok).toBe(true);
    expect(myClub(r.world).players.find((p) => p.id === m.id)!.focus).toBe("fart");
    expect(applyAction(w, { type: "setTraining", intensity: "max" as never }).ok).toBe(false);
  });

  it("young players improve over a season and keep it into the next", () => {
    let w = fresh();
    const before = new Map(myClub(w).players.map((p) => [p.id, p.skill]));
    for (let r = 0; r < ROUNDS; r++) w = finishRound(w);
    const young = myClub(w).players.filter((p) => p.age <= 22);
    expect(young.some((p) => p.skill > before.get(p.id)!)).toBe(true);
    const after = new Map(myClub(w).players.map((p) => [p.id, p.skill]));
    const next = startNextSeason(w).world;
    for (const p of myClub(next).players.filter((x) => x.age <= 29 && after.has(x.id))) expect(p.skill).toBe(after.get(p.id));
  });
});
