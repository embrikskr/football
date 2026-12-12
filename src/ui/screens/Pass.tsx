"use client";

import { useEffect, useRef, useState } from "react";
import type { PassReward } from "@/content/pass";
import { icons } from "@/ui/hub/icons";
import { kits } from "@/ui/mock/content";
import { Jersey, Medal } from "@/ui/kit/art";
import { Panel, Sticker } from "@/ui/kit/ui";
import { myClub } from "@/game/league";
import { emptyPass, passFor, questText, tierOf, weekOf } from "@/game/pass";
import { ROUNDS } from "@/game/types";
import { useGame } from "@/ui/state/game";
import { useWorld } from "@/ui/state/world";
import "./pass.css";

const KIND_LABEL: Record<PassReward["kind"], string> = { kit: "Drakt", badge: "Merke" };

function RewardArt({ r }: { r: PassReward }) {
  if (r.kind === "kit") {
    const kit = r.kitId ? kits[r.kitId] : undefined;
    return <Jersey shirt={kit?.outfield.shirt ?? "#888"} trim={kit?.outfield.trim ?? "#fff"} size={70} />;
  }
  return (
    <span style={{ color: r.color }}>
      <Medal size={54} />
    </span>
  );
}

function RewardCard({ r, state, worn, previewing, onClick }: { r: PassReward; state: "owned" | "locked" | "premium"; worn: boolean; previewing: boolean; onClick: () => void }) {
  return (
    <button className={`reward reward--${r.track}${state === "owned" ? " is-unlocked" : ""}${previewing ? " is-preview" : ""}${worn ? " is-worn" : ""}`} onClick={onClick}>
      <span className="reward__art">
        <RewardArt r={r} />
      </span>
      <span className="reward__name">{r.name}</span>
      <span className="reward__kind">{worn ? "I bruk" : KIND_LABEL[r.kind]}</span>
      {state === "owned" && <span className="reward__got">{icons.check}</span>}
      {state !== "owned" && <span className="reward__lock">{icons.lock}</span>}
    </button>
  );
}

