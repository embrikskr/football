"use client";

import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { club, manager, members, trophies } from "@/ui/mock/club";
import { Ball, Crest, Medal, Trophy } from "@/ui/kit/art";
import { Panel, Segmented, Sticker, Toggle } from "@/ui/kit/ui";
import "./profil.css";

const ROLE_INFO: Record<string, string> = {
  Eier: "Alt, også økonomi og invitasjoner",
  Trener: "Taktikk, bytter og forhåndsinstrukser",
  Speider: "Bud på markedet innenfor budsjett",
  Økonomi: "Lønn og salg",
};

export function ProfilScreen() {
  const [pause, setPause] = useState(false);
  const [notify, setNotify] = useState({ avspark: true, bud: true, resultat: false });
  const [group, setGroup] = useState<"18" | "20" | "22">("20");
  const { w, d, l } = manager.record;
  const pct = Math.round((w / (w + d + l)) * 100);

  return (
    <main className="page profil">
      <div className="profil__grid">
        <section className="mcard rise">
          <div className="tex-rays" />
          <div className="mcard__avatar">
            <span>{manager.name[0]}</span>
            <i className="mcard__lvl">{manager.level}</i>
          </div>
          <Sticker tone="lime" tilt={-3}>
            {manager.title}
          </Sticker>
          <h1 className="display mcard__name">{manager.name}</h1>
          <p className="muted">
            {club.name} · siden {manager.joined}
          </p>
          <div className="mcard__record">
            <div>
              <b>{w}</b>
              <small>Seire</small>
            </div>
            <div>
              <b>{d}</b>
              <small>Uavgjort</small>
            </div>
            <div>
              <b>{l}</b>
              <small>Tap</small>
            </div>
          </div>
          <div className="ring" style={{ ["--p" as string]: `${pct}%` }}>
            <span>
              <b>{pct}%</b>
              <small>vinnerprosent</small>
            </span>
          </div>
        </section>

        <div className="profil__mid">
          <Panel eyebrow="Klubben" title={club.name} action={<Crest short={club.short} primary={club.colors.primary} secondary={club.colors.secondary} size={52} />} className="rise">
            <div className="clubfacts">
              <div>
                <small>Divisjon</small>
                <b>{club.division}</b>
              </div>
              <div>
                <small>Stadion</small>
                <b>Fjordarena</b>
              </div>
              <div>
                <small>Grunnlagt</small>
                <b>{club.founded}</b>
              </div>
            </div>
            <span className="eyebrow">Medlemmer · {members.length}</span>
            <div className="members">
              {members.map((m) => (
                <div key={m.name} className="member">
                  <span className="member__av" style={{ background: m.color }}>
                    {m.name[0]}
                    <i className={m.online ? "on" : ""} />
                  </span>
                  <span className="member__body">
                    <b>
                      {m.name} <em className={`role role--${m.role}`}>{m.role}</em>
                    </b>
                    <small>{ROLE_INFO[m.role]}</small>
                  </span>
                </div>
              ))}
            </div>
            <button className="btn btn--ghost btn--block">{icons.plus} Inviter en venn</button>
          </Panel>

          <Panel eyebrow="Innstillinger" title="Sesong og varsler" className="rise">
            <div className="setting">
              <span>
                <b>Avsparkgruppe</b>
                <small>Alle i divisjonen spiller samtidig. Gjelder fra neste sesong.</small>
              </span>
              <Segmented options={["18", "20", "22"] as const} value={group} onChange={setGroup} labels={{ "18": "18:00", "20": "20:00", "22": "22:00" }} />
            </div>
            {(
              [
                ["avspark", "Varsel 15 min før avspark"],
                ["bud", "Varsel når noen byr over deg"],
                ["resultat", "Resultat etter hver kamp"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="setting">
                <span>
                  <b>{label}</b>
                </span>
                <Toggle on={notify[k]} onChange={(v) => setNotify({ ...notify, [k]: v })} label={label} />
              </div>
            ))}
            <div className={`pausebox${pause ? " is-on" : ""}`}>
              <div className="pausebox__icon">{icons.pause}</div>
              <span>
                <b>Pause neste sesong</b>
                <small>
                  Klubben fryses: ingen kamper, aldring, lønn eller marked. Plassen i divisjonen holdes i én måned. Må meldes før sesongstart.
                </small>
              </span>
              <Toggle on={pause} onChange={setPause} label="Pause neste sesong" />
            </div>
          </Panel>
        </div>

        <div className="profil__right">
          <Panel eyebrow="Trofeskap" title="Æresgalleri" className="rise">
            <div className="shelf">
              {trophies.map((t) => (
                <div key={t.name} className="trophy">
                  <span className="trophy__art">{t.kind === "cup" ? <Trophy size={58} /> : t.kind === "star" ? <Medal size={56} color="#ffd54a" /> : <Ball size={50} />}</span>
                  <b>{t.name}</b>
                  <small>{t.detail}</small>
                </div>
              ))}
              <div className="trophy trophy--empty">
                <span className="trophy__art">?</span>
                <b>Divisjon 5</b>
                <small>Vinn ligaen</small>
              </div>
            </div>
          </Panel>
          <Panel eyebrow="Legender" title="Pensjonerte spillere" className="rise">
            <div className="legend-empty">
              <span className="display display--m">Ingen ennå</span>
              <p className="muted small">Spillere som legger opp etter lang tid i klubben får en plass her.</p>
            </div>
          </Panel>
        </div>
      </div>
    </main>
  );
}
