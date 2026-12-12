"use client";

import { useState } from "react";
import { icons } from "@/ui/hub/icons";
import { myClub } from "@/game/league";
import { Toggle } from "@/ui/kit/ui";
import { api } from "@/ui/online/api";
import { useWorld } from "@/ui/state/world";

/** Online clubs can sit out next season. Only the owner can switch it. */
export function PauseBox() {
  const { world, online } = useWorld();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const on = !!myClub(world).pause;
  const owner = world.me?.role === "owner";
  const set = async (v: boolean) => {
    setBusy(true);
    try {
      const r = await api.pause(v);
      setMsg(r.message);
      await online?.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className={`pausebox${on ? " is-on" : ""}`}>
      <div className="pausebox__icon">{icons.pause}</div>
      <span>
        <b>{on ? `Pause i sesong ${world.season + 1}` : "Pause neste sesong"}</b>
        <small>
          {online
            ? "Klubben fryses en sesong: ingen kamper, aldring, lønn eller marked. Plassen i divisjonen holdes i én måned, deretter én divisjon ned per ekstra måned. Gjelder fra neste sesong, ikke midt i denne. Etter 30 dager uten at noen logger inn, settes klubben på pause av seg selv."
            : "Pause gjelder online klubber. Treningsligaen i nettleseren venter uansett til du spiller."}
        </small>
        {msg && <small>{msg}</small>}
      </span>
      {online && owner && <Toggle on={on} onChange={(v) => !busy && void set(v)} label="Pause neste sesong" />}
    </div>
  );
}
