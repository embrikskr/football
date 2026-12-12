"use client";

import Link from "next/link";
import { countdown, dayLabel, nextKickoff } from "./time";
import { CUP_AFTER, cupDue, cupTieFor, inCup, nextCupRound } from "@/game/cupDraw";
import { cupWhen } from "@/ui/screens/Cup";
import { passFor, tierOf } from "@/game/pass";
import { nf, useNow } from "@/ui/kit/ui";
import { club as clubOf, computeTable, myClub, myFixture } from "@/game/league";
import { tacticSummary } from "@/game/players";
import { roundDate } from "@/game/schedule";
import { ROUNDS, type World } from "@/game/types";
import { useWorld } from "@/ui/state/world";
import "./hub.css";

function NextCup({ now, world, i, kickAt }: { now: Date | null; world: World; i: number; kickAt?: number }) {
  const t = cupTieFor(world, i, world.myId)!;
  const me = myClub(world);
  const left = now && kickAt ? kickAt - now.getTime() : 0;
  return (
    <Link href="/kamp?modus=cup" className="hcard hcard--next">
      <div className="hcard__top">
        <span>
          {world.cup!.name} · {world.cup!.rounds[i]!.name.toLowerCase()}
        </span>
        <span suppressHydrationWarning>{cupWhen(world, i, !!kickAt)}</span>
      </div>
      <div className="next__teams">
        <span>{clubOf(world, t.home).name}</span>
        <span className="next__vs">mot</span>
        <span>{clubOf(world, t.away).name}</span>
      </div>
      <div className="next__clock" suppressHydrationWarning>
        {kickAt ? (left > 0 ? countdown(left) : "Direkte nå") : "Klar"}
      </div>
      <div className="hcard__foot">
        <span className="ok-dot" /> {tacticSummary(me.tactics)} · {kickAt ? "starter av seg selv på avspark" : "trykk for å spille nå"}
      </div>
    </Link>
  );
}

function NextMatch({ now, world, kickAt }: { now: Date | null; world: World; kickAt?: number }) {
  const fx = myFixture(world);
  const me = myClub(world);
  if (!fx || world.round >= ROUNDS) {
    return (
      <Link href="/liga" className="hcard hcard--next">
        <div className="hcard__top">
          <span>Sesong {world.season} er ferdig</span>
        </div>
        <div className="next__teams">
          <span>Start neste sesong</span>
        </div>
        <div className="hcard__foot">Opprykk, nedrykk og aldring skjer nå</div>
      </Link>
    );
  }
  const opp = clubOf(world, fx.side === "home" ? fx.away : fx.home);
  const at = kickAt ? new Date(kickAt) : roundDate(world.seasonStart, world.round);
  if (!kickAt) at.setHours(19, 0, 0, 0);
  const left = now ? at.getTime() - now.getTime() : 0;
  const live = !!kickAt && left <= 0;
  return (
    <Link href="/kamp?modus=liga" className="hcard hcard--next">
      <div className="hcard__top">
        <span>Neste kamp · runde {world.round + 1}</span>
        <span suppressHydrationWarning>{now ? dayLabel(now, at) : ""}</span>
      </div>
      <div className="next__teams">
        <span>{fx.side === "home" ? me.name : opp.name}</span>
        <span className="next__vs">mot</span>
        <span>{fx.side === "home" ? opp.name : me.name}</span>
      </div>
      <div className="next__clock" suppressHydrationWarning>
        {now && left > 0 ? countdown(left) : live ? "Direkte nå" : "Klar"}
      </div>
      <div className="hcard__foot">
        <span className="ok-dot" /> {tacticSummary(me.tactics)} · {kickAt ? (live ? "trykk for å se kampen" : "starter av seg selv på avspark") : "trykk for å spille nå"}
      </div>
    </Link>
  );
}

function LastMatch({ world }: { world: World }) {
  const last = [...world.results].reverse().find((r) => r.home === world.myId || r.away === world.myId);
  if (!last) {
    return (
      <Link href="/trening" className="hcard">
        <div className="hcard__top">
          <span>Siste kamp</span>
        </div>
        <div className="hcard__title">Ingen kamper ennå</div>
        <div className="hcard__foot">Test taktikken i en treningskamp</div>
      </Link>
    );
  }
  return (
    <Link href={last.replay ? `/kamp?vis=${last.id}` : "/liga"} className="hcard">
      <div className="hcard__top">
        <span>Siste kamp</span>
        <span>Se sammendrag</span>
      </div>
      <div className="score">
        <span className={`score__row${last.home === world.myId ? " is-me" : ""}`}>
          <span>{clubOf(world, last.home).name}</span>
          <b>{last.score[0]}</b>
        </span>
        <span className={`score__row${last.away === world.myId ? " is-me" : ""}`}>
          <span>{clubOf(world, last.away).name}</span>
          <b>{last.score[1]}</b>
        </span>
      </div>
      <div className="hcard__foot">Kampens spiller: {last.motm?.name ?? "–"}</div>
    </Link>
  );
}

