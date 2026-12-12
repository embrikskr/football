/**
 * Clubs run by more than one person. Every member has one role, and the role
 * decides which actions they may take. The server checks this; the browser
 * only hides buttons.
 */
import type { Action } from "./actions";
import type { Club, ClubRole, Member } from "./types";

export const ROLES: readonly ClubRole[] = ["owner", "coach", "director"];

export const ROLE_LABEL: Record<ClubRole, string> = { owner: "Eier", coach: "Trener", director: "Sportssjef" };

export const ROLE_INFO: Record<ClubRole, string> = {
  owner: "Alt, også medlemmer, invitasjoner og pause",
  coach: "Taktikk, laguttak, trening og bytter under kamp",
  director: "Overgangsmarked og anlegg",
};

/** Most members a club can have. */
export const MEMBER_MAX = 5;

const COACH: ReadonlySet<Action["type"]> = new Set(["saveTactics", "setRole", "setTraining", "setFocus"]);
const DIRECTOR: ReadonlySet<Action["type"]> = new Set(["listPlayer", "bid", "build"]);
/** Allowed for every member. */
const ANYONE: ReadonlySet<string> = new Set(["equip"]);

/** May a member with this role take this action? */
export function canDo(role: ClubRole, action: Action["type"] | "order"): boolean {
  if (role === "owner") return true;
  if (action === "order") return role === "coach";
  if (ANYONE.has(action)) return true;
  if (role === "coach") return COACH.has(action);
  return DIRECTOR.has(action);
}

export function roleOf(c: Club, user: string): ClubRole | null {
  if (c.members?.length) return c.members.find((m) => m.user === user)?.role ?? null;
  return c.owner === user ? "owner" : null;
}

/** Members of a club. Older clubs only know their owner. */
export function membersOf(c: Club): Member[] {
  if (c.members?.length) return c.members;
  return c.owner ? [{ user: c.owner, name: "Manager", role: "owner", since: 1 }] : [];
}

export function cleanName(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[^\p{L}\p{N} .'-]/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 20);
}

/** Adds a member. Mutates the club. Returns an error message, or null. */
export function addMember(c: Club, m: Member): string | null {
  const list = membersOf(c);
  if (list.some((x) => x.user === m.user)) return "Du er allerede med i klubben.";
  if (list.length >= MEMBER_MAX) return `Klubben har allerede ${MEMBER_MAX} medlemmer.`;
  c.members = [...list, m];
  return null;
}

/** Changes a member's role. The club always keeps exactly one owner. */
export function changeRole(c: Club, by: string, target: string, role: ClubRole): string | null {
  if (roleOf(c, by) !== "owner") return "Bare eieren kan endre roller.";
  if (!ROLES.includes(role)) return "Ukjent rolle.";
  const list = membersOf(c);
  const t = list.find((x) => memberKey(x) === target);
  if (!t) return "Fant ikke medlemmet.";
  if (role === "owner") {
    // Handing over the club: the old owner becomes coach.
    c.members = list.map((x) => (x === t ? { ...x, role: "owner" as const } : x.role === "owner" ? { ...x, role: "coach" as const } : x));
    c.owner = t.user;
    return null;
  }
  if (t.role === "owner") return "Gi eierskapet til en annen først.";
  c.members = list.map((x) => (x === t ? { ...x, role } : x));
  return null;
}

/** Removes a member, or lets a member leave. The owner cannot leave without handing over first. */
export function removeMember(c: Club, by: string, target: string): string | null {
  const list = membersOf(c);
  const t = list.find((x) => memberKey(x) === target);
  if (!t) return "Fant ikke medlemmet.";
  const self = t.user === by;
  if (!self && roleOf(c, by) !== "owner") return "Bare eieren kan fjerne medlemmer.";
  if (t.role === "owner") return "Eieren kan ikke forlate klubben. Gi eierskapet til en annen først.";
  c.members = list.filter((x) => x !== t);
  return null;
}

/** A short public id for a member, so user ids never leave the server. */
export function memberKey(m: Member): string {
  let h = 2166136261;
  for (const ch of m.user) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `m${(h >>> 0).toString(36)}`;
}

/** Members as the browser may see them. */
export function publicMembers(c: Club, viewer?: string) {
  return membersOf(c).map((m) => ({ id: memberKey(m), name: m.name, role: m.role, since: m.since, me: m.user === viewer, ...(m.seen ? { seen: m.seen } : {}) }));
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** An invite code from random bytes: eight letters, no look-alikes. */
export function inviteCode(bytes: Uint8Array): string {
  return Array.from(bytes.slice(0, 8), (b) => ALPHABET[b % ALPHABET.length]).join("");
}
