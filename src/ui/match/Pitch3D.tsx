"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  AdditiveBlending,
  AnimationMixer,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  LoopRepeat,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type AnimationAction,
  type AnimationClip,
  type Bone,
  type Group,
  type LineSegments,
  type Mesh,
  type Object3D,
  type SkinnedMesh,
} from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import model from "@/content/players/model.json";
import { kitGeometry, kitMaterial, type KitColors } from "@/ui/scene/kitBody";
import type { Side } from "@/engine/types";
import type { Frame, FramePlayer } from "./replay";
import type { PitchSource } from "./Pitch";
import { ALL_PLACES, type Place, type Weather } from "@/content/places";
import { WEATHER_LABEL } from "./place";

/**
 * Broadcast-style 3D view of the match. It reads the same timeline as the
 * top-down Pitch and only draws: positions come from replay.ts, nothing here
 * decides anything.
 */

/** Pitch size in metres: x along the length (home goal left), z across. */
const LEN = 38;
const WID = 20;
const GOAL_W = 3.6;
const GOAL_H = 2;
const toX = (x: number) => (x - 0.5) * LEN;
const toZ = (y: number) => (y - 0.5) * WID;

const KEEPER_MINE = "#ff9b45";
const KEEPER_OTHER = "#8b939c";
const DEFAULT_PLACE: Place = ALL_PLACES[0]!;

const SKINS = ["#f1c9a5", "#e0ac84", "#c68a62", "#9a6440", "#6e4429", "#f5d3b8"];
const HAIRS = ["#2a1d15", "#4a3222", "#151313", "#8a6440", "#c9a46a", "#5b3a23"];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shade(hex: string, k: number): string {
  const c = new Color(hex);
  if (k < 0) c.multiplyScalar(1 + k);
  else c.lerp(new Color("#ffffff"), k);
  return `#${c.getHexString()}`;
}

function luminance(hex: string): number {
  const c = new Color(hex);
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}

/** A plain kit from the team colour, so 3D and 2D read the same. */
function kitFor(color: string, keeper: boolean, mine: boolean, id: string): KitColors {
  const h = hash(id);
  const skin = SKINS[h % SKINS.length]!;
  const hair = HAIRS[(h >>> 8) % HAIRS.length]!;
  if (keeper) {
    const shirt = mine ? KEEPER_MINE : KEEPER_OTHER;
    return { skin, hair, shirt, trim: "#1b1e25", shorts: "#1b1e25", socks: shirt, boots: "#15171c", gloves: "#e9ebee" };
  }
  const light = luminance(color) > 0.6;
  return { skin, hair, shirt: color, trim: light ? "#1b1e25" : "#eef0f2", shorts: shade(color, -0.45), socks: color, boots: "#15171c" };
}

// ---------------------------------------------------------------------------
// Shared per-frame state, filled once per frame before the players read it.

interface Shown {
  x: number;
  z: number;
}

interface Store {
  frame: Frame | null;
  byId: Map<string, FramePlayer>;
  /** Game ms since the last drawn frame. */
  dtGame: number;
  /** Wall ms since the last drawn frame. */
  dtWall: number;
  snap: boolean;
  /** Game time when each player last struck the ball. */
  kicks: Map<string, number>;
  shown: Map<string, Shown>;
  holder: string | null;
  t: number;
}

function newStore(): Store {
  return { frame: null, byId: new Map(), dtGame: 0, dtWall: 16, snap: true, kicks: new Map(), shown: new Map(), holder: null, t: 0 };
}

