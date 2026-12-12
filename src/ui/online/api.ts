"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Action } from "@/game/actions";
import type { World } from "@/game/types";
import type { MatchEvent, MatchResult, Player, Side, Tactics } from "@/engine/types";

/**
 * Talks to the online league. Everything that decides something runs in the
 * "game" edge function; this file only sends requests and returns answers.
 */
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY;

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!URL || !KEY) return null;
  if (typeof window === "undefined") return null;
  client ??= createClient(URL, KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: "implicit" } });
  return client;
}

export const onlineAvailable = () => !!URL && !!KEY;

export interface LeagueMeta {
  id: string;
  mode: "normal" | "test";
  kickoffs: number[];
  /** Server time when the answer was made. */
  now: number;
}

export interface WorldAnswer {
  world: World;
  league: LeagueMeta;
}

export interface LiveMine {
  side: Side;
  tactics: Tactics;
  onPitch: string[];
  bench: string[];
  energy: Record<string, number>;
  pending: { chunk: number; command: { type: "tactics"; tactics: Partial<Tactics> } | { type: "sub"; off: string; on: string } }[];
  appliesFrom: number;
}

export interface LiveMatch {
  id: string;
  round: number;
  home: string;
  away: string;
  kickoffAt: number;
  now: number;
  elapsed: number;
  started: boolean;
  finished: boolean;
  lineups: Record<Side, string[]>;
  events: MatchEvent[];
  stats: Record<Side, { shots: number; onTarget: number; xg: number; possessionMs: number; turnoversWonHigh: number; counters: number; longBallsWon: number; longBallsLost: number }> | null;
  energy: Record<string, number> | null;
  mine: LiveMine | null;
}

export type LiveAnswer =
  | { status: "waiting"; kickoffAt: number | null; now: number; round: number; cup?: boolean; match?: LiveMatch; others?: OtherScore[]; world?: World; league?: LeagueMeta }
  | { status: "live" | "finished"; match: LiveMatch; others: OtherScore[]; world: World; league: LeagueMeta };

export interface OtherScore {
  home: string;
  away: string;
  score: { home: number; away: number };
}

export class ApiError extends Error {
  constructor(
    msg: string,
    readonly status: number,
  ) {
    super(msg);
  }
}

export async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const sb = supabase();
  if (!sb) throw new ApiError("Online-spill er ikke satt opp.", 0);
  const { data: s } = await sb.auth.getSession();
  const res = await fetch(`${URL}/functions/v1/game`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: KEY!, Authorization: `Bearer ${s.session?.access_token ?? KEY}` },
    body: JSON.stringify({ action, ...body }),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(json.error ?? "Noe gikk galt.", res.status);
  return json as T;
}

export interface PausedInfo {
  name: string;
  short: string;
  color: string;
  division: number;
  wasDivision: number;
  reason: "pause" | "inactive";
  since: number;
  owner: boolean;
  mode: "normal" | "test";
}

export const api = {
  me: () => call<WorldAnswer | { needsClub: true } | { paused: PausedInfo }>("me"),
  pause: (on: boolean) => call<WorldAnswer & { ok: boolean; message: string }>("pause", { on }),
  resume: () => call<WorldAnswer>("resume"),
  create: (c: { name: string; short: string; color: string; mode: "normal" | "test"; managerName: string }) => call<WorldAnswer>("create", c),
  join: (code: string, managerName: string) => call<WorldAnswer>("join", { code, managerName }),
  invite: (role: "coach" | "director") => call<WorldAnswer & { ok: boolean; message: string }>("invite", { role }),
  member: (op: "role" | "remove", target: string, role?: string) => call<(WorldAnswer & { ok: boolean; message: string }) | { left: true }>("member", { op, target, role }),
  act: (payload: Action) => call<WorldAnswer & { ok: boolean; message: string }>("act", { payload }),
  live: () => call<LiveAnswer>("live"),
  order: (command: LiveMine["pending"][number]["command"]) => call<LiveAnswer>("order", { command }),
  replay: (matchId: string) =>
    call<{ id: string; home: string; away: string; lineups: Record<Side, string[]>; bench: Record<Side, string[]>; players: Record<Side, Player[]>; result: MatchResult; people: Record<string, { name: string; shirt: number; position: string }> }>("replay", { matchId }),
};
