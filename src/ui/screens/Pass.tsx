"use client";

import { useEffect, useRef } from "react";
import { icons } from "@/ui/hub/icons";
import { passRewards, seasonPass, type PassReward } from "@/ui/mock/club";
import { kits } from "@/ui/mock/content";
import { Ball, Jersey, Medal, Sparkles } from "@/ui/kit/art";
import { Panel, Sticker } from "@/ui/kit/ui";
import { useGame } from "@/ui/state/game";
import "./pass.css";

const KIND_LABEL: Record<PassReward["kind"], string> = {
  drakt: "Drakt",
  feiring: "Feiring",
  stadion: "Stadion",
  merke: "Merke",
  ball: "Ball",
  xp: "XP",
};

function RewardArt({ r }: { r: PassReward }) {
  const kit = r.kitId ? kits[r.kitId] : undefined;
  switch (r.kind) {
    case "drakt":
      return <Jersey shirt={kit?.outfield.shirt ?? r.color} trim={kit?.outfield.trim ?? "#fff"} size={74} />;
    case "ball":
      return (
        <span style={{ filter: `drop-shadow(0 0 10px ${r.color})` }}>
          <Ball size={56} />
        </span>
      );
    case "merke":
      return <Medal size={60} color={r.color} />;
    case "xp":
      return <span className="xp-art">+250</span>;
    case "stadion":
      return (
        <svg width="78" height="56" viewBox="0 0 78 56" aria-hidden>
          <path d="M4 50 L12 20 H66 L74 50 Z" fill="#26305e" stroke="#0b1230" strokeWidth="2.5" />
          <path d="M12 20 L18 8 H60 L66 20" fill="#3a4470" stroke="#0b1230" strokeWidth="2.5" />
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx={14 + i * 6.3} cy={14 + Math.sin(i) * 2} r="2.4" fill={r.color} />
          ))}
          <path d="M4 50 H74" stroke="#2f7a31" strokeWidth="5" />
        </svg>
      );
    default:
      return (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="14" r="8" fill="#f1c9a8" stroke="#0b1230" strokeWidth="2" />
          <path d="M32 22 V40 M32 26 L16 14 M32 26 L48 14 M32 40 L22 58 M32 40 L42 58" stroke={r.color} strokeWidth="6" strokeLinecap="round" />
          <path d="M8 8 l3 3 M56 8 l-3 3 M6 26 h4 M54 26 h4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
  }
}

function RewardCard({ r, unlocked, previewing, onPreview }: { r: PassReward; unlocked: boolean; previewing: boolean; onPreview: () => void }) {
  const locked = r.premium && !seasonPass.premium;
  return (
    <button
      className={`reward reward--${r.premium ? "premium" : "free"}${unlocked ? " is-unlocked" : ""}${previewing ? " is-preview" : ""}`}
      onClick={onPreview}
      style={{ ["--rc" as string]: r.color }}
    >
      <span className="reward__glow" />
      <span className="reward__art">
        <RewardArt r={r} />
      </span>
      <span className="reward__name">{r.name}</span>
      <span className="reward__kind">{KIND_LABEL[r.kind]}</span>
      {unlocked && !locked && <span className="reward__got">{icons.check}</span>}
      {locked && <span className="reward__lock">{icons.lock}</span>}
    </button>
  );
}

