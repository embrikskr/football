import type { MatchEvent, Side } from "@/engine/types";

/**
 * Match grade (1..10) for every player who played, read from the events.
 * A simple, explainable formula: goals, assists, chances, tackles and saves
 * count up; goals conceded and a loss count down.
 */
export function matchGrades(
  events: MatchEvent[],
  lineups: Record<Side, string[]>,
): Record<string, number> {
  const side = new Map<string, Side>();
  const raw = new Map<string, number>();
  const keeper: Record<Side, string> = { home: lineups.home[0]!, away: lineups.away[0]! };
  const appear = (id: string, s: Side) => {
    if (!raw.has(id)) raw.set(id, 6);
    side.set(id, s);
  };
  for (const s of ["home", "away"] as const) for (const id of lineups[s]) appear(id, s);
  const add = (id: string | undefined, x: number) => {
    if (id && raw.has(id)) raw.set(id, raw.get(id)! + x);
  };
  const onPitch: Record<Side, Set<string>> = { home: new Set(lineups.home), away: new Set(lineups.away) };
  let score = { home: 0, away: 0 };

  for (const e of events) {
    switch (e.type) {
      case "substitution":
        appear(e.on, e.side);
        onPitch[e.side].delete(e.off);
        onPitch[e.side].add(e.on);
        break;
      case "goal": {
        add(e.by, 1.2);
        add(e.assist, 0.7);
        const against = e.side === "home" ? "away" : "home";
        add(keeper[against], -0.4);
        for (const id of onPitch[e.side]) add(id, 0.1);
        for (const id of onPitch[against]) if (id !== keeper[against]) add(id, -0.12);
        break;
      }
      case "shot":
        add(e.by, e.onTarget ? 0.15 : -0.05);
        break;
      case "save":
        add(e.by, 0.35);
        break;
      case "tackle":
        add(e.by, 0.18);
        add(e.on, -0.08);
        break;
      case "counter":
        add(e.by, 0.1);
        break;
      case "longball":
        add(e.from, e.success ? 0.08 : -0.05);
        break;
      case "fulltime":
        score = e.score;
        break;
    }
  }
  const out: Record<string, number> = {};
  for (const [id, v] of raw) {
    const s = side.get(id)!;
    const diff = s === "home" ? score.home - score.away : score.away - score.home;
    const g = v + (diff > 0 ? 0.4 : diff < 0 ? -0.4 : 0);
    out[id] = Math.round(Math.min(10, Math.max(3, g)) * 2) / 2;
  }
  return out;
}

/** The player with the best grade; ties go to whoever scored more. */
export function manOfTheMatch(grades: Record<string, number>, events: MatchEvent[]): string | undefined {
  const goals = new Map<string, number>();
  for (const e of events) if (e.type === "goal") goals.set(e.by, (goals.get(e.by) ?? 0) + 1);
  let best: string | undefined;
  for (const id of Object.keys(grades)) {
    if (!best) best = id;
    const a = grades[id]! * 10 + (goals.get(id) ?? 0);
    const b = grades[best]! * 10 + (goals.get(best) ?? 0);
    if (a > b) best = id;
  }
  return best;
}
