/** Made-up names and looks. No real clubs or players. */
import type { HairStyle, Ratings, SquadPlayer } from "./types";

export const FIRST = [
  "Anders", "Bjørn", "Daniel", "Emil", "Erlend", "Filip", "Gaute", "Håkon", "Ivar", "Jakob", "Joakim", "Kristian",
  "Lars", "Magnus", "Mikkel", "Nils", "Olav", "Peder", "Rune", "Sindre", "Stian", "Thomas", "Trygve", "Vegard",
  "Adrian", "Benjamin", "Elias", "Henrik", "Isak", "Johannes", "Kasper", "Liam", "Lukas", "Markus", "Noah", "Oskar",
  "Sebastian", "Theodor", "William", "Aksel", "Brage", "Edvard", "Even", "Halvor", "Iver", "Mathias", "Odin", "Sverre",
];

export const LAST = [
  "Aasen", "Berg", "Bakke", "Dahl", "Eide", "Fossum", "Grande", "Haugen", "Holm", "Lunde", "Moe", "Myhre", "Nygård",
  "Rød", "Sandvik", "Solberg", "Strand", "Tveit", "Vik", "Wold", "Aune", "Brekke", "Engen", "Furu", "Hagen", "Kvam",
  "Lien", "Mo", "Nesheim", "Ruud", "Sæther", "Teigen", "Ulvang", "Vold", "Øvre", "Bergli", "Hovde", "Lerstad",
];

export const SKINS = ["#f3cdb0", "#e8b896", "#eec3a0", "#dca37c", "#c98e66", "#b67a52", "#8d5a3b", "#6e432a"];
export const HAIRS = ["#121212", "#2a1b12", "#3b2a1e", "#7a4a24", "#b98a4c", "#d9b26a", "#8c8c8c", "#e0c080"];
export const HAIR_STYLES: HairStyle[] = ["short", "buzz", "curly", "long", "bald", "mohawk"];

/** The divisions's other nine clubs. All fictional. */
export const CLUBS: { name: string; short: string; color: string }[] = [
  { name: "Havbris SK", short: "HSK", color: "#16a3a3" },
  { name: "Kvitfjell IF", short: "KIF", color: "#cbd5e1" },
  { name: "Lysøy BK", short: "LBK", color: "#f5b81c" },
  { name: "Nordvika IL", short: "NIL", color: "#d6263a" },
  { name: "Granheim FK", short: "GFK", color: "#2f9e44" },
  { name: "Solstad IL", short: "SIL", color: "#ff8a1f" },
  { name: "Myrbakken SK", short: "MSK", color: "#8a4fff" },
  { name: "Steinvær FK", short: "SFK", color: "#6b7280" },
  { name: "Tindvik IL", short: "TIL", color: "#ec4899" },
  { name: "Bergtun IL", short: "BIL", color: "#0ea5e9" },
  { name: "Ospedal FK", short: "OFK", color: "#84cc16" },
  { name: "Fagervik SK", short: "FSK", color: "#f43f5e" },
  { name: "Røsland BK", short: "RBK", color: "#a16207" },
  { name: "Skjærhamn FK", short: "SKF", color: "#14b8a6" },
  { name: "Elvetun IL", short: "EIL", color: "#6366f1" },
];

const r = (skudd: number, pasning: number, forsvar: number, fart: number, utholdenhet: number, keeper: number): Ratings => ({
  skudd, pasning, forsvar, fart, utholdenhet, keeper,
});

type Seed = Omit<SquadPlayer, "grades" | "goals" | "assists" | "games">;

/** The manager's starting squad, Brakvik FK. */
export const START_SQUAD: Seed[] = [
  { id: "p1", name: "Tormod Lie", shirt: 1, pos: "K", age: 27, skill: 71, form: 100, role: "start", skin: "#e8b896", hair: "#3b2a1e", hairStyle: "short", pose: "crossed", ratings: r(40, 52, 48, 44, 70, 71), contract: 2, trait: "Sterk på linja" },
  { id: "p2", name: "Sander Øyen", shirt: 4, pos: "FO", age: 24, skill: 61, form: 100, role: "start", skin: "#c98e66", hair: "#121212", hairStyle: "buzz", pose: "hips", ratings: r(44, 58, 67, 63, 72, 40), contract: 3 },
  { id: "p3", name: "Kasper Brun", shirt: 5, pos: "FO", age: 30, skill: 57, form: 100, role: "start", skin: "#f1c9a8", hair: "#d9b26a", hairStyle: "long", pose: "relaxed", ratings: r(41, 60, 71, 52, 61, 40), contract: 1, trait: "Leder" },
  { id: "p4", name: "Amir Haugli", shirt: 8, pos: "MB", age: 22, skill: 67, form: 100, role: "start", skin: "#8d5a3b", hair: "#121212", hairStyle: "curly", pose: "ball", ratings: r(62, 72, 55, 70, 77, 40), contract: 3, captain: true, trait: "Playmaker" },
  { id: "p5", name: "Jonas Fjell", shirt: 9, pos: "SP", age: 26, skill: 61, form: 100, role: "start", skin: "#eec3a0", hair: "#7a4a24", hairStyle: "mohawk", pose: "wave", ratings: r(76, 60, 40, 72, 64, 40), contract: 2, trait: "Avslutter" },
  { id: "p6", name: "Ola Strand", shirt: 7, pos: "MB", age: 19, skill: 60, form: 100, role: "bench", skin: "#f3cdb0", hair: "#b98a4c", hairStyle: "short", pose: "relaxed", ratings: r(52, 61, 47, 66, 74, 40), contract: 3, trait: "Talent" },
  { id: "p7", name: "Eirik Vang", shirt: 11, pos: "SP", age: 31, skill: 52, form: 100, role: "bench", skin: "#e2ad85", hair: "#5a5a5a", hairStyle: "bald", pose: "relaxed", ratings: r(69, 55, 40, 54, 52, 40), contract: 1 },
  { id: "p8", name: "Mats Dahle", shirt: 3, pos: "FO", age: 23, skill: 55, form: 100, role: "bench", skin: "#b67a52", hair: "#221510", hairStyle: "buzz", pose: "relaxed", ratings: r(40, 50, 62, 58, 70, 40), contract: 2 },
  { id: "p9", name: "Henrik Sund", shirt: 12, pos: "K", age: 33, skill: 60, form: 100, role: "reserve", skin: "#efc6a3", hair: "#8c8c8c", hairStyle: "short", pose: "relaxed", ratings: r(40, 45, 40, 40, 55, 60), contract: 1 },
  { id: "p10", name: "Leo Moen", shirt: 16, pos: "MB", age: 17, skill: 53, form: 100, role: "reserve", skin: "#f5d3b8", hair: "#e0c080", hairStyle: "curly", pose: "relaxed", ratings: r(46, 53, 40, 61, 66, 40), contract: 3, trait: "Akademispiller" },
];
