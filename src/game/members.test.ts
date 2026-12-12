import { describe, expect, it } from "vitest";
import { addMember, canDo, changeRole, inviteCode, memberKey, removeMember, roleOf } from "./members";
import type { Club } from "./types";

const club = (): Club => ({ id: "c1", name: "Test IL", short: "TIL", color: "#123456", ai: false, manager: "me", players: [], tactics: { formation: "2-2", press: "mid", style: "mixed", tempo: "normal", subAtEnergy: 50 }, rules: [], owner: "u1", members: [{ user: "u1", name: "Eier", role: "owner", since: 1 }] });

describe("club members", () => {
  it("gives each role its own actions", () => {
    expect(canDo("owner", "build")).toBe(true);
    expect(canDo("coach", "saveTactics")).toBe(true);
    expect(canDo("coach", "order")).toBe(true);
    expect(canDo("coach", "bid")).toBe(false);
    expect(canDo("director", "bid")).toBe(true);
    expect(canDo("director", "build")).toBe(true);
    expect(canDo("director", "setRole")).toBe(false);
    expect(canDo("director", "order")).toBe(false);
  });

  it("adds, promotes and removes members, and always keeps one owner", () => {
    const c = club();
    expect(addMember(c, { user: "u2", name: "Siri", role: "coach", since: 1 })).toBeNull();
    expect(addMember(c, { user: "u2", name: "Siri", role: "coach", since: 1 })).toMatch(/allerede/);
    const siri = memberKey(c.members![1]!);
    expect(changeRole(c, "u2", siri, "director")).toMatch(/eieren/);
    expect(changeRole(c, "u1", siri, "owner")).toBeNull();
    expect(roleOf(c, "u2")).toBe("owner");
    expect(roleOf(c, "u1")).toBe("coach");
    expect(c.owner).toBe("u2");
    expect(c.members!.filter((m) => m.role === "owner")).toHaveLength(1);
    expect(removeMember(c, "u1", siri)).toMatch(/Bare eieren/);
    expect(removeMember(c, "u2", siri)).toMatch(/Eieren kan ikke/);
    expect(removeMember(c, "u2", memberKey(c.members![0]!))).toBeNull();
    expect(c.members).toHaveLength(1);
  });

  it("caps a club at five members", () => {
    const c = club();
    for (let i = 2; i <= 5; i++) expect(addMember(c, { user: `u${i}`, name: `M${i}`, role: "coach", since: 1 })).toBeNull();
    expect(addMember(c, { user: "u6", name: "M6", role: "coach", since: 1 })).toMatch(/5/);
  });

  it("makes readable invite codes", () => {
    expect(inviteCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 255]))).toMatch(/^[A-Z2-9]{8}$/);
  });
});
