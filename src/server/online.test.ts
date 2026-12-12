import { describe, expect, it } from "vitest";
import { MATCH_LENGTH_MS } from "@/engine/types";
import { addHuman, advance, canJoin, divisionAfterPause, endSeason, fullResult, kickoffTimes, liveView, newLeague, osloOffset, orderChunk, replayMatch, viewFor, type MatchRow, type OrderRow } from "./online";

const T0 = Date.UTC(2026, 11, 11, 12, 0); // Fri 11 Dec 2026, 13:00 in Oslo

describe("kickoff times", () => {
  it("puts normal leagues on weekdays at 19:00 Norwegian time", () => {
    const ks = kickoffTimes("normal", T0);
    expect(ks).toHaveLength(18);
    for (const k of ks) {
      const local = new Date(k + osloOffset(k) * 60_000);
      expect(local.getUTCHours()).toBe(19);
      expect([1, 2, 3, 4, 5]).toContain(local.getUTCDay());
    }
    expect(new Date(ks[0]!).toISOString()).toBe("2026-12-11T18:00:00.000Z");
  });
  it("plays test leagues every ten minutes", () => {
    const ks = kickoffTimes("test", T0);
    expect(ks[1]! - ks[0]!).toBe(600_000);
    expect(ks[0]! - T0).toBeGreaterThanOrEqual(180_000);
  });
});

function setup() {
  const l = newLeague({ id: "L1", mode: "test", division: 5, season: 1, seed: "seed", now: T0 });
  expect(canJoin(l, T0)).toBe(true);
  addHuman(l.doc, { id: "c-a", name: "Alfa IL", short: "AIL", color: "#123456", owner: "u1" });
  addHuman(l.doc, { id: "c-b", name: "Beta FK", short: "BFK", color: "#654321", owner: "u2" });
  return l;
}

describe("online league", () => {
  it("lets humans take computer slots and shows each manager their own club", () => {
    const l = setup();
    expect(l.doc.clubs.filter((c) => !c.ai)).toHaveLength(2);
    expect(l.doc.schedule.flat(2).filter((id) => id === "c-a")).toHaveLength(18);
    const v = viewFor(l, "c-a");
    expect(v.myId).toBe("c-a");
    expect(v.cash).toBe(60_000);
    expect(v.clubs.every((c) => c.owner === undefined)).toBe(true);
  });

  it("freezes a round at kickoff and finishes it five minutes later", () => {
    const l = setup();
    const k = l.kickoffs[0]!;
    const a = advance(l, [], [], k - 1);
    expect(a.started).toHaveLength(0);
    const b = advance(l, [], [], k + 1000);
    expect(b.started).toHaveLength(5);
    expect(l.doc.round).toBe(0);
    const c = advance(l, b.started, [], k + MATCH_LENGTH_MS + 5000);
    expect(c.finished).toHaveLength(5);
    expect(l.doc.round).toBe(1);
    expect(l.doc.results.every((r) => r.stored && !r.replay)).toBe(true);
  });

  it("only shows events up to now, and orders change the match from the next chunk", () => {
    const l = setup();
    const k = l.kickoffs[0]!;
    const rows = advance(l, [], [], k).started;
    const mine = rows.find((m) => m.home === "c-a" || m.away === "c-a")! as MatchRow;
    const v = liveView(mine, [], k + 40_000, "c-a");
    expect(v.events.every((e) => e.t <= 40_000)).toBe(true);
    expect(v.mine?.appliesFrom).toBe(45_000);
    expect(orderChunk(mine, k + 40_000)).toBe(3);
    const order: OrderRow = { match_id: mine.id, club_id: "c-a", chunk: 3, command: { type: "tactics", tactics: { formation: "3-1", press: "low" } } };
    const before = replayMatch(mine, [], 44_000).events;
    const after = replayMatch(mine, [order], 44_000).events;
    expect(after).toEqual(before); // nothing changes before the chunk starts
    const changed = replayMatch(mine, [order], 60_000).events.some((e) => e.type === "tactics" && e.t === 45_000);
    expect(changed).toBe(true);
  });

  it("gives the same full result every time", () => {
    const l = setup();
    const rows = advance(l, [], [], l.kickoffs[0]!).started;
    expect(fullResult(rows[0]!, [])).toEqual(fullResult(rows[0]!, []));
  });

  it("plays a whole season and sends clubs up or down", () => {
    const l = setup();
    let rows: MatchRow[] = [];
    for (let r = 0; r < 18; r++) {
      const k = l.kickoffs[r]!;
      rows = [...rows, ...advance(l, rows, [], k).started];
      advance(l, rows, [], k + MATCH_LENGTH_MS + 5000);
    }
    expect(l.doc.round).toBe(18);
    const next = endSeason(l);
    expect(next).toHaveLength(2);
    for (const n of next) expect([4, 5]).toContain(n.division);
  });

  it("keeps the division for a month of pause, then one division down per extra month", () => {
    const day = 86_400_000;
    expect(divisionAfterPause(3, 0, 20 * day)).toBe(3);
    expect(divisionAfterPause(3, 0, 40 * day)).toBe(4);
    expect(divisionAfterPause(3, 0, 200 * day)).toBe(5);
  });
});
