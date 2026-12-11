"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { club } from "@/ui/mock/club";

/** Client-side view state shared by the 3D scene and the screens. Nothing here is authoritative. */
interface GameView {
  hoveredId: string | null;
  setHoveredId: (id: string | null) => void;
  selectedId: string;
  setSelectedId: (id: string) => void;
  formation: Formation;
  setFormation: (f: Formation) => void;
  previewKitId: string | null;
  setPreviewKitId: (id: string | null) => void;
}

export const FORMATIONS = ["2-2", "1-2-1", "2-1-1", "1-1-2", "3-1"] as const;
export type Formation = (typeof FORMATIONS)[number];

/** Outfield spots per formation as [x, z]; keeper is always at the own goal. Attack is towards -z. */
export const FORMATION_SPOTS: Record<Formation, [number, number][]> = {
  "2-2": [[-2.4, 0.2], [2.4, 0.2], [-2.2, -5.2], [2.2, -5.2]],
  "1-2-1": [[0, 0.6], [-3, -3], [3, -3], [0, -6.8]],
  "2-1-1": [[-2.4, 0.2], [2.4, 0.2], [0, -3.4], [0, -7]],
  "1-1-2": [[0, 0.6], [0, -3.2], [-2.3, -6.8], [2.3, -6.8]],
  "3-1": [[-3.3, 0.2], [0, 0.8], [3.3, 0.2], [0, -5.6]],
};

const Ctx = createContext<GameView | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState("p5");
  const [formation, setFormation] = useState<Formation>(club.formation as Formation);
  const [previewKitId, setPreviewKitId] = useState<string | null>(null);
  const value = useMemo(
    () => ({ hoveredId, setHoveredId, selectedId, setSelectedId, formation, setFormation, previewKitId, setPreviewKitId }),
    [hoveredId, selectedId, formation, previewKitId],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGame(): GameView {
  const v = useContext(Ctx);
  if (!v) throw new Error("useGame outside GameProvider");
  return v;
}
