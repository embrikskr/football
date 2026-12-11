import brakvikHome from "@/content/kits/brakvik-home.json";
import fjordarena from "@/content/stadiums/fjordarena.json";

/** Kits and stadiums are data (JSON). New content needs no new code. */
export type Kit = typeof brakvikHome;
export type Stadium = typeof fjordarena;

export const kits: Record<string, Kit> = { [brakvikHome.id]: brakvikHome };
export const stadiums: Record<string, Stadium> = { [fjordarena.id]: fjordarena };
