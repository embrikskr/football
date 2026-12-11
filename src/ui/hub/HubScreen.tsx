"use client";

import Link from "next/link";
import { countdown, dayLabel, nextKickoff } from "./time";
import { club, cup, lastMatch, leagueTable, liveNow, nextLeague, seasonPass } from "@/ui/mock/club";
import { nf, useNow } from "@/ui/kit/ui";
import "./hub.css";

function NextMatch({ now }: { now: Date | null }) {
  const at = now ? nextKickoff(now, nextLeague.kickoff, [1, 2, 3, 4, 5]) : null;
  return (
    <Link href="/taktikk" className="hcard hcard--next">
      <div className="hcard__top">
        <span>Neste kamp · runde {nextLeague.round}</span>
        <span suppressHydrationWarning>{now && at ? dayLabel(now, at) : ""}</span>
      </div>
      <div className="next__teams">
        <span>{club.name}</span>
        <span className="next__vs">mot</span>
        <span>{nextLeague.opponent}</span>
      </div>
      <div className="next__clock" suppressHydrationWarning>
        {now && at ? countdown(at.getTime() - now.getTime()) : "–"}
      </div>
      <div className="hcard__foot">
        <span className="ok-dot" /> Taktikk lagret · {nextLeague.tacticSummary}
      </div>
    </Link>
  );
}

function LastMatch() {
  return (
    <Link href="/liga" className="hcard">
      <div className="hcard__top">
        <span>Siste kamp</span>
      </div>
      <div className="score">
        <span className="score__row">
          <span>{lastMatch.home}</span>
          <b>{lastMatch.homeGoals}</b>
        </span>
        <span className="score__row is-me">
          <span>{lastMatch.away}</span>
          <b>{lastMatch.awayGoals}</b>
        </span>
      </div>
      <div className="hcard__foot">Kampens spiller: {lastMatch.motm}</div>
    </Link>
  );
}

function TableSpot() {
  const pos = leagueTable.findIndex((r) => r.me) + 1;
  const row = leagueTable[pos - 1];
  return (
    <Link href="/liga" className="hcard">
      <div className="hcard__top">
        <span>Divisjon {club.division}</span>
      </div>
      <div className="big">
        {pos}.<small>plass</small>
      </div>
      <div className="ladder" aria-hidden>
        {leagueTable.map((r) => (
          <i key={r.club} className={r.me ? "is-me" : ""} />
        ))}
      </div>
      <div className="hcard__foot">{row ? row.w * 3 + row.d : 0} poeng · 2 rykker opp</div>
    </Link>
  );
}

function Cup({ now }: { now: Date | null }) {
  const at = now ? nextKickoff(now, cup.kickoff, [cup.weekday]) : null;
  return (
    <Link href="/liga" className="hcard">
      <div className="hcard__top">
        <span>{cup.kind}</span>
        <span suppressHydrationWarning>{now && at ? dayLabel(now, at) : ""}</span>
      </div>
      <div className="hcard__title">{cup.name}</div>
      <div className="meter" aria-hidden>
        <span style={{ width: `${(cup.signedUp / cup.teams) * 100}%` }} />
      </div>
      <div className="hcard__foot">
        {cup.signedUp} av {cup.teams} lag påmeldt
      </div>
    </Link>
  );
}

function Pass() {
  const pct = (seasonPass.xp / seasonPass.xpForNext) * 100;
  return (
    <Link href="/pass" className="hcard">
      <div className="hcard__top">
        <span>Sesongpass</span>
        <span>{seasonPass.daysLeft} dager igjen</span>
      </div>
      <div className="big">
        {seasonPass.tier}
        <small>/ {seasonPass.maxTier}</small>
      </div>
      <div className="meter meter--accent" aria-hidden>
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="hcard__foot">{seasonPass.xpForNext - seasonPass.xp} XP til neste nivå</div>
    </Link>
  );
}

export function HubScreen() {
  const now = useNow();
  return (
    <main className="hub">
      <header className="hub__intro">
        <span className="eyebrow">Fjordarena · sesong 1</span>
        <h1 className="hub__title">{club.name}</h1>
        <p className="muted">
          Startfemmer i {club.formation}. Klikk på en spiller for å se kortet.
        </p>
      </header>

      <div className="hub__actions">
        <Link href="/trening" className="cta">
          Spill treningskamp
        </Link>
        <span className="hub__live">
          <span className="live-dot" /> {nf.format(liveNow.matches)} kamper pågår
        </span>
      </div>

      <section className="hub__cards">
        <NextMatch now={now} />
        <LastMatch />
        <TableSpot />
        <Cup now={now} />
        <Pass />
      </section>
    </main>
  );
}
