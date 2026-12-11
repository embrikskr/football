import { COUNTERS, teamStrength } from "@/engine/ai";
import { FORMATION_EDGE } from "@/engine/strength";
import { MATCH_LENGTH_MS, type MatchInput, type MatchResult, type Side, type Tactics } from "@/engine/types";
import { PRESS_LABEL, STYLE_LABEL } from "./players";

/** The tactics a side used for the longest time in the match. */
export function mainTactics(result: MatchResult, side: Side): Tactics | null {
  const spans = new Map<string, { t: Tactics; ms: number }>();
  let cur: Tactics | null = null;
  let from = 0;
  const close = (to: number) => {
    if (!cur) return;
    const k = JSON.stringify([cur.formation, cur.press, cur.style, cur.tempo]);
    const s = spans.get(k) ?? { t: cur, ms: 0 };
    s.ms += to - from;
    spans.set(k, s);
  };
  for (const e of result.events) {
    if (e.type === "tactics" && e.side === side) {
      close(e.t);
      cur = e.tactics;
      from = e.t;
    }
  }
  close(MATCH_LENGTH_MS);
  return [...spans.values()].sort((a, b) => b.ms - a.ms)[0]?.t ?? null;
}

/**
 * Plain-language reasons for the result, so the manager understands why the
 * team won or lost: tactics, tiredness, chances and squad strength.
 */
export function explainMatch(input: MatchInput, result: MatchResult, mine: Side): string[] {
  const theirs: Side = mine === "home" ? "away" : "home";
  const m = mainTactics(result, mine);
  const o = mainTactics(result, theirs);
  const out: string[] = [];
  const st = result.stats;
  if (m && o) {
    const edge = FORMATION_EDGE[m.formation][o.formation];
    if (edge > 0) out.push(`Formasjonen din (${m.formation}) hadde overtaket mot deres ${o.formation}.`);
    if (edge < 0) out.push(`${o.formation} slår ${m.formation}. Mot ${o.formation} er ${COUNTERS.formation[o.formation]} et godt svar.`);
    if (m.style === "short" && o.press === "high")
      out.push(`Korte pasninger mot ${PRESS_LABEL.high}: de vant ballen høyt ${st[theirs].turnoversWonHigh} ganger. Lange baller går bak presset.`);
    if (m.style === "long" && o.press === "high") out.push(`Lange baller bak ${PRESS_LABEL.high} fungerte: ${st[mine].longBallsWon} vunnet.`);
    if (m.style === "long" && o.press === "low") out.push(`Lange baller mot ${PRESS_LABEL.low} gir lite. Korte, tålmodige pasninger bryter et lavt forsvar.`);
    if (m.style === "short" && o.press === "low") out.push(`Tålmodig kortpasningsspill var riktig mot ${PRESS_LABEL.low}.`);
    if (m.press === "high" && o.style === "short") out.push(`${PRESS_LABEL.high[0]!.toUpperCase()}${PRESS_LABEL.high.slice(1)} mot ${STYLE_LABEL.short} ga ${st[mine].turnoversWonHigh} ballvinn høyt.`);
    if (m.press === "high" && o.style === "long") out.push(`De spilte lange baller bak presset ditt (${st[theirs].longBallsWon} vunnet). Lavere press stenger rommet.`);
  }
  const tired = input[mine].players
    .filter((p) => (result.energy[p.id] ?? 100) < 40 && [...input[mine].lineup, ...input[mine].bench].includes(p.id))
    .sort((a, b) => (result.energy[a.id] ?? 0) - (result.energy[b.id] ?? 0));
  if (tired[0]) out.push(`${tired[0].name} var nesten tom (${result.energy[tired[0].id]} % energi). Bytt tidligere eller hvil ham neste kamp.`);
  const goals = result.score[mine];
  const xg = st[mine].xg;
  if (goals - xg >= 1.5) out.push(`Dere scoret mer enn sjansene tilsa: ${goals} mål på ${xg.toFixed(1)} forventede.`);
  if (xg - goals >= 1.5) out.push(`Sjanser for ${xg.toFixed(1)} mål, men bare ${goals} scoret. Avslutningene sviktet.`);
  const a = teamStrength(input[mine].players, input[mine].lineup);
  const b = teamStrength(input[theirs].players, input[theirs].lineup);
  if (b - a >= 3) out.push(`Motstanderen var sterkere på papiret (${Math.round(b)} mot ${Math.round(a)}).`);
  if (a - b >= 3) out.push(`Dere var sterkere på papiret (${Math.round(a)} mot ${Math.round(b)}).`);
  return out.slice(0, 4);
}
