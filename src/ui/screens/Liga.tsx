"use client";

import Link from "next/link";
import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { club, cup, fixtures, leagueTable, liveMatches, players } from "@/ui/mock/club";
import { Crest, Trophy } from "@/ui/kit/art";
import { AiBadge, Panel, Segmented, Sticker } from "@/ui/kit/ui";
import "./liga.css";

const short = (name: string) => leagueTable.find((r) => r.club === name)?.short ?? name.slice(0, 3).toUpperCase();
const color = (name: string) => leagueTable.find((r) => r.club === name)?.color ?? "#64748b";

function LeagueTable() {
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
        {leagueTable.map((r, i) => (
          <tr key={r.club} className={`${r.me ? "is-me" : ""} ${i < 2 ? "is-up" : ""} ${i > 7 ? "is-down" : ""}`}>
            <td>
              <span className="pos">{i + 1}</span>
            </td>
            <td className="l">
              <span className="clubcell">
                <Crest short={r.short} primary={r.color} secondary={r.me ? "#c6f432" : "#ffffff"} size={26} />
                <b>{r.club}</b>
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
              <b className="pts">{r.w * 3 + r.d}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Scorers() {
  const top = [
    { name: "Jonas Fjell", club: "Brakvik FK", goals: 14 },
    { name: "Petter Krog", club: "Havbris SK", goals: 13 },
    { name: "Ali Nordbø", club: "Kvitfjell IF", goals: 11 },
    { name: "Simen Lervik", club: "Lysøy BK", goals: 10 },
    { name: "Amir Haugli", club: "Brakvik FK", goals: 6 },
  ];
  return (
    <ol className="scorers">
      {top.map((s, i) => (
        <li key={s.name} className={s.club === club.name ? "is-me" : ""}>
          <span className="pos">{i + 1}</span>
          <span>
            <b>{s.name}</b>
            <small>{s.club}</small>
          </span>
          <b className="goals">{s.goals}</b>
        </li>
      ))}
    </ol>
  );
}

export function LigaScreen() {
  const [tab, setTab] = useState<"tabell" | "scorere">("tabell");
  const next = fixtures.find((f) => !f.score);
  const motm = players.find((p) => p.id === "p5");
  return (
    <main className="page liga">
      <div className="page__head">
        <div>
          <span className="eyebrow">Sesong 1 · Runde 10 av 18 · Fast avspark 19:00</span>
          <h1 className="display">Divisjon 5</h1>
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
          {tab === "tabell" ? <LeagueTable /> : <Scorers />}
          <p className="muted small liga__foot">
            <AiBadge /> KI-klubber fyller divisjonen når det er få managere. De kan ikke vinne pengepremier.
          </p>
        </Panel>

        <div className="liga__side">
          {next && (
            <section className="nextm rise">
              <div className="tex-rays" />
              <Sticker tone="white">Neste kamp · {next.day}</Sticker>
              <div className="nextm__teams">
                <Crest short={short(next.home)} primary={color(next.home)} secondary="#c6f432" size={52} />
                <span className="nextm__vs">VS</span>
                <Crest short={short(next.away)} primary={color(next.away)} secondary="#ffffff" size={52} />
              </div>
              <b className="nextm__names">
                {next.home} – {next.away}
              </b>
              <Link href="/taktikk" className="btn btn--white btn--s">
                Sett taktikk
              </Link>
            </section>
          )}

          <Panel eyebrow="Alle kamper kan ses direkte" title="Direkte nå" className="rise">
            {liveMatches.map((m) => (
              <div key={m.home} className="live">
                <span className="live__min">
                  <span className="live-dot" /> {m.live?.minute}
                </span>
                <span className="live__teams">
                  <span>{m.home}</span>
                  <span>{m.away}</span>
                </span>
                <span className="live__score">
                  <b>{m.live?.score[0]}</b>
                  <b>{m.live?.score[1]}</b>
                </span>
                <span className="live__div">{m.day}</span>
                <button className="btn btn--ghost btn--s">Se</button>
              </div>
            ))}
          </Panel>

          <Panel eyebrow="Terminliste" title="Våre kamper" className="rise">
            {fixtures.map((f) => {
              const home = f.home === club.name;
              const res = f.score ? (home ? f.score[0] - f.score[1] : f.score[1] - f.score[0]) : null;
              return (
                <div key={f.round} className={`fx${f.score ? "" : " is-upcoming"}`}>
                  <span className="fx__round">R{f.round}</span>
                  <span className="fx__day">{f.day}</span>
                  <span className="fx__opp">
                    {home ? "mot" : "borte mot"} <b>{home ? f.away : f.home}</b>
                  </span>
                  {f.score ? (
                    <span className={`fx__res ${res! > 0 ? "w" : res! < 0 ? "l" : "d"}`}>
                      {f.score[0]}–{f.score[1]}
                    </span>
                  ) : (
                    <span className="fx__res u">{icons.clock}</span>
                  )}
                </div>
              );
            })}
            <p className="muted small">
              Sammendrag på 30 til 45 sekunder ligger klart etter hver kamp. Kampens spiller sist: {motm?.name}.
            </p>
          </Panel>

          <section className="cupbox rise">
            <div className="tex-rays tex-rays--cup" />
            <Trophy size={70} />
            <div>
              <Sticker tone="white" tilt={-2}>
                {cup.kind}
              </Sticker>
              <h3 className="display display--l">{cup.name}</h3>
              <p className="small">
                Lørdag 13:00 · {cup.signedUp}/{cup.teams} påmeldt · Gratis å delta
              </p>
            </div>
            <button className="btn btn--white btn--s">Meld på</button>
          </section>
        </div>
      </div>
    </main>
  );
}
