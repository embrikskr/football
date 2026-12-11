"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { icons } from "./icons";
import { dayLabel, nextKickoff } from "./time";
import { club, cup, lastMatch, liveNow, nextLeague, news, passRewards, seasonPass, leagueTable } from "@/ui/mock/club";
import { kits } from "@/ui/mock/content";
import { Ball, Crest, Jersey, Sparkles, Trophy } from "@/ui/kit/art";
import { nf, Sticker, useNow } from "@/ui/kit/ui";
import "./hub.css";

function split(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
const pad = (n: number) => String(n).padStart(2, "0");

function SeasonPassCard() {
  const pct = Math.round((seasonPass.xp / seasonPass.xpForNext) * 100);
  const next = passRewards.find((r) => r.tier === seasonPass.tier + 1);
  const kit = next?.kitId ? kits[next.kitId] : undefined;
  return (
    <Link href="/pass" className="hcard hcard--pass">
      <div className="hcard__tex tex-halftone" />
      <div className="pass-card__body">
        <Sticker tone="white" tilt={-3}>
          Sesongpass
        </Sticker>
        <div className="pass-card__tier">
          <small>Nivå</small>
          <b>{seasonPass.tier}</b>
          <small>/ {seasonPass.maxTier}</small>
        </div>
        <div className="xpbar">
          <span style={{ width: `${pct}%` }} />
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ left: `${(i + 1) * 10}%` }} />
          ))}
        </div>
        <span className="pass-card__xp">{seasonPass.xpForNext - seasonPass.xp} XP til nivå {seasonPass.tier + 1}</span>
      </div>
      <div className="pass-card__reward">
        <Sparkles />
        {kit ? <Jersey shirt={kit.outfield.shirt} trim={kit.outfield.trim} size={88} number={8} /> : <Ball size={64} />}
        <span>Neste: {next?.name}</span>
      </div>
    </Link>
  );
}

function SmallCards() {
  const me = leagueTable.findIndex((r) => r.me) + 1;
  const row = leagueTable[me - 1];
  return (
    <div className="hcard-pair">
      <Link href="/liga" className="hcard hcard--result">
        <div className="hcard__tex tex-rays" />
        <Sticker tone="ink" tilt={-2}>
          Siste kamp
        </Sticker>
        <div className="result">
          <Crest short="SIL" primary="#ff8a1f" secondary="#fff" size={34} />
          <b>
            {lastMatch.homeGoals}
            <i>–</i>
            {lastMatch.awayGoals}
          </b>
          <Crest short={club.short} primary={club.colors.primary} secondary={club.colors.secondary} size={34} />
        </div>
        <span className="result__note">
          <span className="pill pill--win">Seier</span> Kampens spiller: {lastMatch.motm.split(" ")[1]}
        </span>
      </Link>
      <Link href="/liga" className="hcard hcard--table">
        <div className="hcard__tex tex-halftone tex-halftone--soft" />
        <Sticker tone="ink" tilt={2}>
          Divisjon {club.division}
        </Sticker>
        <div className="table-pos">
          <b>{me}.</b>
          <span>
            plass
            <br />
            <em>{row ? row.w * 3 + row.d : 0} poeng</em>
          </span>
        </div>
        <div className="ladder">
          {leagueTable.map((r, i) => (
            <i key={r.club} className={r.me ? "is-me" : i < 2 ? "is-up" : i > 7 ? "is-down" : ""} />
          ))}
        </div>
      </Link>
    </div>
  );
}

