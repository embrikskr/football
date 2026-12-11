"use client";

import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { club, players, POS_LABEL, valueFor, wageFor, type MockPlayer, type SquadRole } from "@/ui/mock/club";
import { kits } from "@/ui/mock/content";
import { Portrait } from "@/ui/kit/art";
import { AttrBar, Coins, FormBar, nf, Panel, SkillBadge, Sticker } from "@/ui/kit/ui";
import { useGame } from "@/ui/state/game";
import "./stall.css";

const GROUPS: { role: SquadRole; label: string; hint: string }[] = [
  { role: "start", label: "Startfemmer", hint: "På banen fra start" },
  { role: "bench", label: "Benk", hint: "Flygende bytter" },
  { role: "reserve", label: "Reserver", hint: "Ikke i kamptroppen" },
];

const ATTR_LABEL: Record<keyof MockPlayer["ratings"], string> = {
  skudd: "Skudd",
  pasning: "Pasning",
  forsvar: "Forsvar",
  fart: "Fart",
  utholdenhet: "Utholdenhet",
  keeper: "Keeper",
};

function ageNote(age: number) {
  if (age < 22) return "Utvikler seg raskt";
  if (age < 25) return "På vei mot toppen";
  if (age <= 29) return "I toppform-alder";
  if (age <= 32) return "Begynner å dale";
  return "Nærmer seg pensjon";
}

function Row({ p, selected, onSelect, onHover }: { p: MockPlayer; selected: boolean; onSelect: () => void; onHover: (h: boolean) => void }) {
  const kit = kits[club.kitId]!;
  const k = p.pos === "K" ? kit.keeper : kit.outfield;
  return (
    <button className={`srow${selected ? " is-sel" : ""}`} onClick={onSelect} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)}>
      <Portrait skin={p.skin} hair={p.hair} hairStyle={p.hairStyle} shirt={k.shirt} trim={k.trim} size={44} />
      <span className="srow__num">{p.shirt}</span>
      <span className="srow__name">
        <b>
          {p.name}
          {p.captain && <i className="cap">K</i>}
        </b>
        <small>
          {POS_LABEL[p.pos]} · {p.age} år
        </small>
      </span>
      <span className="srow__form">
        <FormBar value={p.form} />
        <small>{p.form} %</small>
      </span>
      <SkillBadge value={p.skill} size="s" />
    </button>
  );
}

