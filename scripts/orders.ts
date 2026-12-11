/**
 * Player orders report. Checks that every individual instruction has a cost
 * and a use: none should win more in every situation. Run: npm run orders [-- N]
 */
import { pickSquad } from "../src/engine/ai";
import { simulateMatch } from "../src/engine/simulate";
import { generateSquad } from "../src/engine/squad";
import type { PlayerOrder, Tactics, TeamInput } from "../src/engine/types";

const N = Number(process.argv[2] ?? 4000);
const BASE: Tactics = { formation: "2-1-1", press: "mid", style: "mixed", tempo: "normal", subAtEnergy: 50 };

type Orders = (mine: string[], theirs: string[]) => Record<string, PlayerOrder>;

function run(label: string, orders: Orders, opts: { star?: boolean; myStar?: boolean; oppTactics?: Partial<Tactics> } = {}) {
  let w = 0, d = 0, gf = 0, ga = 0;
  for (let i = 0; i < N; i++) {
    const seed = `orders-${i}`;
    const a = generateSquad("a", 66, seed);
    const b = generateSquad("b", 66, seed);
    if (opts.star) {
      const fwd = b.find((p) => p.position === "FWD")!;
      fwd.ratings = { ...fwd.ratings, shooting: 88, pace: 86 };
    }
    if (opts.myStar) {
      const fwd = a.find((p) => p.position === "FWD")!;
      fwd.ratings = { ...fwd.ratings, shooting: 88 };
    }
    const sa = pickSquad(a, BASE.formation);
    const sb = pickSquad(b, BASE.formation);
    const home: TeamInput = { id: "a", name: "A", players: a, ...sa, tactics: { ...BASE, orders: orders(sa.lineup, sb.lineup) } };
    const away: TeamInput = { id: "b", name: "B", players: b, ...sb, tactics: { ...BASE, ...opts.oppTactics } };
    const r = i % 2 === 0 ? simulateMatch({ home, away, seed }) : simulateMatch({ home: away, away: home, seed });
    const [f, g] = i % 2 === 0 ? [r.score.home, r.score.away] : [r.score.away, r.score.home];
    gf += f; ga += g;
    if (f > g) w++; else if (f === g) d++;
  }
  const pct = (x: number) => ((100 * x) / N).toFixed(1).padStart(5);
  console.log(`${label.padEnd(44)} win ${pct(w)}  draw ${pct(d)}  for ${(gf / N).toFixed(2)}  against ${(ga / N).toFixed(2)}`);
}

// lineup: [gk, def, def, mid, fwd] for 2-1-1
const none: Orders = () => ({});
console.log(`Player orders, ${N} matches each, equal squads (66 v 66), 2-1-1 mid/mixed/normal both sides\n`);
run("No orders", none);
run("Forward: pushes up", (m) => ({ [m[4]!]: { line: "forward" } }));
run("Midfielder: pushes up", (m) => ({ [m[3]!]: { line: "forward" } }));
run("All four push up", (m) => Object.fromEntries(m.slice(1).map((id) => [id, { line: "forward" }])));
run("Midfielder: stays back", (m) => ({ [m[3]!]: { line: "back" } }));
run("All four stay back", (m) => Object.fromEntries(m.slice(1).map((id) => [id, { line: "back" }])));
run("Forward: shoots more", (m) => ({ [m[4]!]: { shoot: "more" } }));
run("Defender: shoots more", (m) => ({ [m[1]!]: { shoot: "more" } }));
run("Everyone shoots more", (m) => Object.fromEntries(m.slice(1).map((id) => [id, { shoot: "more" }])));
run("Forward: shoots less", (m) => ({ [m[4]!]: { shoot: "less" } }));
run("Defender: shoots less", (m) => ({ [m[1]!]: { shoot: "less" } }));
run("Both defenders shoot less", (m) => ({ [m[1]!]: { shoot: "less" }, [m[2]!]: { shoot: "less" } }));
run("Defender marks their midfielder", (m, t) => ({ [m[1]!]: { mark: t[3]! } }));
run("Defender marks their forward", (m, t) => ({ [m[1]!]: { mark: t[4]! } }));
run("Forward marks their forward", (m, t) => ({ [m[4]!]: { mark: t[4]! } }));
console.log("\nOpponent has a star forward (88 shooting, 86 pace)\n");
run("No orders", none, { star: true });
run("Defender marks the star", (m, t) => ({ [m[1]!]: { mark: t[4]! } }), { star: true });
run("Midfielder marks the star", (m, t) => ({ [m[3]!]: { mark: t[4]! } }), { star: true });
console.log("\nWe have a sharp finisher up front (88 shooting)\n");
run("No orders", none, { myStar: true });
run("Forward: shoots more", (m) => ({ [m[4]!]: { shoot: "more" } }), { myStar: true });
run("Forward shoots more, defenders less", (m) => ({ [m[4]!]: { shoot: "more" }, [m[1]!]: { shoot: "less" }, [m[2]!]: { shoot: "less" } }), { myStar: true });
console.log("\nOpponent presses high (space behind)\n");
run("No orders", none, { oppTactics: { press: "high" } });
run("Forward: pushes up", (m) => ({ [m[4]!]: { line: "forward" } }), { oppTactics: { press: "high" } });
run("All four stay back", (m) => Object.fromEntries(m.slice(1).map((id) => [id, { line: "back" }])), { oppTactics: { press: "high" } });
console.log("\nOpponent plays fast tempo (counters)\n");
run("No orders", none, { oppTactics: { tempo: "fast" } });
run("All four push up", (m) => Object.fromEntries(m.slice(1).map((id) => [id, { line: "forward" }])), { oppTactics: { tempo: "fast" } });
run("Midfielder: stays back", (m) => ({ [m[3]!]: { line: "back" } }), { oppTactics: { tempo: "fast" } });
