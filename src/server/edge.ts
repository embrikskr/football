/**
 * Supabase edge function "game". Built into supabase/functions/game/index.ts
 * with `npm run build:edge`. Loads rows, runs the pure league functions in
 * ./online.ts and saves the result. Every result, bid and order is decided
 * here, never in the browser.
 */
// @ts-expect-error Deno resolves npm: specifiers at deploy time.
import { createClient } from "npm:@supabase/supabase-js@2";
import { MATCH_LENGTH_MS } from "@/engine/types";
import { applyAction, type Action } from "@/game/actions";
import { POS_TO_ENGINE } from "@/game/players";
import type { World } from "@/game/types";
import { addHuman, advance, asClub, canJoin, cleanClubInput, cleanCommand, endSeason, liveView, newLeague, orderChunk, viewFor, type LeagueMode, type LeagueRow, type MatchRow, type OrderRow } from "./online";

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

class Fail extends Error {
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
    const due = l.doc.round < l.kickoffs.length && now >= l.kickoffs[l.doc.round]!;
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

/** Season over: human clubs move to a new league for their next division. */
async function rollSeason(db: Db, l: LeagueRow & { version: number }, now: number) {
  const moves = endSeason(l);
  const byDivision = new Map<number, typeof moves>();
  for (const m of moves) byDivision.set(m.division, [...(byDivision.get(m.division) ?? []), m]);
  for (const [division, group] of byDivision) {
    const id = `${l.id.split("-s")[0]}-s${l.season + 1}-d${division}`;
    const next = newLeague({ id, mode: l.mode, division, season: l.season + 1, seed: `${l.doc.seed}/s${l.season + 1}/d${division}`, now, keep: group.map((g) => g.club) });
    next.doc.history = [...l.doc.history, { season: l.season, division: l.division, position: 0 }];
    await db.from("leagues").upsert({ id, mode: next.mode, division, season: next.season, doc: next.doc, kickoffs: next.kickoffs }, { onConflict: "id", ignoreDuplicates: true });
    for (const g of group) await db.from("memberships").update({ league_id: id }).eq("league_id", l.id).eq("club_id", g.club.id);
  }
  await db.from("leagues").update({ finished: true }).eq("id", l.id);
}

async function userOf(db: Db, req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Fail("Du må logge inn.", 401);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) throw new Fail("Du må logge inn.", 401);
  return data.user as { id: string; email?: string };
}

async function membershipOf(db: Db, userId: string) {
  const { data } = await db.from("memberships").select("*").eq("user_id", userId).maybeSingle();
  return data as { league_id: string; club_id: string } | null;
}

function meta(l: LeagueRow, now: number) {
  return { id: l.id, mode: l.mode, kickoffs: l.kickoffs, now };
}

// ---------------------------------------------------------------------------

async function handle(db: Db, req: Request, body: Record<string, unknown>): Promise<unknown> {
  const now = Date.now();
  const action = body.action as string;

  if (action === "tick") {
    const { data } = await db.from("leagues").select("id").eq("finished", false);
    for (const row of data ?? []) await tickLeague(db, row.id, now);
    return { ok: true, leagues: (data ?? []).length };
  }

  const user = await userOf(db, req);
  const m = await membershipOf(db, user.id);

  if (action === "me") {
    if (!m) return { needsClub: true };
    const l = await tickLeague(db, m.league_id, now);
    return { world: viewFor(l, m.club_id), league: meta(l, now) };
  }

  if (action === "create") {
    if (m) throw new Fail("Du har allerede en klubb.");
    const clean = cleanClubInput(String(body.name ?? ""), String(body.short ?? ""), String(body.color ?? ""));
    if (typeof clean === "string") throw new Fail(clean);
    const mode: LeagueMode = body.mode === "normal" ? "normal" : "test";
    const clubId = `c-${user.id.slice(0, 8)}`;
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: open } = await db.from("leagues").select("*").eq("mode", mode).eq("division", 5).eq("finished", false).order("created_at", { ascending: false }).limit(5);
      let l = (open ?? []).map(toRow).find((x: LeagueRow) => canJoin(x, now));
      let fresh = false;
      if (!l) {
        const id = `L${now.toString(36)}`;
        l = { ...newLeague({ id, mode, division: 5, season: 1, seed: `${id}-${crypto.randomUUID()}`, now }), version: 0, finished: false };
        fresh = true;
      }
      try {
        addHuman(l!.doc, { id: clubId, name: clean.name, short: clean.short, color: clean.color, owner: user.id });
      } catch (e) {
        throw new Fail((e as Error).message === "Name taken" ? "Navnet er tatt i denne ligaen." : "Ligaen er full.");
      }
      if (fresh) {
        const { error } = await db.from("leagues").insert({ id: l!.id, mode, division: 5, season: 1, doc: l!.doc, kickoffs: l!.kickoffs, version: 1 });
        if (error) continue;
      } else if (!(await saveLeague(db, l!))) continue;
      const { error } = await db.from("memberships").insert({ user_id: user.id, league_id: l!.id, club_id: clubId });
      if (error) throw new Fail("Kunne ikke lagre klubben.", 500);
      return { world: viewFor(l!, clubId), league: meta(l!, now) };
    }
    throw new Fail("Prøv igjen om et øyeblikk.", 409);
  }

  if (!m) throw new Fail("Du har ingen klubb ennå.", 404);

  if (action === "act") {
    for (let attempt = 0; attempt < 4; attempt++) {
      const l = await tickLeague(db, m.league_id, now);
      const r = asClub(l, m.club_id, (w) => applyAction(w, body.payload as Action));
      if (!r.ok) return { ok: false, message: r.message, world: viewFor(l, m.club_id), league: meta(l, now) };
      if (await saveLeague(db, l)) return { ok: true, message: r.message, world: viewFor(l, m.club_id), league: meta(l, now) };
    }
    throw new Fail("Prøv igjen om et øyeblikk.", 409);
  }

  if (action === "live" || action === "order") {
    const l = await tickLeague(db, m.league_id, now);
    const round = Math.min(l.doc.round, l.kickoffs.length - 1);
    const { data: rows } = await db.from("matches").select("*").eq("league_id", l.id).eq("season", l.season).eq("round", round);
    const matches: MatchRow[] = (rows ?? []).map(toMatch);
    const mine = matches.find((x) => x.home === m.club_id || x.away === m.club_id);
    if (!mine) {
      return { status: "waiting", kickoffAt: l.kickoffs[round] ?? null, now, round };
    }
    const ids = matches.map((x) => x.id);
    let orders: OrderRow[] = (await db.from("match_orders").select("match_id, club_id, chunk, command").in("match_id", ids)).data ?? [];
    if (action === "order") {
      const cmd = cleanCommand(body.command);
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
    return { status: view.finished ? "finished" : view.started ? "live" : "waiting", match: view, others, world: viewFor(l, m.club_id), league: meta(l, now) };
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return json(await handle(db, req, body));
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Noe gikk galt på serveren." }, 500);
  }
});
