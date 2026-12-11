/**
 * Balance report. Plays many matches with computer managers and checks the
 * targets from the design doc. Run: npm run balance [-- matchesPerTest]
 */
import { prepareTeam, smartController, type ManagerKind } from "../src/engine/ai";
import { createRng } from "../src/engine/rng";
import { simulateMatch, type Controller } from "../src/engine/simulate";
import { generateSquad } from "../src/engine/squad";
import { FORMATIONS, PRESSES, STYLES, TEMPOS, type Tactics } from "../src/engine/types";

const N = Number(process.argv[2] ?? 10_000);

interface Side {
  kind: ManagerKind;
  level: number;
  /** Fixed favourite tactics; otherwise each club gets its own. */
  favourite?: Tactics;
  /** Smart managers react during the match unless this is false. */
  live?: boolean;
}

const DEFAULT: Tactics = { formation: "2-1-1", press: "mid", style: "mixed", tempo: "normal", subAtEnergy: 50 };

function clubFavourite(seed: string): Tactics {
  const rng = createRng(`${seed}/favourite`);
  return {
    formation: FORMATIONS[rng.int(0, FORMATIONS.length - 1)]!,
    press: PRESSES[rng.int(0, 2)]!,
    style: STYLES[rng.int(0, 2)]!,
    tempo: TEMPOS[rng.int(0, 2)]!,
    subAtEnergy: 50,
  };
}

interface Outcome {
  w: number;
  d: number;
  l: number;
  goals: number;
}

export function play(a: Side, b: Side, n = N, tag = ""): Outcome {
  const o: Outcome = { w: 0, d: 0, l: 0, goals: 0 };
  for (let i = 0; i < n; i++) {
    const seed = `${tag}${a.kind}${a.level}-${b.kind}${b.level}-${i}`;
    const aPlayers = generateSquad("a", a.level, seed);
    const bPlayers = generateSquad("b", b.level, seed);
    const aFav = a.favourite ?? clubFavourite(`${seed}/a`);
    const bFav = b.favourite ?? clubFavourite(`${seed}/b`);
    const gap = a.level - b.level;
    const aTeam = prepareTeam(a.kind, {
      team: { id: "a", name: "A", players: aPlayers },
      favourite: aFav,
      scouted: b.kind === "random" ? undefined : bFav,
      strengthGap: gap,
      seed,
    });
    const bTeam = prepareTeam(b.kind, {
      team: { id: "b", name: "B", players: bPlayers },
      favourite: bFav,
      scouted: a.kind === "random" ? undefined : aFav,
      strengthGap: -gap,
      seed,
    });
    const aCtl: Controller | undefined = a.kind === "smart" && a.live !== false ? smartController({ strengthGap: gap }) : undefined;
    const bCtl: Controller | undefined = b.kind === "smart" && b.live !== false ? smartController({ strengthGap: -gap }) : undefined;
    const aHome = i % 2 === 0;
    const m = simulateMatch(
      { home: aHome ? aTeam : bTeam, away: aHome ? bTeam : aTeam, seed },
      aHome ? { home: aCtl, away: bCtl } : { home: bCtl, away: aCtl },
    );
    const ga = aHome ? m.score.home : m.score.away;
    const gb = aHome ? m.score.away : m.score.home;
    o.goals += ga + gb;
    if (ga > gb) o.w++;
    else if (ga < gb) o.l++;
    else o.d++;
  }
  return o;
}

const pct = (x: number, n: number) => `${((100 * x) / n).toFixed(1)}%`.padStart(6);
export function line(label: string, o: Outcome, n = N) {
  return `${label.padEnd(58)} W ${pct(o.w, n)}  D ${pct(o.d, n)}  L ${pct(o.l, n)}  goals ${(o.goals / n).toFixed(2)}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t0 = performance.now();
  const rows: [string, Side, Side][] = [
    ["Equal teams, both habit (67 v 67)", { kind: "habit", level: 67 }, { kind: "habit", level: 67 }],
    ["Best v middling, identical tactics (70 v 64)", { kind: "habit", level: 70, favourite: DEFAULT }, { kind: "habit", level: 64, favourite: DEFAULT }],
    ["Best v middling, each club's own habit (70 v 64)", { kind: "habit", level: 70 }, { kind: "habit", level: 64 }],
    ["Diminishing returns: 65 v 55", { kind: "habit", level: 65 }, { kind: "habit", level: 55 }],
    ["Diminishing returns: 95 v 85", { kind: "habit", level: 95 }, { kind: "habit", level: 85 }],
    ["Smart v random, equal (67 v 67)", { kind: "smart", level: 67 }, { kind: "random", level: 67 }],
    ["Smart v habit, equal (67 v 67)", { kind: "smart", level: 67 }, { kind: "habit", level: 67 }],
    ["Smart 10% weaker v habit (63 v 70)", { kind: "smart", level: 63 }, { kind: "habit", level: 70 }],
    ["Same, but smart only scouts (no live changes) (63 v 70)", { kind: "smart", level: 63, live: false }, { kind: "habit", level: 70 }],
    ["Smart 10% weaker v random (63 v 70)", { kind: "smart", level: 63 }, { kind: "random", level: 70 }],
    ["Smart v smart, best v middling (70 v 64)", { kind: "smart", level: 70 }, { kind: "smart", level: 64 }],
  ];
  console.log(`${N} matches per row\n`);
  for (const [label, a, b] of rows) console.log(line(label, play(a, b)));
  console.log(`\n${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
