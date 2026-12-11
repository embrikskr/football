import { createMatch, giveOrder, matchResult, playChunk, viewMatch, type MatchView } from "./match";
import type { Command, MatchInput, MatchResult, Side } from "./types";

/**
 * A manager that can react during the match. Called before every 15-second
 * chunk with what a spectator can see; returns orders for its own side.
 * Must be deterministic for the match to be reproducible.
 */
export type Controller = (view: MatchView, side: Side) => Command[];

/**
 * Simulates a full match. Pure and deterministic: the same input (and the same
 * controllers) always returns the same events. Never mutates the input.
 * Without controllers, teams play their saved tactics and instructions.
 */
export function simulateMatch(
  input: MatchInput,
  controllers: Partial<Record<Side, Controller>> = {},
): MatchResult {
  const state = createMatch(input);
  while (!state.finished) {
    for (const side of ["home", "away"] as const) {
      const c = controllers[side];
      if (!c) continue;
      for (const cmd of c(viewMatch(state), side)) giveOrder(state, side, cmd);
    }
    playChunk(state);
  }
  return matchResult(state);
}