function Director({ source, store, flash }: { source: React.RefObject<PitchSource | null>; store: Store; flash: React.RefObject<HTMLDivElement | null> }) {
  const lastT = useRef<number | null>(null);
  const prevHolder = useRef<string | null>(null);
  useFrame((_, delta) => {
    const src = source.current;
    if (!src) return;
    const t = src.time();
    const prev = lastT.current;
    const dtGame = prev === null ? 0 : t - prev;
    store.snap = prev === null || dtGame < 0 || dtGame > 4_000;
    store.dtGame = store.snap ? 0 : dtGame;
    store.dtWall = Math.min(100, delta * 1000);
    lastT.current = t;
    store.t = t;
    const f = src.timeline.frame(t);
    store.frame = f;
    store.byId.clear();
    let holder: string | null = null;
    for (const p of f.players) {
      store.byId.set(p.id, p);
      if (p.holder) holder = p.id;
    }
    // The ball has just left a player's feet: that player kicked it.
    if (!store.snap && prevHolder.current && !holder && !f.goal) store.kicks.set(prevHolder.current, t);
    if (store.snap) store.kicks.clear();
    prevHolder.current = holder;
    store.holder = holder;
    if (flash.current) flash.current.style.opacity = f.goal ? "1" : "0";
  }, -2);
  return null;
}

// ---------------------------------------------------------------------------
// Camera: high on the side line, following the ball along the pitch.

function BroadcastCamera({ store }: { store: Store }) {
  const { camera } = useThree();
  const look = useRef(new Vector3(0, 0, 0));
  const pan = useRef(0);
  useFrame(() => {
    const f = store.frame;
    if (!f) return;
    const bx = toX(f.ball.x);
    const target = Math.max(-10.5, Math.min(10.5, bx * 0.7));
    const k = store.snap ? 1 : 1 - Math.exp(-store.dtWall / 700);
    pan.current += (target - pan.current) * k;
    camera.position.set(pan.current, 18, 29);
    look.current.set(pan.current, 0, 0.5);
    camera.lookAt(look.current);
  }, -1);
  return null;
}

// ---------------------------------------------------------------------------
// Arena

function pitchTexture(): CanvasTexture {
  const ppm = 48;
  const margin = 2.5;
  const w = Math.round((LEN + margin * 2) * ppm);
  const h = Math.round((WID + margin * 2) * ppm);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2c5a3a";
  g.fillRect(0, 0, w, h);
  const stripes = 12;
  const sw = (LEN * ppm) / stripes;
  for (let i = 0; i < stripes; i++) {
    if (i % 2) continue;
    g.fillStyle = "#2f613e";
    g.fillRect(margin * ppm + i * sw, 0, sw, h);
  }
  const X = (m: number) => (m + margin) * ppm;
  const Y = (m: number) => (m + margin) * ppm;
  g.strokeStyle = "rgba(240,244,240,0.92)";
  g.lineWidth = 0.09 * ppm;
  g.strokeRect(X(0), Y(0), LEN * ppm, WID * ppm);
  g.beginPath();
  g.moveTo(X(LEN / 2), Y(0));
  g.lineTo(X(LEN / 2), Y(WID));
  g.stroke();
  g.beginPath();
  g.arc(X(LEN / 2), Y(WID / 2), 3 * ppm, 0, Math.PI * 2);
  g.stroke();
  // Goal areas: semicircles like the top-down view.
  for (const side of [0, 1]) {
    g.beginPath();
    const cx = side ? X(LEN) : X(0);
    g.arc(cx, Y(WID / 2), 6 * ppm, side ? Math.PI / 2 : -Math.PI / 2, side ? (3 * Math.PI) / 2 : Math.PI / 2);
    g.stroke();
  }
  g.fillStyle = "rgba(240,244,240,0.92)";
  for (const x of [LEN / 2, 4.5, LEN - 4.5]) {
    g.beginPath();
    g.arc(X(x), Y(WID / 2), 0.14 * ppm, 0, Math.PI * 2);
    g.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function netTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(235,238,240,0.55)";
  g.lineWidth = 2;
  g.strokeRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

function Goal({ side }: { side: -1 | 1 }) {
  const net = useMemo(netTexture, []);
  const depth = 1.1;
  const x = side * (LEN / 2);
  const post = 0.06;
  const mat = <meshStandardMaterial color="#f2f3f4" roughness={0.4} />;
  const back = useMemo(() => {
    const t = net.clone();
    t.repeat.set(GOAL_W * 4, GOAL_H * 4);
    t.needsUpdate = true;
    return t;
  }, [net]);
  const sideTex = useMemo(() => {
    const t = net.clone();
    t.repeat.set(depth * 4, GOAL_H * 4);
    t.needsUpdate = true;
    return t;
  }, [net]);
  const topTex = useMemo(() => {
    const t = net.clone();
    t.repeat.set(depth * 4, GOAL_W * 4);
    t.needsUpdate = true;
    return t;
  }, [net]);
  return (
    <group position={[x, 0, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, GOAL_H / 2, (s * GOAL_W) / 2]} castShadow>
          <cylinderGeometry args={[post, post, GOAL_H, 12]} />
          {mat}
        </mesh>
      ))}
      <mesh position={[0, GOAL_H, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[post, post, GOAL_W + post * 2, 12]} />
        {mat}
      </mesh>
      <mesh position={[side * depth, GOAL_H / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[GOAL_W, GOAL_H]} />
        <meshBasicMaterial map={back} transparent depthWrite={false} side={2} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(side * depth) / 2, GOAL_H / 2, (s * GOAL_W) / 2]}>
          <planeGeometry args={[depth, GOAL_H]} />
          <meshBasicMaterial map={sideTex} transparent depthWrite={false} side={2} />
        </mesh>
      ))}
      <mesh position={[(side * depth) / 2, GOAL_H, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[depth, GOAL_W]} />
        <meshBasicMaterial map={topTex} transparent depthWrite={false} side={2} />
      </mesh>
    </group>
  );
}