export function StallScreen() {
  const g = useGame();
  const [toast, setToast] = useState<string | null>(null);
  const p = players.find((x) => x.id === g.selectedId) ?? players[0]!;
  const wages = players.reduce((s, x) => s + wageFor(x.skill), 0);
  const avg = Math.round(players.filter((x) => x.role === "start").reduce((s, x) => s + x.skill, 0) / 5);
  const say = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2600);
  };

  return (
    <main className="page stall">
      <Panel eyebrow={`${club.name} · ${players.length} spillere`} title="Stall" className="stall__list rise">
        <div className="stall__summary">
          <div className="stat">
            <b>{avg}</b>
            <small>Snitt startfemmer</small>
          </div>
          <div className="stat">
            <b>{club.formation}</b>
            <small>Formasjon</small>
          </div>
          <div className="stat">
            <b>{Math.round(players.reduce((s, x) => s + x.age, 0) / players.length)}</b>
            <small>Snittalder</small>
          </div>
        </div>
        {GROUPS.map((grp) => (
          <div key={grp.role} className="sgroup">
            <div className="sgroup__head">
              <span className="eyebrow">{grp.label}</span>
              <span className="muted small">{grp.hint}</span>
            </div>
            {players
              .filter((x) => x.role === grp.role)
              .map((x) => (
                <Row key={x.id} p={x} selected={x.id === p.id} onSelect={() => g.setSelectedId(x.id)} onHover={(h) => g.setHoveredId(h ? x.id : null)} />
              ))}
          </div>
        ))}
        <div className="wagebar">
          <div className="wagebar__top">
            <span>Lønn per sesong</span>
            <span>
              <Coins value={wages} /> <span className="muted">av</span> <Coins value={club.income} />
            </span>
          </div>
          <div className="wagebar__track">
            <span style={{ width: `${(wages / club.income) * 100}%` }} />
          </div>
          <small className="muted">Lønn kan ikke overstige inntekten. Du har {nf.format(club.income - wages)} til nye spillere.</small>
        </div>
      </Panel>

      <div className="stall__hero" aria-hidden>
        <span className="stall__bignum">{p.shirt}</span>
      </div>

      <Panel className="stall__detail rise" key={p.id}>
        <div className="pd__head">
          <div>
            <div className="pd__tags">
              <Sticker tone="lime" tilt={-3}>
                {POS_LABEL[p.pos]}
              </Sticker>
              {p.captain && (
                <Sticker tone="white" tilt={2}>
                  Kaptein
                </Sticker>
              )}
              {p.trait && (
                <Sticker tone="ink" tilt={-1}>
                  {p.trait}
                </Sticker>
              )}
            </div>
            <h1 className="display pd__name">{p.name}</h1>
            <span className="muted">
              #{p.shirt} · {p.age} år · {ageNote(p.age)}
            </span>
          </div>
          <SkillBadge value={p.skill} size="l" />
        </div>

        <div className="pd__stats">
          <div className="stat">
            <b>{p.goals}</b>
            <small>Mål</small>
          </div>
          <div className="stat">
            <b>{p.assists}</b>
            <small>Målgivende</small>
          </div>
          <div className="stat">
            <b>{(p.grades.reduce((a, b) => a + b, 0) / p.grades.length).toFixed(1)}</b>
            <small>Snittkarakter</small>
          </div>
          <div className="stat">
            <b className={p.form < 60 ? "is-low" : ""}>{p.form}%</b>
            <small>Form</small>
          </div>
        </div>

        <div className="pd__attrs">
          {(Object.keys(ATTR_LABEL) as (keyof MockPlayer["ratings"])[])
            .filter((k) => (p.pos === "K" ? true : k !== "keeper"))
            .map((k) => (
              <AttrBar key={k} label={ATTR_LABEL[k]} value={p.ratings[k]} />
            ))}
        </div>

        <div className="pd__grades">
          <span className="eyebrow">Siste fem kamper</span>
          <div>
            {p.grades.map((gr, i) => (
              <span key={i} className={`grade grade--${gr >= 8 ? "hi" : gr >= 6 ? "mid" : "lo"}`}>
                {gr}
              </span>
            ))}
          </div>
        </div>

        <div className="pd__money">
          <div>
            <small>Lønn</small>
            <Coins value={wageFor(p.skill)} />
          </div>
          <div>
            <small>Beregnet verdi</small>
            <Coins value={valueFor(p.skill, p.age)} />
          </div>
          <div>
            <small>Kontrakt</small>
            <b>
              {p.contract} {p.contract === 1 ? "sesong" : "sesonger"}
            </b>
          </div>
        </div>

        {p.form < 60 && (
          <div className="note note--warn">
            {icons.bell}
            <span>
              {p.name.split(" ")[0]} er sliten. Spillere som starter hver kamp mister form. Hvil ham én kamp eller sett inn en forhåndsinstruks.
            </span>
          </div>
        )}

        <div className="pd__actions">
          <button className="btn btn--lime" onClick={() => say(p.role === "start" ? `${p.name} hviler neste kamp.` : `${p.name} er satt i startfemmeren.`)}>
            {p.role === "start" ? "Hvil neste kamp" : "Sett i startfemmer"}
          </button>
          <button className="btn btn--ghost" onClick={() => say(`${p.name} er lagt ut på auksjon i 24 timer.`)}>
            {icons.gavel} Legg ut
          </button>
        </div>
      </Panel>

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
