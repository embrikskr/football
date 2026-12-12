import { equippedKit } from "@/game/pass";
import type { Club } from "@/game/types";
import { kits } from "@/ui/mock/content";

/** The shirt colour a club plays in: its season pass kit when it wears one, else its own colour. */
export function teamColor(c: Club): string {
  const id = equippedKit(c);
  return (id && kits[id]?.outfield.shirt) || c.color;
}

/** The kit a club wears in the 3D scenes and portraits: its season pass kit, else the standard home kit. */
export function kitOf(c: Club) {
  const id = equippedKit(c);
  return (id && kits[id]) || kits["brakvik-home"]!;
}
