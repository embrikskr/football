"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { applyAction, type Action } from "@/game/actions";
import { newWorld } from "@/game/create";
import type { World } from "@/game/types";
import { api, supabase, type LeagueMeta, type PausedInfo } from "@/ui/online/api";

/**
 * The game state. Two modes:
 * - local: a practice league saved in this browser (localStorage); the game
 *   functions run here.
 * - online: the signed-in manager's club in a shared league. The server
 *   decides everything; this provider only shows what it answers.
 */
const KEY = "femmer:world:v1";

export interface OnlineInfo {
  league: LeagueMeta;
  /** Server clock minus this browser's clock, in ms. */
  offset: number;
  email: string;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

export interface Account {
  email: string;
  needsClub: boolean;
  /** The online club sits out a season. */
  paused?: PausedInfo;
}

interface WorldCtx {
  world: World;
  setWorld: (w: World) => void;
  update: (fn: (w: World) => World) => void;
  reset: () => void;
  /** A manager action (tactics, squad, market). Checked by the server when online. */
  act: (a: Action) => Promise<{ ok: boolean; message: string }>;
  online: OnlineInfo | null;
  /** Signed-in user, also when they have no club yet. */
  account: Account | null;
  /** Read the sign-in and the online club again (after sign-in or club creation). */
  reloadAccount: () => Promise<void>;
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
  const [league, setLeague] = useState<{ meta: LeagueMeta; offset: number } | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const isOnline = useRef(false);
  isOnline.current = !!league;

  const takeAnswer = useCallback((a: { world: World; league: LeagueMeta }) => {
    setState(a.world);
    setLeague({ meta: a.league, offset: a.league.now - Date.now() });
  }, []);

  const goLocal = useCallback(() => {
    setLeague(null);
    const w = load();
    setState(w);
    save(w);
  }, []);

  const reloadAccount = useCallback(async () => {
    const sb = supabase();
    const { data } = sb ? await sb.auth.getSession() : { data: { session: null } };
    const user = data.session?.user;
    if (!user) {
      setAccount(null);
      if (isOnline.current || !world) goLocal();
      return;
    }
    try {
      const me = await api.me();
      if ("needsClub" in me) {
        setAccount({ email: user.email ?? "", needsClub: true });
        if (isOnline.current || !world) goLocal();
      } else if ("paused" in me) {
        setAccount({ email: user.email ?? "", needsClub: false, paused: me.paused });
        if (isOnline.current || !world) goLocal();
      } else {
        setAccount({ email: user.email ?? "", needsClub: false });
        takeAnswer(me);
      }
    } catch {
      // Server not reachable: keep playing the practice league.
      setAccount({ email: user.email ?? "", needsClub: false });
      if (!world) goLocal();
    }
  }, [goLocal, takeAnswer, world]);

  useEffect(() => {
    void reloadAccount();
    const sb = supabase();
    const sub = sb?.auth.onAuthStateChange((ev) => {
      if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") void reloadAccount();
    });
    return () => sub?.data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Online: pick up new rounds, results and bids from other managers.
  useEffect(() => {
    if (!league) return;
    const id = setInterval(() => {
      api
        .me()
        .then((me) => {
          if ("world" in me) takeAnswer(me);
        })
        .catch(() => {});
    }, 20_000);
    return () => clearInterval(id);
  }, [league, takeAnswer]);

  const setWorld = useCallback((w: World) => {
    setState(w);
    if (!isOnline.current) save(w);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("femmer:world"));
  }, []);
  const update = useCallback((fn: (w: World) => World) => {
    setState((cur) => {
      if (!cur) return cur;
      const next = fn(cur);
      if (!isOnline.current) save(next);
      return next;
    });
  }, []);
  const reset = useCallback(() => {
    if (isOnline.current) return;
    const w = freshWorld();
    setState(w);
    save(w);
  }, []);
  const act = useCallback(
    async (a: Action) => {
      if (isOnline.current) {
        try {
          const r = await api.act(a);
          takeAnswer(r);
          return { ok: r.ok, message: r.message };
        } catch (e) {
          return { ok: false, message: (e as Error).message };
        }
      }
      if (!world) return { ok: false, message: "Ikke lastet ennå." };
      const r = applyAction(world, a);
      if (r.ok) setWorld(r.world);
      return { ok: r.ok, message: r.message ?? "" };
    },
    [world, setWorld, takeAnswer],
  );
  const online = useMemo<OnlineInfo | null>(
    () =>
      league
        ? {
            league: league.meta,
            offset: league.offset,
            email: account?.email ?? "",
            refresh: reloadAccount,
            signOut: async () => {
              await supabase()?.auth.signOut();
              await reloadAccount();
            },
          }
        : null,
    [league, account, reloadAccount],
  );
  const value = useMemo(() => (world ? { world, setWorld, update, reset, act, online, account, reloadAccount } : null), [world, setWorld, update, reset, act, online, account, reloadAccount]);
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
