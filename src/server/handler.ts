/**
 * Request handling for the "game" edge function. Loads rows, runs the pure
 * league functions in ./online.ts and saves the result. Every result, bid and
 * order is decided here, never in the browser. `db` is a supabase-js client
 * with the service role (or a fake in tests).
 */
import { MATCH_LENGTH_MS } from "@/engine/types";
import { applyAction, type Action } from "@/game/actions";
import { POS_TO_ENGINE } from "@/game/players";
import type { Club, World } from "@/game/types";
import { cupTieFor, nextCupRound } from "@/game/cupDraw";
import { addMember, canDo, changeRole, cleanName, inviteCode, memberKey, membersOf, removeMember, roleOf, ROLES } from "@/game/members";
import type { ClubRole } from "@/game/types";
import { addHuman, advance, nextEventAt, CUP_ROW, placeClub, divisionAfterPause, AUTO_PAUSE_DAYS, asClub, canJoin, cleanClubInput, cleanCommand, endSeason, liveView, newLeague, orderChunk, viewFor, type LeagueMode, type LeagueRow, type MatchRow, type OrderRow } from "./online";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = any;

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export class Fail extends Error {
  constructor(msg: string, readonly status = 400) {
    super(msg);
  }
}

interface LeagueDb {
  id: string;
  mode: LeagueMode;
  division: number;
  season: number;
  doc: World;
  kickoffs: (string | number)[];
  version: number;
  finished: boolean;
}

const toRow = (x: LeagueDb): LeagueRow & { version: number; finished: boolean } => ({ ...x, kickoffs: x.kickoffs.map(Number) });

const toMatch = (m: Record<string, unknown>): MatchRow => ({
  id: m.id as string,
  league_id: m.league_id as string,
  round: m.round as number,
  home: m.home as string,
  away: m.away as string,
  kickoff_at: Number(m.kickoff_at),
  input: m.input as MatchRow["input"],
  ai: (m.ai ?? {}) as MatchRow["ai"],
  done: !!m.done,
  ...(m.result ? { result: m.result as MatchRow["result"] } : {}),
});

async function loadLeague(db: Db, id: string) {
  const { data, error } = await db.from("leagues").select("*").eq("id", id).single();
  if (error || !data) throw new Fail("Fant ikke ligaen.", 404);
  return toRow(data as LeagueDb);
}

/** Saves the document if nobody else saved in between. Returns false on a conflict. */
async function saveLeague(db: Db, l: LeagueRow & { version: number }, finished = false): Promise<boolean> {
  const { data, error } = await db
    .from("leagues")
    .update({ doc: l.doc, version: l.version + 1, finished, season: l.season, updated_at: new Date().toISOString() })
    .eq("id", l.id)
    .eq("version", l.version)
    .select("id");
  if (error) throw new Fail(error.message, 500);
  if (data && data.length === 1) {
    l.version++;
    return true;
  }
  return false;
}

async function loadOpenMatches(db: Db, l: LeagueRow) {
  const { data: ms } = await db.from("matches").select("*").eq("league_id", l.id).eq("season", l.season).eq("done", false);
  const matches = (ms ?? []).map(toMatch);
  const ids = matches.map((m: MatchRow) => m.id);
  const orders: OrderRow[] = ids.length ? ((await db.from("match_orders").select("match_id, club_id, chunk, command").in("match_id", ids)).data ?? []) : [];
  return { matches, orders };
}