function TableSpot({ world }: { world: World }) {
  const table = computeTable(world);
  const pos = table.findIndex((r) => r.me) + 1;
  const row = table[pos - 1];
  return (
    <Link href="/liga" className="hcard">
      <div className="hcard__top">
        <span>Divisjon {world.division}</span>
      </div>
      <div className="big">
        {pos}.<small>plass</small>
      </div>
      <div className="ladder" aria-hidden>
        {table.map((r) => (
          <i key={r.id} className={r.me ? "is-me" : ""} />
        ))}
      </div>
      <div className="hcard__foot">{row?.pts ?? 0} poeng · 2 rykker opp</div>
    </Link>
  );
}

function Cup({ world, online }: { world: World; online: boolean }) {
  const cup = world.cup?.season === world.season ? world.cup : null;
  if (!cup) {
    return (
      <Link href="/liga" className="hcard">
        <div className="hcard__top">
          <span>Lørdagscup</span>
        </div>
        <div className="hcard__title">Fjordcupen</div>
        <div className="hcard__foot">Starter neste sesong</div>
      </Link>
    );
  }
  const i = nextCupRound(world);
  const alive = inCup(world, world.myId);
  const done = cup.rounds.filter((r) => r.done).length;
  const status = cup.winner ? (cup.winner === world.myId ? "Cupmestere!" : `Vinner: ${clubOf(world, cup.winner).name}`) : alive ? `Med videre · ${cup.rounds[i]!.name.toLowerCase()} ${cupWhen(world, i, online)}` : "Ute av cupen";
  return (
    <Link href="/liga" className="hcard">
      <div className="hcard__top">
        <span>Lørdagscup</span>
        <span>{i >= 0 ? cup.rounds[i]!.name : "Ferdig"}</span>
      </div>
      <div className="hcard__title">{cup.name}</div>
      <div className="meter" aria-hidden>
        <span style={{ width: `${(done / cup.rounds.length) * 100}%` }} />
      </div>
      <div className="hcard__foot">{status}</div>
    </Link>
  );
}

function Pass({ world }: { world: World }) {
  const me = myClub(world);
  const xp = me.pass?.season === world.season ? me.pass.xp : 0;
  const lvl = tierOf(xp, world.season);
  const done = lvl.tier >= lvl.max;
  return (
    <Link href="/pass" className="hcard">
      <div className="hcard__top">
        <span>Sesongpass</span>
        <span>{passFor(world.season).name}</span>
      </div>
      <div className="big">
        {lvl.tier}
        <small>/ {lvl.max}</small>
      </div>
      <div className="meter meter--accent" aria-hidden>
        <span style={{ width: `${done ? 100 : (lvl.into / lvl.need) * 100}%` }} />
      </div>
      <div className="hcard__foot">{done ? "Alt er låst opp" : `${lvl.need - lvl.into} XP til neste nivå`}</div>
    </Link>
  );
}

export function HubScreen() {
  const now = useNow();
  const { world, online } = useWorld();
  const me = myClub(world);
  const kickAt = online?.league.kickoffs[world.round];
  const serverNow = now && online ? new Date(now.getTime() + online.offset) : now;
  const roundLive = !!kickAt && !!serverNow && serverNow.getTime() >= kickAt && serverNow.getTime() < kickAt + 5 * 60_000;
  // The cup tie comes first when it is the manager's next match.
  const ci = nextCupRound(world);
  const myTie = ci >= 0 && cupTieFor(world, ci, world.myId);
  const cupKick = online && ci >= 0 ? world.cup!.rounds[ci]!.kickoff : undefined;
  const cupNext = !myTie ? -1 : online ? (cupKick && world.round > CUP_AFTER[ci]! && (!kickAt || cupKick < kickAt) ? ci : -1) : cupDue(world);
  return (
    <main className="hub">
      <header className="hub__intro">
        <span className="eyebrow">
          Divisjon {world.division} · sesong {world.season}
        </span>
        <h1 className="hub__title">{me.name}</h1>
        <p className="muted">
          Startfemmer i {me.tactics.formation}. Klikk på en spiller for å se kortet.
        </p>
      </header>

      <div className="hub__actions">
        <Link href="/trening" className="cta">
          Spill treningskamp
        </Link>
        <span className="hub__live">
          {roundLive ? (
            <>
              <span className="live-dot" /> {world.schedule[world.round]?.length ?? 5} kamper pågår i divisjonen
            </>
          ) : online ? (
            `Runde ${Math.min(world.round + 1, ROUNDS)} av ${ROUNDS}`
          ) : (
            `Treningsliga · runde ${Math.min(world.round + 1, ROUNDS)} av ${ROUNDS}`
          )}
        </span>
      </div>

      <section className="hub__cards">
        {cupNext >= 0 ? <NextCup now={serverNow} world={world} i={cupNext} kickAt={cupKick} /> : <NextMatch now={serverNow} world={world} kickAt={kickAt} />}
        <LastMatch world={world} />
        <TableSpot world={world} />
        <Cup world={world} online={!!online} />
        <Pass world={world} />
      </section>
    </main>
  );
}
