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
    expect(JSON.stringify(b.world.clubs)).not.toContain("owner");
    expect(JSON.stringify(b.world)).not.toContain("bbbbbbbb-2222");
    expect(b.world.me.role).toBe("owner");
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
    // First cup round: live for the clubs that play it, waiting for the rest.
    const cup0 = a.world.cup.rounds[0].kickoff;
    expect(cup0).toBe(a.league.kickoffs[4] + 10 * 60_000);
    expect(a.league.kickoffs[5]).toBe(cup0 + 10 * 60_000);
    const inRound1 = a.world.cup.rounds[0].ties.some((t: Any) => t.home === "c-aaaaaaaa" || t.away === "c-aaaaaaaa");
    const live: Any = await handle(db, "tokA", { action: "live" }, cup0 + 20_000);
    if (inRound1) {
      expect(live.status).toBe("live");
      expect(live.match.round).toBe(100);
      expect(live.others).toHaveLength(1);
    } else expect(live.status).toBe("waiting");
    const leagueEnd = a.league.kickoffs.at(-1);
    // The league is over, but the cup final on "Saturday" is still to come.
    await handle(db, "", { action: "tick" }, leagueEnd + ROUND_MS + 1000);
    expect(db.tables.matches).toHaveLength(98);
    const before: Any = await handle(db, "tokA", { action: "me" }, leagueEnd + ROUND_MS + 1500);
    expect(before.league.id).toBe(a.league.id);
    const final = a.world.cup.rounds[3].kickoff;
    expect(final).toBeGreaterThan(leagueEnd);
    const last = final;
    await handle(db, "", { action: "tick" }, last + ROUND_MS + 1000);
    expect(db.tables.matches).toHaveLength(99);
    expect(db.tables.matches.filter((m: Any) => m.round >= 100)).toHaveLength(9);
    const me: Any = await handle(db, "tokA", { action: "me" }, last + ROUND_MS + 2000);
    expect(me.league.id).not.toBe(a.league.id);
    expect(me.world.season).toBe(2);
    expect(me.world.round).toBe(0);
    expect(me.world.clubs.find((c: Any) => c.id === "c-aaaaaaaa")).toBeTruthy();
  });

  it("lets the owner invite members with roles, and checks the role on every action", async () => {
    const db = fakeDb({ tokA: "aaaaaaaa-1111", tokC: "cccccccc-3333", tokD: "dddddddd-4444" });
    const a: Any = await handle(db, "tokA", { action: "create", name: "Fjellstad IL", short: "FIL", color: "#3366aa", mode: "test", managerName: "Embrik" }, T0);
    expect(a.world.me.members).toHaveLength(1);
    expect(a.world.me.members[0].name).toBe("Embrik");

    const inv: Any = await handle(db, "tokA", { action: "invite", role: "director" }, T0 + 100);
    const code = inv.world.me.invite.code;
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    await expect(handle(db, "tokC", { action: "join", code: "WRONGCOD" }, T0 + 200)).rejects.toThrow("Fant ingen");

    const c: Any = await handle(db, "tokC", { action: "join", code, managerName: "Siri" }, T0 + 300);
    expect(c.world.myId).toBe(a.world.myId);
    expect(c.world.me.role).toBe("director");
    expect(c.world.me.invite).toBeUndefined();
    // The code is used up.
    await expect(handle(db, "tokD", { action: "join", code }, T0 + 400)).rejects.toThrow();

    // A director may bid but not change tactics.
    const me = c.world.clubs.find((x: Any) => x.id === c.world.myId);
    await expect(handle(db, "tokC", { action: "act", payload: { type: "saveTactics", tactics: me.tactics, rules: [], captain: "" } }, T0 + 500)).rejects.toThrow("Rollen");
    const seller = me.players.find((p: Any) => p.pos === "SP");
    const listed: Any = await handle(db, "tokC", { action: "act", payload: { type: "listPlayer", playerId: seller.id } }, T0 + 600);
    expect(listed.ok, listed.message).toBe(true);
    // ... and cannot invite.
    await expect(handle(db, "tokC", { action: "invite", role: "coach" }, T0 + 700)).rejects.toThrow("eieren");

    // The owner makes Siri coach; then she may save tactics.
    const siri = a.world.me.members.length === 1 ? (await handle(db, "tokA", { action: "me" }, T0 + 800) as Any).world.me.members.find((m: Any) => m.name === "Siri") : null;
    await handle(db, "tokA", { action: "member", op: "role", target: siri.id, role: "coach" }, T0 + 900);
    const saved: Any = await handle(db, "tokC", { action: "act", payload: { type: "saveTactics", tactics: { ...me.tactics, press: "high" }, rules: [], captain: "" } }, T0 + 1000);
    expect(saved.ok).toBe(true);

    // The owner cannot leave; Siri can.
    const owner = saved.world.me.members.find((m: Any) => m.role === "owner");
    await expect(handle(db, "tokA", { action: "member", op: "remove", target: owner.id }, T0 + 1100)).rejects.toThrow("Eieren");
    const left: Any = await handle(db, "tokC", { action: "member", op: "remove", target: siri.id }, T0 + 1200);
    expect(left.left).toBe(true);
    expect(await handle(db, "tokC", { action: "me" }, T0 + 1300)).toEqual({ needsClub: true });
  });

  it("parks a paused club for a season and brings it back on request", async () => {
    const db = fakeDb({ tokA: "aaaaaaaa-1111" });
    const a: Any = await handle(db, "tokA", { action: "create", name: "Fjellstad IL", short: "FIL", color: "#3366aa", mode: "test" }, T0);
    const p: Any = await handle(db, "tokA", { action: "pause", on: true }, T0 + 1000);
    expect(p.world.clubs.find((c: Any) => c.id === "c-aaaaaaaa").pause).toEqual({ season: 2 });
    const final = a.world.cup.rounds[3].kickoff;
    await handle(db, "", { action: "tick" }, final + ROUND_MS + 1000);
    const me: Any = await handle(db, "tokA", { action: "me" }, final + ROUND_MS + 2000);
    expect(me.paused.name).toBe("Fjellstad IL");
    expect(me.paused.owner).toBe(true);
    await expect(handle(db, "tokA", { action: "act", payload: { type: "setTraining", intensity: "hard" } }, final + ROUND_MS + 3000)).rejects.toThrow("pause");
    expect(db.tables.parked).toHaveLength(1);

    // Back within the month: same division.
    const back: Any = await handle(db, "tokA", { action: "resume" }, final + 5 * 86_400_000);
    expect(back.world.clubs.find((c: Any) => c.id === "c-aaaaaaaa").name).toBe("Fjellstad IL");
    expect(back.world.clubs.find((c: Any) => c.id === "c-aaaaaaaa").pause).toBeUndefined();
    expect(db.tables.parked).toHaveLength(0);
    expect(back.world.cup.seeded).toContain("c-aaaaaaaa");
  });
});
