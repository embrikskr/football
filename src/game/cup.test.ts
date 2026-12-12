import { describe, expect, it } from "vitest";
import { newWorld } from "./create";
import { cupDue, cupMatch, cupTieFor, finishLocal, playCupRound, shootout, CUP_AFTER } from "./cup";
import { finishRound, myClub, startNextSeason } from "./league";
import { ROUNDS, type World } from "./types";
import { simulateMatch } from "@/engine/simulate";

const fresh = (seed = "cup-seed"): World => newWorld(seed, "2026-12-07");

function playSeason(w: World): World {
  for (let guard = 0; guard < 40; guard++) {
    const i = cupDue(w);
    if (i >= 0) {
      w = playCupRound(w);
      continue;
    }
    if (w.round >= ROUNDS) break;
    w = finishLocal(w, finishRound);
  }
  return w;
}

describe("Fjordcupen", () => {
  it("seeds all ten clubs: six byes and two first-round ties", () => {
    const w = fresh();
    expect(w.cup!.seeded).toHaveLength(10);
    expect(new Set(w.cup!.seeded).size).toBe(10);
    expect(w.cup!.rounds[0]!.ties).toHaveLength(2);
    const inRound1 = w.cup!.rounds[0]!.ties.flatMap((t) => [t.home, t.away]);
    expect(inRound1.sort()).toEqual(w.cup!.seeded.slice(6).sort());
  });

  it("is played on Saturdays after league rounds 5, 10, 15 and 18, and blocks the next league round", () => {
    let w = fresh();
    for (let r = 0; r <= CUP_AFTER[0]; r++) {
      expect(cupDue(w)).toBe(-1);
      w = finishRound(w);
    }
    expect(cupDue(w)).toBe(0);
    w = playCupRound(w);
    expect(cupDue(w)).toBe(-1);
    expect(w.cup!.rounds[0]!.done).toBe(true);
    expect(w.cup!.rounds[1]!.ties).toHaveLength(4);
  });

  it("runs a whole season with a winner, game-money prizes only for human clubs, and the same result every time", () => {
    const a = playSeason(fresh());
    const b = playSeason(fresh());
    expect(a.cup!.rounds.every((r) => r.done)).toBe(true);
    expect(a.cup!.winner).toBeTruthy();
    expect(a.cup!.winner).toBe(b.cup!.winner);
    expect(a.cup!.rounds.map((r) => r.ties.length)).toEqual([2, 4, 2, 1]);
    for (const r of a.cup!.rounds) for (const t of r.ties) expect(t.winner === t.home || t.winner === t.away).toBe(true);
    // Draws go to penalties and always produce a winner.
    for (const r of a.cup!.rounds) for (const t of r.ties) if (t.score![0] === t.score![1]) expect(t.pens![0]).not.toBe(t.pens![1]);
    const prize = (myClub(a).ledger ?? []).filter((l) => l.note?.startsWith("Fjordcupen"));
    const iWon = a.cup!.winner === a.myId;
    const iFinal = a.cup!.rounds[3]!.ties[0]!.home === a.myId || a.cup!.rounds[3]!.ties[0]!.away === a.myId;
    expect(prize.length).toBe(iFinal ? 1 : 0);
    if (iWon) expect(myClub(a).honours?.some((h) => h.kind === "cup")).toBe(true);
    for (const c of a.clubs.filter((x) => x.ai)) expect(c.ledger ?? []).toEqual([]);
    // A new season gets a new cup.
    const next = startNextSeason(a).world;
    expect(next.cup!.season).toBe(next.season);
    expect(next.cup!.rounds.every((r) => !r.done)).toBe(true);
  });

  it("lets the manager play their own tie live and keeps that result", () => {
    let w = fresh("cup-live");
    for (let r = 0; r <= CUP_AFTER[0]; r++) w = finishRound(w);
    // Make sure the manager plays in round 1 by moving them into the first tie.
    const t = w.cup!.rounds[0]!.ties[0]!;
    if (t.home !== w.myId && t.away !== w.myId) t.home = w.myId;
    const tie = cupTieFor(w, 0, w.myId)!;
    const { input, controllers } = cupMatch(w, 0, tie);
    const result = simulateMatch(input, controllers);
    const after = playCupRound(w, [{ input, result }]);
    const mine = after.cup!.rounds[0]!.ties.find((x) => x.id === tie.id)!;
    expect(mine.score).toEqual([result.score.home, result.score.away]);
  });

  it("shootouts depend on the seed only", () => {
    const w = fresh();
    const tie = w.cup!.rounds[0]!.ties[0]!;
    const { input } = cupMatch(w, 0, tie);
    expect(shootout(input)).toEqual(shootout(input));
  });
});
