import { createRng } from "./rng";
import { SKILL_MAX, SKILL_MIN, type Player, type Position } from "./types";

const POSITIONS: Position[] = ["GK", "DEF", "DEF", "MID", "FWD", "DEF", "MID", "FWD", "GK", "MID"];

/** What each position is good at, added to the squad's level. */
const PROFILE: Record<Position, Record<keyof Player["ratings"], number>> = {
  GK: { shooting: -20, passing: -5, defending: 0, pace: -10, stamina: 0, goalkeeping: 4 },
  DEF: { shooting: -6, passing: 0, defending: 5, pace: 0, stamina: 1, goalkeeping: -40 },
  MID: { shooting: 0, passing: 5, defending: 0, pace: 0, stamina: 2, goalkeeping: -40 },
  FWD: { shooting: 6, passing: -2, defending: -6, pace: 3, stamina: 0, goalkeeping: -40 },
};

/**
 * Generates a made-up squad of 10 whose players average about `level`
 * (each player within +-`spread`). Deterministic for a seed.
 */
export function generateSquad(id: string, level: number, seed: string, spread = 4): Player[] {
  const rng = createRng(`${seed}/${id}/squad`);
  const clampRating = (x: number) => Math.round(Math.min(SKILL_MAX, Math.max(SKILL_MIN, x)));
  return POSITIONS.map((position, i) => {
    const own = level + (rng.next() * 2 - 1) * spread;
    const ratings = {} as Player["ratings"];
    for (const [key, offset] of Object.entries(PROFILE[position]) as [keyof Player["ratings"], number][]) {
      ratings[key] = clampRating(own + offset + (rng.next() * 2 - 1) * 3);
    }
    return { id: `${id}-p${i + 1}`, name: `${id} spiller ${i + 1}`, age: 18 + rng.int(0, 14), position, ratings };
  });
}
