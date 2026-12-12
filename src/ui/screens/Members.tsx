"use client";

import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { canDo, ROLE_INFO, ROLE_LABEL } from "@/game/members";
import type { ClubRole, PublicMember } from "@/game/types";
import { api } from "@/ui/online/api";
import { useWorld } from "@/ui/state/world";

const ONLINE_MS = 5 * 60_000;

function seenLabel(seen: number | undefined, now: number): string {
  if (!seen) return "";
  const min = Math.round((now - seen) / 60_000);
  if (min < 5) return "inne nå";
  if (min < 60) return `sist inne for ${min} min siden`;
  const h = Math.round(min / 60);
  if (h < 24) return `sist inne for ${h} t siden`;
  return `sist inne for ${Math.round(h / 24)} d siden`;
}

/** The club's members and roles. Online clubs can invite friends; the owner hands out roles. */
export function Members() {
  const { world, online } = useWorld();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [inviteRole, setInviteRole] = useState<"coach" | "director">("coach");
  const me = world.me;
  const now = Date.now() + (online?.offset ?? 0);

  if (!online || !me) {
    return (
      <>
        <span className="eyebrow">Medlemmer · 1</span>
        <div className="members">
          <div className="member">
            <span className="member__av">
              M<i className="on" />
            </span>
            <span className="member__body">
              <b>
                Du <em className="role">Eier</em>
              </b>
              <small>Treningsligaen i denne nettleseren</small>
            </span>
          </div>
        </div>
        <p className="muted small">Klubber med flere medlemmer finnes i online liga. Logg inn og start en klubb, så kan du invitere venner med en kode.</p>
      </>
    );
  }

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setMsg("");
    try {
      const r = (await fn()) as { message?: string; left?: boolean };
      if (r?.message) setMsg(r.message);
      await online.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  const owner = me.role === "owner";
  const setRole = (m: PublicMember, role: ClubRole) => run(() => api.member("role", m.id, role));
  const remove = (m: PublicMember) => {
    if (!window.confirm(m.me ? "Forlate klubben?" : `Fjerne ${m.name} fra klubben?`)) return;
    void run(() => api.member("remove", m.id));
  };

  return (
    <>
      <span className="eyebrow">Medlemmer · {me.members.length}</span>
      <div className="members">
        {me.members.map((m) => (
          <div key={m.id} className="member">
            <span className="member__av">
              {m.name[0]?.toUpperCase()}
              <i className={m.me || (m.seen && now - m.seen < ONLINE_MS) ? "on" : ""} />
            </span>
            <span className="member__body">
              <b>
                {m.name}
                {m.me ? " (deg)" : ""} <em className="role">{ROLE_LABEL[m.role]}</em>
              </b>
              <small>{m.me ? ROLE_INFO[m.role] : seenLabel(m.seen, now) || ROLE_INFO[m.role]}</small>
            </span>
            {owner && !m.me && (
              <span className="member__tools">
                <select className="input input--tiny" value={m.role} disabled={busy} onChange={(e) => void setRole(m, e.target.value as ClubRole)} aria-label={`Rolle for ${m.name}`}>
                  {(["owner", "coach", "director"] as const).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <button className="btn btn--ghost btn--s" disabled={busy} onClick={() => remove(m)} aria-label={`Fjern ${m.name}`}>
                  ×
                </button>
              </span>
            )}
            {!owner && m.me && (
              <button className="btn btn--ghost btn--s" disabled={busy} onClick={() => remove(m)}>
                Forlat
              </button>
            )}
          </div>
        ))}
      </div>
      {owner && (
        <div className="invite">
          {me.invite ? (
            <div className="invite__code">
              <small>Invitasjonskode · gir rollen {ROLE_LABEL[me.invite.role].toLowerCase()}</small>
              <b>{me.invite.code}</b>
              <button className="btn btn--ghost btn--s" onClick={() => void navigator.clipboard?.writeText(me.invite!.code).then(() => setMsg("Koden er kopiert."))}>
                Kopier
              </button>
            </div>
          ) : null}
          <div className="invite__make">
            <select className="input input--tiny" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as "coach" | "director")} aria-label="Rolle for den nye">
              <option value="coach">Som trener</option>
              <option value="director">Som sportssjef</option>
            </select>
            <button className="btn btn--ghost" disabled={busy || me.members.length >= 5} onClick={() => void run(() => api.invite(inviteRole))}>
              {icons.plus} {me.invite ? "Ny kode" : "Inviter en venn"}
            </button>
          </div>
          <p className="muted small">Vennen logger inn, velger «Har en kode» og skriver inn koden. Koden virker én gang. Opptil fem medlemmer.</p>
        </div>
      )}
      {msg && <p className="muted small">{msg}</p>}
    </>
  );
}

/** Shown on a screen when the member's role cannot make changes there. */
export function RoleNote({ action, what }: { action: Parameters<typeof canDo>[1]; what: string }) {
  const { world } = useWorld();
  const role = world.me?.role;
  if (!role || canDo(role, action)) return null;
  return (
    <p className="role-note">
      Du er {ROLE_LABEL[role].toLowerCase()} i klubben. Bare {what} kan gjøre endringer her. Du kan se alt.
    </p>
  );
}