/** Brings one league up to now. Safe to call often and from many places. */
async function tickLeague(db: Db, id: string, now: number): Promise<LeagueRow & { version: number; finished: boolean }> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const l = await loadLeague(db, id);
    if (l.finished) return l;
    const due = now >= nextEventAt(l);
    if (!due) return l;
    const { matches, orders } = await loadOpenMatches(db, l);
    const res = advance(l, matches, orders, now);
    if (res.started.length === 0 && res.finished.length === 0) return l;
    if (!(await saveLeague(db, l, false))) continue; // someone else advanced it; try again
    if (res.started.length) {
      await db.from("matches").upsert(
        res.started.map((m) => ({ id: m.id, league_id: m.league_id, season: l.season, round: m.round, home: m.home, away: m.away, kickoff_at: m.kickoff_at, input: m.input, ai: m.ai })),
        { onConflict: "id", ignoreDuplicates: true },
      );
    }
    for (const f of res.finished) await db.from("matches").update({ done: true, result: f.result }).eq("id", f.id);
    if (res.seasonEnded) await rollSeason(db, l, now);
    return l;
  }
  return loadLeague(db, id);
}

/** Season over: human clubs move to a new league for their next division, or are parked if they pause. */
async function rollSeason(db: Db, l: LeagueRow & { version: number }, now: number) {
  const moves = endSeason(l);
  const { data: seenRows } = await db.from("memberships").select("club_id, last_seen").eq("league_id", l.id);
  const lastSeen = new Map<string, number>();
  for (const r of (seenRows ?? []) as { club_id: string; last_seen?: string | number | null }[]) {
    const t = r.last_seen ? (typeof r.last_seen === "number" ? r.last_seen : Date.parse(r.last_seen)) : 0;
    lastSeen.set(r.club_id, Math.max(lastSeen.get(r.club_id) ?? 0, t));
  }
  const away = (clubId: string) => {
    const t = lastSeen.get(clubId);
    return t !== undefined && t > 0 && now - t > AUTO_PAUSE_DAYS * 86_400_000;
  };
  const byDivision = new Map<number, typeof moves>();
  for (const m of moves) {
    const reason = m.club.pause?.season === l.season + 1 ? "pause" : away(m.club.id) ? "inactive" : null;
    if (reason) {
      await db.from("parked").upsert({ club_id: m.club.id, club: m.club, mode: l.mode, division: m.division, season: l.season + 1, reason, parked_at: new Date(now).toISOString() }, { onConflict: "club_id" });
      await db.from("memberships").update({ league_id: null }).eq("league_id", l.id).eq("club_id", m.club.id);
      continue;
    }
    byDivision.set(m.division, [...(byDivision.get(m.division) ?? []), m]);
  }
  for (const [division, group] of byDivision) {
    const id = `${l.id.split("-s")[0]}-s${l.season + 1}-d${division}`;
    const next = newLeague({ id, mode: l.mode, division, season: l.season + 1, seed: `${l.doc.seed}/s${l.season + 1}/d${division}`, now, keep: group.map((g) => g.club) });
    next.doc.history = [...l.doc.history, { season: l.season, division: l.division, position: 0 }];
    await db.from("leagues").upsert({ id, mode: next.mode, division, season: next.season, doc: next.doc, kickoffs: next.kickoffs }, { onConflict: "id", ignoreDuplicates: true });
    for (const g of group) await db.from("memberships").update({ league_id: id }).eq("league_id", l.id).eq("club_id", g.club.id);
  }
  await db.from("leagues").update({ finished: true }).eq("id", l.id);
}

/** Finds an open league for a club (or makes one) and puts the club in it. Returns the league. */
async function placeInLeague(db: Db, mode: LeagueMode, division: number, now: number, put: (doc: World) => void) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: open } = await db.from("leagues").select("*").eq("mode", mode).eq("division", division).eq("finished", false).order("created_at", { ascending: false }).limit(5);
    let l = (open ?? []).map(toRow).find((x: LeagueRow) => canJoin(x, now));
    let fresh = false;
    if (!l) {
      const id = `L${now.toString(36)}${division === 5 ? "" : `d${division}`}`;
      l = { ...newLeague({ id, mode, division, season: 1, seed: `${id}-${crypto.randomUUID()}`, now }), version: 0, finished: false };
      fresh = true;
    }
    try {
      put(l!.doc);
    } catch (e) {
      throw new Fail((e as Error).message === "Name taken" ? "Navnet er tatt i denne ligaen." : "Ligaen er full.");
    }
    if (fresh) {
      const { error } = await db.from("leagues").insert({ id: l!.id, mode, division, season: 1, doc: l!.doc, kickoffs: l!.kickoffs, version: 1 });
      if (error) continue;
    } else if (!(await saveLeague(db, l!))) continue;
    return l!;
  }
  throw new Fail("Prøv igjen om et øyeblikk.", 409);
}

