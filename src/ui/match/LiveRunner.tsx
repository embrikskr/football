"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { finishRound } from "@/game/league";
import { finishLocal, nextCupRound, playCupRound } from "@/game/cup";
import { useWorld } from "@/ui/state/world";
import "./match.css";
import { clock, scoreAt } from "./replay";
import { getSession, isOver, result, sync } from "./session";

/**
 * Keeps a live match running while the manager is on another tab, saves the
 * result when the final whistle goes, and shows a small live score.
 */
export function LiveRunner() {
  const { world, setWorld, online } = useWorld();
  const worldRef = useRef(world);
  worldRef.current = world;
  const onlineRef = useRef(!!online);
  onlineRef.current = !!online;
  const path = usePathname();
  const [, tick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      const s = getSession();
      if (!s) return;
      const t = sync(s);
      if (!s.applied && isOver(s, t)) {
        s.applied = true;
        const w = worldRef.current;
        if (s.kind === "liga" && w.round === s.round && !onlineRef.current) {
          setWorld(finishLocal(w, (x) => finishRound(x, [{ input: s.input, result: result(s) }, ...s.others])));
        } else if (s.kind === "cup" && nextCupRound(w) === s.round && !onlineRef.current) {
          setWorld(finishLocal(w, (x) => playCupRound(x, [{ input: s.input, result: result(s) }, ...s.others])));
        } else if (s.kind === "trening") {
          setWorld({ ...w, trainingPlayed: w.trainingPlayed + 1 });
        }
      }
      tick((x) => x + 1);
    }, 400);
    return () => clearInterval(id);
  }, [setWorld]);

  const s = getSession();
  if (!s || path.startsWith("/kamp")) return null;
  const t = sync(s);
  if (isOver(s, t)) return null;
  const sc = scoreAt(s.state.events, t);
  return (
    <Link href="/kamp" className="livepill">
      <span className="live-dot" /> Direkte · {s.shorts.home} {sc.home}–{sc.away} {s.shorts.away} · {clock(t)}
    </Link>
  );
}
