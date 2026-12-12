"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Side } from "@/engine/types";
import { Pitch, type PitchSource } from "./Pitch";

const Pitch3D = dynamic(() => import("./Pitch3D").then((m) => m.Pitch3D), {
  ssr: false,
  loading: () => <div className="pitch3d"><div className="pitch3d__msg">Laster 3D …</div></div>,
});

type ViewMode = "2d" | "3d";
const KEY = "femmer:matchview";

/** The match from above (2D) or from the stand (3D); the choice is remembered. */
export function MatchView(props: { source: React.RefObject<PitchSource | null>; ids: Record<Side, string[]>; mySide?: Side; goalLabel?: string }) {
  const [mode, setMode] = useState<ViewMode>("2d");
  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved === "3d" || saved === "2d") setMode(saved);
  }, []);
  const choose = (m: ViewMode) => {
    setMode(m);
    localStorage.setItem(KEY, m);
  };
  return (
    <div className="matchview">
      {mode === "3d" ? <Pitch3D {...props} /> : <Pitch {...props} />}
      <div className="speed matchview__toggle" role="group" aria-label="Visning">
        <button className={mode === "2d" ? "is-on" : ""} onClick={() => choose("2d")}>
          Ovenfra
        </button>
        <button className={mode === "3d" ? "is-on" : ""} onClick={() => choose("3d")}>
          Tribune
        </button>
      </div>
    </div>
  );
}
