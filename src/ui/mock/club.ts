/**
 * Mock data for the client screens. Display only: nothing here decides anything.
 * Replaced by server data (Supabase) once the league exists.
 */

export type SquadRole = "start" | "bench" | "reserve";
export type Pos = "K" | "FO" | "MB" | "SP";
export type HairStyle = "short" | "buzz" | "curly" | "long" | "bald" | "mohawk";
export type Pose = "relaxed" | "hips" | "ball" | "crossed" | "wave";

export interface Ratings {
  skudd: number;
  pasning: number;
  forsvar: number;
  fart: number;
  utholdenhet: number;
  keeper: number;
}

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
  hairStyle: HairStyle;
  pose: Pose;
  ratings: Ratings;
  /** Seasons left on contract. */
  contract: number;
  /** Last five match grades, 1-10. */
  grades: number[];
  goals: number;
  assists: number;
  captain?: boolean;
  trait?: string;
}

export const POS_LABEL: Record<Pos, string> = { K: "Keeper", FO: "Forsvar", MB: "Midtbane", SP: "Spiss" };

/** Wage per season from the design doc's table, interpolated. */
export function wageFor(skill: number): number {
  const pts: [number, number][] = [
    [40, 2_000], [50, 5_000], [60, 10_000], [70, 25_000], [80, 60_000], [85, 95_000], [90, 150_000], [95, 240_000], [99, 330_000],
  ];
  for (let i = 1; i < pts.length; i++) {
    const [s1, w1] = pts[i]!;
    const [s0, w0] = pts[i - 1]!;
    if (skill <= s1) return Math.round((w0 + ((skill - s0) / (s1 - s0)) * (w1 - w0)) / 500) * 500;
  }
  return 330_000;
}

export function valueFor(skill: number, age: number): number {
  const ageFactor = age < 22 ? 1.35 : age < 26 ? 1.15 : age < 30 ? 1 : age < 32 ? 0.7 : 0.45;
  return Math.round((wageFor(skill) * 2.2 * ageFactor) / 1000) * 1000;
}

const r = (skudd: number, pasning: number, forsvar: number, fart: number, utholdenhet: number, keeper: number): Ratings => ({
  skudd, pasning, forsvar, fart, utholdenhet, keeper,
});

export const club = {
  name: "Brakvik FK",
  short: "BFK",
  founded: "Sesong 1",
  kitId: "brakvik-home",
  stadiumId: "fjordarena",
  division: 5,
  formation: "2-1-1",
  cash: 142_300,
  income: 170_000,
  members: 3,
  colors: { primary: "#1f6feb", secondary: "#c6f432" },
};

