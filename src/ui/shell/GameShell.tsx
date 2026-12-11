"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { GameProvider, useGame } from "@/ui/state/game";
import { TopNav } from "@/ui/hub/TopNav";
import type { SceneMode } from "@/ui/scene/SceneHost";
import { WorldProvider } from "@/ui/state/world";
import { LiveRunner } from "@/ui/match/LiveRunner";

const SceneHost = dynamic(() => import("@/ui/scene/SceneHost"), { ssr: false });

export function modeFor(path: string): SceneMode {
  if (path === "/") return "hub";
  if (path.startsWith("/stall")) return "stall";
  if (path.startsWith("/taktikk")) return "taktikk";
  if (path.startsWith("/pass")) return "pass";
  return "wide";
}

function SceneLayer({ mode }: { mode: SceneMode }) {
  const g = useGame();
  return (
    <div className="scene-layer">
      <SceneHost
        mode={mode}
        hoveredId={g.hoveredId}
        onHover={g.setHoveredId}
        selectedId={g.selectedId}
        onSelect={g.setSelectedId}
        formation={g.formation}
        previewKitId={g.previewKitId}
      />
    </div>
  );
}

export function GameShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const mode = modeFor(path);
  // The match view draws its own pitch; the 3D stadium is not needed behind it.
  const inMatch = path.startsWith("/kamp");
  return (
    <WorldProvider>
      <GameProvider>
        <div className={`shell shell--${mode}${inMatch ? " shell--match" : ""}`}>
          {!inMatch && <SceneLayer mode={mode} />}
          <div className="shell__shade" />
          <TopNav />
          <div className="shell__content">{children}</div>
          <LiveRunner />
        </div>
      </GameProvider>
    </WorldProvider>
  );
}
