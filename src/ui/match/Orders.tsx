"use client";

import { Fragment, useState } from "react";
import { LINES, SHOOT_HABITS, type PlayerOrder } from "@/engine/types";
import { LINE_LABEL, LINE_NOTE, MARK_NOTE, orderSummary, SHOOT_LABEL, SHOOT_NOTE } from "@/game/orders";
import { Choice } from "./MatchScreen";

export interface OrderPerson {
  id: string;
  name: string;
  shirt: number;
}

/**
 * Individual instructions for outfield players: where they play, how much they
 * shoot and whom they mark. Used in the tactics screen and during a match.
 */
export function OrdersEditor({
  players,
  opponents,
  orders,
  onChange,
  disabled = false,
  benchFrom,
}: {
  players: OrderPerson[];
  opponents: OrderPerson[];
  orders: Record<string, PlayerOrder>;
  onChange: (next: Record<string, PlayerOrder>) => void;
  disabled?: boolean;
  /** Index in `players` where the bench starts, to show a divider. */
  benchFrom?: number;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const current = players.find((p) => p.id === sel) ? sel : null;
  const o = (current && orders[current]) || {};
  const oppName = (id: string) => {
    const p = opponents.find((x) => x.id === id);
    return p ? `${p.shirt} ${p.name.split(" ").slice(-1)[0]}` : "motspiller";
  };
  const update = (change: Partial<PlayerOrder>) => {
    if (!current || disabled) return;
    const next: PlayerOrder = { ...o, ...change };
    if (next.line === "normal") delete next.line;
    if (next.shoot === "normal") delete next.shoot;
    if (!next.mark) delete next.mark;
    const all = { ...orders };
    if (Object.keys(next).length) all[current] = next;
    else delete all[current];
    // Only one of our players marks each opponent.
    if (next.mark) for (const [id, x] of Object.entries(all)) if (id !== current && x.mark === next.mark) {
      const { mark: _drop, ...rest } = x;
      if (Object.keys(rest).length) all[id] = rest;
      else delete all[id];
    }
    onChange(all);
  };
  const markOk = !o.mark || opponents.some((p) => p.id === o.mark);

  return (
    <div className="orders">
      <div className="orders__list">
        {players.map((p, i) => {
          const sum = orderSummary(orders[p.id], oppName);
          return (
            <Fragment key={p.id}>
            {i === benchFrom && i > 0 && <span className="orders__div">Benk · gjelder når de kommer inn</span>}
            <button className={`orders__p${current === p.id ? " is-sel" : ""}`} onClick={() => setSel(current === p.id ? null : p.id)}>
              <span className="who__num">{p.shirt}</span>
              <span className="orders__name">{p.name}</span>
              <span className={`orders__sum${sum ? " is-set" : ""}`}>{sum || "Normal"}</span>
            </button>
            </Fragment>
          );
        })}
      </div>
      {current ? (
        <div className="orders__edit">
          <Choice label="Posisjon" options={LINES} value={o.line ?? "normal"} labels={LINE_LABEL} onPick={(v) => update({ line: v })} />
          <p className="orders__note">{LINE_NOTE[o.line ?? "normal"]}</p>
          <Choice label="Avslutning" options={SHOOT_HABITS} value={o.shoot ?? "normal"} labels={SHOOT_LABEL} onPick={(v) => update({ shoot: v })} />
          <p className="orders__note">{SHOOT_NOTE[o.shoot ?? "normal"]}</p>
          <label className="orders__mark">
            <span className="eyebrow">Dekk</span>
            <select className="select" value={markOk ? (o.mark ?? "") : ""} disabled={disabled || opponents.length === 0} onChange={(e) => update({ mark: e.target.value || undefined })}>
              <option value="">Ingen, soneforsvar</option>
              {opponents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shirt}. {p.name}
                </option>
              ))}
            </select>
          </label>
          <p className="orders__note">{MARK_NOTE}</p>
        </div>
      ) : (
        <p className="orders__note">Trykk på en spiller for å gi en egen instruks. Uten instruks spiller han rollen sin i formasjonen.</p>
      )}
    </div>
  );
}
