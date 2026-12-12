/**
 * Season passes. Each season uses the next pass in this list, starting over
 * when they run out. A pass is a JSON file: name, XP per tier and rewards.
 * Rewards only change how the club looks.
 */
import morketid from "./morketid.json";

export interface PassReward {
  id: string;
  tier: number;
  track: "free" | "premium";
  kind: "kit" | "badge";
  name: string;
  kitId?: string;
  color?: string;
}

export interface PassContent {
  id: string;
  name: string;
  xpPerTier: number;
  tiers: number;
  rewards: PassReward[];
}

export const PASSES: PassContent[] = [morketid as PassContent];
