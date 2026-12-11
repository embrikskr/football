"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Html, Stars } from "@react-three/drei";
import { useRef } from "react";
import { Vector3 } from "three";
import { Footballer } from "./Footballer";
import { Stadium } from "./Stadium";
import type { Kit, Stadium as StadiumData } from "@/ui/mock/content";
import type { MockPlayer } from "@/ui/mock/club";

export interface ClubSceneProps {
  kit: Kit;
  stadium: StadiumData;
  /** The five starters, goalkeeper first. */
  starters: MockPlayer[];
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
}

/** Team-photo spots: keeper in the middle, slightly back; outfielders in an arc. */
const SPOTS: { x: number; z: number; rot: number }[] = [
  { x: 0, z: -0.9, rot: 0 },
  { x: -0.8, z: 0.2, rot: 0.1 },
  { x: 0.8, z: 0.2, rot: -0.1 },
  { x: -1.6, z: -0.4, rot: 0.22 },
  { x: 1.6, z: -0.4, rot: -0.22 },
];

function CameraRig() {
  const { camera, size } = useThree();
  const target = useRef(new Vector3());
  useFrame(({ clock, pointer }) => {
    const t = clock.elapsedTime;
    // On wide screens the hub cards cover the left side, so look a bit left of the team.
    const wide = size.width / size.height > 1.25;
    const lookX = wide ? -0.55 : 0;
    const px = lookX + Math.sin(t * 0.12) * 0.3 + pointer.x * 0.4;
    const py = 1.45 + Math.sin(t * 0.17) * 0.05 + pointer.y * 0.12;
    camera.position.lerp(new Vector3(px, py, 8.6), 0.04);
    target.current.set(lookX, 1.62, 0);
    camera.lookAt(target.current);
  });
  return null;
}

export default function ClubScene({ kit, stadium, starters, highlightedId, onHighlight }: ClubSceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [0, 1.45, 8.6], fov: 34, near: 0.1, far: 400 }}
      style={{ position: "absolute", inset: 0 }}
    >
      <fog attach="fog" args={[stadium.sky.middle, 40, 160]} />
      <hemisphereLight args={["#8fa8ff", "#1c3a1c", 0.55]} />
      <ambientLight intensity={0.2} />
      <directionalLight
        position={[-8, 14, 10]}
        intensity={2.2}
        color="#fff3dd"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      {/* Cool rim light from the floodlights behind */}
      <directionalLight position={[6, 8, -14]} intensity={1.6} color="#bcd0ff" />
      <pointLight position={[0, 3, 4]} intensity={6} distance={10} color="#ffe6c4" />
      {/* Fill on the stand so it reads against the sky */}
      <directionalLight position={[0, 12, 20]} intensity={0.9} color="#c9d4ff" />

      <Stars radius={150} depth={40} count={1500} factor={4} fade speed={0.3} />
      <Stadium data={stadium} />

      {starters.map((p, i) => {
        const spot = SPOTS[i] ?? { x: 0, z: 0, rot: 0 };
        return (
          <group key={p.id}>
            <Footballer
              kit={kit}
              keeper={p.pos === "K"}
              skin={p.skin}
              hair={p.hair}
              phase={i * 1.3}
              highlighted={highlightedId === p.id}
              position={[spot.x, 0, spot.z]}
              rotationY={spot.rot}
              onHover={(h) => onHighlight(h ? p.id : null)}
            />
            {highlightedId === p.id && (
              <Html position={[spot.x, 2.15, spot.z]} center distanceFactor={7} zIndexRange={[5, 0]}>
                <div className="player-tag">
                  <span className="player-tag__num">{p.shirt}</span>
                  <span className="player-tag__name">{p.name}</span>
                  <span className="player-tag__skill">{p.skill}</span>
                </div>
              </Html>
            )}
          </group>
        );
      })}

      <ContactShadows position={[0, 0.01, 0]} opacity={0.55} scale={10} blur={2.4} far={3} />
      <CameraRig />
    </Canvas>
  );
}
