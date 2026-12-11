"use client";

import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { nextLeague, players } from "@/ui/mock/club";
import { Panel, Segmented, Slider, Sticker, Toggle } from "@/ui/kit/ui";
import { FORMATIONS, FORMATION_SPOTS, useGame, type Formation } from "@/ui/state/game";
import "./taktikk.css";

const PRESS = ["lavt", "middels", "hoyt"] as const;
const PASS = ["korte", "blandet", "lange"] as const;
const PRESS_L = { lavt: "Lavt", middels: "Middels", hoyt: "Høyt" };
const PASS_L = { korte: "Korte", blandet: "Blandet", lange: "Lange" };

const FORMATION_NOTE: Record<Formation, string> = {
  "2-2": "Balansert. To bak, to fremme.",
  "1-2-1": "Diamant. Bred midtbane, én spiss.",
  "2-1-1": "Trygg bakover med en ankermidtbane.",
  "1-1-2": "Offensiv. To spisser presser høyt.",
  "3-1": "Defensiv mur. Bra når du leder.",
};

function MiniPitch({ f }: { f: Formation }) {
  return (
    <svg viewBox="0 0 60 80" width="56" height="74" aria-hidden>
      <rect x="2" y="2" width="56" height="76" rx="5" fill="#2f7a31" stroke="rgba(255,255,255,.5)" strokeWidth="1.5" />
      <path d="M2 40 H58" stroke="rgba(255,255,255,.4)" />
      <circle cx="30" cy="40" r="7" fill="none" stroke="rgba(255,255,255,.4)" />
      <circle cx="30" cy="72" r="3.6" fill="#ff7a1a" stroke="#0b1230" strokeWidth="1" />
      {FORMATION_SPOTS[f].map(([x, z], i) => (
        <circle key={i} cx={30 + x * 6.2} cy={66 + z * 7.3} r="3.6" fill="#c6f432" stroke="#0b1230" strokeWidth="1" />
      ))}
    </svg>
  );
}

interface Rule {
  id: number;
  when: string;
  then: string;
  on: boolean;
}

const WHEN = ["Vi leder med 2 mål", "Vi ligger under etter pause", "Siste minutt", "En spiller er under 40 % form", "Motstanderen får rødt kort"];
const THEN = ["Gå ned i lavt press", "Bytt til 1-1-2", "Bytt til 3-1", "Ta ut spilleren", "Høyt press og lange baller"];

export function TaktikkScreen() {
  const g = useGame();
  const [press, setPress] = useState<(typeof PRESS)[number]>("hoyt");
  const [pass, setPass] = useState<(typeof PASS)[number]>("korte");
  const [tempo, setTempo] = useState(64);
  const [mentality, setMentality] = useState(58);
  const [roles, setRoles] = useState({ kaptein: "p4", straffer: "p5", dodball: "p4", skudd: "p5" });
  const [rules, setRules] = useState<Rule[]>([
    { id: 1, when: WHEN[0]!, then: THEN[0]!, on: true },
    { id: 2, when: WHEN[1]!, then: THEN[1]!, on: true },
    { id: 3, when: WHEN[3]!, then: THEN[3]!, on: false },
  ]);
  const [draft, setDraft] = useState({ when: WHEN[2]!, then: THEN[4]! });
  const [saved, setSaved] = useState(true);
  const dirty = () => setSaved(false);
  const starters = players.filter((p) => p.role !== "reserve");

  return (
    <main className="page taktikk">
      <Panel eyebrow={`Mot ${nextLeague.opponent} · i dag 19:00`} title="Taktikk" className="tk__left rise">
        <span className="eyebrow tk__label">Formasjon</span>
        <div className="formations">
          {FORMATIONS.map((f) => (
            <button
              key={f}
              className={`formation${g.formation === f ? " is-on" : ""}`}
              onClick={() => {
                g.setFormation(f);
                dirty();
              }}
            >
              <MiniPitch f={f} />
              <b>{f}</b>
            </button>
          ))}
        </div>
        <p className="tk__note">{FORMATION_NOTE[g.formation]}</p>

        <div className="tk__grid">
          <div>
            <span className="eyebrow tk__label">Press</span>
            <Segmented options={PRESS} value={press} labels={PRESS_L} onChange={(v) => (setPress(v), dirty())} />
          </div>
          <div>
            <span className="eyebrow tk__label">Pasninger</span>
            <Segmented options={PASS} value={pass} labels={PASS_L} onChange={(v) => (setPass(v), dirty())} />
          </div>
          <div>
            <span className="eyebrow tk__label">Tempo · {tempo}</span>
            <Slider value={tempo} onChange={(v) => (setTempo(v), dirty())} left="Rolig" right="Høyt tempo" />
          </div>
          <div>
            <span className="eyebrow tk__label">Mentalitet · {mentality}</span>
            <Slider value={mentality} onChange={(v) => (setMentality(v), dirty())} left="Forsvar" right="Angrep" />
          </div>
        </div>

        <span className="eyebrow tk__label">Roller</span>
        <div className="roles">
          {(
            [
              ["kaptein", "Kaptein"],
              ["straffer", "Straffer"],
              ["dodball", "Dødballer"],
              ["skudd", "Skyter først"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="role">
              <span>{label}</span>
              <select
                className="select"
                value={roles[k]}
                onChange={(e) => {
                  setRoles({ ...roles, [k]: e.target.value });
                  dirty();
                }}
              >
                {starters.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shirt}. {p.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </Panel>

      <div className="tk__center" />

      <Panel eyebrow="Brukes når du ikke er pålogget" title="Forhåndsinstrukser" className="tk__right rise">
        <div className="rules">
          {rules.map((r) => (
            <div key={r.id} className={`rule${r.on ? "" : " is-off"}`}>
              <div className="rule__text">
                <span className="rule__when">
                  <i>Når</i> {r.when.toLowerCase()}
                </span>
                <span className="rule__then">
                  {icons.chevron} {r.then}
                </span>
              </div>
              <Toggle
                on={r.on}
                label={r.when}
                onChange={(on) => {
                  setRules(rules.map((x) => (x.id === r.id ? { ...x, on } : x)));
                  dirty();
                }}
              />
            </div>
          ))}
        </div>
        <div className="rule-new">
          <span className="eyebrow">Ny instruks</span>
          <select className="select" value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })}>
            {WHEN.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
          <select className="select" value={draft.then} onChange={(e) => setDraft({ ...draft, then: e.target.value })}>
            {THEN.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
          <button
            className="btn btn--ghost btn--s"
            onClick={() => {
              setRules([...rules, { id: Date.now(), ...draft, on: true }]);
              dirty();
            }}
          >
            {icons.plus} Legg til
          </button>
        </div>

        <div className="tk__save">
          <div>
            {saved ? (
              <Sticker tone="lime" tilt={-2}>
                {icons.check} Lagret
              </Sticker>
            ) : (
              <Sticker tone="coral" tilt={-2}>
                Ikke lagret
              </Sticker>
            )}
            <p className="muted small">Kampen spilles på avspark uansett. Lagret taktikk og instrukser brukes hvis du ikke er her.</p>
          </div>
          <button className="btn btn--lime" disabled={saved} onClick={() => setSaved(true)}>
            Lagre taktikk
          </button>
        </div>
      </Panel>
    </main>
  );
}