export const players: MockPlayer[] = [
  { id: "p1", name: "Tormod Lie", shirt: 1, pos: "K", age: 27, skill: 64, form: 92, role: "start", skin: "#e8b896", hair: "#3b2a1e", hairStyle: "short", pose: "crossed", ratings: r(30, 52, 48, 44, 70, 71), contract: 2, grades: [7, 6, 8, 7, 7], goals: 0, assists: 1, trait: "Sterk på linja" },
  { id: "p2", name: "Sander Øyen", shirt: 4, pos: "FO", age: 24, skill: 61, form: 81, role: "start", skin: "#c98e66", hair: "#121212", hairStyle: "buzz", pose: "hips", ratings: r(44, 58, 67, 63, 72, 20), contract: 3, grades: [6, 7, 6, 6, 7], goals: 1, assists: 3 },
  { id: "p3", name: "Kasper Brun", shirt: 5, pos: "FO", age: 30, skill: 63, form: 58, role: "start", skin: "#f1c9a8", hair: "#d9b26a", hairStyle: "long", pose: "relaxed", ratings: r(41, 60, 71, 52, 61, 18), contract: 1, grades: [7, 7, 5, 6, 6], goals: 2, assists: 1, trait: "Leder" },
  { id: "p4", name: "Amir Haugli", shirt: 8, pos: "MB", age: 22, skill: 66, form: 88, role: "start", skin: "#8d5a3b", hair: "#121212", hairStyle: "curly", pose: "ball", ratings: r(62, 72, 55, 70, 77, 15), contract: 3, grades: [8, 7, 8, 9, 7], goals: 6, assists: 9, captain: true, trait: "Playmaker" },
  { id: "p5", name: "Jonas Fjell", shirt: 9, pos: "SP", age: 26, skill: 68, form: 74, role: "start", skin: "#eec3a0", hair: "#7a4a24", hairStyle: "mohawk", pose: "wave", ratings: r(76, 60, 35, 72, 64, 12), contract: 2, grades: [8, 9, 6, 8, 7], goals: 14, assists: 4, trait: "Avslutter" },
  { id: "p6", name: "Ola Strand", shirt: 7, pos: "MB", age: 19, skill: 57, form: 95, role: "bench", skin: "#f3cdb0", hair: "#b98a4c", hairStyle: "short", pose: "relaxed", ratings: r(52, 61, 47, 66, 74, 14), contract: 3, grades: [6, 6, 7, 6, 7], goals: 2, assists: 2, trait: "Talent" },
  { id: "p7", name: "Eirik Vang", shirt: 11, pos: "SP", age: 31, skill: 62, form: 66, role: "bench", skin: "#e2ad85", hair: "#5a5a5a", hairStyle: "bald", pose: "relaxed", ratings: r(69, 55, 30, 54, 52, 10), contract: 1, grades: [6, 5, 7, 6, 6], goals: 5, assists: 1 },
  { id: "p8", name: "Mats Dahle", shirt: 3, pos: "FO", age: 23, skill: 55, form: 90, role: "bench", skin: "#b67a52", hair: "#221510", hairStyle: "buzz", pose: "relaxed", ratings: r(35, 50, 62, 58, 70, 16), contract: 2, grades: [6, 6, 6, 7, 5], goals: 0, assists: 0 },
  { id: "p9", name: "Henrik Sund", shirt: 12, pos: "K", age: 33, skill: 52, form: 100, role: "reserve", skin: "#efc6a3", hair: "#8c8c8c", hairStyle: "short", pose: "relaxed", ratings: r(20, 45, 40, 35, 55, 60), contract: 1, grades: [6, 6, 5, 6, 6], goals: 0, assists: 0 },
  { id: "p10", name: "Leo Moen", shirt: 16, pos: "MB", age: 17, skill: 48, form: 100, role: "reserve", skin: "#f5d3b8", hair: "#e0c080", hairStyle: "curly", pose: "relaxed", ratings: r(46, 53, 38, 61, 66, 10), contract: 3, grades: [6, 6, 6, 6, 6], goals: 0, assists: 0, trait: "Akademispiller" },
];

export const seasonPass = { tier: 7, maxTier: 30, xp: 380, xpForNext: 500, name: "Sesong 1: Mørketid", daysLeft: 19, premium: false };

export const lastMatch = { home: "Solstad IL", away: "Brakvik FK", homeGoals: 4, awayGoals: 6, outcome: "Seier" as const, motm: "Jonas Fjell" };

