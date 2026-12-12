"use client";

import { RoleNote } from "./Members";
import { useEffect, useState } from "react";
import { icons } from "@/ui/hub/icons";
import { Panel, Segmented, Slider, Sticker, Toggle } from "@/ui/kit/ui";
import { FORMATIONS, FORMATION_SPOTS, useGame, type Formation } from "@/ui/state/game";
import { useWorld } from "@/ui/state/world";
import { club as clubOf, myClub, myFixture } from "@/game/league";
import { THEN_LABEL, WHEN_LABEL } from "@/game/players";
import { dayLabel, roundDate } from "@/game/schedule";
import { kickoffLabel } from "@/ui/online/time";
import type { TacticRule, ThenKey, WhenKey } from "@/game/types";
import type { Press, Style, Tactics, Tempo } from "@/engine/types";
import { OrdersEditor } from "@/ui/match/Orders";
import "@/ui/match/match.css";
import "./taktikk.css";

const PRESS: readonly Press[] = ["low", "mid", "high"];
const STYLE: readonly Style[] = ["short", "mixed", "long"];
const TEMPO: readonly Tempo[] = ["slow", "normal", "fast"];
const PRESS_L: Record<Press, string> = { low: "Lavt", mid: "Middels", high: "Høyt" };
const STYLE_L: Record<Style, string> = { short: "Korte", mixed: "Blandet", long: "Lange" };
const TEMPO_L: Record<Tempo, string> = { slow: "Rolig", normal: "Normalt", fast: "Høyt" };

const FORMATION_NOTE: Record<Formation, string> = {
  "2-2": "To bak, to fremme. Slår 1-2-1 og 1-1-2, taper mot 2-1-1 og 3-1.",
  "1-2-1": "Diamant med to på midten. Slår 2-1-1 og 3-1, taper mot 2-2 og 1-1-2.",
  "2-1-1": "Trygg med ankermidtbane. Slår 2-2 og 3-1, taper mot 1-2-1 og 1-1-2.",
  "1-1-2": "Offensiv med to spisser. Slår 1-2-1 og 2-1-1, taper mot 2-2 og 3-1.",
  "3-1": "Defensiv mur. Slår 2-2 og 1-1-2, taper mot 1-2-1 og 2-1-1.",
};

const PRESS_NOTE: Record<Press, string> = {
  high: "Vinner ballen høyt mot lag som spiller kort. Sårbar for lange baller bak.",
  mid: "Trygt midt imellom.",
  low: "Stenger rommet bak. Tålmodig kortpasningsspill og langskudd kan bryte det.",
};

function MiniPitch({ f }: { f: Formation }) {
  return (
    <svg viewBox="0 0 60 80" width="56" height="74" aria-hidden>
      <rect x="2" y="2" width="56" height="76" rx="5" fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.25)" strokeWidth="1" />
      <path d="M2 40 H58" stroke="rgba(255,255,255,.18)" />
      <circle cx="30" cy="40" r="7" fill="none" stroke="rgba(255,255,255,.18)" />
      <circle cx="30" cy="72" r="3.2" fill="rgba(255,255,255,.45)" />
      {FORMATION_SPOTS[f].map(([x, z], i) => (
        <circle key={i} cx={30 + x * 6.2} cy={66 + z * 7.3} r="3.2" fill="currentColor" />
      ))}
    </svg>
  );
}

const WHEN = Object.keys(WHEN_LABEL) as WhenKey[];
const THEN = Object.keys(THEN_LABEL) as ThenKey[];

