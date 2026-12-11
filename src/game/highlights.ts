import type { MatchEvent } from "@/engine/types";

export interface Clip {
  from: number;
  to: number;
  /** The moment the clip is about. */
  at: number;
  kind: "goal" | "save" | "chance";
  side: "home" | "away";
  by: string;
}

/**
 * Picks the moments for a 30 to 45 second summary: every goal first, then the
 * biggest saves and chances, until the time budget is used. Clips are returned
 * in match order and never overlap.
 */
export function pickHighlights(events: MatchEvent[], budgetMs = 42_000): Clip[] {
  const goals = events.filter((e) => e.type === "goal") as Extract<MatchEvent, { type: "goal" }>[];
  const shots = events.filter((e) => e.type === "shot") as Extract<MatchEvent, { type: "shot" }>[];
  const goalLen = Math.max(4_000, Math.min(9_000, goals.length ? budgetMs / goals.length : 9_000));
  const clips: Clip[] = goals.map((g) => ({ from: g.t - goalLen + 2_000, to: g.t + 2_000, at: g.t, kind: "goal", side: g.side, by: g.by }));
  let used = clips.reduce((s, c) => s + (c.to - c.from), 0);

  const saved = new Set(events.filter((e) => e.type === "save").map((e) => e.t));
  const misses = shots
    .filter((s) => !goals.some((g) => g.t === s.t))
    .map((s) => ({ s, weight: s.xg + (saved.has(s.t) ? 0.15 : 0) }))
    .sort((a, b) => b.weight - a.weight);
  for (const { s } of misses) {
    if (used + 6_000 > budgetMs) break;
    if (s.xg < 0.18 && used > 30_000) break;
    const c: Clip = { from: s.t - 4_500, to: s.t + 1_500, at: s.t, kind: saved.has(s.t) ? "save" : "chance", side: s.side, by: s.by };
    if (clips.some((x) => c.from < x.to && x.from < c.to)) continue;
    clips.push(c);
    used += c.to - c.from;
  }
  clips.sort((a, b) => a.from - b.from);
  // Trim overlaps between neighbouring goal clips.
  for (let i = 1; i < clips.length; i++) {
    const prev = clips[i - 1]!;
    const cur = clips[i]!;
    if (cur.from < prev.to) cur.from = prev.to;
  }
  return clips.filter((c) => c.to - c.from >= 1_500).map((c) => ({ ...c, from: Math.max(0, c.from), to: Math.min(300_000, c.to) }));
}

export function clipsLength(clips: Clip[]): number {
  return clips.reduce((s, c) => s + (c.to - c.from), 0);
}