/** Hour and minute of the division's fixed kickoff, local time. */
export const nextLeague = {
  kickoff: { hour: 19, minute: 0 },
  opponent: "Nordvika IL",
  opponentShort: "NIL",
  opponentColors: { primary: "#d6263a", secondary: "#ffffff" },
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

export interface TableRow {
  club: string;
  short: string;
  color: string;
  ai?: boolean;
  me?: boolean;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  form: ("V" | "U" | "T")[];
}

export const leagueTable: TableRow[] = [
  { club: "Havbris SK", short: "HSK", color: "#16a3a3", p: 9, w: 7, d: 1, l: 1, gf: 71, ga: 44, form: ["V", "V", "U", "V", "V"] },
  { club: "Kvitfjell IF", short: "KIF", color: "#f2f5ff", ai: true, p: 9, w: 6, d: 2, l: 1, gf: 66, ga: 47, form: ["V", "U", "V", "V", "T"] },
  { club: "Brakvik FK", short: "BFK", color: "#1f6feb", me: true, p: 9, w: 6, d: 1, l: 2, gf: 68, ga: 51, form: ["V", "T", "V", "V", "V"] },
  { club: "Lysøy BK", short: "LBK", color: "#f5b81c", p: 9, w: 5, d: 1, l: 3, gf: 59, ga: 52, form: ["T", "V", "V", "U", "V"] },
  { club: "Nordvika IL", short: "NIL", color: "#d6263a", p: 9, w: 4, d: 2, l: 3, gf: 61, ga: 58, form: ["V", "U", "T", "V", "U"] },
  { club: "Granheim FK", short: "GFK", color: "#2f9e44", ai: true, p: 9, w: 4, d: 1, l: 4, gf: 54, ga: 55, form: ["T", "V", "T", "V", "V"] },
  { club: "Solstad IL", short: "SIL", color: "#ff8a1f", p: 9, w: 3, d: 2, l: 4, gf: 57, ga: 63, form: ["T", "U", "V", "T", "T"] },
  { club: "Myrbakken SK", short: "MSK", color: "#8a4fff", ai: true, p: 9, w: 2, d: 2, l: 5, gf: 48, ga: 62, form: ["U", "T", "T", "V", "T"] },
  { club: "Steinvær FK", short: "SFK", color: "#6b7280", p: 9, w: 2, d: 0, l: 7, gf: 45, ga: 70, form: ["T", "T", "V", "T", "T"] },
  { club: "Tindvik IL", short: "TIL", color: "#ec4899", ai: true, p: 9, w: 1, d: 0, l: 8, gf: 39, ga: 66, form: ["T", "T", "T", "T", "V"] },
];

export interface Fixture {
  round: number;
  day: string;
  home: string;
  away: string;
  score?: [number, number];
  live?: { minute: string; score: [number, number] };
}

export const fixtures: Fixture[] = [
  { round: 7, day: "Ons 3. des", home: "Brakvik FK", away: "Lysøy BK", score: [7, 5] },
  { round: 8, day: "Tor 4. des", home: "Steinvær FK", away: "Brakvik FK", score: [3, 6] },
  { round: 9, day: "Fre 5. des", home: "Solstad IL", away: "Brakvik FK", score: [4, 6] },
  { round: 10, day: "I dag 19:00", home: "Brakvik FK", away: "Nordvika IL" },
  { round: 11, day: "Man 15. des", home: "Havbris SK", away: "Brakvik FK" },
  { round: 12, day: "Tir 16. des", home: "Brakvik FK", away: "Kvitfjell IF" },
  { round: 13, day: "Ons 17. des", home: "Granheim FK", away: "Brakvik FK" },
];

export const liveMatches: Fixture[] = [
  { round: 10, day: "Div 4", home: "Bergtun IL", away: "Ospedal FK", live: { minute: "3:41", score: [5, 4] } },
  { round: 10, day: "Div 4", home: "Fagervik SK", away: "Røsland BK", live: { minute: "3:12", score: [2, 3] } },
  { round: 10, day: "Div 3", home: "Skjærhamn FK", away: "Elvetun IL", live: { minute: "1:58", score: [3, 1] } },
];

export interface Auction {
  id: string;
  name: string;
  pos: Pos;
  age: number;
  skill: number;
  seller: string;
  sellerAi?: boolean;
  bid: number;
  bids: number;
  /** Minutes until the 24h auction closes. */
  minutesLeft: number;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  myBid?: boolean;
  free?: boolean;
}

export const auctions: Auction[] = [
  { id: "a1", name: "Viktor Ness", pos: "SP", age: 24, skill: 67, seller: "Fritt marked", free: true, bid: 41_000, bids: 6, minutesLeft: 47, skin: "#e9b995", hair: "#2a1b12", hairStyle: "short" },
  { id: "a2", name: "Elias Rønning", pos: "MB", age: 21, skill: 63, seller: "Granheim FK", sellerAi: true, bid: 28_500, bids: 3, minutesLeft: 312, skin: "#c48a63", hair: "#121212", hairStyle: "curly", myBid: true },
  { id: "a3", name: "Martin Holm", pos: "FO", age: 28, skill: 69, seller: "Havbris SK", bid: 52_000, bids: 9, minutesLeft: 95, skin: "#f0c7a6", hair: "#c9a063", hairStyle: "long" },
  { id: "a4", name: "Isak Berge", pos: "K", age: 25, skill: 66, seller: "Fritt marked", free: true, bid: 30_000, bids: 2, minutesLeft: 1_020, skin: "#8a5536", hair: "#121212", hairStyle: "buzz" },
  { id: "a5", name: "Noah Lund", pos: "MB", age: 18, skill: 55, seller: "Tindvik IL", sellerAi: true, bid: 9_500, bids: 1, minutesLeft: 1_310, skin: "#f6d6bd", hair: "#e3c27d", hairStyle: "mohawk" },
  { id: "a6", name: "Oskar Aas", pos: "SP", age: 32, skill: 71, seller: "Lysøy BK", bid: 33_000, bids: 4, minutesLeft: 640, skin: "#dca37c", hair: "#6b6b6b", hairStyle: "bald" },
];

export interface PassReward {
  tier: number;
  kind: "drakt" | "feiring" | "stadion" | "merke" | "ball" | "xp";
  name: string;
  premium: boolean;
  color: string;
  kitId?: string;
}

export const passRewards: PassReward[] = [
  { tier: 1, kind: "merke", name: "Nordlys-merke", premium: false, color: "#5eead4" },
  { tier: 2, kind: "ball", name: "Frostball", premium: true, color: "#bae6fd" },
  { tier: 3, kind: "feiring", name: "Skøyteglid", premium: false, color: "#c6f432" },
  { tier: 4, kind: "drakt", name: "Mørketid borte", premium: true, color: "#312e81", kitId: "morketid-away" },
  { tier: 5, kind: "xp", name: "Ekstra XP", premium: false, color: "#f59e0b" },
  { tier: 6, kind: "stadion", name: "Lyslenker", premium: true, color: "#fde68a" },
  { tier: 7, kind: "merke", name: "Fjellmerke", premium: false, color: "#93c5fd" },
  { tier: 8, kind: "drakt", name: "Retro 1-2-1", premium: false, color: "#dc2626", kitId: "retro-red" },
  { tier: 9, kind: "feiring", name: "Nordlysdans", premium: true, color: "#a78bfa" },
  { tier: 10, kind: "drakt", name: "Polarnatt", premium: true, color: "#0f172a", kitId: "polarnatt" },
  { tier: 11, kind: "ball", name: "Glødeball", premium: false, color: "#fb923c" },
  { tier: 12, kind: "stadion", name: "Snøtak", premium: true, color: "#e2e8f0" },
  { tier: 13, kind: "merke", name: "Ulvemerke", premium: false, color: "#94a3b8" },
  { tier: 14, kind: "feiring", name: "Snøengel", premium: true, color: "#f0f9ff" },
  { tier: 15, kind: "drakt", name: "Midnattsol", premium: true, color: "#f97316", kitId: "midnattsol" },
];

export interface Member {
  name: string;
  role: "Eier" | "Trener" | "Speider" | "Økonomi";
  online: boolean;
  since: string;
  color: string;
}

export const manager = {
  name: "Embrik",
  title: "Manager",
  level: 12,
  joined: "Sesong 1",
  record: { w: 23, d: 4, l: 8 },
  seasons: 1,
  titles: 0,
  kickoffGroup: "19:00",
};

export const members: Member[] = [
  { name: "Embrik", role: "Eier", online: true, since: "Sesong 1", color: "#c6f432" },
  { name: "Siri", role: "Trener", online: false, since: "Sesong 1", color: "#f472b6" },
  { name: "Mathias", role: "Speider", online: true, since: "Sesong 1", color: "#60a5fa" },
];

export const trophies = [
  { name: "Høstcupen", detail: "Vinner · uke 2", kind: "cup" as const },
  { name: "Månedens lag", detail: "Divisjon 5 · november", kind: "star" as const },
  { name: "Mål nummer 100", detail: "Jonas Fjell", kind: "ball" as const },
];

export const news = [
  { title: "Jonas Fjell scoret hat trick", detail: "Solstad IL 4–6 Brakvik FK", kind: "kamp" },
  { title: "Nytt bud på Elias Rønning", detail: "Du leder med 28 500", kind: "marked" },
  { title: "Kasper Brun er sliten", detail: "Form 58 %. Vurder å hvile ham.", kind: "stall" },
];
