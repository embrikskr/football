"use client";

import { teamColor } from "@/ui/kit/look";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { FORMATIONS, MATCH_LENGTH_MS, PRESSES, STYLES, TEMPOS, type MatchEvent, type MatchInput, type MatchResult, type Position, type Side, type Tactics } from "@/engine/types";
import { club as clubOf, computeTable, myFixture } from "@/game/league";
import { PRESS_LABEL, STYLE_LABEL, TEMPO_LABEL } from "@/game/players";
import type { World } from "@/game/types";
import { api, type LiveAnswer, type LiveMine } from "@/ui/online/api";
import { kickoffLabel, untilLabel } from "@/ui/online/time";
import { useWorld } from "@/ui/state/world";
import { cupTieFor, nextCupRound } from "@/game/cupDraw";
import { Crest } from "@/ui/kit/art";
import { Choice, Feed, feedFrom, person, phase, PRESS_SHORT, ResultView, Scoreboard, STYLE_SHORT, TEMPO_SHORT } from "./MatchScreen";
import { OrdersEditor } from "./Orders";
import { type PitchSource } from "./Pitch";
import { sceneFor } from "./place";
import { MatchView } from "./MatchView";
import { clock, scoreAt, Timeline, type PersonInfo } from "./replay";
import { colours, people as peopleOf } from "./setup";
import "./match.css";
import "@/ui/online/online.css";

/** How far behind the server's clock the picture runs, so new events are always there in time. */
const DELAY_MS = 2_500;
const POLL_MS = 2_000;

type Answer = LiveAnswer & { at: number };

/**
 * A league match in the online league. Everyone watches the same match: the
 * server sends the events up to now, and orders count from the next 15 s.
 */