async function userOf(db: Db, token: string) {
  if (!token) throw new Fail("Du må logge inn.", 401);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) throw new Fail("Du må logge inn.", 401);
  return data.user as { id: string; email?: string };
}

async function membershipOf(db: Db, userId: string) {
  const { data } = await db.from("memberships").select("*").eq("user_id", userId).maybeSingle();
  // league_id is null while the club is paused; handle() deals with that first.
  return data as { league_id: string; club_id: string; last_seen?: string | number | null } | null;
}

/** The manager's view, with when each member last opened the game. */
async function viewWithMembers(db: Db, l: LeagueRow, clubId: string, userId: string): Promise<World> {
  const w = viewFor(l, clubId, userId);
  if (w.me) {
    const { data } = await db.from("memberships").select("user_id, last_seen").eq("club_id", clubId);
    const c = l.doc.clubs.find((x) => x.id === clubId)!;
    const seen = new Map<string, number>();
    for (const r of (data ?? []) as { user_id: string; last_seen?: string | number | null }[]) {
      const m = membersOf(c).find((x) => x.user === r.user_id);
      if (m && r.last_seen) seen.set(memberKey(m), typeof r.last_seen === "number" ? r.last_seen : Date.parse(r.last_seen));
    }
    w.me.members = w.me.members.map((m) => (seen.has(m.id) ? { ...m, seen: seen.get(m.id)! } : m));
  }
  return w;
}

/** Runs a change to my club's document and saves it, retrying on conflicts. */
async function changeClub(db: Db, leagueId: string, clubId: string, now: number, fn: (c: Club, l: LeagueRow) => string | null) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const l = await tickLeague(db, leagueId, now);
    const c = l.doc.clubs.find((x) => x.id === clubId);
    if (!c) throw new Fail("Fant ikke klubben.", 404);
    const err = fn(c, l);
    if (err) throw new Fail(err);
    if (await saveLeague(db, l)) return l;
  }
  throw new Fail("Prøv igjen om et øyeblikk.", 409);
}

/** Of a manager's match rows, the one to show now: a live one, else the next to start, else the last played. */
export function pickCurrent(rows: MatchRow[], now: number): MatchRow | null {
  const live = rows.find((r) => now >= r.kickoff_at && now < r.kickoff_at + MATCH_LENGTH_MS + 5_000);
  if (live) return live;
  const upcoming = rows.filter((r) => r.kickoff_at > now).sort((a, b) => a.kickoff_at - b.kickoff_at)[0];
  const past = rows.filter((r) => r.kickoff_at <= now).sort((a, b) => b.kickoff_at - a.kickoff_at)[0];
  // Show a result for a while after full time before switching to the next match.
  if (past && now < past.kickoff_at + MATCH_LENGTH_MS + 60_000) return past;
  return upcoming ?? null;
}

function meta(l: LeagueRow, now: number) {
  return { id: l.id, mode: l.mode, kickoffs: l.kickoffs, now };
}

// ---------------------------------------------------------------------------

