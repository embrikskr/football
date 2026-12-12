"use client";

import Link from "next/link";
import { CUP_AFTER, cupDue, cupTieFor, finishLocal, nextCupRound, playCupRound } from "@/game/cup";
import { club as clubOf } from "@/game/league";
import { dayLabel, roundDate } from "@/game/schedule";
import type { CupTie, World } from "@/game/types";
import { Crest } from "@/ui/kit/art";
import { AiBadge, Panel, Sticker } from "@/ui/kit/ui";
import { kickoffLabel } from "@/ui/online/time";
import { getSession } from "@/ui/match/session";
import { useWorld } from "@/ui/state/world";

/** Saturday after a league round, for the local game. */
export function cupDayLabel(w: World, i: number): string {
  const d = roundDate(w.seasonStart, CUP_AFTER[i]!);
  while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
  return `${dayLabel(d)} 13:00`;
}

export function cupWhen(w: World, i: number, online: boolean): string {
  const k = w.cup?.rounds[i]?.kickoff;
  return online && k ? kickoffLabel(k) : cupDayLabel(w, i);
}

function Tie({ w, t }: { w: World; t: CupTie }) {
  const name = (id: string) => clubOf(w, id).name;
  const ai = (id: string) => clubOf(w, id).ai;
  const mine = t.home === w.myId || t.away === w.myId;
  const side = (id: string, goals?: number) => (
    <span className={`tie__team${t.winner === id ? " is-win" : ""}${t.winner && t.winner !== id ? " is-out" : ""}${id === w.myId ? " is-me" : ""}`}>
      <span>
        {name(id)} {ai(id) && <AiBadge />}
      </span>
      <b>{goals ?? ""}</b>
    </span>
  );
  const body = (
    <>
      {side(t.home, t.score?.[0])}
      {side(t.away, t.score?.[1])}
      {t.pens && (
        <small className="tie__pens">
          {t.pens[0]}–{t.pens[1]} på straffer
        </small>
      )}
    </>
  );
  if (t.score && (t.replay || t.stored)) {
    return (
      <Link href={`/kamp?vis=${t.id}`} className={`tie${mine ? " tie--mine" : ""}`}>
        {body}
      </Link>
    );
  }
  return <div className={`tie${mine ? " tie--mine" : ""}`}>{body}</div>;
}

/** The whole cup: the road from the first round to the final. */
export function CupPanel() {
  const { world, online } = useWorld();
  const cup = world.cup?.season === world.season ? world.cup : null;
  if (!cup) {
    return (
      <Panel eyebrow="Lørdagscup" title="Fjordcupen" className="rise">
        <p className="muted small">Cupen starter med neste sesong. Alle ti klubbene i divisjonen er med, og finalen spilles siste lørdag.</p>
      </Panel>
    );
  }
  const next = nextCupRound(world);
  const byes = cup.seeded.slice(0, 6);
  return (
    <Panel eyebrow={cup.winner ? `Vinner: ${clubOf(world, cup.winner).name}` : next >= 0 ? `${cup.rounds[next]!.name} · ${cupWhen(world, next, !!online)}` : "Lørdagscup"} title={cup.name} className="cup rise">
      <div className="cup__rounds">
        {cup.rounds.map((r, i) => (
          <div key={r.name} className={`cup__round${i === next ? " is-next" : ""}`}>
            <span className="eyebrow">{r.name}</span>
            {r.ties.length ? (
              r.ties.map((t) => <Tie key={t.id} w={world} t={t} />)
            ) : (
              <p className="muted small">{i === 1 ? `${byes.map((id) => clubOf(world, id).short).join(", ")} står over første runde.` : "Trekkes når runden før er spilt."}</p>
            )}
          </div>
        ))}
      </div>
      <p className="muted small">
        Utslagscup for alle ti klubbene. Uavgjort avgjøres på straffer. Vinneren får pokalen og {online ? "spillpenger" : "spillpenger"}, finalisten litt mindre. KI-klubber får aldri premier.
      </p>
    </Panel>
  );
}

/** Local game: the manager's cup tie, when it is next. Replaces the league card until it is played. */
export function CupNext() {
  const { world, setWorld } = useWorld();
  const i = cupDue(world);
  const t = i >= 0 ? cupTieFor(world, i, world.myId) : null;
  if (!t) return null;
  const live = getSession();
  const running = live && live.kind === "cup" && !live.applied;
  const H = clubOf(world, t.home);
  const A = clubOf(world, t.away);
  return (
    <section className="nextm rise">
      <Sticker tone="white">
        {world.cup!.name} · {world.cup!.rounds[i]!.name} · {cupDayLabel(world, i)}
      </Sticker>
      <div className="nextm__teams">
        <Crest short={H.short} primary={H.color} secondary="#ffffff" size={52} />
        <span className="nextm__vs">mot</span>
        <Crest short={A.short} primary={A.color} secondary="#ffffff" size={52} />
      </div>
      <b className="nextm__names">
        {H.name} – {A.name}
      </b>
      <div className="nextm__btns">
        <Link href={running ? "/kamp" : "/kamp?modus=cup"} className="btn btn--lime btn--s">
          {running ? "Tilbake til kampen" : "Se cupkampen direkte"}
        </Link>
        {!running && (
          <button className="btn btn--ghost btn--s" onClick={() => setWorld(finishLocal(world, (x) => playCupRound(x)))}>
            Spill uten å se
          </button>
        )}
      </div>
      <p className="muted small nextm__note">Cupkampen spilles før neste ligarunde. Taper du, er du ute. Uavgjort går til straffer.</p>
    </section>
  );
}