/** Quiet, dark stepped stands on three sides; the camera side stays open. */
function Stands({ tones }: { tones: string[] }) {
  const steps = 7;
  const out: ReactNode[] = [];
  const far = -(WID / 2 + 4.6);
  const end = LEN / 2 + 4.6;
  for (let i = 0; i < steps; i++) {
    const h = 0.5 + i * 0.55;
    const tone = (i % 2 ? tones[0] : tones[1]) ?? "#22272f";
    out.push(
      <mesh key={`f${i}`} position={[0, h / 2, far - i * 0.85]} receiveShadow>
        <boxGeometry args={[LEN + 12 + i * 1.7, h, 0.85]} />
        <meshStandardMaterial color={tone} roughness={1} />
      </mesh>,
    );
    for (const s of [-1, 1])
      out.push(
        <mesh key={`e${s}${i}`} position={[s * (end + i * 0.85), h / 2, -2 - i * 0.42]} receiveShadow>
          <boxGeometry args={[0.85, h, WID + 6 + i * 0.85]} />
          <meshStandardMaterial color={tone} roughness={1} />
        </mesh>,
      );
  }
  return <group>{out}</group>;
}

function Arena({ place }: { place: Place }) {
  const tex = useMemo(pitchTexture, []);
  const boardL = LEN + 5.6;
  const boardW = WID + 5.6;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[160, 120]} />
        <meshStandardMaterial color={place.ground} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[LEN + 5, WID + 5]} />
        <meshStandardMaterial map={tex} color={place.pitchTint} roughness={0.95} />
      </mesh>
      {/* Low boards round the pitch */}
      {[
        { p: [0, 0.45, -boardW / 2], s: [boardL, 0.9, 0.12] },
        { p: [0, 0.45, boardW / 2], s: [boardL, 0.9, 0.12] },
        { p: [-boardL / 2, 0.45, 0], s: [0.12, 0.9, boardW] },
        { p: [boardL / 2, 0.45, 0], s: [0.12, 0.9, boardW] },
      ].map((b, i) => (
        <mesh key={i} position={b.p as [number, number, number]} castShadow receiveShadow>
          <boxGeometry args={b.s as [number, number, number]} />
          <meshStandardMaterial color={place.boards} roughness={0.8} />
        </mesh>
      ))}
      <Stands tones={place.stands} />
      <Goal side={-1} />
      <Goal side={1} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Players

function useClips(): AnimationClip[] {
  const anims = useGLTF(model.animations);
  return useMemo(() => {
    const keep = new Set(model.positionTracks);
    return (anims.animations as AnimationClip[]).map((clip) => {
      const c2 = clip.clone();
      c2.tracks = c2.tracks.filter((t) => {
        const [bone, prop] = t.name.split(".");
        return prop !== "position" || keep.has(bone ?? "");
      });
      for (const t of c2.tracks) {
        if (!t.name.endsWith(".position")) continue;
        const v = Float32Array.from(t.values);
        for (let i = 0; i < v.length; i++) v[i]! *= model.positionScale;
        t.values = v;
      }
      return c2;
    });
  }, [anims.animations]);
}

