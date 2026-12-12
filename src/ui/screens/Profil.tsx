"use client";

import { allTime } from "@/game/career";
import { facilitiesOf, STADIUM } from "@/game/economy";
import { computeTable, myClub } from "@/game/league";
import { ROLE_LABEL } from "@/game/members";
import { equippedBadge, tierOf } from "@/game/pass";
import type { Honour } from "@/game/types";
import { Crest, Medal, Trophy } from "@/ui/kit/art";
import { Panel, Sticker } from "@/ui/kit/ui";
import { teamColor } from "@/ui/kit/look";
import { useWorld } from "@/ui/state/world";
import { Members } from "./Members";
import { PauseBox } from "./Pause";
import "./profil.css";

const POS = { K: "Keeper", FO: "Forsvar", MB: "Midtbane", SP: "Spiss" } as const;

function HonourArt({ h }: { h: Honour }) {
  if (h.kind === "cup") return <Trophy size={58} />;
  if (h.kind === "league") return <Medal size={56} />;
  return <span className="trophy__up">↑</span>;
}

export function ProfilScreen() {
  const { world, online } = useWorld();
  const me = myClub(world);
  const row = computeTable(world).find((r) => r.me);
  const rec = allTime(me, row);
  const games = rec.w + rec.d + rec.l;
  const pct = games ? Math.round((rec.w / games) * 100) : 0;
  const name = world.me?.name ?? "Manager";
  const role = world.me ? ROLE_LABEL[world.me.role] : "Manager";
  const tier = tierOf(me.pass?.season === world.season ? me.pass.xp : 0, world.season).tier;
  const badge = equippedBadge(me);
  const seats = STADIUM[facilitiesOf(me).stadium - 1]!.capacity;
  const first = me.career?.[0]?.season ?? world.season;
  const honours = [...(me.honours ?? [])].reverse();
  const legends = [...(me.legends ?? [])].reverse();

  return (
    <main className="page profil">
      <div className="profil__grid">
        <section className="mcard rise">
          <div className="mcard__avatar">
            <span>{name[0]?.toUpperCase()}</span>
            <i className="mcard__lvl" title="Nivå i sesongpasset">
              {tier}
            </i>
          </div>
          <Sticker tone="lime">{role}</Sticker>
          <h1 className="display mcard__name">{name}</h1>
          <p className="muted">
            {me.name} · siden sesong {first}
          </p>
          <div className="mcard__record">
            <div>
              <b>{rec.w}</b>
              <small>Seire</small>
            </div>
            <div>
              <b>{rec.d}</b>
              <small>Uavgjort</small>
            </div>
            <div>
              <b>{rec.l}</b>
              <small>Tap</small>
            </div>
          </div>
          <div className="ring" style={{ ["--p" as string]: `${pct}%` }}>
            <span>
              <b>{pct}%</b>
              <small>{games ? `vinnerprosent, ${games} kamper` : "ingen kamper ennå"}</small>
            </span>
          </div>
          <p className="muted small mcard__goals">
            Ligamål totalt: {rec.gf} scoret, {rec.ga} sluppet inn
          </p>
        </section>

        <div className="profil__mid">
          <Panel eyebrow="Klubben" title={me.name} action={<Crest short={me.short} primary={teamColor(me)} size={52} />} className="rise">
            <div className="clubfacts">
              <div>
                <small>Divisjon</small>
                <b>{world.division}</b>
              </div>
              <div>
                <small>Stadion</small>
                <b>{seats.toLocaleString("nb-NO")}</b>
              </div>
              <div>
                <small>Sesonger</small>
                <b>{rec.seasons + 1}</b>
              </div>
            </div>
            {badge && (
              <p className="clubbadge">
                <span style={{ color: badge.color }}>
                  <Medal size={26} />
                </span>
                {badge.name}
              </p>
            )}
            <Members />
          </Panel>

          <Panel eyebrow="Sesongen" title="Avspark og pause" className="rise">
            <div className="setting">
              <span>
                <b>Avspark</b>
                <small>
                  {online?.league.mode === "test"
                    ? "Testliga: ny runde hvert 10. minutt, cup i et ekstra tidsrom etter runde 5, 10, 15 og 18."
                    : online
                      ? "Liga kl. 19:00 mandag til fredag. Fjordcupen lørdag kl. 13:00."
                      : "Treningsligaen i nettleseren: du starter rundene selv."}
                </small>
              </span>
            </div>
            <PauseBox />
          </Panel>
        </div>

        <div className="profil__right">
          <Panel eyebrow="Troféskap" title="Titler" className="rise">
            {honours.length ? (
              <div className="shelf">
                {honours.map((h, i) => (
                  <div key={`${h.season}-${h.kind}-${i}`} className="trophy">
                    <span className="trophy__art">
                      <HonourArt h={h} />
                    </span>
                    <b>{h.name}</b>
                    <small>
                      Sesong {h.season}
                      {h.detail ? ` · ${h.detail}` : ""}
                    </small>
                  </div>
                ))}
              </div>
            ) : (
              <div className="legend-empty">
                <span className="display display--m">Tomt ennå</span>
                <p className="muted small">Vinn divisjonen, rykk opp eller vinn Fjordcupen.</p>
              </div>
            )}
          </Panel>
          <Panel eyebrow="Æresgalleri" title="Legender" className="rise">
            {legends.length ? (
              <div className="legends">
                {legends.map((l) => (
                  <div key={`${l.name}-${l.retired}`} className="legend">
                    <b>{l.name}</b>
                    <small>
                      {POS[l.pos]} · {l.seasons} sesonger · {l.games} kamper · {l.goals} mål · la opp sesong {l.retired}
                    </small>
                  </div>
                ))}
              </div>
            ) : (
              <div className="legend-empty">
                <span className="display display--m">Ingen ennå</span>
                <p className="muted small">Spillere som legger opp etter minst tre sesonger i klubben får en plass her.</p>
              </div>
            )}
          </Panel>
          {(me.career ?? []).length > 0 && (
            <Panel eyebrow="Historikk" title="Sesonger" className="rise">
              <table className="ltable ltable--small">
                <thead>
                  <tr>
                    <th>Sesong</th>
                    <th>Div</th>
                    <th>Plass</th>
                    <th>V-U-T</th>
                    <th>Mål</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(me.career ?? [])].reverse().map((c) => (
                    <tr key={c.season}>
                      <td>{c.season}</td>
                      <td>{c.division}</td>
                      <td>{c.position}.</td>
                      <td>
                        {c.w}-{c.d}-{c.l}
                      </td>
                      <td>
                        {c.gf}–{c.ga}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </div>
      </div>
    </main>
  );
}
