"use client";

import { useEffect, useRef } from "react";
import type { Side } from "@/engine/types";
import type { PersonInfo, Timeline } from "./replay";

export interface PitchSource {
  timeline: Timeline;
  /** Current match time to show, in ms. */
  time: () => number;
  colors: Record<Side, string>;
  people: Record<string, PersonInfo>;
  /** Place and weather for the 3D view. Looks only. */
  scene?: import("./place").MatchScene;
}

const W = 1000;
const H = 560;
const X0 = 34;
const X1 = 966;
const Y0 = 26;
const Y1 = 534;
const px = (x: number) => X0 + x * (X1 - X0);
const py = (y: number) => Y0 + y * (Y1 - Y0);

/** The manager's keeper wears the accent; the other keeper a neutral grey. */
const KEEPER_MINE = "#ff9b45";
const KEEPER_OTHER = "#8b939c";

function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? "#141821" : "#ffffff";
}

/**
 * Top-down view of the match. Positions come from the timeline; this
 * component only smooths them between frames and draws.
 */
export function Pitch({ source, ids, mySide, goalLabel }: { source: React.RefObject<PitchSource | null>; ids: Record<Side, string[]>; mySide?: Side; goalLabel?: string }) {
  const nodes = useRef(new Map<string, SVGGElement>());
  const ball = useRef<SVGGElement>(null);
  const shadow = useRef<SVGEllipseElement>(null);
  const flash = useRef<SVGGElement>(null);
  const shown = useRef(new Map<string, { x: number; y: number }>());
  const lastT = useRef<number | null>(null);

  useEffect(() => {
    let raf = 0;
    let lastWall = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const src = source.current;
      if (!src) return;
      const t = src.time();
      const prevT = lastT.current;
      const dtGame = prevT === null ? 0 : t - prevT;
      const snap = prevT === null || dtGame < 0 || dtGame > 4_000;
      lastT.current = t;
      const wallDt = now - lastWall;
      lastWall = now;
      const f = src.timeline.frame(t);
      // Smooth on game time so fast-forward stays crisp; never slower than real time.
      const k = snap ? 1 : 1 - Math.exp(-Math.max(dtGame, wallDt * 0.25) / 260);
      for (const p of f.players) {
        const el = nodes.current.get(p.id);
        if (!el) continue;
        const cur = shown.current.get(p.id) ?? { x: p.x, y: p.y };
        const nx = snap ? p.x : cur.x + (p.x - cur.x) * k;
        const ny = snap ? p.y : cur.y + (p.y - cur.y) * k;
        shown.current.set(p.id, { x: nx, y: ny });
        el.setAttribute("transform", `translate(${px(nx).toFixed(1)} ${py(ny).toFixed(1)})`);
        el.classList.toggle("is-ball", p.holder);
      }
      const lift = f.ball.air * 16;
      ball.current?.setAttribute("transform", `translate(${px(f.ball.x).toFixed(1)} ${(py(f.ball.y) - lift).toFixed(1)}) scale(${1 + f.ball.air * 0.35})`);
      shadow.current?.setAttribute("cx", px(f.ball.x).toFixed(1));
      shadow.current?.setAttribute("cy", (py(f.ball.y) + 4).toFixed(1));
      if (flash.current) flash.current.style.opacity = f.goal ? "1" : "0";
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [source]);

  const src = source.current;
  const colors = src?.colors ?? { home: "#5b7bb3", away: "#d6263a" };
  const people = src?.people ?? {};

  return (
    <svg className="pitch" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Kampen sett ovenfra">
      <defs>
        <pattern id="stripes" width="116.5" height={H} patternUnits="userSpaceOnUse">
          <rect width="58.25" height={H} fill="rgba(255,255,255,0.025)" />
        </pattern>
      </defs>
      <rect x="0" y="0" width={W} height={H} rx="18" className="pitch__bg" />
      <rect x={X0} y={Y0} width={X1 - X0} height={Y1 - Y0} fill="url(#stripes)" />
      <g className="pitch__lines">
        <rect x={X0} y={Y0} width={X1 - X0} height={Y1 - Y0} rx="2" />
        <line x1={W / 2} y1={Y0} x2={W / 2} y2={Y1} />
        <circle cx={W / 2} cy={H / 2} r="58" />
        <circle cx={W / 2} cy={H / 2} r="3" className="dot" />
        <path d={`M ${X0} ${H / 2 - 110} a 112 110 0 0 1 0 220`} />
        <path d={`M ${X1} ${H / 2 - 110} a 112 110 0 0 0 0 220`} />
        <circle cx={X0 + 86} cy={H / 2} r="3" className="dot" />
        <circle cx={X1 - 86} cy={H / 2} r="3" className="dot" />
        <rect x={X0 - 16} y={H / 2 - 44} width="16" height="88" className="goal" />
        <rect x={X1} y={H / 2 - 44} width="16" height="88" className="goal" />
      </g>
      <ellipse ref={shadow} rx="7" ry="3" className="pitch__ballshadow" />
      {(["home", "away"] as const).map((side) =>
        ids[side].map((id, i) => {
          const fill = i === 0 ? (side === (mySide ?? "home") ? KEEPER_MINE : KEEPER_OTHER) : colors[side];
          return (
            <g
              key={id}
              ref={(el) => {
                if (el) nodes.current.set(id, el);
                else nodes.current.delete(id);
              }}
              className={`pp${side === mySide ? " is-mine" : ""}`}
            >
              <circle r="21" className="pp__ring" />
              <circle r="14.5" fill={fill} className="pp__body" />
              <text y="5" textAnchor="middle" fill={textOn(fill)}>
                {people[id]?.shirt ?? ""}
              </text>
            </g>
          );
        }),
      )}
      <g ref={ball} className="pitch__ball">
        <circle r="6.5" />
      </g>
      <g ref={flash} className="pitch__flash" style={{ opacity: 0 }}>
        <text x={W / 2} y={H / 2 + 18} textAnchor="middle">
          {goalLabel ?? "MÅL"}
        </text>
      </g>
    </svg>
  );
}
