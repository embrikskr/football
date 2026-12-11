"use client";

import { useSearchParams } from "next/navigation";
import { useWorld } from "@/ui/state/world";
import { MatchScreen } from "./MatchScreen";
import { OnlineMatch, StoredOnline } from "./OnlineMatch";

/** /kamp: online league matches come from the server, the rest runs here. */
export function KampRoute() {
  const params = useSearchParams();
  const { world, online } = useWorld();
  if (online) {
    if (params.get("modus") === "liga") return <OnlineMatch />;
    const vis = params.get("vis");
    const rec = vis ? world.results.find((r) => r.id === vis) : null;
    if (vis && rec?.stored) return <StoredOnline world={world} id={vis} />;
  }
  return <MatchScreen />;
}
