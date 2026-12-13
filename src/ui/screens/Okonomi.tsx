"use client";

import { RoleNote } from "./Members";
import { useState } from "react";
import {
  BUILD_ROUNDS,
  canBuild,
  FACILITY_LABEL,
  facilitiesOf,
  HOME_GAMES,
  LEDGER_LABEL,
  MAX_LEVEL,
  nextLevel,
  NORMAL_FILL,
  prizeFor,
  sponsorPerRound,
  stadiumLevel,
  ticketPrice,
  trainingLevel,
  tvPerRound,
  upkeepPerRound,
  clubWages,
  wageBill,
  wageLimit,
} from "@/game/economy";
import { computeTable, myClub } from "@/game/league";
import { committed } from "@/game/market";
import { ROUNDS, type Facility, type LedgerEntry } from "@/game/types";
import { nf, Panel } from "@/ui/kit/ui";
import { useWorld } from "@/ui/state/world";
import "./okonomi.css";

const kr = (x: number) => `${x < 0 ? "−" : ""}${nf.format(Math.abs(Math.round(x)))}`;

function Levels({ level }: { level: number }) {
  return (
    <span className="lvls" aria-label={`Nivå ${level} av ${MAX_LEVEL}`}>
      {Array.from({ length: MAX_LEVEL }, (_, i) => (
        <span key={i} className={i < level ? "is-on" : ""} />
      ))}
    </span>
  );
}

