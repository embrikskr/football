"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Html } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Vector3 } from "three";
import { Footballer, type FootballerProps } from "./Footballer";
import { RiggedFootballer } from "./RiggedFootballer";
import { Sky, Snow } from "./Sky";
import { Stadium } from "./Stadium";
import { kits, stadiums } from "@/ui/mock/content";
import { club, nextLeague, players as mockPlayers, POS_LABEL } from "@/ui/mock/club";
import { FORMATION_SPOTS, type Formation } from "@/ui/state/game";

export type SceneMode = "hub" | "stall" | "taktikk" | "pass" | "wide";

interface Shot {
  pos: [number, number, number];
  target: [number, number, number];
  /** Horizontal shift of the shot on wide screens, to clear side panels. */
  shift: number;
  sway: number;
}

const SHOTS: Record<SceneMode, Shot> = {
  hub: { pos: [0, 1.6, 10.4], target: [0, 1.2, 0], shift: 0, sway: 0.18 },
  stall: { pos: [0, 1.35, 4.1], target: [0, 1.05, 0], shift: -0.05, sway: 0.12 },
  taktikk: { pos: [0, 23, 10], target: [0, 0, -1.6], shift: -0.5, sway: 0.15 },
  pass: { pos: [0, 0.9, 6.2], target: [0, 0.55, 0], shift: 0, sway: 0.15 },
  wide: { pos: [0, 5.2, 15], target: [0, 4.2, -20], shift: 0, sway: 0.3 },
};

/** Team-photo spots: keeper in the middle, slightly back; outfielders in an arc. */
const PHOTO: { x: number; z: number; rot: number }[] = [
  { x: 0, z: -0.9, rot: 0 },
  { x: -0.85, z: 0.25, rot: 0.1 },
  { x: 0.85, z: 0.25, rot: -0.1 },
  { x: -1.7, z: -0.35, rot: 0.24 },
  { x: 1.7, z: -0.35, rot: -0.24 },
];

/** Falls back to the primitive footballer if the rigged model fails to load. */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Player(props: FootballerProps) {
  const fallback = <Footballer {...props} />;
  return (
    <ModelBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <RiggedFootballer {...props} />
      </Suspense>
    </ModelBoundary>
  );
}

/** Mounts its children one tick after the canvas, so DOM overlays attach reliably. */
function Deferred({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 50);
    return () => clearTimeout(id);
  }, []);
  return ready ? <>{children}</> : null;
}

function CameraRig({ mode }: { mode: SceneMode }) {
  const { camera, size } = useThree();
  const target = useRef(new Vector3(0, 1.6, 0));
  const desiredPos = useRef(new Vector3());
  const desiredTarget = useRef(new Vector3());
  useFrame(({ clock, pointer }, dt) => {
    const shot = SHOTS[mode];
    const t = clock.elapsedTime;
    const wide = size.width / size.height > 1.25 && size.width > 900;
    const shift = wide ? shot.shift : 0;
    desiredPos.current.set(
      shot.pos[0] + shift + Math.sin(t * 0.12) * shot.sway + pointer.x * shot.sway * 1.2,
      shot.pos[1] + Math.sin(t * 0.17) * 0.05 + pointer.y * shot.sway * 0.4,
      shot.pos[2],
    );
    desiredTarget.current.set(shot.target[0] + shift, shot.target[1], shot.target[2]);
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 2.2);
    camera.position.lerp(desiredPos.current, k);
    target.current.lerp(desiredTarget.current, k);
    camera.lookAt(target.current);
  });
  return null;
}

export interface SceneHostProps {
  mode: SceneMode;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  formation: Formation;
  previewKitId: string | null;
  /** The saved squad. Falls back to the mock squad when left out. */
  squad?: typeof mockPlayers;
  /** Text on the stadium scoreboard, e.g. "BFK – NIL  19:00". */
  scoreboard?: string;
  clubName?: string;
  /** Kit the club wears (season pass). Falls back to the home kit. */
  kitId?: string | null;
}

