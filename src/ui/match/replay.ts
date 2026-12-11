/**
 * Turns the engine's event list into positions on a top-down pitch, for
 * display only. Nothing here decides anything: the result comes from the
 * engine; this module only invents plausible movement between the events.
 *
 * Pitch coordinates: x 0..1 from the home goal (left) to the away goal
 * (right), y 0..1 from top to bottom. Home always attacks to the right.
 */
import { formationRoles } from "@/engine/strength";
import type { Formation, MatchEvent, Position, Side } from "@/engine/types";

export interface PersonInfo {
  name: string;
  shirt: number;
  /** Engine position of the player, used to give roles in the formation. */
  position: Position;
}

export interface FramePlayer {
  id: string;
  side: Side;
  x: number;
  y: number;
  holder: boolean;
  keeper: boolean;
}

export interface Frame {
  t: number;
  ball: { x: number; y: number; air: number };
  players: FramePlayer[];
  /** Ball is in the net: show a goal flash. */
  goal: Side | null;
}

interface Key {
  t: number;
  x: number;
  y: number;
  holder: string | null;
  side: Side | null;
  /** Appear at once instead of travelling (restart after a goal or half). */
  jump?: boolean;
  shot?: boolean;
  goal?: Side;
}

interface Shape {
  t: number;
  onPitch: Record<Side, string[]>;
  formation: Record<Side, Formation>;
}

const other = (s: Side): Side => (s === "home" ? "away" : "home");
/** x on the pitch for a team's progress `a` (0 own goal, 1 opponent goal). */
const xOf = (side: Side, a: number) => (side === "home" ? a : 1 - a);
const aOf = (side: Side, x: number) => (side === "home" ? x : 1 - x);