export async function handle(db: Db, token: string, body: Record<string, unknown>, now: number): Promise<unknown> {
  const action = body.action as string;

  if (action === "tick") {
    const { data } = await db.from("leagues").select("id").eq("finished", false);
    for (const row of data ?? []) await tickLeague(db, row.id, now);
    return { ok: true, leagues: (data ?? []).length };
  }

  const user = await userOf(db, token);
  const m = await membershipOf(db, user.id);

  if (m && !m.league_id) {
    const { data: parked } = await db.from("parked").select("*").eq("club_id", m.club_id).maybeSingle();
    if (!parked) throw new Fail("Fant ikke klubben.", 404);
    const club = parked.club as Club;
    const at = typeof parked.parked_at === "number" ? parked.parked_at : Date.parse(parked.parked_at);
    const division = divisionAfterPause(parked.division, at, now);
    const role = roleOf(club, user.id);
    if (action === "resume") {
      if (role !== "owner") throw new Fail("Bare eieren kan hente klubben tilbake.", 403);
      const l = await placeInLeague(db, parked.mode as LeagueMode, division, now, (doc) => placeClub(doc, club));
      await db.from("memberships").update({ league_id: l.id }).eq("club_id", m.club_id);
      await db.from("parked").delete().eq("club_id", m.club_id);
      return { world: viewFor(l, m.club_id, user.id), league: meta(l, now) };
    }
    if (action !== "me") throw new Fail("Klubben står på pause.", 409);
    await db.from("memberships").update({ last_seen: new Date(now).toISOString() }).eq("user_id", user.id);
    return { paused: { name: club.name, short: club.short, color: club.color, division, wasDivision: parked.division, reason: parked.reason, since: at, owner: role === "owner", mode: parked.mode } };
  }

  if (action === "me") {
    if (!m) return { needsClub: true };
    const l = await tickLeague(db, m.league_id, now);
    await db.from("memberships").update({ last_seen: new Date(now).toISOString() }).eq("user_id", user.id);
    return { world: await viewWithMembers(db, l, m.club_id, user.id), league: meta(l, now) };
  }

  if (action === "join") {
    if (m) throw new Fail("Du har allerede en klubb.");
    const code = String(body.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const name = cleanName(body.managerName) || (user.email ?? "").split("@")[0]!.slice(0, 20) || "Manager";
    const { data: inv } = await db.from("invites").select("*").eq("code", code).maybeSingle();
    if (!inv) throw new Fail("Fant ingen klubb med den koden.", 404);
    const { data: host } = await db.from("memberships").select("*").eq("club_id", inv.club_id).limit(1);
    const leagueId = (host ?? [])[0]?.league_id as string | undefined;
    if (!leagueId) throw new Fail("Klubben står på pause. Prøv igjen når den er tilbake.", 409);
    const l = await changeClub(db, leagueId, inv.club_id, now, (c, lg) => {
      if (c.invite?.code !== code) return "Koden er ikke gyldig lenger.";
      const err = addMember(c, { user: user.id, name, role: (ROLES.includes(inv.role) ? inv.role : "coach") as ClubRole, since: lg.season });
      if (err) return err;
      delete c.invite;
      return null;
    });
    await db.from("invites").update({ used_by: user.id }).eq("code", code);
    const { error } = await db.from("memberships").insert({ user_id: user.id, league_id: leagueId, club_id: inv.club_id });
    if (error) throw new Fail("Kunne ikke bli med i klubben.", 500);
    return { world: await viewWithMembers(db, l, inv.club_id, user.id), league: meta(l, now) };
  }

  if (action === "create") {
    if (m) throw new Fail("Du har allerede en klubb.");
    const clean = cleanClubInput(String(body.name ?? ""), String(body.short ?? ""), String(body.color ?? ""));
    if (typeof clean === "string") throw new Fail(clean);
    const mode: LeagueMode = body.mode === "normal" ? "normal" : "test";
    const clubId = `c-${user.id.slice(0, 8)}`;
    const managerName = cleanName(body.managerName) || (user.email ?? "").split("@")[0]!.slice(0, 20) || "Manager";
    const l = await placeInLeague(db, mode, 5, now, (doc) => {
      addHuman(doc, { id: clubId, name: clean.name, short: clean.short, color: clean.color, owner: user.id, managerName });
    });
    const { error } = await db.from("memberships").insert({ user_id: user.id, league_id: l.id, club_id: clubId });
    if (error) throw new Fail("Kunne ikke lagre klubben.", 500);
    return { world: viewFor(l, clubId, user.id), league: meta(l, now) };
  }

  if (action === "pause") {
    if (!m) throw new Fail("Du har ingen klubb ennå.", 404);
    const on = !!body.on;
    const l = await changeClub(db, m.league_id, m.club_id, now, (c, lg) => {
      if (roleOf(c, user.id) !== "owner") return "Bare eieren kan sette klubben på pause.";
      if (on) c.pause = { season: lg.season + 1 };
      else delete c.pause;
      return null;
    });
    return { ok: true, message: on ? `Klubben står over sesong ${l.season + 1}.` : "Pausen er tatt bort.", world: await viewWithMembers(db, l, m.club_id, user.id), league: meta(l, now) };
  }

  if (!m) throw new Fail("Du har ingen klubb ennå.", 404);

  if (action === "invite") {
    const role = (ROLES.includes(body.role as ClubRole) && body.role !== "owner" ? body.role : "coach") as ClubRole;
    const code = inviteCode(crypto.getRandomValues(new Uint8Array(8)));
    const l = await changeClub(db, m.league_id, m.club_id, now, (c) => {
      if (roleOf(c, user.id) !== "owner") return "Bare eieren kan invitere.";
      if (membersOf(c).length >= 5) return "Klubben er full.";
      c.invite = { code, role };
      return null;
    });
    await db.from("invites").delete().eq("club_id", m.club_id);
    await db.from("invites").insert({ code, club_id: m.club_id, role, created_by: user.id });
    return { ok: true, message: "Ny invitasjonskode er laget.", world: await viewWithMembers(db, l, m.club_id, user.id), league: meta(l, now) };
  }

  if (action === "member") {
    const target = String(body.target ?? "");
    const op = body.op === "remove" ? "remove" : "role";
    let removed: string | null = null;
    const l = await changeClub(db, m.league_id, m.club_id, now, (c) => {
      const t = membersOf(c).find((x) => memberKey(x) === target);
      if (op === "remove") {
        const err = removeMember(c, user.id, target);
        if (!err && t) removed = t.user;
        return err;
      }
      return changeRole(c, user.id, target, body.role as ClubRole);
    });
    if (removed) await db.from("memberships").delete().eq("user_id", removed);
    if (removed === user.id) return { left: true };
    return { ok: true, message: op === "remove" ? "Medlemmet er fjernet." : "Rollen er endret.", world: await viewWithMembers(db, l, m.club_id, user.id), league: meta(l, now) };
  }

  if (action === "act") {
    for (let attempt = 0; attempt < 4; attempt++) {
      const l = await tickLeague(db, m.league_id, now);
      const c = l.doc.clubs.find((x) => x.id === m.club_id);
      const role = c ? roleOf(c, user.id) : null;
      const type = (body.payload as Action | undefined)?.type;
      if (!role || !type || !canDo(role, type)) throw new Fail("Rollen din i klubben kan ikke gjøre dette.", 403);
      const r = asClub(l, m.club_id, (w) => applyAction(w, body.payload as Action));
      if (!r.ok) return { ok: false, message: r.message, world: viewFor(l, m.club_id, user.id), league: meta(l, now) };
      if (await saveLeague(db, l)) return { ok: true, message: r.message, world: viewFor(l, m.club_id, user.id), league: meta(l, now) };
    }
    throw new Fail("Prøv igjen om et øyeblikk.", 409);
  }

  if (action === "live" || action === "order") {
    const l = await tickLeague(db, m.league_id, now);
    const round = Math.min(l.doc.round, l.kickoffs.length - 1);
    const ci = nextCupRound(l.doc);
    // The cup round that is on now, or the one just played (so its result can be shown).
    const cupRows = [ci >= 0 ? CUP_ROW + ci : -1, ci > 0 ? CUP_ROW + ci - 1 : ci < 0 && l.doc.cup ? CUP_ROW + 3 : -1].filter((x) => x >= 0);
    const { data: rows } = await db.from("matches").select("*").eq("league_id", l.id).eq("season", l.season).in("round", [round, ...cupRows]);
    const all: MatchRow[] = (rows ?? []).map(toMatch);
    const mineAll = all.filter((x) => x.home === m.club_id || x.away === m.club_id);
    const mine = pickCurrent(mineAll, now);
    const matches = mine ? all.filter((x) => x.round === mine.round) : [];
    if (!mine) {
      const myCup = ci >= 0 && l.doc.cup!.rounds[ci]!.kickoff && cupTieFor(l.doc, ci, m.club_id) ? l.doc.cup!.rounds[ci]!.kickoff! : Infinity;
      const at = Math.min(l.kickoffs[round] ?? Infinity, myCup);
      return { status: "waiting", kickoffAt: Number.isFinite(at) ? at : null, now, round, cup: at === myCup };
    }
    const ids = matches.map((x) => x.id);
    let orders: OrderRow[] = (await db.from("match_orders").select("match_id, club_id, chunk, command").in("match_id", ids)).data ?? [];
    if (action === "order") {
      const c = l.doc.clubs.find((x) => x.id === m.club_id);
      const role = c ? roleOf(c, user.id) : null;
      if (!role || !canDo(role, "order")) throw new Fail("Bare trener og eier kan gi ordre under kampen.", 403);
      const side = mine.home === m.club_id ? "home" : "away";
      const cmd = cleanCommand(body.command, mine.input[side].players.map((p) => p.id));
      if (!cmd) throw new Fail("Ugyldig ordre.");
      if (now < mine.kickoff_at || now >= mine.kickoff_at + MATCH_LENGTH_MS - 15_000) throw new Fail("Kampen er ikke i gang.");
      const row = { match_id: mine.id, club_id: m.club_id, chunk: orderChunk(mine, now), command: cmd };
      const mineCount = orders.filter((o) => o.match_id === mine.id && o.club_id === m.club_id).length;
      if (mineCount > 200) throw new Fail("For mange ordre i denne kampen.");
      await db.from("match_orders").insert(row);
      orders = [...orders, row];
    }
    const view = liveView(mine, orders.filter((o) => o.match_id === mine.id), now, m.club_id);
    const others = matches
      .filter((x) => x.id !== mine.id)
      .map((x) => {
        const v = liveView(x, orders.filter((o) => o.match_id === x.id), now, null);
        const score = { home: 0, away: 0 };
        for (const e of v.events) if (e.type === "goal") score[e.side]++;
        return { home: x.home, away: x.away, score };
      });
    return { status: view.finished ? "finished" : view.started ? "live" : "waiting", match: view, others, world: viewFor(l, m.club_id, user.id), league: meta(l, now) };
  }

  if (action === "replay") {
    const id = String(body.matchId ?? "");
    const { data } = await db.from("matches").select("*").eq("id", id).eq("league_id", m.league_id).maybeSingle();
    if (!data || !data.done) throw new Fail("Kampen er ikke ferdig.", 404);
    const row = toMatch(data);
    const l = await loadLeague(db, m.league_id);
    const people: Record<string, { name: string; shirt: number; position: string }> = {};
    for (const c of l.doc.clubs) for (const p of c.players) people[p.id] = { name: p.name, shirt: p.shirt, position: POS_TO_ENGINE[p.pos] };
    for (const side of ["home", "away"] as const) for (const p of row.input[side].players) people[p.id] ??= { name: p.name, shirt: 0, position: p.position };
    return { id: row.id, home: row.home, away: row.away, lineups: { home: row.input.home.lineup, away: row.input.away.lineup }, bench: { home: row.input.home.bench, away: row.input.away.bench }, players: { home: row.input.home.players, away: row.input.away.players }, result: row.result, people };
  }

  throw new Fail("Ukjent handling.");
}

