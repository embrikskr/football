"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { FORMATIONS, HALF_LENGTH_MS, MATCH_LENGTH_MS, PRESSES, STYLES, TEMPOS, type MatchEvent, type MatchInput, type MatchResult, type Side, type Tactics } from "@/engine/types";
import { pickHighlights, clipsLength, type Clip } from "@/game/highlights";
import { explainMatch } from "@/game/insights";
import { club as clubOf, computeTable, myFixture } from "@/game/league";
import { PRESS_LABEL, STYLE_LABEL, TEMPO_LABEL } from "@/game/players";
import { ROUNDS, type World } from "@/game/types";
import { matchGrades, manOfTheMatch } from "@/game/grades";
import { useWorld } from "@/ui/state/world";
import { type PitchSource } from "./Pitch";
import { sceneFor, type MatchScene } from "./place";
import { MatchView } from "./MatchView";
import { clock, scoreAt, Timeline, type PersonInfo } from "./replay";
import { OrdersEditor, type OrderPerson } from "./Orders";
import { displayTime, finishNow, getSession, isOver, onSessionChange, order, setPaused, setSpeed, startSession, sync, type LiveSession } from "./session";
import { cupSession, leagueSession, TRAINING, trainingSession } from "./setup";
import { cupDue, findRecord } from "@/game/cup";
import "./match.css";

const SPEEDS = [1, 2, 4, 8] as const;
export const PRESS_SHORT = { high: "Høyt", mid: "Middels", low: "Lavt" } as const;
export const STYLE_SHORT = { short: "Korte", mixed: "Blandet", long: "Lange" } as const;
export const TEMPO_SHORT = { slow: "Rolig", normal: "Normal", fast: "Høyt" } as const;
const other = (s: Side): Side => (s === "home" ? "away" : "home");

// ---------------------------------------------------------------------------
// Event feed

interface FeedLine {
  t: number;
  side?: Side;
  kind: "goal" | "save" | "chance" | "sub" | "tactics" | "info";
  text: string;
}

export function feedFrom(events: readonly MatchEvent[], people: Record<string, PersonInfo>, names: Record<Side, string>, upTo: number): FeedLine[] {
  const n = (id: string) => people[id]?.name ?? id;
  const out: FeedLine[] = [];
  const last: Partial<Record<Side, Tactics>> = {};
  for (const e of events) {
    if (e.t > upTo) break;
    switch (e.type) {
      case "goal":
        out.push({ t: e.t, side: e.side, kind: "goal", text: `Mål! ${n(e.by)}${e.assist ? `, etter pasning fra ${n(e.assist)}` : ""}` });
        break;
      case "save":
        out.push({ t: e.t, side: e.side, kind: "save", text: `Redning av ${n(e.by)}` });
        break;
      case "shot":
        if (!e.onTarget && e.xg >= 0.25) out.push({ t: e.t, side: e.side, kind: "chance", text: `Stor sjanse for ${n(e.by)}, utenfor` });
        break;
      case "counter":
        out.push({ t: e.t, side: e.side, kind: "chance", text: `Kontring ved ${n(e.by)}` });
        break;
      case "substitution":
        out.push({ t: e.t, side: e.side, kind: "sub", text: `Bytte: ${n(e.on)} inn, ${n(e.off)} ut` });
        break;
      case "tactics": {
        const prev = last[e.side];
        last[e.side] = e.tactics;
        if (e.t === 0) break;
        const sameShape = prev && (["formation", "press", "style", "tempo"] as const).every((k) => prev[k] === e.tactics[k]);
        if (sameShape && prev.subAtEnergy === e.tactics.subAtEnergy) out.push({ t: e.t, side: e.side, kind: "tactics", text: `${names[e.side]}: nye spillerinstrukser` });
        else out.push({ t: e.t, side: e.side, kind: "tactics", text: `${names[e.side]}: ${e.tactics.formation}, ${PRESS_LABEL[e.tactics.press]}, ${STYLE_LABEL[e.tactics.style]}` });
        break;
      }
      case "halftime":
        out.push({ t: e.t, kind: "info", text: "Pause" });
        break;
      case "fulltime":
        out.push({ t: e.t, kind: "info", text: "Slutt" });
        break;
    }
  }
  return out.reverse();
}