function NextMatchCard({ now }: { now: Date | null }) {
  const at = now ? nextKickoff(now, nextLeague.kickoff, [1, 2, 3, 4, 5]) : null;
  const t = now && at ? split(at.getTime() - now.getTime()) : null;
  return (
    <Link href="/taktikk" className="hcard hcard--match">
      <div className="hcard__tex tex-rays tex-rays--right" />
      <div className="hcard__row">
        <Sticker tone="white" tilt={-2}>
          Ligakamp
        </Sticker>
        <span className="when">{now && at ? dayLabel(now, at) : " "}</span>
        <span className="round">Runde {nextLeague.round}</span>
      </div>
      <div className="versus">
        <div className="versus__team">
          <Crest short={club.short} primary={club.colors.primary} secondary={club.colors.secondary} size={58} />
          <b>{club.name}</b>
        </div>
        <span className="versus__vs">VS</span>
        <div className="versus__team">
          <Crest short={nextLeague.opponentShort} primary={nextLeague.opponentColors.primary} secondary={nextLeague.opponentColors.secondary} size={58} />
          <b>{nextLeague.opponent}</b>
        </div>
      </div>
      <div className="countdown-row">
        <span className="countdown-row__label">Avspark om</span>
        {(["h", "m", "s"] as const).map((k) => (
          <span key={k} className="tbox" suppressHydrationWarning>
            <b>{t ? pad(t[k]) : "--"}</b>
            <small>{k === "h" ? "t" : k}</small>
          </span>
        ))}
      </div>
      <div className="hcard__foot">
        <span className="chip-ok">{icons.check} Taktikk lagret</span>
        <span className="muted">{nextLeague.tacticSummary}</span>
        <span className="hcard__chev">{icons.chevron}</span>
      </div>
    </Link>
  );
}

function CupCard({ now }: { now: Date | null }) {
  const at = now ? nextKickoff(now, cup.kickoff, [cup.weekday]) : null;
  return (
    <Link href="/liga" className="hcard hcard--cup">
      <div className="hcard__tex tex-rays tex-rays--cup" />
      <div className="cup__art">
        <Trophy size={92} />
      </div>
      <div className="hcard__row">
        <Sticker tone="white" tilt={-2}>
          {cup.kind}
        </Sticker>
        <span className="when">{now && at ? dayLabel(now, at) : " "}</span>
      </div>
      <h3 className="display display--l">{cup.name}</h3>
      <p className="cup__meta">
        <b>{cup.signedUp}</b>/{cup.teams} lag påmeldt
        <br />
        Premie: {cup.prize}
      </p>
      <span className="hcard__chev">{icons.chevron}</span>
    </Link>
  );
}

function PlayCard() {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.target as HTMLElement)?.tagName !== "INPUT") router.push("/trening");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return (
    <div className="hcard hcard--play">
      <div className="hcard__tex tex-halftone tex-halftone--purple" />
      <div className="play__art" aria-hidden>
        <Jersey shirt="#1f6feb" trim="#c6f432" size={74} number={9} />
        <Jersey shirt="#ff7a1a" trim="#111318" size={84} number={1} />
        <Jersey shirt="#1f6feb" trim="#c6f432" size={74} number={8} />
      </div>
      <span className="eyebrow">Kampmodus</span>
      <h3 className="display display--xl">Treningskamp</h3>
      <p className="play__live">
        <span className="live-dot" /> {nf.format(liveNow.matches)} kamper nå · {nf.format(liveNow.watching)} ser på
      </p>
      <Link href="/trening" className="cta">
        <span>Spill</span>
        <kbd>Enter</kbd>
        {icons.arrow}
      </Link>
    </div>
  );
}

function NewsStack() {
  const icon = { kamp: icons.ball, marked: icons.marked, stall: icons.stall } as const;
  return (
    <aside className="news">
      {news.map((n) => (
        <div key={n.title} className={`news__item news__item--${n.kind}`}>
          <span className="news__icon">{icon[n.kind as keyof typeof icon]}</span>
          <div>
            <b>{n.title}</b>
            <small>{n.detail}</small>
          </div>
        </div>
      ))}
    </aside>
  );
}

export function HubScreen() {
  const now = useNow();
  return (
    <main className="hub">
      <section className="hub__left">
        <SeasonPassCard />
        <div className="spacer" />
        <NextMatchCard now={now} />
        <CupCard now={now} />
        <PlayCard />
      </section>
      <div className="hub__right">
        <NewsStack />
        <SmallCards />
      </div>
      <div className="hub__clubname">
        <Crest short={club.short} primary={club.colors.primary} secondary={club.colors.secondary} size={44} />
        <div>
          <b>{club.name}</b>
          <small>Startfemmer · {club.formation} · Divisjon {club.division}</small>
        </div>
      </div>
      <footer className="hub__footer">
        <a href="#">Om spillet</a>
        <a href="#">Slik spiller du</a>
        <a href="#">Personvern</a>
        <a href="#">Oppdateringer</a>
      </footer>
    </main>
  );
}
