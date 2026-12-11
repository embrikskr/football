"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { icons } from "./icons";
import { countdown, dayLabel, nextKickoff } from "./time";
import { club, cup, lastMatch, liveNow, nextLeague, players, seasonPass, table, type MockPlayer } from "@/ui/mock/club";
import { kits, stadiums } from "@/ui/mock/content";

const ClubScene = dynamic(() => import("@/ui/scene/ClubScene"), { ssr: false });

const POS_LABEL: Record<MockPlayer["pos"], string> = { K: "Keeper", FO: "Forsvar", MB: "Midtbane", SP: "Spiss" };
const nf = new Intl.NumberFormat("nb-NO");

/** Ticks once a second after mount. Null on the server so markup matches. */
function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function SeasonPassCard() {
  const pct = Math.round((seasonPass.xp / seasonPass.xpForNext) * 100);
  return (
    <Link href="/pass" className="card card--pass">
      <div className="card__row">
        <span className="tag tag--dark">Sesongpass</span>
        <span className="pass__tier">
          Nivå <b>{seasonPass.tier}</b>
          <small>/ {seasonPass.maxTier}</small>
        </span>
      </div>
      <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="card__row">
        <span className="display-s">{seasonPass.xpForNext - seasonPass.xp} XP til nivå {seasonPass.tier + 1}</span>
        <span className="muted">{seasonPass.name}</span>
      </div>
    </Link>
  );
}

function SmallCards() {
  const won = lastMatch.outcome === "Seier";
  return (
    <div className="card-pair">
      <Link href="/liga" className="card card--small">
        <span className="tag">Siste kamp</span>
        <div className="score">
          <span>{lastMatch.home}</span>
          <b>
            {lastMatch.homeGoals}–{lastMatch.awayGoals}
          </b>
          <span>{lastMatch.away}</span>
        </div>
        <span className={`pill ${won ? "pill--win" : "pill--loss"}`}>{lastMatch.outcome} · Se sammendrag</span>
      </Link>
      <Link href="/liga" className="card card--small card--table">
        <span className="tag">Divisjon {club.division}</span>
        <div className="table-pos">
          <b>{table.position}.</b>
          <span>
            plass av {table.teams}
            <br />
            {table.points} poeng · {table.played} kamper
          </span>
        </div>
        <span className="muted">Topp 2 rykker opp</span>
      </Link>
    </div>
  );
}

function NextMatchCard({ now }: { now: Date | null }) {
  const at = now ? nextKickoff(now, nextLeague.kickoff, [1, 2, 3, 4, 5]) : null;
  const [home, away] = nextLeague.home ? [club.name, nextLeague.opponent] : [nextLeague.opponent, club.name];
  return (
    <Link href="/taktikk" className="card card--match">
      <div className="card__row card__row--start">
        <span className="tag tag--light">Ligakamp</span>
        <span className="when">{now && at ? dayLabel(now, at) : " "}</span>
        <span className="muted">Runde {nextLeague.round}</span>
      </div>
      <h2 className="display-l">
        {home}
        <span className="vs">mot</span>
        {away}
      </h2>
      <p className="countdown">
        Avspark om <b suppressHydrationWarning>{now && at ? countdown(at.getTime() - now.getTime()) : "–"}</b>
      </p>
      <p className="card__meta">
        <span className={nextLeague.tacticSaved ? "ok" : "warn"}>{nextLeague.tacticSaved ? "Taktikk lagret" : "Ingen taktikk lagret"}</span>
        <span>{nextLeague.tacticSummary}</span>
      </p>
      <p className="muted small">Kampen spilles uansett om du er pålogget.</p>
      <span className="card__chev">{icons.chevron}</span>
    </Link>
  );
}