export function TaktikkScreen() {
  const g = useGame();
  const { world, act, online } = useWorld();
  const me = myClub(world);
  const [t, setT] = useState<Tactics>(me.tactics);
  const [rules, setRules] = useState<TacticRule[]>(me.rules);
  const [captain, setCaptain] = useState(me.players.find((p) => p.captain)?.id ?? "");
  const [draft, setDraft] = useState<{ when: WhenKey; then: ThenKey }>({ when: "lastMinute", then: "tempoFast" });
  const [saved, setSaved] = useState(true);
  const dirty = () => setSaved(false);
  const set = (change: Partial<Tactics>) => {
    setT({ ...t, ...change });
    dirty();
  };
  useEffect(() => {
    g.setFormation(t.formation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.formation]);

  const fx = myFixture(world);
  const opp = fx ? clubOf(world, fx.side === "home" ? fx.away : fx.home) : null;
  const kickAt = online?.league.kickoffs[world.round];
  const when = fx ? (kickAt ? kickoffLabel(kickAt) : `${dayLabel(roundDate(world.seasonStart, world.round))} 19:00`) : "";
  const outfield = me.players.filter((p) => p.pos !== "K");
  const squad = outfield.filter((p) => p.role !== "reserve").sort((a, b) => (a.role === b.role ? 0 : a.role === "start" ? -1 : 1));

  const save = () => {
    void act({ type: "saveTactics", tactics: { ...t }, rules, captain }).then((r) => setSaved(r.ok));
  };

  return (
    <main className="page taktikk">
      <RoleNote action="saveTactics" what="trener og eier" />
      <Panel eyebrow={opp ? `Mot ${opp.name} · ${when}` : "Taktikk"} title="Taktikk" className="tk__left rise">
        <span className="eyebrow tk__label">Formasjon</span>
        <div className="formations">
          {FORMATIONS.map((f) => (
            <button key={f} className={`formation${t.formation === f ? " is-on" : ""}`} onClick={() => set({ formation: f })}>
              <MiniPitch f={f} />
              <b>{f}</b>
            </button>
          ))}
        </div>
        <p className="tk__note">{FORMATION_NOTE[t.formation]}</p>

        <div className="tk__grid">
          <div>
            <span className="eyebrow tk__label">Press</span>
            <Segmented options={PRESS} value={t.press} labels={PRESS_L} onChange={(v) => set({ press: v })} />
          </div>
          <div>
            <span className="eyebrow tk__label">Pasninger</span>
            <Segmented options={STYLE} value={t.style} labels={STYLE_L} onChange={(v) => set({ style: v })} />
          </div>
          <div>
            <span className="eyebrow tk__label">Tempo</span>
            <Segmented options={TEMPO} value={t.tempo} labels={TEMPO_L} onChange={(v) => set({ tempo: v })} />
          </div>
          <div>
            <span className="eyebrow tk__label">Automatisk bytte under · {t.subAtEnergy ? `${t.subAtEnergy} %` : "av"}</span>
            <Slider value={t.subAtEnergy} min={0} max={80} onChange={(v) => set({ subAtEnergy: Math.round(v / 5) * 5 })} left="Av" right="Tidlig" />
          </div>
        </div>
        <p className="tk__note">{PRESS_NOTE[t.press]} Raskt tempo gir flere sjanser for begge lag og sliter mer: bra når dere er best, dårlig når dere er svakest.</p>

        {opp && (
          <p className="tk__note">
            Speiding: {opp.name} spiller vanligvis {opp.tactics.formation}, {PRESS_L[opp.tactics.press].toLowerCase()} press og {STYLE_L[opp.tactics.style].toLowerCase()} pasninger.
            {opp.manager === "smart" ? " Manageren deres svarer på endringer underveis." : ""}
          </p>
        )}

        <span className="eyebrow tk__label">Roller</span>
        <div className="roles">
          <label className="role">
            <span>Kaptein</span>
            <select className="select" value={captain} onChange={(e) => (setCaptain(e.target.value), dirty())}>
              {me.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shirt}. {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="role">
            <span>Skyter først</span>
            <select className="select" value={t.shooter ?? ""} onChange={(e) => set({ shooter: e.target.value || undefined })}>
              <option value="">Ingen fast</option>
              {outfield.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shirt}. {p.name} · skudd {p.ratings.skudd}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Panel>

      <div className="tk__center" />

      <div className="tk__right">
      <Panel eyebrow={opp ? `Dekking gjelder ${opp.name}` : "Gjelder neste kamp"} title="Spillerinstrukser" className="rise">
        <OrdersEditor
          players={squad.map((p) => ({ id: p.id, name: p.name, shirt: p.shirt }))}
          opponents={(opp?.players ?? []).filter((p) => p.pos !== "K" && p.role !== "reserve").map((p) => ({ id: p.id, name: p.name, shirt: p.shirt }))}
          orders={t.orders ?? {}}
          benchFrom={squad.filter((p) => p.role === "start").length}
          onChange={(orders) => set({ orders })}
        />
      </Panel>
      <Panel eyebrow="Brukes når du ikke er pålogget" title="Forhåndsinstrukser" className="rise">
        <div className="rules">
          {rules.length === 0 && <p className="muted small">Ingen instrukser. Legg til en under.</p>}
          {rules.map((r) => (
            <div key={r.id} className={`rule${r.on ? "" : " is-off"}`}>
              <div className="rule__text">
                <span className="rule__when">
                  <i>Når</i> {WHEN_LABEL[r.when].toLowerCase()}
                </span>
                <span className="rule__then">
                  {icons.chevron} {THEN_LABEL[r.then]}
                </span>
              </div>
              <Toggle
                on={r.on}
                label={WHEN_LABEL[r.when]}
                onChange={(on) => {
                  setRules(rules.map((x) => (x.id === r.id ? { ...x, on } : x)));
                  dirty();
                }}
              />
              <button
                className="iconbtn rule__del"
                aria-label="Fjern instruks"
                title="Fjern"
                onClick={() => {
                  setRules(rules.filter((x) => x.id !== r.id));
                  dirty();
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="rule-new">
          <span className="eyebrow">Ny instruks</span>
          <select className="select" value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value as WhenKey })}>
            {WHEN.map((w) => (
              <option key={w} value={w}>
                {WHEN_LABEL[w]}
              </option>
            ))}
          </select>
          <select className="select" value={draft.then} onChange={(e) => setDraft({ ...draft, then: e.target.value as ThenKey })}>
            {THEN.map((w) => (
              <option key={w} value={w}>
                {THEN_LABEL[w]}
              </option>
            ))}
          </select>
          <button
            className="btn btn--ghost btn--s"
            onClick={() => {
              setRules([...rules, { id: `r${rules.length + 1}-${draft.when}-${draft.then}`, ...draft, on: true }]);
              dirty();
            }}
          >
            {icons.plus} Legg til
          </button>
          <p className="muted small">Sjekkes hvert 15. sekund. Senere instrukser vinner hvis to gjelder samtidig.</p>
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
          <button className="btn btn--lime" disabled={saved} onClick={save}>
            Lagre taktikk
          </button>
        </div>
      </Panel>
      </div>
    </main>
  );
}