export function OkonomiScreen() {
  const { world, act } = useWorld();
  const me = myClub(world);
  const [toast, setToast] = useState<string | null>(null);
  const f = facilitiesOf(me);
  const div = world.division;
  const wages = clubWages(me.players);
  // The part of the wages that comes from wage demands after promotions and strong seasons.
  const demand = wages - wageBill(me.players.map((p) => p.skill));
  const limit = wageLimit(me, div);
  const upkeep = upkeepPerRound(me) * ROUNDS;
  const bids = committed(world);
  const transfer = Math.max(0, world.cash - bids);
  const tickets = HOME_GAMES * stadiumLevel(me).capacity * NORMAL_FILL * ticketPrice(div);
  const position = computeTable(world).findIndex((r) => r.me) + 1;
  const prize = prizeFor(position || 5, div);
  const budget = [
    { label: "Sponsorer", amount: sponsorPerRound(div) * ROUNDS },
    { label: "TV-penger", amount: tvPerRound(div) * ROUNDS },
    { label: `Billetter, ${HOME_GAMES} hjemmekamper`, amount: tickets },
    { label: "Lønn", amount: -wages },
    { label: "Vedlikehold av anlegg", amount: -upkeep },
  ];
  const result = budget.reduce((s, x) => s + x.amount, 0);

  const build = (kind: Facility) => {
    void act({ type: "build", kind }).then((r) => {
      setToast(r.message ?? null);
      setTimeout(() => setToast(null), 3200);
    });
  };

  // Ledger grouped by match day, newest first.
  const rounds = new Map<string, LedgerEntry[]>();
  for (const e of [...(me.ledger ?? [])].reverse()) {
    const key = `${e.season}-${e.round}`;
    rounds.set(key, [...(rounds.get(key) ?? []), e]);
  }
  const recent = [...rounds.entries()].slice(0, 6);

  const facility = (kind: Facility) => {
    const level = kind === "stadium" ? f.stadium : f.training;
    const next = nextLevel(me, kind);
    const project = f.project?.kind === kind ? f.project : undefined;
    const other = f.project && f.project.kind !== kind;
    const check = canBuild(world, world.myId, kind);
    const now = kind === "stadium" ? `${nf.format(stadiumLevel(me).capacity)} plasser` : `Utvikling ×${trainingLevel(me).dev.toFixed(1).replace(".", ",")}`;
    const then = next ? (kind === "stadium" ? `${nf.format((next as { capacity: number }).capacity)} plasser` : `×${(next as { dev: number }).dev.toFixed(1).replace(".", ",")}`) : "";
    const left = project ? project.readyAfterRound - world.round + 1 : 0;
    return (
      <div className="fac" key={kind}>
        <div className="fac__head">
          <div>
            <span className="eyebrow">{FACILITY_LABEL[kind]}</span>
            <b className="fac__level">Nivå {level}</b>
          </div>
          <Levels level={level} />
        </div>
        <p className="fac__now">{now}</p>
        <p className="muted small">
          {kind === "stadium"
            ? "Flere plasser gir mer billettinntekt i hjemmekampene, og høyere lønnstak."
            : "Spillerne blir raskere bedre på trening. Kampminutter teller som før."}
        </p>
        {project ? (
          <div className="fac__project">
            <span>Bygger nivå {project.level}</span>
            <span className="fac__bar">
              <span style={{ width: `${((BUILD_ROUNDS - left) / BUILD_ROUNDS) * 100}%` }} />
            </span>
            <small className="muted">Ferdig om {left} {left === 1 ? "kampdag" : "kampdager"}</small>
          </div>
        ) : next ? (
          <div className="fac__next">
            <dl>
              <div>
                <dt>Nivå {next.level}</dt>
                <dd>{then}</dd>
              </div>
              <div>
                <dt>Koster</dt>
                <dd>{kr(next.cost)}</dd>
              </div>
              <div>
                <dt>Vedlikehold</dt>
                <dd>{kr(next.upkeep * ROUNDS)} per sesong</dd>
              </div>
            </dl>
            <button className="btn btn--lime btn--s" disabled={!check.ok} title={check.reason} onClick={() => build(kind)}>
              Bygg nivå {next.level}
            </button>
            {!check.ok && !other && <small className="muted">{check.reason}</small>}
            {other && <small className="muted">Ett prosjekt om gangen.</small>}
          </div>
        ) : (
          <p className="muted small">Høyeste nivå.</p>
        )}
      </div>
    );
  };

  return (
    <main className="page okonomi">
      <RoleNote action="build" what="sportssjef og eier" />
      <div className="page__head">
        <div>
          <span className="eyebrow">
            {me.name} · divisjon {div} · sesong {world.season}
          </span>
          <h1 className="display">Økonomi</h1>
        </div>
        <p className="muted small">Spillpenger. Kan ikke kjøpes eller tas ut.</p>
      </div>

      <div className="eco__stats rise">
        <div className="eco__stat">
          <small>Kasse</small>
          <b>{kr(world.cash)}</b>
        </div>
        <div className="eco__stat">
          <small>Overgangsbudsjett</small>
          <b>{kr(transfer)}</b>
          <span className="muted small">{bids ? `${kr(bids)} er bundet i bud` : "Kassa minus bud du leder"}</span>
        </div>
        <div className="eco__stat">
          <small>Lønnsrom per sesong</small>
          <b className={limit - wages < 0 ? "neg" : ""}>{kr(limit - wages)}</b>
          <span className="muted small">
            Lønn {kr(wages)} av {kr(limit)}
            {demand > 0 ? ` · ${kr(demand)} er lønnskrav` : ""}
          </span>
        </div>
        <div className="eco__stat">
          <small>Premie hvis tabellen står</small>
          <b>{kr(prize)}</b>
          <span className="muted small">{position ? `${position}. plass` : "Etter første runde"}</span>
        </div>
      </div>

      <div className="eco__grid">
        <Panel eyebrow="Forventet for hele sesongen" title="Budsjett" className="rise">
          <table className="budget">
            <tbody>
              {budget.map((b) => (
                <tr key={b.label}>
                  <td>{b.label}</td>
                  <td className={b.amount < 0 ? "neg" : ""}>{kr(b.amount)}</td>
                </tr>
              ))}
              <tr className="budget__sum">
                <td>Resultat før premie og overganger</td>
                <td className={result < 0 ? "neg" : ""}>{kr(result)}</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small eco__note">
            Billetter regnes med {Math.round(NORMAL_FILL * 100)} % fullt og {ticketPrice(div)} kr per billett. Vinner dere, kommer flere. Lønn pluss vedlikehold kan aldri passere budsjettet. Etter opprykk, seriemesterskap eller en sterk sesong krever spillerne mer lønn. Kravet følger spilleren til han selges.
          </p>
        </Panel>

        <Panel eyebrow="Ett byggeprosjekt om gangen" title="Anlegg" className="rise">
          <div className="facs">{(["stadium", "training"] as const).map(facility)}</div>
        </Panel>

        <Panel eyebrow="Per kampdag" title="Siste bevegelser" className="rise eco__ledger">
          {recent.length === 0 && <p className="muted small">Ingenting ennå. Pengene kommer inn etter første kampdag.</p>}
          {recent.map(([key, list]) => {
            const sum = list.reduce((s, e) => s + e.amount, 0);
            const [season, round] = key.split("-").map(Number);
            return (
              <div key={key} className="lday">
                <div className="lday__head">
                  <span>
                    Runde {round! + 1}
                    {season !== world.season ? ` · sesong ${season}` : ""}
                  </span>
                  <b className={sum < 0 ? "neg" : ""}>{kr(sum)}</b>
                </div>
                {list.map((e, i) => (
                  <div key={i} className="lday__row">
                    <span>
                      {LEDGER_LABEL[e.kind]}
                      {e.note && <small className="muted"> · {e.note}</small>}
                    </span>
                    <span className={e.amount < 0 ? "neg" : ""}>{kr(e.amount)}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </Panel>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