function CupCard({ now }: { now: Date | null }) {
  const at = now ? nextKickoff(now, cup.kickoff, [cup.weekday]) : null;
  return (
    <Link href="/liga" className="card card--cup">
      <div className="card__row card__row--start">
        <span className="tag tag--light">{cup.kind}</span>
        <span className="when">{now && at ? dayLabel(now, at) : " "}</span>
      </div>
      <h3 className="display-m">{cup.name}</h3>
      <p className="small">
        {cup.signedUp} av {cup.teams} lag påmeldt · Premie: {cup.prize}
      </p>
      <span className="card__chev">{icons.chevron}</span>
    </Link>
  );
}

function PlayCard() {
  return (
    <div className="card card--play">
      <div className="card__row">
        <span className="eyebrow">Kampmodus</span>
        <span className="live">
          {icons.live} {nf.format(liveNow.matches)} kamper nå · {nf.format(liveNow.watching)} ser på
        </span>
      </div>
      <h3 className="display-xl">Treningskamp</h3>
      <p className="small">Test taktikken mot et KI-lag. Teller ikke i tabellen.</p>
      <Link href="/trening" className="cta">
        <span>Spill</span>
        <kbd>Enter</kbd>
        {icons.arrow}
      </Link>
    </div>
  );
}

function SquadPanel({ highlightedId, onHighlight }: { highlightedId: string | null; onHighlight: (id: string | null) => void }) {
  const starters = players.filter((p) => p.role === "start");
  const bench = players.filter((p) => p.role === "bench");
  const row = (p: MockPlayer) => (
    <li
      key={p.id}
      className={`squad__row${highlightedId === p.id ? " is-hl" : ""}`}
      onMouseEnter={() => onHighlight(p.id)}
      onMouseLeave={() => onHighlight(null)}
    >
      <span className="squad__num">{p.shirt}</span>
      <span className="squad__name">
        {p.name}
        <small>
          {POS_LABEL[p.pos]} · {p.age} år
        </small>
      </span>
      <span className="squad__form" title={`Form ${p.form} %`}>
        <span style={{ width: `${p.form}%` }} className={p.form < 60 ? "low" : ""} />
      </span>
      <span className="squad__skill">{p.skill}</span>
    </li>
  );
  return (
    <aside className="squad">
      <div className="squad__head">
        <span className="eyebrow">Startfemmer</span>
        <span className="formation">{club.formation}</span>
      </div>
      <ul>{starters.map(row)}</ul>
      <div className="squad__head squad__head--sub">
        <span className="eyebrow">Benk</span>
        <span className="muted small">Flygende bytter</span>
      </div>
      <ul>{bench.map(row)}</ul>
      <Link href="/stall" className="squad__link">
        Hele stallen {icons.chevron}
      </Link>
    </aside>
  );
}

export function HubScreen() {
  const now = useNow();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const kit = kits[club.kitId];
  const stadium = stadiums[club.stadiumId];
  const starters = players.filter((p) => p.role === "start");

  return (
    <main className="hub">
      <div className="hub__scene">
        {kit && stadium && (
          <ClubScene kit={kit} stadium={stadium} starters={starters} highlightedId={highlightedId} onHighlight={setHighlightedId} />
        )}
      </div>
      <div className="hub__vignette" />

      <section className="hub__left">
        <SeasonPassCard />
        <SmallCards />
        <div className="spacer" />
        <NextMatchCard now={now} />
        <CupCard now={now} />
        <PlayCard />
      </section>

      <div className="hub__clubname">
        <span className="crest">{club.short}</span>
        <div>
          <b>{club.name}</b>
          <small>{stadium?.name} · {nf.format(stadium?.capacity ?? 0)} plasser</small>
        </div>
      </div>

      <SquadPanel highlightedId={highlightedId} onHighlight={setHighlightedId} />

      <footer className="hub__footer">
        <a href="#">Om spillet</a>
        <a href="#">Slik spiller du</a>
        <a href="#">Personvern</a>
        <a href="#">Oppdateringer</a>
      </footer>
    </main>
  );
}