export function PassScreen() {
  const g = useGame();
  const track = useRef<HTMLDivElement>(null);
  const tiers = Array.from(new Set(passRewards.map((r) => r.tier)));
  const preview = passRewards.find((r) => r.kitId === g.previewKitId);
  const pct = Math.round((seasonPass.xp / seasonPass.xpForNext) * 100);

  useEffect(() => {
    const el = track.current?.querySelector(".tier.is-current");
    el?.scrollIntoView({ inline: "center", block: "nearest" });
    return () => g.setPreviewKitId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="page pass">
      <div className="pass__top">
        <Panel className="pass__info rise">
          <div className="tex-halftone" />
          <Sticker tone="lime" tilt={-3}>
            Sesongpass
          </Sticker>
          <h1 className="display pass__title">Mørketid</h1>
          <p className="muted">Sesong 1 · {seasonPass.daysLeft} dager igjen</p>
          <div className="pass__level">
            <span className="pass__lvl">
              <small>Nivå</small>
              <b>{seasonPass.tier}</b>
            </span>
            <div className="pass__xp">
              <div className="xpbar xpbar--dark">
                <span style={{ width: `${pct}%` }} />
              </div>
              <small>
                {seasonPass.xp} / {seasonPass.xpForNext} XP · Spill kamper og fullfør ukeoppdrag
              </small>
            </div>
          </div>
          <div className="pass__buy">
            <button className="btn btn--gold">{icons.star} Lås opp premium</button>
            <span className="muted small">Bare utseende. Gir aldri bedre spillere eller kampstyrke.</span>
          </div>
        </Panel>

        <div className="pass__preview">
          {preview ? (
            <>
              <Sticker tone="white" tilt={-2}>
                Forhåndsvisning
              </Sticker>
              <b className="display display--l">{preview.name}</b>
              <button className="btn btn--ghost btn--s" onClick={() => g.setPreviewKitId(null)}>
                Tilbake til klubbdrakten
              </button>
            </>
          ) : (
            <span className="muted">Klikk på en drakt for å prøve den på spilleren.</span>
          )}
        </div>

        <Panel eyebrow="Denne uka" title="Oppdrag" className="pass__quests rise">
          {[
            { t: "Vinn 3 ligakamper", p: 2, of: 3, xp: 150 },
            { t: "Score 20 mål", p: 17, of: 20, xp: 100 },
            { t: "Spill en lørdagscup", p: 0, of: 1, xp: 200 },
            { t: "Se en annen klubbs kamp direkte", p: 1, of: 1, xp: 50 },
          ].map((q) => (
            <div key={q.t} className={`quest${q.p >= q.of ? " is-done" : ""}`}>
              <span className="quest__xp">+{q.xp}</span>
              <span className="quest__body">
                <b>{q.t}</b>
                <span className="quest__bar">
                  <span style={{ width: `${(q.p / q.of) * 100}%` }} />
                </span>
              </span>
              <span className="quest__n">
                {q.p}/{q.of}
              </span>
            </div>
          ))}
        </Panel>
      </div>

      <div className="track-wrap rise">
        <div className="track__labels">
          <span className="track__label">Gratis</span>
          <span className="track__label track__label--premium">{icons.star} Premium</span>
        </div>
        <div className="track" ref={track}>
          {tiers.map((t) => {
            const items = passRewards.filter((r) => r.tier === t);
            const free = items.find((r) => !r.premium);
            const prem = items.find((r) => r.premium);
            const unlocked = t <= seasonPass.tier;
            return (
              <div key={t} className={`tier${unlocked ? " is-unlocked" : ""}${t === seasonPass.tier + 1 ? " is-current" : ""}`}>
                <span className="tier__num">{t}</span>
                {free ? (
                  <RewardCard r={free} unlocked={unlocked} previewing={g.previewKitId === free.kitId && !!free.kitId} onPreview={() => free.kitId && g.setPreviewKitId(free.kitId)} />
                ) : (
                  <span className="reward reward--empty" />
                )}
                {prem ? (
                  <RewardCard r={prem} unlocked={unlocked} previewing={g.previewKitId === prem.kitId && !!prem.kitId} onPreview={() => prem.kitId && g.setPreviewKitId(prem.kitId)} />
                ) : (
                  <span className="reward reward--empty" />
                )}
              </div>
            );
          })}
          <div className="tier tier--more">
            <Sparkles />
            <b className="display display--m">+15 nivåer</b>
            <span className="muted small">Ny sesong, nytt pass</span>
          </div>
        </div>
      </div>
    </main>
  );
}