export function OnlineMatch() {
  const { world, online } = useWorld();
  const [a, setA] = useState<Answer | null>(null);
  const [err, setErr] = useState("");
  const [doneId, setDoneId] = useState<string | null>(null);
  const busy = useRef(false);
  const last = useRef<{ id: string; round: number } | null>(null);
  const take = (r: LiveAnswer) => {
    // The server moves to the next round right after full time, so remember
    // the match we were watching and show its result.
    const prev = last.current;
    if (r.status === "finished" && r.match) setDoneId(r.match.id);
    else if (prev && r.status === "waiting" && (!r.match || r.match.id !== prev.id)) setDoneId(prev.id);
    if (r.match && r.status === "live") last.current = { id: r.match.id, round: r.match.round };
    setA({ ...r, at: performance.now() });
  };

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const r = await api.live();
        if (!stop) {
          take(r);
          setErr("");
        }
      } catch (e) {
        if (!stop) setErr((e as Error).message);
      } finally {
        busy.current = false;
      }
    };
    void poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);

  const send = async (command: LiveMine["pending"][number]["command"]) => {
    try {
      take(await api.order(command));
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  if (!a) return <main className="page match"><div className="panel empty"><p className="muted">{err || "Henter kampen …"}</p></div></main>;
  const w = a.world ?? world;
  if (doneId) return <StoredOnline world={w} id={doneId} kind="liga" />;
  if (a.status === "waiting" || !a.match) {
    const kick = a.match?.kickoffAt ?? ("kickoffAt" in a ? a.kickoffAt : null) ?? online?.league.kickoffs[w.round] ?? null;
    const now = a.match?.now ?? ("now" in a ? a.now : Date.now() + (online?.offset ?? 0));
    return <Waiting world={w} kickoffAt={kick} serverNow={now} at={a.at} cup={"cup" in a && !!a.cup} />;
  }
  return <Live world={w} answer={a} send={send} err={err} />;
}

function Waiting({ world, kickoffAt, serverNow, at, cup }: { world: World; kickoffAt: number | null; serverNow: number; at: number; cup?: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const ci = nextCupRound(world);
  const tie = cup && ci >= 0 ? cupTieFor(world, ci, world.myId) : null;
  const fx = tie ? { home: tie.home, away: tie.away } : myFixture(world);
  const now = serverNow + (performance.now() - at);
  if (!fx || !kickoffAt) {
    return (
      <main className="page match">
        <div className="panel empty">
          <h1 className="display">Sesongen er ferdig</h1>
          <p className="muted">Neste sesong settes opp av seg selv.</p>
          <Link href="/liga" className="btn btn--ghost">
            Til ligaen
          </Link>
        </div>
      </main>
    );
  }
  const H = clubOf(world, fx.home);
  const A = clubOf(world, fx.away);
  return (
    <main className="page match">
      <section className="panel wait">
        <span className="eyebrow">
          {tie ? `${world.cup!.name} · ${world.cup!.rounds[ci]!.name}` : `Runde ${world.round + 1}`} · avspark {kickoffLabel(kickoffAt)}
        </span>
        <div className="wait__teams">
          <Crest short={H.short} primary={H.color} size={48} />
          <span>
            {H.name} – {A.name}
          </span>
          <Crest short={A.short} primary={A.color} size={48} />
        </div>
        <div className="wait__clock">{untilLabel(kickoffAt - now)}</div>
        <p className="muted">Kampen starter av seg selv på avspark. Den lagrede taktikken din brukes, og du kan endre den underveis her.</p>
        <div className="row">
          <Link href="/taktikk" className="btn btn--ghost btn--s">
            Endre taktikk
          </Link>
          <Link href="/stall" className="btn btn--ghost btn--s">
            Velg lag
          </Link>
        </div>
      </section>
    </main>
  );
}

function useMatchData(world: World, m: NonNullable<Answer["match"]>) {
  return useMemo(() => {
    const H = clubOf(world, m.home);
    const A = clubOf(world, m.away);
    return {
      people: peopleOf(world.clubs),
      colors: colours(teamColor(H), teamColor(A)),
      names: { home: H.name, away: A.name },
    };
  }, [world, m.home, m.away]);
}

function Live({ world, answer, send, err }: { world: World; answer: Answer; send: (c: LiveMine["pending"][number]["command"]) => void; err: string }) {
  const m = answer.match!;
  const { people, colors, names } = useMatchData(world, m);
  const timeline = useMemo(() => new Timeline(m.events, m.lineups, people), [m.events, m.lineups, people]);
  const showTime = () => Math.max(0, Math.min(m.elapsed, MATCH_LENGTH_MS, m.elapsed + (performance.now() - answer.at) - DELAY_MS));
  const src = useRef<PitchSource | null>(null);
  src.current = { timeline, time: showTime, colors, people, scene: sceneFor(world, m.home, m.away) };
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, []);
  const t = showTime();
  const shape = timeline.shapeAt(t);
  const score = scoreAt(m.events, t);
  const lines = feedFrom(m.events, people, names, t);
  const mySide: Side | undefined = m.mine?.side;

  return (
    <div className="page match">
      <div className="live">
        <Scoreboard names={names} colors={colors} score={score} t={t} label={phase(t, false)}>
          <span className="live__badge">Direkte</span>
        </Scoreboard>
        <div className="live__grid">
          <div className="live__main">
            <div className="live__pitch">
              <MatchView source={src} ids={shape.onPitch} mySide={mySide} />
            </div>
            <div className="panel live__feed">
              <span className="eyebrow">Hendelser</span>
              <Feed lines={lines} colors={colors} />
            </div>
          </div>
          <aside className="live__side">
            {m.mine && (
              <section className="panel">
                <OnlineControls mine={m.mine} people={people} opponents={opponentsOnPitch(m.events, m.lineups[m.mine.side === "home" ? "away" : "home"], m.mine.side === "home" ? "away" : "home")} send={send} err={err} />
              </section>
            )}
            <section className="panel">
              <Board world={world} answer={answer} t={t} />
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

/** The opponent's outfield players on the pitch now, from the lineup and the substitutions so far. */
function opponentsOnPitch(events: readonly MatchEvent[], lineup: string[], side: Side): string[] {
  const on = [...lineup];
  for (const e of events) if (e.type === "substitution" && e.side === side) on[on.indexOf(e.off)] = e.on;
  return on.slice(1);
}

function OnlineControls({ mine, people, opponents, send, err }: { mine: LiveMine; people: Record<string, PersonInfo>; opponents: string[]; send: (c: LiveMine["pending"][number]["command"]) => void; err: string }) {
  const [out, setOut] = useState<string | null>(null);
  const wanted: Tactics = { ...mine.tactics };
  for (const p of mine.pending) if (p.command.type === "tactics") Object.assign(wanted, p.command.tactics);
  const subs = mine.pending.flatMap((p) => (p.command.type === "sub" ? [p.command] : []));
  const onPitch = mine.onPitch.filter((id) => !subs.some((s) => s.off === id));
  const bench = mine.bench.filter((id) => !subs.some((s) => s.on === id));
  const name = (id: string) => people[id]?.name ?? id;
  const energy = (id: string) => mine.energy[id] ?? 100;
  const change = (k: keyof Tactics, v: string) => send({ type: "tactics", tactics: { [k]: v } as Partial<Tactics> });
  const waiting = mine.pending.length > 0;
  return (
    <div className="ctrl">
      <div className="ctrl__head">
        <span className="eyebrow">Kampstyring</span>
        <span className={`ctrl__when${waiting ? " is-wait" : ""}`}>{waiting ? `Gjelder fra ${clock(mine.appliesFrom)}` : "Endringer gjelder fra neste 15 sekunder"}</span>
      </div>
      <Choice label="Formasjon" options={FORMATIONS} value={wanted.formation} labels={Object.fromEntries(FORMATIONS.map((f) => [f, f])) as Record<string, string>} onPick={(v) => change("formation", v)} />
      <Choice label="Press" options={PRESSES} value={wanted.press} labels={PRESS_SHORT} onPick={(v) => change("press", v)} />
      <Choice label="Pasninger" options={STYLES} value={wanted.style} labels={STYLE_SHORT} onPick={(v) => change("style", v)} />
      <Choice label="Tempo" options={TEMPOS} value={wanted.tempo} labels={TEMPO_SHORT} onPick={(v) => change("tempo", v)} />
      <div className="ctrl__squad">
        <span className="eyebrow">På banen {out ? "· velg hvem som skal inn" : "· trykk for å bytte"}</span>
        {onPitch.map((id, i) => (
          <button key={id} className={`who${out === id ? " is-sel" : ""}`} disabled={i === 0} onClick={() => setOut(out === id ? null : id)}>
            <span className="who__num">{people[id]?.shirt}</span>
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
            disabled={!out}
            onClick={() => {
              if (!out) return;
              send({ type: "sub", off: out, on: id });
              setOut(null);
            }}
          >
            <span className="who__num">{people[id]?.shirt}</span>
            <span className="who__name">{name(id)}</span>
            <span className="who__bar">
              <span style={{ width: `${energy(id)}%` }} />
            </span>
            <span className="who__pct">{energy(id)}</span>
          </button>
        ))}
        {subs.map((p) => (
          <p key={p.on} className="ctrl__pending">
            Bytte klart: {name(p.on)} inn for {name(p.off)} ({clock(mine.appliesFrom)})
          </p>
        ))}
        {err && <p className="login__err">{err}</p>}
        <p className="muted small">
          {PRESS_LABEL[wanted.press]} · {STYLE_LABEL[wanted.style]} · {TEMPO_LABEL[wanted.tempo]}. Bytter er flygende og ubegrensede.
        </p>
      </div>
      <div className="ctrl__squad">
        <span className="eyebrow">Spillerinstrukser</span>
        <OrdersEditor
          players={[...mine.onPitch.slice(1), ...mine.bench].map((id) => person(people, id))}
          opponents={opponents.map((id) => person(people, id))}
          orders={wanted.orders ?? {}}
          benchFrom={mine.onPitch.length - 1}
          onChange={(orders) => send({ type: "tactics", tactics: { orders } })}
        />
      </div>
    </div>
  );
}

function Board({ world, answer, t }: { world: World; answer: Answer; t: number }) {
  const m = answer.match!;
  const live = [{ home: m.home, away: m.away, score: scoreAt(m.events, t) }, ...(answer.others ?? [])];
  const table = computeTable(world, live.map((x) => ({ home: x.home, away: x.away, score: [x.score.home, x.score.away] as [number, number] })));
  const short = (id: string) => clubOf(world, id).short;
  return (
    <div className="round">
      <span className="eyebrow">{m.round >= 100 ? `${world.cup?.name ?? "Cup"} · ${world.cup?.rounds[m.round - 100]?.name ?? ""}` : `Runde ${m.round + 1}`} · direkte</span>
      {live.map((x, i) => (
        <div key={x.home} className={`round__m${i === 0 ? " is-mine" : ""}`}>
          <span>{short(x.home)}</span>
          <b>
            {x.score.home}–{x.score.away}
          </b>
          <span>{short(x.away)}</span>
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

/** A finished online match, fetched from the server with full player data. */
export function StoredOnline({ world, id, kind = "reprise" }: { world: World; id: string; kind?: "liga" | "reprise" }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.replay>> | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let stop = false;
    const load = () =>
      api
        .replay(id)
        .then((r) => !stop && setData(r))
        .catch((e: Error) => {
          if (stop) return;
          setErr(e.message);
          // The round may still be closing on the server; try again shortly.
          setTimeout(load, 4000);
        });
    load();
    return () => {
      stop = true;
    };
  }, [id]);
  if (!data) return <main className="page match"><div className="panel empty"><p className="muted">{err ? "Kampen gjøres ferdig …" : "Henter kampen …"}</p></div></main>;
  const H = clubOf(world, data.home);
  const A = clubOf(world, data.away);
  const firstTactics = (side: Side) => (data.result.events.find((e) => e.type === "tactics" && e.side === side) as { tactics: Tactics } | undefined)?.tactics ?? (side === "home" ? H.tactics : A.tactics);
  const people: Record<string, PersonInfo> = {};
  for (const [pid, p] of Object.entries(data.people)) people[pid] = { name: p.name, shirt: p.shirt, position: p.position as Position };
  const input: MatchInput = {
    home: { id: H.id, name: H.name, lineup: data.lineups.home, bench: data.bench.home, players: data.players.home, tactics: firstTactics("home") },
    away: { id: A.id, name: A.name, lineup: data.lineups.away, bench: data.bench.away, players: data.players.away, tactics: firstTactics("away") },
    seed: "",
  };
  const result: MatchResult = data.result;
  const mySide: Side = data.away === world.myId ? "away" : "home";
  return (
    <main className="page match">
      <ResultView input={input} result={result} mySide={mySide} names={{ home: H.name, away: A.name }} colors={colours(teamColor(H), teamColor(A))} people={people} kind={kind} />
    </main>
  );
}
