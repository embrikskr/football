import type { Player, Position, Tactics, TeamInput } from "./types";

export const DEFAULT_TACTICS: Tactics = {
  formation: "2-1-1",
  press: "mid",
  style: "mixed",
  tempo: "normal",
  subAtEnergy: 50,
};

/**
 * Test helper: builds a full 10-player team where every rating is `skill`.
 * Lineup is GK, DEF, DEF, MID, FWD (fits 2-1-1); bench is DEF, MID, FWD.
 */
export function makeTeam(id: string, skill: number, tactics: Partial<Tactics> = {}): TeamInput {
  const positions: Position[] = ["GK", "DEF", "DEF", "MID", "FWD", "DEF", "MID", "FWD", "GK", "MID"];
  const players: Player[] = positions.map((position, i) => ({
    id: `${id}-p${i + 1}`,
    name: `${id} spiller ${i + 1}`,
    age: 24,
    position,
    ratings: {
      shooting: skill,
      passing: skill,
      defending: skill,
      pace: skill,
      stamina: skill,
      goalkeeping: position === "GK" ? skill : 40,
    },
  }));
  return {
    id,
    name: id,
    lineup: players.slice(0, 5).map((p) => p.id),
    bench: players.slice(5, 8).map((p) => p.id),
    players,
    tactics: { ...DEFAULT_TACTICS, ...tactics },
  };
}