/** Stable pseudo-random number in [0, 1) from a number, for display jitter only. */
function jitter(n: number, salt = 0): number {
  let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const ZONE_A = [0.2, 0.47, 0.74];

export class Timeline {
  readonly keys: Key[] = [];
  readonly shapes: Shape[] = [];
  readonly end: number;

  constructor(
    readonly events: readonly MatchEvent[],
    lineups: Record<Side, readonly string[]>,
    readonly people: Record<string, PersonInfo>,
  ) {
    const onPitch = { home: [...lineups.home], away: [...lineups.away] };
    const formation: Record<Side, Formation> = { home: "2-1-1", away: "2-1-1" };
    for (const e of events) if (e.t === 0 && e.type === "tactics") formation[e.side] = e.tactics.formation;
    this.shapes.push({ t: 0, onPitch: { home: [...onPitch.home], away: [...onPitch.away] }, formation: { ...formation } });

    let last: Key = { t: 0, x: 0.5, y: 0.5, holder: null, side: "home" };
    this.keys.push(last);
    const push = (k: Key) => {
      // Keys must move forward in time.
      if (k.t < last.t) k.t = last.t;
      this.keys.push(k);
      last = k;
    };
    const keeperOf = (side: Side) => this.shapeAt(Number.MAX_SAFE_INTEGER).onPitch[side][0] ?? null;

    for (let i = 0; i < events.length; i++) {
      const e = events[i]!;
      switch (e.type) {
        case "kickoff": {
          const prev = events[i - 1];
          const delay = prev && (prev.type === "goal" || prev.type === "halftime") ? 1_400 : 0;
          push({ t: e.t + delay, x: 0.5, y: 0.5, holder: null, side: e.side, jump: delay > 0 || e.t === 0 });
          break;
        }
        case "pass": {
          const a = ZONE_A[e.zone]! + (jitter(e.t, 1) - 0.5) * 0.14;
          push({ t: e.t, x: xOf(e.side, a), y: 0.14 + jitter(e.t, 2) * 0.72, holder: e.to, side: e.side });
          break;
        }
        case "longball": {
          const a = 0.8 + jitter(e.t, 3) * 0.08;
          push({ t: e.t, x: xOf(e.side, a), y: 0.2 + jitter(e.t, 4) * 0.6, holder: e.success ? e.to : null, side: e.success ? e.side : null });
          break;
        }
        case "tackle":
          push({ ...last, t: e.t, holder: e.by, side: e.side, jump: false, shot: false, goal: undefined });
          break;
        case "counter": {
          const a = 0.72 + jitter(e.t, 5) * 0.08;
          push({ t: e.t + 900, x: xOf(e.side, a), y: 0.25 + jitter(e.t, 6) * 0.5, holder: e.by, side: e.side });
          break;
        }
        case "shot": {
          const spread = e.onTarget ? 0.07 : 0.16 + jitter(e.t, 7) * 0.08;
          const y = 0.5 + (jitter(e.t, 8) < 0.5 ? -1 : 1) * spread * (0.4 + jitter(e.t, 9) * 0.6);
          push({ t: e.t, x: xOf(e.side, e.onTarget ? 0.985 : 1.01), y, holder: null, side: null, shot: true });
          const next = events[i + 1];
          if (!(next && next.t === e.t && (next.type === "goal" || next.type === "save"))) {
            // Missed: the defending keeper restarts.
            const def = other(e.side);
            push({ t: e.t + 1_100, x: xOf(def, 0.05), y: 0.5, holder: keeperOf(def), side: def, jump: true });
          }
          break;
        }
        case "save":
          push({ t: e.t + 250, x: xOf(e.side, 0.04), y: last.y * 0.6 + 0.2, holder: e.by, side: e.side });
          break;
        case "goal":
          push({ t: e.t + 200, x: xOf(e.side, 1.03), y: last.y, holder: null, side: null, goal: e.side });
          break;
        case "halftime":
          push({ t: e.t, x: 0.5, y: 0.5, holder: null, side: null, jump: true });
          break;
        case "substitution": {
          const list = onPitch[e.side];
          const i2 = list.indexOf(e.off);
          if (i2 >= 0) list[i2] = e.on;
          this.shapes.push({ t: e.t, onPitch: { home: [...onPitch.home], away: [...onPitch.away] }, formation: { ...formation } });
          break;
        }
        case "tactics":
          formation[e.side] = e.tactics.formation;
          this.shapes.push({ t: e.t, onPitch: { home: [...onPitch.home], away: [...onPitch.away] }, formation: { ...formation } });
          break;
      }
    }
    this.end = events.length ? events[events.length - 1]!.t : 0;
  }

  shapeAt(t: number): Shape {
    let s = this.shapes[0]!;
    for (const x of this.shapes) {
      if (x.t <= t) s = x;
      else break;
    }
    return s;
  }

  /** Index of the last key at or before t. */
  private keyIndex(t: number): number {
    let lo = 0;
    let hi = this.keys.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.keys[mid]!.t <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Ball position, and who has it (null while it travels). */
  ballAt(t: number): { x: number; y: number; air: number; holder: string | null; side: Side | null; next: Key | null; goal: Side | null } {
    const i = this.keyIndex(t);
    const cur = this.keys[i]!;
    const next = this.keys[i + 1] ?? null;
    if (!next || next.jump) return { x: cur.x, y: cur.y, air: 0, holder: cur.holder, side: cur.side, next, goal: cur.goal ?? null };
    const dist = Math.hypot(next.x - cur.x, (next.y - cur.y) * 0.5);
    const travel = Math.min(next.t - cur.t, (next.shot ? 250 : 380) + dist * (next.shot ? 700 : 1_500));
    const start = next.t - travel;
    if (t < start) {
      // Holder carries the ball a little toward where it goes next.
      const k = (t - cur.t) / Math.max(1, start - cur.t);
      const carry = cur.holder ? 0.25 * k : 0;
      return { x: cur.x + (next.x - cur.x) * carry * 0.3, y: cur.y + (next.y - cur.y) * carry * 0.3, air: 0, holder: cur.holder, side: cur.side, next, goal: cur.goal ?? null };
    }
    const k = (t - start) / Math.max(1, travel);
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    const fromX = cur.x + (next.x - cur.x) * 0.075;
    const fromY = cur.y + (next.y - cur.y) * 0.075;
    return {
      x: fromX + (next.x - fromX) * e,
      y: fromY + (next.y - fromY) * e,
      air: Math.sin(Math.PI * k) * Math.min(1, dist * 2.2),
      holder: null,
      side: next.side,
      next,
      goal: null,
    };
  }

  /** Where everybody is at time t. */
  frame(t: number): Frame {
    const ball = this.ballAt(t);
    const shape = this.shapeAt(t);
    const players: FramePlayer[] = [];
    const possession = ball.holder ? ball.side : ball.next?.side ?? null;
    for (const side of ["home", "away"] as const) {
      const ids = shape.onPitch[side];
      const roles = this.roles(ids, shape.formation[side]);
      const has = possession === side;
      const ballA = aOf(side, ball.x);
      const push = (has ? 0.1 : -0.04) + (ballA - 0.5) * 0.38;
      const lines: Record<string, string[]> = { DEF: [], MID: [], FWD: [] };
      ids.slice(1).forEach((id) => lines[roles.get(id) ?? "MID"]!.push(id));
      const baseA: Record<string, number> = { DEF: 0.22, MID: 0.42, FWD: 0.6 };
      // Keeper
      const gk = ids[0];
      if (gk) {
        const ka = Math.min(0.1, 0.035 + (ballA > 0.6 ? 0.04 : 0));
        players.push({ id: gk, side, x: xOf(side, ka), y: 0.5 + (ball.y - 0.5) * 0.35, holder: false, keeper: true });
      }
      for (const role of ["DEF", "MID", "FWD"] as const) {
        const line = lines[role]!;
        line.forEach((id, j) => {
          const n = line.length;
          const spread = n === 1 ? [0.5] : n === 2 ? [0.3, 0.7] : n === 3 ? [0.18, 0.5, 0.82] : [0.12, 0.38, 0.62, 0.88];
          const wob = Math.sin(t / 900 + jitter(j + role.length * 7, 11) * 6) * 0.012;
          const a = Math.min(0.9, Math.max(0.08, baseA[role]! + push + wob));
          const y = spread[j]! + (ball.y - 0.5) * 0.3 + Math.cos(t / 1100 + j) * 0.01;
          players.push({ id, side, x: xOf(side, a), y, holder: false, keeper: false });
        });
      }
    }
    // The ball holder is on the ball; the next receiver runs to meet it.
    const place = (id: string | null, x: number, y: number, holder: boolean) => {
      const p = id ? players.find((q) => q.id === id) : undefined;
      if (!p) return;
      const back = p.side === "home" ? -0.012 : 0.012;
      p.x = x + back;
      p.y = y;
      p.holder = holder;
    };
    if (ball.holder) place(ball.holder, ball.x, ball.y, true);
    else if (ball.next?.holder && !ball.next.jump) place(ball.next.holder, ball.next.x, ball.next.y, false);
    // One defender closes down the ball.
    if (possession) {
      const def = other(possession);
      const target = ball.holder ? { x: ball.x, y: ball.y } : ball.next ? { x: ball.next.x, y: ball.next.y } : { x: ball.x, y: ball.y };
      let best: FramePlayer | null = null;
      let bestD = Infinity;
      for (const p of players) {
        if (p.side !== def || p.keeper) continue;
        const d = Math.hypot(p.x - target.x, p.y - target.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        const toOwnGoal = def === "home" ? -0.05 : 0.05;
        best.x = target.x + toOwnGoal;
        best.y = target.y + (best.y > target.y ? 0.04 : -0.04);
      }
    }
    for (const p of players) {
      p.x = Math.min(1.0, Math.max(0.0, p.x));
      p.y = Math.min(0.97, Math.max(0.03, p.y));
    }
    return { t, ball: { x: ball.x, y: ball.y, air: ball.air }, players, goal: ball.goal };
  }

  private roleCache = new Map<string, Map<string, string>>();

  /** Same rule as the engine: natural positions first, then in lineup order. */
  private roles(ids: string[], f: Formation): Map<string, string> {
    const key = `${f}:${ids.join(",")}`;
    const hit = this.roleCache.get(key);
    if (hit) return hit;
    const slots = formationRoles(f);
    const out = new Map<string, string>();
    const open: string[] = [];
    const outfield = ids.slice(1);
    for (const role of slots) {
      const id = outfield.find((x) => !out.has(x) && this.people[x]?.position === role);
      if (id) out.set(id, role);
      else open.push(role);
    }
    for (const id of outfield) if (!out.has(id)) out.set(id, open.shift() ?? "MID");
    this.roleCache.set(key, out);
    return out;
  }
}

/** Score after all goals up to t. */
export function scoreAt(events: readonly MatchEvent[], t: number): { home: number; away: number } {
  const s = { home: 0, away: 0 };
  for (const e of events) {
    if (e.t > t) break;
    if (e.type === "goal") s[e.side]++;
  }
  return s;
}

export function clock(t: number): string {
  const s = Math.max(0, Math.floor(t / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
