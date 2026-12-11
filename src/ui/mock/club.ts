/**
 * Mock data for the hub screen. Display only: nothing here decides anything.
 * Will be replaced by data from Supabase once the league exists.
 */

export type SquadRole = "start" | "bench" | "reserve";
export type Pos = "K" | "FO" | "MB" | "SP";

export interface MockPlayer {
  id: string;
  name: string;
  shirt: number;
  pos: Pos;
  age: number;
  skill: number;
  /** 0-100, current freshness. */
  form: number;
  role: SquadRole;
  skin: string;
  hair: string;
}

export const club = {
  name: "Brakvik FK",
  short: "BFK",
  kitId: "brakvik-home",
  stadiumId: "fjordarena",
  division: 5,
  formation: "2-1-1",
  cash: 142_300,
  members: 3,
};

export const players: MockPlayer[] = [
  { id: "p1", name: "Tormod Lie", shirt: 1, pos: "K", age: 27, skill: 64, form: 92, role: "start", skin: "#e8b896", hair: "#3b2a1e" },
  { id: "p2", name: "Sander Øyen", shirt: 4, pos: "FO", age: 24, skill: 61, form: 81, role: "start", skin: "#c98e66", hair: "#121212" },
  { id: "p3", name: "Kasper Brun", shirt: 5, pos: "FO", age: 30, skill: 63, form: 58, role: "start", skin: "#f1c9a8", hair: "#d9b26a" },
  { id: "p4", name: "Amir Haugli", shirt: 8, pos: "MB", age: 22, skill: 66, form: 88, role: "start", skin: "#8d5a3b", hair: "#121212" },
  { id: "p5", name: "Jonas Fjell", shirt: 9, pos: "SP", age: 26, skill: 68, form: 74, role: "start", skin: "#eec3a0", hair: "#7a4a24" },
  { id: "p6", name: "Ola Strand", shirt: 7, pos: "MB", age: 19, skill: 57, form: 95, role: "bench", skin: "#f3cdb0", hair: "#b98a4c" },
  { id: "p7", name: "Eirik Vang", shirt: 11, pos: "SP", age: 31, skill: 62, form: 66, role: "bench", skin: "#e2ad85", hair: "#5a5a5a" },
  { id: "p8", name: "Mats Dahle", shirt: 3, pos: "FO", age: 23, skill: 55, form: 90, role: "bench", skin: "#b67a52", hair: "#221510" },
  { id: "p9", name: "Henrik Sund", shirt: 12, pos: "K", age: 33, skill: 52, form: 100, role: "reserve", skin: "#efc6a3", hair: "#8c8c8c" },
  { id: "p10", name: "Leo Moen", shirt: 16, pos: "MB", age: 17, skill: 48, form: 100, role: "reserve", skin: "#f5d3b8", hair: "#e0c080" },
];

export const seasonPass = { tier: 7, maxTier: 50, xp: 380, xpForNext: 500, name: "Sesong 1: Mørketid" };

export const lastMatch = { home: "Solstad IL", away: "Brakvik FK", homeGoals: 4, awayGoals: 6, outcome: "Seier" as const };

export const table = { position: 3, played: 9, points: 19, teams: 10 };

/** Hour and minute of the division's fixed kickoff, local time. */
export const nextLeague = {
  kickoff: { hour: 19, minute: 0 },
  opponent: "Nordvika IL",
  opponentPosition: 5,
  home: true,
  round: 10,
  tacticSaved: true,
  tacticSummary: "2-1-1 · høyt press · kort spill",
};

export const cup = {
  name: "Fjordcupen",
  kind: "Lørdagscup",
  weekday: 6,
  kickoff: { hour: 13, minute: 0 },
  teams: 32,
  signedUp: 21,
  prize: "Eksklusiv keeperdrakt",
};

export const liveNow = { matches: 48, watching: 1_312 };
