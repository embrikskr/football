import { FORMATIONS, PRESSES, STYLES, TEMPOS, BENCH_SIZE, ON_PITCH, SKILL_MAX, SKILL_MIN, type TeamInput } from "./types";

export function validateTeam(team: TeamInput): void {
  const fail = (msg: string): never => {
    throw new Error(`Invalid team ${team.id}: ${msg}`);
  };
  const ids = new Set(team.players.map((p) => p.id));
  if (ids.size !== team.players.length) fail("duplicate player ids");
  if (team.lineup.length !== ON_PITCH) fail(`lineup must have exactly ${ON_PITCH} players`);
  if (team.bench.length > BENCH_SIZE) fail(`bench can have at most ${BENCH_SIZE} players`);
  const used = [...team.lineup, ...team.bench];
  if (new Set(used).size !== used.length) fail("a player is listed twice in lineup/bench");
  for (const id of used) if (!ids.has(id)) fail(`unknown player ${id}`);
  for (const p of team.players) {
    for (const [key, value] of Object.entries(p.ratings)) {
      if (!Number.isFinite(value) || value < SKILL_MIN || value > SKILL_MAX) {
        fail(`${p.id}.${key} must be between ${SKILL_MIN} and ${SKILL_MAX}`);
      }
    }
    if (p.condition !== undefined && !(p.condition >= 0 && p.condition <= 100)) {
      fail(`${p.id}.condition must be between 0 and 100`);
    }
  }
  const t = team.tactics;
  if (!FORMATIONS.includes(t.formation)) fail(`unknown formation ${t.formation}`);
  if (!PRESSES.includes(t.press)) fail(`unknown press ${t.press}`);
  if (!STYLES.includes(t.style)) fail(`unknown style ${t.style}`);
  if (!TEMPOS.includes(t.tempo)) fail(`unknown tempo ${t.tempo}`);
  if (!(t.subAtEnergy >= 0 && t.subAtEnergy <= 100)) fail("tactics.subAtEnergy must be between 0 and 100");
  if (t.shooter !== undefined && !ids.has(t.shooter)) fail(`unknown shooter ${t.shooter}`);
}