const KICK_MS = 420;
/** Figures are drawn a little larger than life so they read from the stand. */
const FIG_SCALE = 1.2;
const tmpQ = new Quaternion();
const tmpQ2 = new Quaternion();
const tmpV = new Vector3();

/** Rotate a bone about an axis given in the character's own space. */
function bend(bone: Bone, root: Object3D, axis: Vector3, angle: number) {
  if (!bone.parent || angle === 0) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(tmpQ).invert();
  root.getWorldQuaternion(tmpQ2);
  tmpV.copy(axis).applyQuaternion(tmpQ2).applyQuaternion(tmpQ).normalize();
  bone.quaternion.premultiply(tmpQ2.setFromAxisAngle(tmpV, angle));
}

const AXIS_X = new Vector3(1, 0, 0);

function angleTo(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function MatchPlayer({ id, side, keeper, shirt, colors, store, clips }: { id: string; side: Side; keeper: boolean; shirt: number; colors: KitColors; store: Store; clips: AnimationClip[] }) {
  const body = useGLTF(model.body);
  const root = useRef<Group>(null);

  const rig = useMemo(() => {
    const obj = cloneSkinned(body.scene) as Object3D;
    obj.updateMatrixWorld(true);
    const box = new Box3().setFromObject(obj);
    const height = box.max.y - box.min.y || 1;
    const mat = kitMaterial(colors, keeper, shirt);
    const bones: Record<string, Bone> = {};
    obj.traverse((o) => {
      const m = o as SkinnedMesh;
      if ((o as Bone).isBone) bones[o.name] = o as Bone;
      if (!m.isSkinnedMesh) return;
      m.castShadow = true;
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.geometry = kitGeometry(m);
      m.material = mat;
    });
    const mixer = new AnimationMixer(obj);
    const act = (key: keyof typeof model.clips): AnimationAction | null => {
      const clip = clips.find((c) => c.name === model.clips[key]);
      if (!clip) return null;
      const a = mixer.clipAction(clip);
      a.setLoop(LoopRepeat, Infinity);
      a.play();
      a.setEffectiveWeight(0);
      return a;
    };
    const idle = act("idle");
    const jog = act("jog");
    const run = act("run");

    const h = hash(id);
    for (const a of [idle, jog, run]) if (a) a.time = ((h >>> 4) % 1000) / 1000 * a.getClip().duration;
    return { obj, fit: model.height / height, mixer, idle, jog, run, thigh: bones.thigh_r, calf: bones.calf_r, spine: bones.spine_02 };
  }, [body.scene, clips, colors, keeper, shirt, id]);

  useEffect(() => () => void rig.mixer.stopAllAction(), [rig]);

  const state = useRef({ x: 0, z: 0, yaw: side === "home" ? Math.PI / 2 : -Math.PI / 2, speed: 0, w: { idle: 1, jog: 0, run: 0 }, init: false });

  useFrame(() => {
    const g = root.current;
    const f = store.frame;
    const p = store.byId.get(id);
    if (!g || !f || !p) return;
    const s = state.current;
    const tx = toX(p.x);
    const tz = toZ(p.y);
    if (!s.init || store.snap) {
      s.x = tx;
      s.z = tz;
      s.speed = 0;
      s.init = true;
    }
    // Same smoothing as the top-down view: on game time, never slower than real time.
    const k = store.snap ? 1 : 1 - Math.exp(-Math.max(store.dtGame, store.dtWall * 0.25) / 260);
    const nx = s.x + (tx - s.x) * k;
    const nz = s.z + (tz - s.z) * k;
    const dist = Math.hypot(nx - s.x, nz - s.z);
    const v = store.dtGame > 0 ? dist / (store.dtGame / 1000) : 0;
    s.speed += (v - s.speed) * Math.min(1, store.dtWall / 180);
    const moving = s.speed > 0.9 && dist > 1e-5;
    // Face where you run; when standing, face the ball.
    const bx = toX(f.ball.x);
    const bz = toZ(f.ball.y);
    const yawTarget = moving ? Math.atan2(nx - s.x, nz - s.z) : Math.atan2(bx - nx, bz - nz);
    s.yaw += angleTo(s.yaw, yawTarget) * Math.min(1, store.dtWall / (moving ? 120 : 260));
    s.x = nx;
    s.z = nz;
    g.position.set(nx, 0, nz);
    g.rotation.y = s.yaw;
    store.shown.set(id, { x: nx, z: nz });

    // Blend idle, jog and run by speed.
    const target = s.speed < 0.9 ? { idle: 1, jog: 0, run: 0 } : s.speed < 4.2 ? { idle: 0, jog: 1, run: 0 } : { idle: 0, jog: 0, run: 1 };
    const wk = Math.min(1, store.dtWall / 200);
    for (const key of ["idle", "jog", "run"] as const) {
      s.w[key] += (target[key] - s.w[key]) * wk;
      rig[key]?.setEffectiveWeight(s.w[key]);
    }
    rig.idle?.setEffectiveTimeScale(model.idleSpeed);
    rig.jog?.setEffectiveTimeScale(Math.max(0.75, Math.min(1.35, s.speed / 2.8)));
    rig.run?.setEffectiveTimeScale(Math.max(0.8, Math.min(1.3, s.speed / 5.5)));
    // Animations follow game time, but no faster than twice real time.
    const animDt = Math.min(store.dtGame, store.dtWall * 2) / 1000;
    rig.mixer.update(animDt);

    // Kick: wind the right leg back, then swing it through.
    const kickAt = store.kicks.get(id);
    if (kickAt !== undefined && rig.thigh && rig.calf) {
      const age = store.t - kickAt;
      if (age >= 0 && age < KICK_MS) {
        const q = age / KICK_MS;
        const swing = q < 0.35 ? 0.75 * Math.sin((q / 0.35) * (Math.PI / 2)) : 0.75 - 1.9 * Math.sin(((q - 0.35) / 0.65) * Math.PI * 0.62);
        const knee = q < 0.35 ? 1.1 * (q / 0.35) : 1.1 * (1 - (q - 0.35) / 0.65);
        const blendIn = Math.min(1, Math.sin(q * Math.PI) * 2.2);
        bend(rig.thigh, rig.obj, AXIS_X, swing * blendIn);
        bend(rig.calf, rig.obj, AXIS_X, knee * blendIn);
        if (rig.spine) bend(rig.spine, rig.obj, AXIS_X, -0.12 * blendIn);
      } else if (age >= KICK_MS) {
        store.kicks.delete(id);
      }
    }
  });

  return (
    <group ref={root}>
      <primitive object={rig.obj} scale={rig.fit * FIG_SCALE} />
    </group>
  );
}

function Players({ ids, colors, mySide, people, store }: { ids: Record<Side, string[]>; colors: Record<Side, string>; mySide?: Side; people: PitchSource["people"]; store: Store }) {
  const clips = useClips();
  const kits = useMemo(() => {
    const out = new Map<string, KitColors>();
    for (const side of ["home", "away"] as const)
      ids[side].forEach((id, i) => out.set(id, kitFor(colors[side], i === 0, side === (mySide ?? "home"), id)));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.home.join(), ids.away.join(), colors.home, colors.away, mySide]);
  return (
    <>
      {(["home", "away"] as const).flatMap((side) =>
        ids[side].map((id, i) => (
          <MatchPlayer key={id} id={id} side={side} keeper={i === 0} shirt={people[id]?.shirt ?? 0} colors={kits.get(id)!} store={store} clips={clips} />
        )),
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Ball and the holder's marker

function Ball({ store }: { store: Store }) {
  const ball = useRef<Mesh>(null);
  const shadow = useRef<Mesh>(null);
  const spin = useRef(0);
  const last = useRef({ x: 0, z: 0 });
  useFrame(() => {
    const f = store.frame;
    if (!f || !ball.current || !shadow.current) return;
    const R = 0.2;
    const x = toX(f.ball.x);
    const z = toZ(f.ball.y);
    const y = R + f.ball.air * 3.2;
    const d = Math.hypot(x - last.current.x, z - last.current.z);
    if (!store.snap) spin.current += d / R;
    last.current = { x, z };
    ball.current.position.set(x, y, z);
    ball.current.rotation.set(spin.current, 0, spin.current * 0.3);
    shadow.current.position.set(x, 0.012, z);
    const sc = 1 / (1 + f.ball.air * 1.2);
    shadow.current.scale.setScalar(sc);
  });
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f4f5f6";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#2a2e35";
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(10 + i * 22, i % 2 ? 18 : 46, 7, 0, Math.PI * 2);
      g.fill();
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  return (
    <>
      <mesh ref={ball}>
        <sphereGeometry args={[0.2, 24, 16]} />
        <meshStandardMaterial map={tex} roughness={0.45} />
      </mesh>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.24, 24]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.35} depthWrite={false} />
      </mesh>
    </>
  );
}

/** A thin ring under the player on the ball. */
function HolderRing({ store }: { store: Store }) {
  const ring = useRef<Mesh>(null);
  useFrame(() => {
    const r = ring.current;
    if (!r) return;
    const at = store.holder ? store.shown.get(store.holder) : undefined;
    r.visible = !!at;
    if (at) r.position.set(at.x, 0.02, at.z);
  });
  return (
    <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.55, 0.64, 48]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} />
    </mesh>
  );
}

/** Name of the player on the ball, in the bottom-left corner like a broadcast. */
function HolderName({ store, people, el }: { store: Store; people: PitchSource["people"]; el: React.RefObject<HTMLDivElement | null> }) {
  const last = useRef<string | null | undefined>(undefined);
  useFrame(() => {
    if (!el.current || store.holder === last.current) return;
    last.current = store.holder;
    const p = store.holder ? people[store.holder] : undefined;
    el.current.style.opacity = p ? "1" : "0";
    if (p) el.current.textContent = `${p.shirt}  ${p.name}`;
  });
  return null;
}

// ---------------------------------------------------------------------------
// Weather: looks only, drawn over the whole arena.

const SKY_X = 56;
const SKY_Z = 40;
const SKY_TOP = 16;

/** Small deterministic random numbers so the weather looks the same on every load. */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function flakeTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.45, "rgba(255,255,255,0.55)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

function SnowFall({ count = 1400 }: { count?: number }) {
  const tex = useMemo(flakeTexture, []);
  const { geo, speed } = useMemo(() => {
    const rand = lcg(11);
    const pos = new Float32Array(count * 3);
    const sp = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * SKY_X;
      pos[i * 3 + 1] = rand() * SKY_TOP;
      pos[i * 3 + 2] = (rand() - 0.5) * SKY_Z;
      sp[i] = 0.7 + rand() * 0.8;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    return { geo: g, speed: sp };
  }, [count]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }, dt) => {
    const attr = geo.getAttribute("position") as BufferAttribute;
    const a = attr.array as Float32Array;
    const d = Math.min(dt, 0.1);
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      a[i * 3 + 1]! -= d * speed[i]! * 1.1;
      a[i * 3]! += Math.sin(t * 0.7 + i) * d * 0.35;
      if (a[i * 3 + 1]! < 0) a[i * 3 + 1] = SKY_TOP;
    }
    attr.needsUpdate = true;
  });
  if (!tex) return null;
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial map={tex} size={0.2} sizeAttenuation transparent depthWrite={false} opacity={0.85} color="#f2f5ff" />
    </points>
  );
}

