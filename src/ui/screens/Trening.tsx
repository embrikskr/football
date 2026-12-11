"use client";

import Link from "next/link";
import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { club, players, POS_LABEL } from "@/ui/mock/club";
import { kits } from "@/ui/mock/content";
import { Crest, Portrait } from "@/ui/kit/art";
import { AiBadge, Panel, SkillBadge, Sticker } from "@/ui/kit/ui";
import { useGame } from "@/ui/state/game";
import "./trening.css";

const OPPONENTS = [
  { name: "Granheim FK", short: "GFK", color: "#2f9e44", skill: 58, style: "Lavt press, lange baller", level: "Lett" },
  { name: "Kvitfjell IF", short: "KIF", color: "#94a3b8", skill: 64, style: "Balansert 2-2", level: "Middels" },
  { name: "Myrbakken SK", short: "MSK", color: "#8a4fff", skill: 70, style: "Høyt press, 1-1-2", level: "Vanskelig" },
];

export function TreningScreen() {
  const g = useGame();
  const [opp, setOpp] = useState(1);
  const [started, setStarted] = useState(false);
  const o = OPPONENTS[opp]!;
  const starters = players.filter((p) => p.role === "start");
  const kit = kits[club.kitId]!;
  const avg = Math.round(starters.reduce((s, p) => s + p.skill, 0) / starters.length);

  return (
    <main className="page trening">
      <div className="page__head">
        <div>
          <span className="eyebrow">Kampmodus · Teller ikke i tabellen</span>
          <h1 className="display">Treningskamp</h1>
          <p>Test formasjon og instrukser mot et KI-lag. Fem minutter, to omganger, flygende bytter.</p>
        </div>
      </div>

      <div className="tr__grid">
        <Panel eyebrow="Velg motstander" title="KI-lag" className="rise">
          <div className="opps">
            {OPPONENTS.map((x, i) => (
              <button key={x.name} className={`opp${i === opp ? " is-on" : ""}`} onClick={() => setOpp(i)}>
                <Crest short={x.short} primary={x.color} secondary="#ffffff" size={44} />
                <span className="opp__body">
                  <b>
                    {x.name} <AiBadge />
                  </b>
                  <small>{x.style}</small>
                </span>
                <span className={`lvl lvl--${i}`}>{x.level}</span>
                <SkillBadge value={x.skill} size="s" />
              </button>
            ))}
          </div>
        </Panel>

        <section className="matchup rise">
          <div className="tex-rays" />
          <div className="matchup__team">
            <Crest short={club.short} primary={club.colors.primary} secondary={club.colors.secondary} size={110} />
            <b className="display display--l">{club.name}</b>
            <span>
              Snitt <SkillBadge value={avg} size="s" />
            </span>
          </div>
          <div className="matchup__mid">
            <span className="matchup__vs">VS</span>
            <span className="matchup__info">
              {g.formation} · 2 × 2:30
            </span>
          </div>
          <div className="matchup__team">
            <Crest short={o.short} primary={o.color} secondary="#ffffff" size={110} />
            <b className="display display--l">{o.name}</b>
            <span>
              Snitt <SkillBadge value={o.skill} size="s" />
            </span>
          </div>
        </section>

        <Panel eyebrow={`Formasjon ${g.formation}`} title="Startfemmer" action={<Link href="/taktikk" className="btn btn--ghost btn--s">Endre</Link>} className="rise">
          {starters.map((p) => (
            <div key={p.id} className="tr__player">
              <Portrait skin={p.skin} hair={p.hair} hairStyle={p.hairStyle} shirt={p.pos === "K" ? kit.keeper.shirt : kit.outfield.shirt} trim={kit.outfield.trim} size={40} />
              <span>
                <b>{p.name}</b>
                <small>{POS_LABEL[p.pos]}</small>
              </span>
              <SkillBadge value={p.skill} size="s" />
            </div>
          ))}
        </Panel>
      </div>

      <div className="tr__go">
        {started ? (
          <div className="note">
            {icons.bell}
            <span>Kampvisningen kobles på her når kampmotoren og 2D-avspillingen er klare. Taktikken din er lagret til da.</span>
          </div>
        ) : (
          <Sticker tone="ink" tilt={-1}>
            Ingen premie · Ingen form brukes opp
          </Sticker>
        )}
        <button className="cta cta--wide" onClick={() => setStarted(true)}>
          <span>Start kamp</span>
          {icons.arrow}
        </button>
      </div>
    </main>
  );
}
