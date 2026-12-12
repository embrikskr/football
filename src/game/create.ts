import { newCup } from "./cupDraw";
import { createRng, type Rng } from "@/engine/rng";
import { generateSquad } from "@/engine/squad";
import { FORMATIONS, PRESSES, STYLES, type Tactics } from "@/engine/types";
import { CLUBS, FIRST, HAIR_STYLES, HAIRS, LAST, SKINS, START_SQUAD } from "./data";
import { valueFor, MIN_PRICE_SHARE } from "./economy";
import { ENGINE_TO_POS, skillOf } from "./players";
import { roundRobin } from "./schedule";
import type { Auction, Club, Pos, SquadPlayer, SquadRole, World } from "./types";

export const MY_ID = "brakvik";

/** Average squad level of the AI clubs, by division. */
export const DIVISION_LEVEL: Record<number, number> = { 5: 60, 4: 66, 3: 71, 2: 76, 1: 81 };

const pick = <T,>(rng: Rng, list: readonly T[]): T => list[rng.int(0, list.length - 1)]!;

export function randomName(rng: Rng): string {
  return `${pick(rng, FIRST)} ${pick(rng, LAST)}`;
}

/** A made-up player of about `level`, for AI squads, free agents and the academy. */
export function makePlayers(idPrefix: string, level: number, seed: string, spread = 5): SquadPlayer[] {
  const rng = createRng(`${seed}/${idPrefix}/looks`);
  const roles: SquadRole[] = ["start", "start", "start", "start", "start", "bench", "bench", "bench", "reserve", "reserve"];
  const shirts = [1, 2, 4, 8, 9, 5, 6, 10, 12, 14];
  return generateSquad(idPrefix, level, seed, spread).map((p, i) => {
    const ratings = {
      skudd: p.ratings.shooting,
      pasning: p.ratings.passing,
      forsvar: p.ratings.defending,
      fart: p.ratings.pace,
      utholdenhet: p.ratings.stamina,
      keeper: p.ratings.goalkeeping,
    };
    const pos: Pos = ENGINE_TO_POS[p.position];
    return {
      id: p.id,
      name: randomName(rng),
      shirt: shirts[i] ?? i + 1,
      pos,
      age: p.age,
      skill: skillOf(pos, ratings),
      form: 100,
      role: roles[i] ?? "reserve",
      skin: pick(rng, SKINS),
      hair: pick(rng, HAIRS),
      hairStyle: pick(rng, HAIR_STYLES),
      pose: "relaxed",
      ratings,
      contract: rng.int(1, 3),
      grades: [],
      goals: 0,
      assists: 0,
      games: 0,
    };
  });
}

export function randomTactics(rng: Rng): Tactics {
  return {
    formation: pick(rng, FORMATIONS),
    press: pick(rng, PRESSES),
    style: pick(rng, STYLES),
    tempo: "normal",
    subAtEnergy: 50,
  };
}

/** Nine AI clubs for a division. Every one is marked as KI. */
export function makeAiClubs(seed: string, division: number, season: number, keep: Club[] = [], count = 9): Club[] {
  const rng = createRng(`${seed}/s${season}/clubs`);
  const level = DIVISION_LEVEL[division] ?? 60;
  const used = new Set(keep.map((c) => c.name));
  const pool = CLUBS.filter((c) => !used.has(c.name));
  const out: Club[] = [...keep];
  let i = 0;
  while (out.length < count) {
    const meta = pool[i++ % pool.length]!;
    const id = `${meta.short.toLowerCase()}${season > 1 ? `-s${season}` : ""}`;
    const clubLevel = level - 5 + (out.length * 10) / Math.max(1, count - 1) + (rng.next() * 2 - 1);
    out.push({
      id,
      name: meta.name,
      short: meta.short,
      color: meta.color,
      ai: true,
      manager: out.length % 2 === 0 ? "smart" : "habit",
      players: makePlayers(id, Math.round(clubLevel), `${seed}/s${season}`),
      tactics: randomTactics(rng),
      rules: [],
    });
  }
  return out;
}

export function makeFreeAgents(seed: string, round: number, season: number, level: number, count = 5): Auction[] {
  const rng = createRng(`${seed}/s${season}/r${round}/market`);
  const out: Auction[] = [];
  for (let i = 0; i < count; i++) {
    const squad = makePlayers(`fa-s${season}-r${round}-${i}`, level + rng.int(-6, 6), seed);
    const p = { ...squad[rng.int(1, 7)]!, role: "reserve" as const, shirt: rng.int(13, 30) };
    if (i === 0) Object.assign(p, squad[0]!, { role: "reserve", shirt: 13 }); // one keeper each time
    const minPrice = Math.round((valueFor(p.skill, p.age) * MIN_PRICE_SHARE) / 500) * 500;
    out.push({
      id: `a-${p.id}`,
      player: p,
      seller: "Fritt marked",
      sellerId: "free",
      minPrice,
      bid: minPrice,
      bids: 0,
      endsAfterRound: round + rng.int(0, 1),
    });
  }
  return out;
}

export function newWorld(seed: string, seasonStart: string): World {
  const me: Club = {
    id: MY_ID,
    name: "Brakvik FK",
    short: "BFK",
    color: "#5b7bb3",
    ai: false,
    manager: "me",
    players: START_SQUAD.map((p) => ({ ...p, skill: skillOf(p.pos, p.ratings), grades: [], goals: 0, assists: 0, games: 0 })),
    tactics: { formation: "2-1-1", press: "mid", style: "mixed", tempo: "normal", subAtEnergy: 50, shooter: "p5" },
    rules: [
      { id: "r1", when: "lead2", then: "pressLow", on: true },
      { id: "r2", when: "behindAfterHalf", then: "f1-1-2", on: true },
    ],
  };
  const clubs = [me, ...makeAiClubs(seed, 5, 1)];
  const w: World = {
    version: 1,
    seed,
    season: 1,
    division: 5,
    seasonStart,
    round: 0,
    myId: MY_ID,
    clubs,
    schedule: roundRobin(clubs.map((c) => c.id), `${seed}/s1`),
    results: [],
    cash: 60_000,
    trainingPlayed: 0,
    auctions: makeFreeAgents(seed, 0, 1, 60, 6),
    news: [
      { id: "n0", kind: "klubb", title: "Velkommen til Brakvik FK", detail: "Sesong 1 starter nå. Sett taktikken og spill første runde." },
    ],
    history: [],
  };
  w.cup = newCup(w);
  return w;
}
