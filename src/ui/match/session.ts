/**
 * A match being watched live in this browser. Kept outside React so it keeps
 * running when the manager opens another tab and comes back.
 *
 * The engine plays one 15-second chunk at a time, just before the clock
 * reaches it. Orders given while a chunk is showing are applied from the
 * start of the next one, exactly as on the server later.
 */
import { createMatch, giveOrder, matchResult, playChunk, viewMatch, type MatchState, type MatchView } from "@/engine/match";
import type { Controller } from "@/engine/simulate";
import { CHUNK_MS, HALF_LENGTH_MS, MATCH_LENGTH_MS, type Command, type MatchInput, type MatchResult, type Side } from "@/engine/types";
import { Timeline, type PersonInfo } from "./replay";

export type MatchKind = "liga" | "trening" | "cup";

export interface OtherMatch {
  input: MatchInput;
  result: MatchResult;
}

export interface LiveSession {
  key: string;
  kind: MatchKind;
  round: number;
  input: MatchInput;
  mySide: Side;
  controllers: Partial<Record<Side, Controller>>;
  /** The rest of the round, played at kickoff with saved tactics; revealed as the clock runs. */
  others: OtherMatch[];
  state: MatchState;
  timeline: Timeline;
  people: Record<string, PersonInfo>;
  /** Clock: display time = offset + (now - wallStart) * speed. */
  clock: { offset: number; wallStart: number; speed: number; paused: boolean; halfHeld: boolean };
  /** Orders given by the manager that wait for the next chunk. */
  queued: { at: number; label: string }[];
  applied: boolean;
  colors: Record<Side, string>;
  names: Record<Side, string>;
  shorts: Record<Side, string>;
}

let active: LiveSession | null = null;
const listeners = new Set<() => void>();

export const getSession = () => active;
export function onSessionChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const emit = () => listeners.forEach((f) => f());

export function startSession(args: Omit<LiveSession, "state" | "timeline" | "clock" | "queued" | "applied"> & { speed: number }): LiveSession {
  const state = createMatch(args.input);
  const s: LiveSession = {
    ...args,
    state,
    timeline: new Timeline(state.events, { home: args.input.home.lineup, away: args.input.away.lineup }, args.people),
    clock: { offset: 0, wallStart: performance.now(), speed: args.speed, paused: false, halfHeld: false },
    queued: [],
    applied: false,
  };
  active = s;
  emit();
  return s;
}

export function endSession() {
  active = null;
  emit();
}

export function displayTime(s: LiveSession, now = performance.now()): number {
  const c = s.clock;
  if (c.paused) return c.offset;
  return Math.min(MATCH_LENGTH_MS, c.offset + Math.max(0, now - c.wallStart) * c.speed);
}

export function setSpeed(s: LiveSession, speed: number) {
  const t = displayTime(s);
  s.clock = { ...s.clock, offset: t, wallStart: performance.now(), speed };
  emit();
}

export function setPaused(s: LiveSession, paused: boolean) {
  const t = displayTime(s);
  s.clock = { ...s.clock, offset: t, wallStart: performance.now(), paused };
  emit();
}

/** Plays chunks until the engine is ahead of the clock. Returns the display time. */
export function sync(s: LiveSession, now = performance.now()): number {
  let t = displayTime(s, now);
  // A short break at half time: the clock waits three seconds.
  if (!s.clock.halfHeld && t >= HALF_LENGTH_MS) {
    s.clock = { ...s.clock, halfHeld: true, offset: HALF_LENGTH_MS, wallStart: now + 3_000 };
    t = HALF_LENGTH_MS;
  }
  let played = false;
  while (!s.state.finished && t >= s.state.t) {
    for (const side of ["home", "away"] as const) {
      const c = s.controllers[side];
      if (c) for (const cmd of c(viewMatch(s.state), side)) giveOrder(s.state, side, cmd);
    }
    playChunk(s.state);
    s.queued = s.queued.filter((q) => q.at > s.state.t - CHUNK_MS);
    played = true;
  }
  if (played) {
    // No emit here: sync runs during render and animation frames; views poll.
    s.timeline = new Timeline(s.state.events, { home: s.input.home.lineup, away: s.input.away.lineup }, s.people);
  }
  return t;
}

/** Plays out the rest of the match at once, with the saved tactics. */
export function finishNow(s: LiveSession) {
  s.clock = { ...s.clock, offset: MATCH_LENGTH_MS, paused: true, halfHeld: true };
  sync(s);
}

/** The time from which an order given now takes effect. */
export function nextChunkStart(s: LiveSession): number {
  return s.state.t;
}

export function order(s: LiveSession, cmd: Command, label: string) {
  giveOrder(s.state, s.mySide, cmd);
  s.queued.push({ at: s.state.t, label });
  emit();
}

export function view(s: LiveSession): MatchView {
  return viewMatch(s.state);
}

export function isOver(s: LiveSession, t = displayTime(s)): boolean {
  return s.state.finished && t >= MATCH_LENGTH_MS;
}

export function result(s: LiveSession): MatchResult {
  return matchResult(s.state);
}
