"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { GameProvider, useGame } from "@/ui/state/game";
import { TopNav } from "@/ui/hub/TopNav";
import type { SceneMode } from "@/ui/scene/SceneHost";
import { useWorld, WorldProvider } from "@/ui/state/world";
import { club as clubOf, myClub, myFixture } from "@/game/league";
import { normaliseRoles } from "@/game/players";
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
  const { world } = useWorld();
  const me = myClub(world);
  const fx = myFixture(world);
  const opp = fx ? clubOf(world, fx.side === "home" ? fx.away : fx.home) : null;
  const scoreboard = opp ? (fx!.side === "home" ? `${me.short} – ${opp.short}  19:00` : `${opp.short} – ${me.short}  19:00`) : `${me.short}  sesong ${world.season}`;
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
        squad={normaliseRoles(me.players, world.round)}
        scoreboard={scoreboard}
        clubName={me.name}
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