export function Feed({ lines, colors }: { lines: FeedLine[]; colors: Record<Side, string> }) {
  return (
    <ol className="feed">
      {lines.length === 0 && <li className="feed__empty muted">Hendelser kommer her.</li>}
      {lines.slice(0, 40).map((l, i) => (
        <li key={`${l.t}-${i}`} className={`feed__line feed__line--${l.kind}`}>
          <span className="feed__t">{clock(l.t)}</span>
          {l.side ? <i className="feed__dot" style={{ background: colors[l.side] }} /> : <i className="feed__dot feed__dot--none" />}
          <span>{l.text}</span>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Scoreboard

export function Scoreboard({ names, colors, score, t, label, children }: { names: Record<Side, string>; colors: Record<Side, string>; score: { home: number; away: number }; t: number; label: string; children?: React.ReactNode }) {
  return (
    <header className="board">
      <div className="board__team">
        <i style={{ background: colors.home }} />
        <b>{names.home}</b>
      </div>
      <div className="board__mid">
        <div className="board__score">
          <span>{score.home}</span>
          <span className="board__dash">–</span>
          <span>{score.away}</span>
        </div>
        <div className="board__clock">
          {clock(t)} <span className="muted">· {label}</span>
        </div>
      </div>
      <div className="board__team board__team--away">
        <b>{names.away}</b>
        <i style={{ background: colors.away }} />
      </div>
      {children && <div className="board__tools">{children}</div>}
    </header>
  );
}

export function phase(t: number, over: boolean) {
  if (over) return "Slutt";
  if (t >= HALF_LENGTH_MS && t < HALF_LENGTH_MS + 1) return "Pause";
  return t < HALF_LENGTH_MS ? "1. omgang" : "2. omgang";
}

// ---------------------------------------------------------------------------
// Live controls

export function Choice<T extends string>({ label, options, value, labels, onPick }: { label: string; options: readonly T[]; value: T; labels: Record<T, string>; onPick: (v: T) => void }) {
  return (
    <div className="choice">
      <span className="eyebrow">{label}</span>
      <div className="choice__row">
        {options.map((o) => (
          <button key={o} className={o === value ? "is-on" : ""} onClick={() => onPick(o)}>
            {labels[o]}
          </button>
        ))}
      </div>
    </div>
  );
}

function Controls({ s }: { s: LiveSession }) {
  const [out, setOut] = useState<string | null>(null);
  const team = s.state.teams[s.mySide];
  const pending = s.state.pending[s.mySide];
  const wanted: Tactics = { ...team.tactics };
  for (const c of pending) if (c.type === "tactics") Object.assign(wanted, c.tactics);
  const pendingSubs = pending.filter((c) => c.type === "sub") as { type: "sub"; off: string; on: string }[];
  const onPitch = team.onPitch.filter((id) => !pendingSubs.some((p) => p.off === id));
  const bench = team.bench.filter((id) => !pendingSubs.some((p) => p.on === id));
  const energy = (id: string) => Math.round((team.energy.get(id) ?? 1) * 100);
  const name = (id: string) => s.people[id]?.name ?? id;
  const over = s.state.finished;
  const change = (k: keyof Tactics, v: string, label: string) => {
    if (over) return;
    order(s, { type: "tactics", tactics: { [k]: v } as Partial<Tactics> }, label);
  };
  const from = s.state.t;
  const waiting = pending.length > 0;

  return (
    <div className="ctrl">
      <div className="ctrl__head">
        <span className="eyebrow">Kampstyring</span>
        <span className={`ctrl__when${waiting ? " is-wait" : ""}`}>{waiting ? `Gjelder fra ${clock(from)}` : "Endringer gjelder fra neste 15 sekunder"}</span>
      </div>
      <Choice label="Formasjon" options={FORMATIONS} value={wanted.formation} labels={Object.fromEntries(FORMATIONS.map((f) => [f, f])) as Record<string, string>} onPick={(v) => change("formation", v, `Formasjon ${v}`)} />
      <Choice label="Press" options={PRESSES} value={wanted.press} labels={PRESS_SHORT} onPick={(v) => change("press", v, PRESS_LABEL[v])} />
      <Choice label="Pasninger" options={STYLES} value={wanted.style} labels={STYLE_SHORT} onPick={(v) => change("style", v, STYLE_LABEL[v])} />
      <Choice label="Tempo" options={TEMPOS} value={wanted.tempo} labels={TEMPO_SHORT} onPick={(v) => change("tempo", v, TEMPO_LABEL[v])} />

      <div className="ctrl__squad">
        <span className="eyebrow">På banen {out ? "· velg hvem som skal inn" : "· trykk for å bytte"}</span>
        {onPitch.map((id, i) => (
          <button key={id} className={`who${out === id ? " is-sel" : ""}`} disabled={i === 0 || over} onClick={() => setOut(out === id ? null : id)}>
            <span className="who__num">{s.people[id]?.shirt}</span>
            <span className="who__name">{name(id)}</span>
            <span className="who__bar">
              <span style={{ width: `${energy(id)}%` }} className={energy(id) < 45 ? "is-low" : energy(id) < 70 ? "is-mid" : ""} />
            </span>
            <span className="who__pct">{energy(id)}</span>
          </button>
        ))}
        <span className="eyebrow">Benk</span>
        {bench.map((id) => (
          <button
            key={id}
            className={`who who--bench${out ? " is-target" : ""}`}
            disabled={!out || over}
            onClick={() => {
              if (!out) return;
              order(s, { type: "sub", off: out, on: id }, `${name(id)} inn for ${name(out)}`);
              setOut(null);
            }}
          >
            <span className="who__num">{s.people[id]?.shirt}</span>
            <span className="who__name">{name(id)}</span>
            <span className="who__bar">
              <span style={{ width: `${energy(id)}%` }} />
            </span>
            <span className="who__pct">{energy(id)}</span>
          </button>
        ))}
        {pendingSubs.map((p) => (
          <p key={p.on} className="ctrl__pending">
            Bytte klart: {name(p.on)} inn for {name(p.off)} ({clock(from)})
          </p>
        ))}
        <p className="muted small">Bytter er flygende og ubegrensede. Spillere henter seg inn på benken.</p>
      </div>
      <div className="ctrl__squad">
        <span className="eyebrow">Spillerinstrukser</span>
        <OrdersEditor
          players={[...team.onPitch.slice(1), ...team.bench].map((id) => person(s.people, id))}
          opponents={s.state.teams[s.mySide === "home" ? "away" : "home"].onPitch.slice(1).map((id) => person(s.people, id))}
          orders={wanted.orders ?? {}}
          benchFrom={team.onPitch.length - 1}
          disabled={over}
          onChange={(orders) => order(s, { type: "tactics", tactics: { orders } }, "Spillerinstrukser endret")}
        />
      </div>
    </div>
  );
}

export function person(people: Record<string, PersonInfo>, id: string): OrderPerson {
  return { id, name: people[id]?.name ?? id, shirt: people[id]?.shirt ?? 0 };
}

// ---------------------------------------------------------------------------
// Other matches in the round

function RoundBoard({ s, world, t }: { s: LiveSession; world: World; t: number }) {
  const live = [
    { home: s.input.home.id, away: s.input.away.id, score: scoreAt(s.state.events, t) },
    ...s.others.map((o) => ({ home: o.input.home.id, away: o.input.away.id, score: scoreAt(o.result.events, t) })),
  ];
  const table = computeTable(world, live.map((m) => ({ home: m.home, away: m.away, score: [m.score.home, m.score.away] as [number, number] })));
  const name = (id: string) => clubOf(world, id).short;
  return (
    <div className="round">
      <span className="eyebrow">Runde {s.round + 1} · direkte</span>
      {live.map((m, i) => (
        <div key={m.home} className={`round__m${i === 0 ? " is-mine" : ""}`}>
          <span>{name(m.home)}</span>
          <b>
            {m.score.home}–{m.score.away}
          </b>
          <span>{name(m.away)}</span>
        </div>
      ))}
      <span className="eyebrow round__th">Tabell nå</span>
      <ol className="mini">
        {table.map((r, i) => (
          <li key={r.id} className={`${r.me ? "is-me" : ""}${i < 2 ? " is-up" : ""}${i > 7 ? " is-down" : ""}`}>
            <span>{i + 1}</span>
            <span>
              {r.name} {r.ai && <i className="ai-badge">KI</i>}
            </span>
            <span className="muted">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</span>
            <b>{r.pts}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Replay player (summary or the whole match)

function useReplaySource(timeline: Timeline, colors: Record<Side, string>, people: Record<string, PersonInfo>, clips: Clip[] | null, speed: number, playing: boolean, scene?: MatchScene) {
  const src = useRef<PitchSource | null>(null);
  const clockRef = useRef({ start: performance.now(), base: 0 });
  const [, force] = useState(0);
  useEffect(() => {
    clockRef.current = { start: performance.now(), base: 0 };
  }, [clips, timeline]);
  useEffect(() => {
    const c = clockRef.current;
    const elapsed = (performance.now() - c.start) * (playingPrev.current ? speedPrev.current : 0);
    clockRef.current = { start: performance.now(), base: c.base + elapsed };
    speedPrev.current = speed;
    playingPrev.current = playing;
    force((x) => x + 1);
  }, [speed, playing]);
  const speedPrev = useRef(speed);
  const playingPrev = useRef(playing);
  const elapsed = () => clockRef.current.base + (playingPrev.current ? (performance.now() - clockRef.current.start) * speedPrev.current : 0);
  const time = () => {
    const e = elapsed();
    if (!clips) return Math.min(MATCH_LENGTH_MS, e);
    let left = e;
    for (const c of clips) {
      const len = c.to - c.from;
      if (left < len) return c.from + left;
      left -= len;
    }
    const last = clips[clips.length - 1];
    return last ? last.to : 0;
  };
  src.current = { timeline, time, colors, people, scene };
  return { src, time, elapsed, restart: () => (clockRef.current = { start: performance.now(), base: 0 }) };
}

function ReplayPlayer({ events, lineups, people, colors, names, clips, scene, onClose }: { events: MatchEvent[]; lineups: Record<Side, string[]>; people: Record<string, PersonInfo>; colors: Record<Side, string>; names: Record<Side, string>; clips: Clip[] | null; scene?: MatchScene; onClose: () => void }) {
  const timeline = useMemo(() => new Timeline(events, lineups, people), [events, lineups, people]);
  const [speed, setSpeedState] = useState(clips ? 1 : 4);
  const [playing, setPlaying] = useState(true);
  const { src, time } = useReplaySource(timeline, colors, people, clips, speed, playing, scene);
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT(time()), 150);
    return () => clearInterval(id);
  });
  const total = clips ? clipsLength(clips) : MATCH_LENGTH_MS;
  const clip = clips?.find((c) => t >= c.from && t <= c.to);
  const ids = timeline.shapeAt(t).onPitch;
  const allIds = useMemo(() => {
    const set = { home: new Set<string>(lineups.home), away: new Set<string>(lineups.away) };
    for (const e of events) if (e.type === "substitution") set[e.side].add(e.on);
    return { home: [...set.home], away: [...set.away] };
  }, [events, lineups]);
  void ids;
  return (
    <div className="replay">
      <Scoreboard names={names} colors={colors} score={scoreAt(events, t)} t={t} label={clips ? "Sammendrag" : "Reprise"}>
        {!clips && (
          <div className="speed">
            {SPEEDS.map((x) => (
              <button key={x} className={x === speed ? "is-on" : ""} onClick={() => setSpeedState(x)}>
                {x}×
              </button>
            ))}
          </div>
        )}
        <button className="btn btn--ghost btn--s" onClick={() => setPlaying(!playing)}>
          {playing ? "Pause" : "Spill"}
        </button>
        <button className="btn btn--ghost btn--s" onClick={onClose}>
          Lukk
        </button>
      </Scoreboard>
      <div className="replay__pitch">
        <PitchWithIds src={src} timeline={timeline} t={t} all={allIds} />
        {clip && (
          <div className="caption">
            <b>{clip.kind === "goal" ? "Mål" : clip.kind === "save" ? "Redning" : "Sjanse"}</b> {people[clip.by]?.name} · {names[clip.side]} · {clock(clip.at)}
          </div>
        )}
      </div>
      <div className="replay__bar">
        <span style={{ width: `${Math.min(100, (clips ? elapsedOf(clips, t) : t) / total * 100)}%` }} />
      </div>
    </div>
  );
}

function elapsedOf(clips: Clip[], t: number): number {
  let sum = 0;
  for (const c of clips) {
    if (t >= c.to) sum += c.to - c.from;
    else if (t >= c.from) return sum + (t - c.from);
  }
  return sum;
}

/** Pitch that keeps every player who appears in the match mounted, hiding those not on the pitch. */
function PitchWithIds({ src, timeline, t, all, mySide }: { src: React.RefObject<PitchSource | null>; timeline: Timeline; t: number; all: Record<Side, string[]>; mySide?: Side }) {
  const on = timeline.shapeAt(t).onPitch;
  const ids = { home: on.home, away: on.away };
  void all;
  return <MatchView source={src} ids={ids} mySide={mySide} />;
}

// ---------------------------------------------------------------------------
// Result

function StatRow({ label, home, away, fmt = (x: number) => String(x) }: { label: string; home: number; away: number; fmt?: (x: number) => string }) {
  const total = home + away || 1;
  return (
    <div className="srow2">
      <b>{fmt(home)}</b>
      <div className="srow2__mid">
        <span>{label}</span>
        <div className="srow2__bar">
          <i style={{ width: `${(home / total) * 100}%` }} />
        </div>
      </div>
      <b>{fmt(away)}</b>
    </div>
  );
}

export interface ResultProps {
  input: MatchInput;
  result: MatchResult;
  mySide: Side;
  names: Record<Side, string>;
  colors: Record<Side, string>;
  people: Record<string, PersonInfo>;
  kind: "liga" | "trening" | "cup" | "reprise";
  onAgain?: () => void;
}

export function ResultView({ input, result, mySide, names, colors, people, kind, onAgain }: ResultProps) {
  const { world } = useWorld();
  const scene = useMemo(() => sceneFor(world, input.home.id, input.away.id), [world, input.home.id, input.away.id]);
  const [mode, setMode] = useState<"none" | "summary" | "full">("none");
  const lineups = useMemo(() => ({ home: input.home.lineup, away: input.away.lineup }), [input]);
  const grades = useMemo(() => matchGrades(result.events, lineups), [result, lineups]);
  const motm = manOfTheMatch(grades, result.events);
  const clips = useMemo(() => pickHighlights(result.events), [result]);
  const why = useMemo(() => (result.energy && Object.keys(result.energy).length ? explainMatch(input, result, mySide) : []), [input, result, mySide]);
  const st = result.stats;
  const poss = st.home.possessionMs + st.away.possessionMs || 1;
  const my = result.score[mySide];
  const their = result.score[other(mySide)];
  const verdict = my > their ? "Seier" : my < their ? "Tap" : "Uavgjort";
  const goals = result.events.filter((e) => e.type === "goal") as Extract<MatchEvent, { type: "goal" }>[];

  if (mode !== "none") {
    return <ReplayPlayer events={result.events} lineups={lineups} people={people} colors={colors} names={names} clips={mode === "summary" ? clips : null} scene={scene} onClose={() => setMode("none")} />;
  }

  return (
    <div className="result">
      <section className="result__hero panel">
        <span className={`verdict verdict--${verdict === "Seier" ? "w" : verdict === "Tap" ? "l" : "d"}`}>{verdict}</span>
        <div className="result__score">
          <div>
            <i style={{ background: colors.home }} />
            <b>{names.home}</b>
          </div>
          <strong>
            {result.score.home}–{result.score.away}
          </strong>
          <div>
            <b>{names.away}</b>
            <i style={{ background: colors.away }} />
          </div>
        </div>
        <div className="result__goals">
          {(["home", "away"] as const).map((side) => (
            <ul key={side}>
              {goals
                .filter((g) => g.side === side)
                .map((g, i) => (
                  <li key={i}>
                    {people[g.by]?.name} <span className="muted">{clock(g.t)}</span>
                  </li>
                ))}
            </ul>
          ))}
        </div>
        <div className="result__actions">
          <button className="cta" onClick={() => setMode("summary")}>
            Se sammendrag · {Math.round(clipsLength(clips) / 1000)} sek
          </button>
          <button className="btn btn--ghost" onClick={() => setMode("full")}>
            Se hele kampen
          </button>
          {kind === "trening" && onAgain && (
            <button className="btn btn--ghost" onClick={onAgain}>
              Spill ny treningskamp
            </button>
          )}
          <Link href="/liga" className="btn btn--ghost">
            Til ligaen
          </Link>
        </div>
      </section>

      <section className="panel result__stats">
        <span className="eyebrow">Statistikk</span>
        <StatRow label="Ballbesittelse" home={Math.round((st.home.possessionMs / poss) * 100)} away={Math.round((st.away.possessionMs / poss) * 100)} fmt={(x) => `${x} %`} />
        <StatRow label="Skudd" home={st.home.shots} away={st.away.shots} />
        <StatRow label="Skudd på mål" home={st.home.onTarget} away={st.away.onTarget} />
        <StatRow label="Forventede mål (xG)" home={Math.round(st.home.xg * 10) / 10} away={Math.round(st.away.xg * 10) / 10} fmt={(x) => x.toFixed(1).replace(".", ",")} />
        <StatRow label="Ballvinn høyt" home={st.home.turnoversWonHigh} away={st.away.turnoversWonHigh} />
        <StatRow label="Kontringer" home={st.home.counters} away={st.away.counters} />
        <StatRow label="Lange baller vunnet" home={st.home.longBallsWon} away={st.away.longBallsWon} />
      </section>

      {why.length > 0 && (
        <section className="panel result__why">
          <span className="eyebrow">Hvorfor det gikk som det gikk</span>
          <ul>
            {why.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel result__grades">
        <span className="eyebrow">Karakterer · {names[mySide]}</span>
        {Object.entries(grades)
          .filter(([id]) => input[mySide].players.some((p) => p.id === id))
          .sort((a, b) => b[1] - a[1])
          .map(([id, g]) => (
            <div key={id} className="grow">
              <span className="who__num">{people[id]?.shirt}</span>
              <span>
                {people[id]?.name}
                {id === motm && <em className="motm">Kampens spiller</em>}
              </span>
              <span className="muted small">{result.energy[id] !== undefined ? `${result.energy[id]} % energi` : ""}</span>
              <b className={`grade grade--${g >= 7.5 ? "hi" : g >= 5.5 ? "mid" : "lo"}`}>{g.toFixed(1).replace(".", ",")}</b>
            </div>
          ))}
        {motm && !input[mySide].players.some((p) => p.id === motm) && (
          <p className="muted small">Kampens spiller: {people[motm]?.name} ({names[other(mySide)]}).</p>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Live match

function LiveView({ s, world, onAgain }: { s: LiveSession; world: World; onAgain: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 200);
    const off = onSessionChange(() => tick((x) => x + 1));
    return () => {
      clearInterval(id);
      off();
    };
  }, []);
  const src = useRef<PitchSource | null>(null);
  src.current = {
    get timeline() {
      return s.timeline;
    },
    time: () => sync(s),
    colors: s.colors,
    people: s.people,
    scene: sceneFor(world, s.input.home.id, s.input.away.id),
  } as PitchSource;

  const t = sync(s);
  const over = isOver(s, t);
  if (over) {
    const result = s.state.finished ? (s as LiveSession & { _result?: MatchResult })._result ?? { events: s.state.events, score: s.state.score, stats: { home: s.state.teams.home.stats, away: s.state.teams.away.stats }, energy: energyOf(s) } : null;
    if (result) return <ResultView input={s.input} result={result} mySide={s.mySide} names={s.names} colors={s.colors} people={s.people} kind={s.kind} onAgain={onAgain} />;
  }
  const shape = s.timeline.shapeAt(t);
  const score = scoreAt(s.state.events, t);
  const lines = feedFrom(s.state.events, s.people, s.names, t);
  const held = t === HALF_LENGTH_MS && s.clock.halfHeld && performance.now() < s.clock.wallStart;

  return (
    <div className="live">
      <Scoreboard names={s.names} colors={s.colors} score={score} t={t} label={held ? "Pause" : phase(t, false)}>
        <div className="speed" title="1× er ekte tid: fem minutter">
          {SPEEDS.map((x) => (
            <button key={x} className={x === s.clock.speed ? "is-on" : ""} onClick={() => setSpeed(s, x)}>
              {x}×
            </button>
          ))}
        </div>
        {s.kind === "trening" && (
          <button className="btn btn--ghost btn--s" onClick={() => setPaused(s, !s.clock.paused)}>
            {s.clock.paused ? "Fortsett" : "Pause"}
          </button>
        )}
        <button className="btn btn--ghost btn--s" onClick={() => finishNow(s)} title="Resten spilles med lagret taktikk">
          Hopp til slutt
        </button>
      </Scoreboard>

      <div className="live__grid">
        <div className="live__main">
          <div className="live__pitch">
            <MatchView source={src} ids={shape.onPitch} mySide={s.mySide} />
            {held && <div className="caption caption--center">Pause · andre omgang starter straks</div>}
          </div>
          <div className="panel live__feed">
            <span className="eyebrow">Hendelser</span>
            <Feed lines={lines} colors={s.colors} />
          </div>
        </div>
        <aside className="live__side">
          <section className="panel">
            <Controls s={s} />
          </section>
          {s.kind === "liga" && (
            <section className="panel">
              <RoundBoard s={s} world={world} t={t} />
            </section>
          )}
          {s.kind === "trening" && <p className="muted small live__note">Treningskamp: teller ikke, og ingen form brukes opp.</p>}
        </aside>
      </div>
    </div>
  );
}

function energyOf(s: LiveSession): Record<string, number> {
  const out: Record<string, number> = {};
  for (const team of Object.values(s.state.teams)) for (const [id, e] of team.energy) out[id] = Math.round(e * 100);
  return out;
}

// ---------------------------------------------------------------------------
// Stored match (from the league page)

function StoredView({ world, id }: { world: World; id: string }) {
  const rec = findRecord(world, id);
  if (!rec?.replay) {
    return (
      <div className="panel empty">
        <p>Denne kampen er ikke lagret i full lengde lenger. Bare de to siste rundene kan ses på nytt.</p>
        <Link href="/liga" className="btn btn--ghost">
          Til ligaen
        </Link>
      </div>
    );
  }
  const H = clubOf(world, rec.home);
  const A = clubOf(world, rec.away);
  const people: Record<string, PersonInfo> = {};
  const map = { K: "GK", FO: "DEF", MB: "MID", SP: "FWD" } as const;
  for (const [pid, p] of Object.entries(rec.replay.people)) people[pid] = { name: p.name, shirt: p.shirt, position: map[p.pos] };
  const mySide: Side = rec.away === world.myId ? "away" : "home";
  const input = {
    home: { id: H.id, name: H.name, lineup: rec.replay.lineups.home, bench: rec.replay.bench.home, players: H.players.map((p) => ({ id: p.id, name: p.name, age: p.age, position: map[p.pos], ratings: { shooting: 50, passing: 50, defending: 50, pace: 50, stamina: 50, goalkeeping: 50 } })), tactics: H.tactics },
    away: { id: A.id, name: A.name, lineup: rec.replay.lineups.away, bench: rec.replay.bench.away, players: A.players.map((p) => ({ id: p.id, name: p.name, age: p.age, position: map[p.pos], ratings: { shooting: 50, passing: 50, defending: 50, pace: 50, stamina: 50, goalkeeping: 50 } })), tactics: A.tactics },
    seed: rec.id,
  } satisfies MatchInput;
  const zero = { shots: 0, onTarget: 0, xg: 0, possessionMs: 0, turnoversWonHigh: 0, counters: 0, longBallsWon: 0, longBallsLost: 0 };
  const result: MatchResult = { events: rec.replay.events, score: { home: rec.score[0], away: rec.score[1] }, stats: rec.replay.stats ?? { home: zero, away: zero }, energy: {} };
  const colors = { home: H.color, away: A.color === H.color ? "#e9ebee" : A.color };
  return <ResultView input={input} result={result} mySide={mySide} names={{ home: H.name, away: A.name }} colors={colors} people={people} kind="reprise" />;
}

// ---------------------------------------------------------------------------

export function MatchScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const { world } = useWorld();
  const asked = params.get("modus");
  // A cup tie that is due comes before the next league round.
  const modus = asked === "trening" ? "trening" : asked === "cup" || (asked === "liga" && cupDue(world) >= 0) ? "cup" : asked === "liga" ? "liga" : null;
  const opp = Number(params.get("mot") ?? 1);
  const vis = params.get("vis");
  const [s, setS] = useState<LiveSession | null>(() => getSession());
  const [speed] = useState(4);

  useEffect(() => onSessionChange(() => setS(getSession())), []);

  const start = (kind: "liga" | "trening" | "cup") => {
    const args = kind === "liga" ? leagueSession(world, speed) : kind === "cup" ? cupSession(world, speed) : trainingSession(world, opp, speed);
    if (args) setS(startSession(args));
  };

  useEffect(() => {
    if (vis) return;
    const cur = getSession();
    if (cur && !cur.applied && !cur.state.finished) return; // a match is already running: show it
    if (!modus) return;
    const wantKey = modus === "liga" ? `liga-${world.season}-${world.round}` : modus === "cup" ? `cup-${world.season}-${cupDue(world)}` : `trening-${world.trainingPlayed}-${opp}`;
    if (cur && cur.key === wantKey) return;
    if (cur && cur.applied && cur.kind === modus && modus === "trening") return; // showing a finished friendly
    if (modus === "liga" && (world.round >= ROUNDS || !myFixture(world))) return;
    if (modus === "cup" && cupDue(world) < 0) return;
    start(modus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vis, modus]);

  if (vis) return <main className="page match"><StoredView world={world} id={vis} /></main>;

  if (!s) {
    return (
      <main className="page match">
        <div className="panel empty">
          <h1 className="display">Ingen kamp pågår</h1>
          <p className="muted">Start en treningskamp, eller spill neste ligakamp fra ligasiden.</p>
          <div className="row">
            <Link href="/trening" className="btn btn--ghost">
              Treningskamp
            </Link>
            <Link href="/liga" className="btn btn--ghost">
              Liga
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page match">
      <LiveView
        key={s.key}
        s={s}
        world={world}
        onAgain={() => {
          router.replace(`/kamp?modus=trening&mot=${opp}`);
          setTimeout(() => start("trening"), 0);
        }}
      />
    </main>
  );
}

export { TRAINING };
