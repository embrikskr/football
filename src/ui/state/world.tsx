"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { newWorld } from "@/game/create";
import type { World } from "@/game/types";

/**
 * The saved game. In this prototype it lives in the browser (localStorage) and
 * the game functions run here; later the same functions run on the server and
 * this provider only reads.
 */
const KEY = "femmer:world:v1";

interface WorldCtx {
  world: World;
  setWorld: (w: World) => void;
  update: (fn: (w: World) => World) => void;
  reset: () => void;
}

const Ctx = createContext<WorldCtx | null>(null);

function freshWorld(): World {
  const seed = `w-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  // Round 1 is played today (or on the next weekday).
  return newWorld(seed, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
}

function load(): World {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const w = JSON.parse(raw) as World;
      if (w.version === 1 && Array.isArray(w.clubs)) return w;
    }
  } catch {
    // Broken save: start over.
  }
  return freshWorld();
}

function save(w: World) {
  try {
    localStorage.setItem(KEY, JSON.stringify(w));
  } catch {
    // Full storage: drop old replays and try once more.
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...w, results: w.results.map((r) => ({ ...r, replay: undefined })) }));
    } catch {
      /* give up quietly; the game still runs in memory */
    }
  }
}

export function WorldProvider({ children }: { children: ReactNode }) {
  const [world, setState] = useState<World | null>(null);
  useEffect(() => {
    const w = load();
    setState(w);
    save(w);
  }, []);
  const setWorld = useCallback((w: World) => {
    setState(w);
    save(w);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("femmer:world"));
  }, []);
  const update = useCallback((fn: (w: World) => World) => {
    setState((cur) => {
      if (!cur) return cur;
      const next = fn(cur);
      save(next);
      return next;
    });
  }, []);
  const reset = useCallback(() => {
    const w = freshWorld();
    setState(w);
    save(w);
  }, []);
  const value = useMemo(() => (world ? { world, setWorld, update, reset } : null), [world, setWorld, update, reset]);
  if (!value) return <div className="world-loading" />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorld(): WorldCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorld outside WorldProvider");
  return v;
}

/** Reads the saved world outside React (used by the live match session). */
export function readSavedWorld(): World | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as World) : null;
  } catch {
    return null;
  }
}
