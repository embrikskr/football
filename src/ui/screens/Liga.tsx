"use client";

import Link from "next/link";
import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { cup } from "@/ui/mock/club";
import { Crest, Trophy } from "@/ui/kit/art";
import { AiBadge, Panel, Segmented, Sticker } from "@/ui/kit/ui";
import { club as clubOf, computeTable, finishRound, myFixture, startNextSeason, type TableRow } from "@/game/league";
import { dayLabel, roundDate } from "@/game/schedule";
import { ROUNDS, type World } from "@/game/types";
import { getSession } from "@/ui/match/session";
import { useWorld } from "@/ui/state/world";
import { kickoffLabel, untilLabel, useServerNow } from "@/ui/online/time";
import "./liga.css";

function LeagueTable({ rows }: { rows: TableRow[] }) {
  return (
    <table className="ltable">
      <thead>
        <tr>
          <th>#</th>
          <th className="l">Klubb</th>
          <th>K</th>
          <th>V</th>
          <th>U</th>
          <th>T</th>
          <th>Mål</th>
          <th>+/-</th>
          <th className="l">Form</th>
          <th>P</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id} className={`${r.me ? "is-me" : ""} ${i < 2 ? "is-up" : ""} ${i > 7 ? "is-down" : ""}`}>
            <td>
              <span className="pos">{i + 1}</span>
            </td>
            <td className="l">
              <span className="clubcell">
                <Crest short={r.short} primary={r.color} secondary={r.me ? "#ff9b45" : "#ffffff"} size={26} />
                <b>{r.name}</b>
                {r.ai && <AiBadge />}
              </span>
            </td>
            <td>{r.p}</td>
            <td>{r.w}</td>
            <td>{r.d}</td>
            <td>{r.l}</td>
            <td>
              {r.gf}–{r.ga}
            </td>
            <td className={r.gf - r.ga >= 0 ? "pos-gd" : "neg-gd"}>{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
            <td className="l">
              <span className="form">
                {r.form.map((f, j) => (
                  <i key={j} className={`f-${f}`}>
                    {f}
                  </i>
                ))}
              </span>
            </td>
            <td>
              <b className="pts">{r.pts}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Scorers({ world }: { world: World }) {
  const top = world.clubs
    .flatMap((c) => c.players.map((p) => ({ id: p.id, name: p.name, club: c.name, me: c.id === world.myId, goals: p.goals, assists: p.assists })))
    .filter((p) => p.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, 10);
  if (top.length === 0) return <p className="muted">Ingen mål ennå. Spill første runde.</p>;
  return (
    <ol className="scorers">
      {top.map((s, i) => (
        <li key={s.id} className={s.me ? "is-me" : ""}>
          <span className="pos">{i + 1}</span>
          <span>
            <b>{s.name}</b>
            <small>
              {s.club} · {s.assists} målgivende
            </small>
          </span>
          <b className="goals">{s.goals}</b>
        </li>
      ))}
    </ol>
  );
}

export function LigaScreen() {
  const { world, setWorld, online } = useWorld();
  const now = useServerNow(online?.offset ?? 0);
  const [tab, setTab] = useState<"tabell" | "scorere">("tabell");
  const table = computeTable(world);
  const fx = myFixture(world);
  const over = world.round >= ROUNDS;
  const live = getSession();
  const liveLeague = live && live.kind === "liga" && !live.applied;
  const lastRound = world.results.filter((r) => r.round === world.round - 1);
  const name = (id: string) => clubOf(world, id).name;
  const short = (id: string) => clubOf(world, id).short;
  const color = (id: string) => clubOf(world, id).color;
  const myPos = table.findIndex((r) => r.me) + 1;
  const kickAt = online?.league.kickoffs[world.round];
  const kickoff = online ? (kickAt ? kickoffLabel(kickAt) : "") : fx ? `${dayLabel(roundDate(world.seasonStart, world.round))} 19:00` : "";
  const onlineLive = !!kickAt && now >= kickAt;

  const simulate = () => {
    setWorld(finishRound(world));
  };

  return (
    <main className="page liga">
      <div className="page__head">
        <div>
          <span className="eyebrow">
            Sesong {world.season} · {over ? "Ferdig" : `Runde ${world.round + 1} av ${ROUNDS}`} · {online?.league.mode === "test" ? "Ny runde hvert 10. minutt" : "Fast avspark 19:00"}
          </span>
          <h1 className="display">Divisjon {world.division}</h1>
        </div>
        <div className="zones">
          <span className="zone zone--up">{icons.up} Opprykk: topp 2</span>
          <span className="zone zone--down">{icons.down} Nedrykk: bunn 2</span>
        </div>
      </div>

      <div className="liga__grid">
        <Panel
          className="liga__table rise"
          eyebrow="Oppdateres direkte under kampene"
          title={tab === "tabell" ? "Tabell" : "Toppscorere"}
          action={<Segmented options={["tabell", "scorere"] as const} value={tab} onChange={setTab} labels={{ tabell: "Tabell", scorere: "Toppscorere" }} />}
        >
          {tab === "tabell" ? <LeagueTable rows={table} /> : <Scorers world={world} />}
          <p className="muted small liga__foot">
            <AiBadge /> KI-klubber fyller divisjonen når det er få managere. De kan ikke vinne pengepremier. {online ? "Nye managere tar over KI-plasser før første avspark." : "Dette er treningsligaen i nettleseren, der alle motstandere er KI."}
          </p>
        </Panel>

        <div className="liga__side">
          {over ? (
            <section className="nextm rise">
              <Sticker tone="white">Sesongen er ferdig</Sticker>
              <b className="nextm__names">{myPos}. plass</b>
              <p className="muted small" style={{ textAlign: "center", margin: 0 }}>
                {myPos <= 2 && world.division > 1 ? "Dere rykker opp!" : myPos >= 9 && world.division < 5 ? "Dere rykker ned." : "Dere blir i divisjonen."} Spillerne blir ett år eldre, unge blir bedre, eldre dabber av, og akademiet gir en ny spiller.
              </p>
              {online ? (
                <p className="muted small" style={{ textAlign: "center", margin: 0 }}>
                  Neste sesong starter av seg selv.
                </p>
              ) : (
                <button className="btn btn--lime btn--s" onClick={() => setWorld(startNextSeason(world).world)}>
                  Start sesong {world.season + 1}
                </button>
              )}
            </section>
          ) : (
            fx && (
              <section className="nextm rise">
                <Sticker tone="white">
                  Runde {world.round + 1} · {kickoff}
                </Sticker>
                <div className="nextm__teams">
                  <Crest short={short(fx.home)} primary={color(fx.home)} secondary="#ffffff" size={52} />
                  <span className="nextm__vs">mot</span>
                  <Crest short={short(fx.away)} primary={color(fx.away)} secondary="#ffffff" size={52} />
                </div>
                <b className="nextm__names">
                  {name(fx.home)} – {name(fx.away)}
                </b>
                {online && kickAt && <span className={`nextm__count${onlineLive ? " is-live" : ""}`}>{onlineLive ? "Direkte nå" : `Avspark om ${untilLabel(kickAt - now)}`}</span>}
                <div className="nextm__btns">
                  <Link href={liveLeague && !online ? "/kamp" : "/kamp?modus=liga"} className="btn btn--lime btn--s">
                    {online ? (onlineLive ? "Se kampen direkte" : "Gå til kampen") : liveLeague ? "Tilbake til kampen" : "Se kampen direkte"}
                  </Link>
                  {!liveLeague && !online && (
                    <button className="btn btn--ghost btn--s" onClick={simulate} title="Kampen spilles med lagret taktikk og forhåndsinstrukser">
                      Spill uten å se
                    </button>
                  )}
                  <Link href="/taktikk" className="btn btn--ghost btn--s">
                    Taktikk
                  </Link>
                </div>
                <p className="muted small nextm__note">
                  {online ? "Kampen starter på avspark uansett om du er pålogget. Lagret taktikk og forhåndsinstrukser brukes." : "Treningsliga i nettleseren: du starter runden selv. Logg inn for å spille i en ekte liga med faste avspark."}
                </p>
              </section>
            )
          )}

          {lastRound.length > 0 && (
            <Panel eyebrow="Alle kamper kan ses i opptak" title={`Runde ${world.round}`} className="rise">
              {lastRound.map((m) => (
                <div key={m.id} className="live">
                  <span className="live__min">Slutt</span>
                  <span className="live__teams">
                    <span>{name(m.home)}</span>
                    <span>{name(m.away)}</span>
                  </span>
                  <span className="live__score">
                    <b>{m.score[0]}</b>
                    <b>{m.score[1]}</b>
                  </span>
                  <span className="live__div" />
                  {m.replay ? (
                    <Link href={`/kamp?vis=${m.id}`} className="btn btn--ghost btn--s">
                      Se
                    </Link>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </Panel>
          )}

          <Panel eyebrow="Terminliste" title="Våre kamper" className="rise">
            <div className="fxlist">
              {world.schedule.map((round, i) => {
                const m = round.find(([h, a]) => h === world.myId || a === world.myId);
                if (!m) return null;
                const [h, a] = m;
                const home = h === world.myId;
                const rec = world.results.find((r) => r.round === i && r.home === h && r.away === a);
                const res = rec ? (home ? rec.score[0] - rec.score[1] : rec.score[1] - rec.score[0]) : null;
                return (
                  <div key={i} className={`fx${rec ? "" : " is-upcoming"}${i === world.round ? " is-next" : ""}`}>
                    <span className="fx__round">R{i + 1}</span>
                    <span className="fx__day">{dayLabel(roundDate(world.seasonStart, i))}</span>
                    <span className="fx__opp">
                      {home ? "mot" : "borte mot"} <b>{name(home ? a : h)}</b>
                    </span>
                    {rec ? (
                      rec.replay ? (
                        <Link href={`/kamp?vis=${rec.id}`} className={`fx__res ${res! > 0 ? "w" : res! < 0 ? "l" : "d"}`}>
                          {rec.score[0]}–{rec.score[1]}
                        </Link>
                      ) : (
                        <span className={`fx__res ${res! > 0 ? "w" : res! < 0 ? "l" : "d"}`}>
                          {rec.score[0]}–{rec.score[1]}
                        </span>
                      )
                    ) : (
                      <span className="fx__res u">{icons.clock}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>

          <section className="cupbox rise">
            <Trophy size={70} />
            <div>
              <Sticker tone="white">{cup.kind}</Sticker>
              <h3 className="display display--l">{cup.name}</h3>
              <p className="small">Lørdag 13:00 · Kommer: cup og turneringer er neste steg</p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