function RainFall({ count = 1200 }: { count?: number }) {
  const ref = useRef<LineSegments>(null);
  const { geo, speed } = useMemo(() => {
    const rand = lcg(23);
    const pos = new Float32Array(count * 6);
    const sp = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * SKY_X;
      const y = rand() * SKY_TOP;
      const z = (rand() - 0.5) * SKY_Z;
      pos.set([x, y, z, x + 0.06, y + 0.55, z], i * 6);
      sp[i] = 14 + rand() * 6;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    return { geo: g, speed: sp };
  }, [count]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, dt) => {
    const attr = geo.getAttribute("position") as BufferAttribute;
    const a = attr.array as Float32Array;
    const d = Math.min(dt, 0.1);
    for (let i = 0; i < count; i++) {
      const fall = d * speed[i]!;
      a[i * 6 + 1]! -= fall;
      a[i * 6 + 4]! -= fall;
      if (a[i * 6 + 1]! < 0) {
        a[i * 6 + 1] = SKY_TOP;
        a[i * 6 + 4] = SKY_TOP + 0.55;
      }
    }
    attr.needsUpdate = true;
  });
  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false}>
      <lineBasicMaterial color="#c9d6e2" transparent opacity={0.22} depthWrite={false} blending={AdditiveBlending} />
    </lineSegments>
  );
}