export default function SceneHost({ mode, hoveredId, onHover, selectedId, onSelect, formation, previewKitId, squad, scoreboard, clubName, kitId }: SceneHostProps) {
  const players = squad ?? mockPlayers;
  const kit = (kitId && kits[kitId]) || kits[club.kitId]!;
  const stadium = stadiums[club.stadiumId]!;
  // Keeper first, so the team photo and formation spots put him in goal.
  const starters = players.filter((p) => p.role === "start").sort((a, b) => Number(b.pos === "K") - Number(a.pos === "K"));
  const showcase = players.find((p) => p.captain) ?? starters[0];
  const showcaseId = mode === "pass" ? showcase?.id ?? "" : selectedId;
  const lineup = mode === "stall" ? [players.find((p) => p.id === selectedId)!].filter(Boolean) : mode === "pass" ? starters.filter((p) => p.id === showcaseId) : starters;

  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 1.5, 8.4], fov: 34, near: 0.1, far: 700 }} gl={{ antialias: true }}>
      <fog attach="fog" args={[stadium.sky.middle, 40, 190]} />
      <hemisphereLight args={["#c4cbd8", "#2a3a2c", 0.7]} />
      <ambientLight intensity={0.18} />
      <directionalLight
        position={[-7, 12, 10]}
        intensity={2.4}
        color="#fff2e2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[8, 9, -14]} intensity={1.6} color="#cdd6e6" />
      <directionalLight position={[-10, 5, -12]} intensity={0.5} color="#ffd9bf" />
      <directionalLight position={[0, 14, 25]} intensity={0.7} color="#c9d4ff" />

      <Sky sky={stadium.sky} />
      <Stadium data={stadium} clubName={clubName ?? club.name} scoreboard={scoreboard ?? `${club.short} – ${nextLeague.opponentShort}  19:00`} />
      <Snow />

      {lineup.map((p, i) => {
        const starterIndex = starters.indexOf(p);
        let pos: [number, number, number];
        let rot = 0;
        if (mode === "taktikk") {
          const spot = starterIndex === 0 ? ([0, 4] as [number, number]) : FORMATION_SPOTS[formation][starterIndex - 1] ?? [0, 0];
          pos = [spot[0], 0, spot[1]];
        } else if (mode === "stall" || mode === "pass") {
          pos = [0, 0, 0];
        } else {
          const s = PHOTO[i] ?? { x: 0, z: 0, rot: 0 };
          pos = [s.x, 0, s.z];
          rot = s.rot;
        }
        const k = mode === "pass" && previewKitId ? kits[previewKitId] ?? kit : kit;
        const showTag = mode === "taktikk" || (mode === "hub" && hoveredId === p.id);
        return (
          <group key={p.id}>
            <Player
              kit={k}
              keeper={p.pos === "K"}
              captain={p.captain}
              skin={p.skin}
              hair={p.hair}
              hairStyle={p.hairStyle}
              pose={mode === "taktikk" ? "relaxed" : p.pose}
              shirtNumber={p.shirt}
              phase={i * 1.3}
              highlighted={hoveredId === p.id || (mode === "taktikk" && showcaseId === p.id)}
              position={pos}
              rotationY={rot}
              scale={mode === "taktikk" ? 1.5 : 1}
              onHover={(h) => onHover(h ? p.id : null)}
              onClick={() => onSelect(p.id)}
            />
            {showTag && (
              <Deferred>
              <Html
                position={mode === "taktikk" ? [pos[0], 3.2, pos[2]] : p.pos === "K" ? [pos[0], 0, pos[2] + 1.55] : [pos[0], 0, pos[2] + 0.5]}
                center
                zIndexRange={[5, 0]}
              >
                <div className={`nameplate${hoveredId === p.id ? " is-hl" : ""}${mode === "taktikk" ? " nameplate--pitch" : ""}`}>
                  <span className="nameplate__num">{p.shirt}</span>
                  <span className="nameplate__name">{p.name.split(" ").slice(-1)[0]}</span>
                  {mode === "hub" && <span className="nameplate__pos">{POS_LABEL[p.pos]}</span>}
                </div>
              </Html>
              </Deferred>
            )}
          </group>
        );
      })}

      <ContactShadows position={[0, 0.012, 0]} opacity={0.6} scale={14} blur={2.2} far={3} />
      <CameraRig mode={mode} />
      <EffectComposer multisampling={4}>
        <Bloom intensity={0.35} luminanceThreshold={0.9} luminanceSmoothing={0.2} mipmapBlur />
        <Vignette offset={0.3} darkness={0.45} />
      </EffectComposer>
    </Canvas>
  );
}
