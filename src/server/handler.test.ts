import { describe, expect, it } from "vitest";
import { MATCH_LENGTH_MS } from "@/engine/types";
import { fakeDb } from "./fakeDb";
import { handle } from "./handler";
import { ROUND_MS } from "./online";

const T0 = Date.UTC(2026, 11, 11, 12, 0, 0);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

describe("game edge function", () => {
  it("creates a club, plays a live round with orders and stores the result", async () => {
    const db = fakeDb({ tokA: "aaaaaaaa-1111", tokB: "bbbbbbbb-2222" });
    await expect(handle(db, "", { action: "me" }, T0)).rejects.toThrow("logge inn");
    expect(await handle(db, "tokA", { action: "me" }, T0)).toEqual({ needsClub: true });

    const a: Any = await handle(db, "tokA", { action: "create", name: "Fjellstad IL", short: "FIL", color: "#3366aa", mode: "test" }, T0);
    const b: Any = await handle(db, "tokB", { action: "create", name: "Havbukta BK", short: "HBK", color: "#aa3366", mode: "test" }, T0 + 1000);
    expect(a.league.id).toBe(b.league.id); // both join the same open league
    expect(a.world.myId).toBe("c-aaaaaaaa");
    expect(b.world.clubs.filter((c: Any) => !c.ai)).toHaveLength(2);
    expect(JSON.stringify(b.world)).not.toContain("owner");
    await expect(handle(db, "tokA", { action: "create", name: "X", short: "X", color: "#000000" }, T0)).rejects.toThrow("allerede");

    // Saving tactics goes through the server.
    const me = a.world.clubs.find((c: Any) => c.id === a.world.myId);
    const saved: Any = await handle(db, "tokA", { action: "act", payload: { type: "saveTactics", tactics: { ...me.tactics, press: "high" }, rules: [], captain: me.players[1].id } }, T0 + 2000);
    expect(saved.ok).toBe(true);
    expect(saved.world.clubs.find((c: Any) => c.id === a.world.myId).tactics.press).toBe("high");

    const kick = a.league.kickoffs[0];
    const before: Any = await handle(db, "tokA", { action: "live" }, kick - 5000);
    expect(before.status).toBe("waiting");

    // Kickoff: the round is frozen and the match is live.
    const live: Any = await handle(db, "tokA", { action: "live" }, kick + 20_000);
    expect(live.status).toBe("live");
    expect(live.match.events.every((e: Any) => e.t <= 20_000)).toBe(true);
    expect(live.others).toHaveLength(4);
    expect(db.tables.matches).toHaveLength(5);
    expect(live.world.seed).toBe("");
    expect(JSON.stringify(live)).not.toMatch(/"seed":"[^"]/);

    // An order lands in the next chunk.
    const ordered: Any = await handle(db, "tokA", { action: "order", command: { type: "tactics", tactics: { tempo: "fast" } } }, kick + 21_000);
    expect(ordered.match.mine.pending).toEqual([{ chunk: 2, command: { type: "tactics", tactics: { tempo: "fast" } } }]);
    await expect(handle(db, "tokA", { action: "order", command: { type: "hack" } }, kick + 22_000)).rejects.toThrow("Ugyldig");

    // Full time: everyone sees the same result, and the round moves on.
    const end = kick + ROUND_MS + 1000;
    await handle(db, "", { action: "tick" }, end);
    expect(db.tables.matches.every((m: Any) => m.done)).toBe(true);
    const after: Any = await handle(db, "tokB", { action: "me" }, end + 10);
    expect(after.world.round).toBe(1);
    expect(after.world.results).toHaveLength(5);
    const rec = after.world.results.find((r: Any) => r.home === a.world.myId || r.away === a.world.myId);
    expect(rec.stored).toBe(true);

    const replay: Any = await handle(db, "tokB", { action: "replay", matchId: rec.id }, end + 20);
    expect(replay.result.events.at(-1).type).toBe("fulltime");
    expect(replay.result.events.at(-1).t).toBe(MATCH_LENGTH_MS);
    const goals = replay.result.events.filter((e: Any) => e.type === "goal");
    expect(`${goals.filter((g: Any) => g.side === "home").length}-${goals.filter((g: Any) => g.side === "away").length}`).toBe(`${rec.score[0]}-${rec.score[1]}`);

    // Ticking again changes nothing.
    const v = db.tables.leagues[0]!.version;
    await handle(db, "", { action: "tick" }, end + 30);
    expect(db.tables.leagues[0]!.version).toBe(v);
  });

  it("plays a whole test season and moves the humans to a new league", async () => {
    const db = fakeDb({ tokA: "aaaaaaaa-1111" });
    const a: Any = await handle(db, "tokA", { action: "create", name: "Fjellstad IL", short: "FIL", color: "#3366aa", mode: "test" }, T0);
    const last = a.league.kickoffs.at(-1);
    await handle(db, "", { action: "tick" }, last + ROUND_MS + 1000);
    expect(db.tables.matches).toHaveLength(90);
    const me: Any = await handle(db, "tokA", { action: "me" }, last + ROUND_MS + 2000);
    expect(me.league.id).not.toBe(a.league.id);
    expect(me.world.season).toBe(2);
    expect(me.world.round).toBe(0);
    expect(me.world.clubs.find((c: Any) => c.id === "c-aaaaaaaa")).toBeTruthy();
  });
});
