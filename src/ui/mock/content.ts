import brakvikHome from "@/content/kits/brakvik-home.json";
import morketidAway from "@/content/kits/morketid-away.json";
import retroRed from "@/content/kits/retro-red.json";
import polarnatt from "@/content/kits/polarnatt.json";
import midnattsol from "@/content/kits/midnattsol.json";
import fjordarena from "@/content/stadiums/fjordarena.json";

/** Kits and stadiums are data (JSON). New content needs no new code. */
export type Kit = typeof brakvikHome;
export type Stadium = typeof fjordarena;

export const kits: Record<string, Kit> = Object.fromEntries(
  [brakvikHome, morketidAway, retroRed, polarnatt, midnattsol].map((k) => [k.id, k]),
);
export const stadiums: Record<string, Stadium> = { [fjordarena.id]: fjordarena };