/** Fog, light and colours for a place in a given weather. */
function atmosphere(place: Place, weather: Weather) {
  const fogK = weather === "fog" ? 0.62 : weather === "rain" ? 0.85 : weather === "snow" ? 0.9 : 1;
  const sunK = weather === "clear" ? 1 : weather === "fog" ? 0.75 : 0.8;
  // Real fog is grey and lit by the floodlights, not the dark of the night sky.
  const air = weather === "fog" ? `#${new Color(place.fog.color).lerp(new Color("#7d8794"), 0.45).getHexString()}` : place.fog.color;
  return {
    background: air,
    fog: [air, place.fog.near * fogK * (weather === "fog" ? 0.6 : 1), place.fog.far * fogK] as [string, number, number],
    hemi: [place.light.sky, place.light.ground, place.light.ambient] as [string, string, number],
    sun: { color: place.light.sun, intensity: place.light.sunIntensity * sunK },
  };
}

// ---------------------------------------------------------------------------

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Pitch3D({ source, ids, mySide, goalLabel }: { source: React.RefObject<PitchSource | null>; ids: Record<Side, string[]>; mySide?: Side; goalLabel?: string }) {
  const store = useMemo(newStore, []);
  const flash = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const src = source.current;
  const colors = src?.colors ?? { home: "#5b7bb3", away: "#d6263a" };
  const people = src?.people ?? {};
  const place = src?.scene?.place ?? DEFAULT_PLACE;
  const weather: Weather = src?.scene?.weather ?? "clear";
  const air = atmosphere(place, weather);
  return (
    <div className="pitch3d" style={{ background: air.background }}>
      <Boundary fallback={<div className="pitch3d__msg">3D-visningen kunne ikke starte i denne nettleseren.</div>}>
        <Canvas shadows dpr={[1, 2]} camera={{ fov: 30, near: 0.5, far: 200, position: [0, 18, 29] }} gl={{ antialias: true }}>
          <color attach="background" args={[air.background]} />
          <fog attach="fog" args={air.fog} />
          <hemisphereLight args={air.hemi} />
          <directionalLight
            position={[-8, 22, 12]}
            color={air.sun.color}
            intensity={air.sun.intensity}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-26}
            shadow-camera-right={26}
            shadow-camera-top={18}
            shadow-camera-bottom={-18}
            shadow-bias={-0.0004}
          />
          <Director source={source} store={store} flash={flash} />
          <BroadcastCamera store={store} />
          <Arena place={place} />
          {weather === "snow" && <SnowFall />}
          {weather === "rain" && <RainFall />}
          <Ball store={store} />
          <HolderRing store={store} />
          <HolderName store={store} people={people} el={name} />
          <Suspense fallback={null}>
            <Players ids={ids} colors={colors} mySide={mySide} people={people} store={store} />
          </Suspense>
        </Canvas>
      </Boundary>
      <div ref={name} className="pitch3d__name" style={{ opacity: 0 }} />
      {src?.scene && (
        <div className="pitch3d__place">
          {place.name} · {WEATHER_LABEL[weather]}
        </div>
      )}
      <div ref={flash} className="pitch3d__flash" style={{ opacity: 0 }}>
        {goalLabel ?? "MÅL"}
      </div>
    </div>
  );
}

useGLTF.preload(model.body);
useGLTF.preload(model.animations);