export function PassScreen() {
  const g = useGame();
  const { world, online, act } = useWorld();
  const track = useRef<HTMLDivElement>(null);
  const [msg, setMsg] = useState("");
  const [picked, setPicked] = useState<PassReward | null>(null);
  const me = myClub(world);
  const content = passFor(world.season);
  const pass = me.pass?.season === world.season ? me.pass : emptyPass(world.season);
  const lvl = tierOf(pass.xp, world.season);
  const owned = new Set(me.cosmetics?.owned ?? []);
  const pct = Math.round((lvl.into / lvl.need) * 100);
  const week = weekOf(Math.min(world.round, ROUNDS - 1));
  const quests = pass.week === week ? pass.quests : [];

  const left = (() => {
    if (online) {
      const last = online.league.kickoffs.at(-1);
      if (!last) return "";
      const days = Math.max(0, Math.ceil((last - (Date.now() + online.offset)) / 86_400_000));
      return online.league.mode === "test" ? `${ROUNDS - world.round} runder igjen` : `${days} dager igjen`;
    }
    return `${ROUNDS - world.round} kampdager igjen`;
  })();

  useEffect(() => {
    const el = track.current?.querySelector(".tier.is-current");
    el?.scrollIntoView({ inline: "center", block: "nearest" });
    return () => g.setPreviewKitId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stateOf = (r: PassReward) => (owned.has(r.id) ? "owned" : r.track === "premium" ? "premium" : "locked");
  const pick = (r: PassReward) => {
    setPicked(r);
    setMsg("");
    if (r.kitId) g.setPreviewKitId(r.kitId);
  };
  const wear = (r: PassReward | null, slot: "kit" | "badge") =>
    void act({ type: "equip", slot, rewardId: r?.id ?? null }).then((res) => {
      setMsg(res.message);
      if (slot === "kit") g.setPreviewKitId(null);
    });

  const worn = (r: PassReward) => me.cosmetics?.[r.kind] === r.id;
  const tiers = Array.from({ length: content.tiers }, (_, i) => i + 1);

  return (
    <main className="page pass">
      <div className="pass__top">
        <Panel className="pass__info rise">
          <Sticker tone="lime">Sesongpass</Sticker>
          <h1 className="display pass__title">{content.name}</h1>
          <p className="muted">
            Sesong {world.season} · {left}
          </p>
          <div className="pass__level">
            <span className="pass__lvl">
              <small>Nivå</small>
              <b>{lvl.tier}</b>
            </span>
            <div className="pass__xp">
              <div className="xpbar xpbar--dark">
                <span style={{ width: `${lvl.tier >= lvl.max ? 100 : pct}%` }} />
              </div>
              <small>{lvl.tier >= lvl.max ? "Hele passet er låst opp" : `${lvl.into} / ${lvl.need} XP til nivå ${lvl.tier + 1} · ${pass.xp} XP denne sesongen`}</small>
            </div>
          </div>
          <p className="muted small pass__how">XP kommer fra kampene: 40 for å spille, 40 for seier, 15 for uavgjort og 3 per mål. Ukeoppdragene gir mest.</p>
          <div className="pass__buy">
            <button className="btn btn--ghost" disabled title="Kjøp er ikke slått på ennå">
              {icons.star} Premium kommer
            </button>
            <span className="muted small">Bare utseende. Gir aldri bedre spillere eller kampstyrke.</span>
          </div>
        </Panel>

        <div className="pass__preview">
          {picked ? (
            <>
              <Sticker tone="white">{stateOf(picked) === "owned" ? (worn(picked) ? "I bruk" : "Din") : `Nivå ${picked.tier}${picked.track === "premium" ? " · premium" : ""}`}</Sticker>
              <b className="display display--l">{picked.name}</b>
              {stateOf(picked) === "owned" ? (
                worn(picked) ? (
                  <button className="btn btn--ghost btn--s" onClick={() => wear(null, picked.kind)}>
                    {picked.kind === "kit" ? "Bruk klubbens egen drakt" : "Ta av merket"}
                  </button>
                ) : (
                  <button className="btn btn--lime btn--s" onClick={() => wear(picked, picked.kind)}>
                    Ta i bruk
                  </button>
                )
              ) : (
                <span className="muted small">{picked.track === "premium" ? "Premium-sporet kan ikke kjøpes ennå." : `Låses opp på nivå ${picked.tier}.`}</span>
              )}
              {picked.kind === "kit" && <span className="muted small">Drakten brukes i kampene og på klubbsiden.</span>}
            </>
          ) : (
            <span className="muted">Klikk på en belønning for å se den på spilleren.</span>
          )}
          {msg && <span className="muted small">{msg}</span>}
        </div>

        <Panel eyebrow={`Uke ${week + 1} av 4`} title="Ukeoppdrag" className="pass__quests rise">
          {quests.length === 0 ? (
            <p className="muted small">Oppdragene for uka kommer etter første kamp i uka. Tre nye hver uke.</p>
          ) : (
            quests.map((q) => (
              <div key={q.kind} className={`quest${q.progress >= q.target ? " is-done" : ""}`}>
                <span className="quest__xp">+{q.xp}</span>
                <span className="quest__body">
                  <b>{questText(q)}</b>
                  <span className="quest__bar">
                    <span style={{ width: `${(Math.min(q.progress, q.target) / q.target) * 100}%` }} />
                  </span>
                </span>
                <span className="quest__n">
                  {Math.min(q.progress, q.target)}/{q.target}
                </span>
              </div>
            ))
          )}
        </Panel>
      </div>

      <div className="track-wrap rise">
        <div className="track__labels">
          <span className="track__label">Gratis</span>
          <span className="track__label track__label--premium">Premium</span>
        </div>
        <div className="track" ref={track}>
          {tiers.map((t) => {
            const free = content.rewards.find((r) => r.tier === t && r.track === "free");
            const prem = content.rewards.find((r) => r.tier === t && r.track === "premium");
            return (
              <div key={t} className={`tier${t <= lvl.tier ? " is-unlocked" : ""}${t === lvl.tier + 1 ? " is-current" : ""}`}>
                <span className="tier__num">{t}</span>
                {free ? <RewardCard r={free} state={stateOf(free)} worn={worn(free)} previewing={picked?.id === free.id} onClick={() => pick(free)} /> : <span className="reward reward--empty" />}
                {prem ? <RewardCard r={prem} state={stateOf(prem)} worn={worn(prem)} previewing={picked?.id === prem.id} onClick={() => pick(prem)} /> : <span className="reward reward--empty" />}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
