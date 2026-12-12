import { ALL_KITS, type Kit } from "@/content/kits";
import fjordarena from "@/content/stadiums/fjordarena.json";

/** Kits and stadiums are data (JSON). New content needs no new code. */
export type { Kit };
export type Stadium = typeof fjordarena;

export const kits: Record<string, Kit> = Object.fromEntries(ALL_KITS.map((k) => [k.id, k]));
export const stadiums: Record<string, Stadium> = { [fjordarena.id]: fjordarena };
