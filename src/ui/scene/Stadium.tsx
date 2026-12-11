"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, Object3D, type InstancedMesh } from "three";
import type { Stadium as StadiumData } from "@/ui/mock/content";

/** Small deterministic PRNG so the crowd looks the same on every load. */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const STAND_ROWS = 7;
const ROW_DEPTH = 1.15;
const ROW_RISE = 0.85;
const STAND_FRONT_Z = -24;
const STAND_WIDTH = 62;
const SEAT_SPACING = 0.62;

function Crowd({ colors }: { colors: string[] }) {
  const mesh = useRef<InstancedMesh>(null);
  const seats = useMemo(() => {
    const rand = lcg(7);
    const out: { x: number; y: number; z: number; color: string; h: number }[] = [];
    for (let row = 0; row < STAND_ROWS; row++) {
      for (let x = -STAND_WIDTH / 2 + 1; x < STAND_WIDTH / 2 - 1; x += SEAT_SPACING) {
        if (rand() > 0.72) continue;
        out.push({
          x: x + (rand() - 0.5) * 0.15,
          y: 1.2 + row * ROW_RISE + 0.3,
          z: STAND_FRONT_Z - row * ROW_DEPTH - 0.35,
          color: colors[Math.floor(rand() * colors.length)] ?? "#ffffff",
          h: 0.5 + rand() * 0.18,
        });
      }
    }
    return out;
  }, [colors]);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    seats.forEach((s, i) => {
      o.position.set(s.x, s.y, s.z);
      o.scale.set(1, s.h / 0.6, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(s.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [seats]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, seats.length]} frustumCulled={false}>
      <boxGeometry args={[0.38, 0.6, 0.3]} />
      <meshStandardMaterial roughness={0.9} />
    </instancedMesh>
  );
}

function Floodlight({ x, z, color }: { x: number; z: number; color: string }) {
  const h = 13;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.22, 0.4, h, 10]} />
        <meshStandardMaterial color="#5c6478" metalness={0.6} roughness={0.4} />
      </mesh>
      <group position={[0, h + 1.2, 0]} rotation={[0.25, x > 0 ? -0.35 : 0.35, 0]}>
        <mesh>
          <boxGeometry args={[4.2, 2.6, 0.4]} />
          <meshStandardMaterial color="#2a3042" />
        </mesh>
        <mesh position={[0, 0, 0.22]}>
          <planeGeometry args={[3.9, 2.3]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      </group>
      {/* Halo */}
      <mesh position={[0, h + 1.2, 0.4]}>
        <sphereGeometry args={[3.2, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.08} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Pitch({ pitch }: { pitch: StadiumData["pitch"] }) {
  const stripes = 14;
  const length = 40;
  const stripe = length / stripes;
  return (
    <group>
      {Array.from({ length: stripes }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 8 - stripe / 2 - i * stripe]} receiveShadow>
          <planeGeometry args={[60, stripe]} />
          <meshStandardMaterial color={i % 2 === 0 ? pitch.light : pitch.dark} roughness={0.95} />
        </mesh>
      ))}
      {/* Halfway line and centre circle, just behind the players */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -1.4]}>
        <planeGeometry args={[40, 0.1]} />
        <meshBasicMaterial color={pitch.lines} transparent opacity={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -1.4]}>
        <ringGeometry args={[3.4, 3.5, 64]} />
        <meshBasicMaterial color={pitch.lines} transparent opacity={0.85} />
      </mesh>
      {/* Touchline in front of the boards */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -16.4]}>
        <planeGeometry args={[40, 0.1]} />
        <meshBasicMaterial color={pitch.lines} transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

function Goal({ z }: { z: number }) {
  const white = <meshStandardMaterial color="#f4f6fb" roughness={0.3} />;
  return (
    <group position={[0, 0, z]}>
      <mesh position={[-1.5, 1, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 2, 8]} />
        {white}
      </mesh>
      <mesh position={[1.5, 1, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 2, 8]} />
        {white}
      </mesh>
      <mesh position={[0, 2, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.05, 0.05, 3.1, 8]} />
        {white}
      </mesh>
      <mesh position={[0, 1, -0.6]}>
        <boxGeometry args={[3, 2, 0.02]} />
        <meshStandardMaterial color="#dfe6f5" transparent opacity={0.18} />
      </mesh>
    </group>
  );
}

function Boards({ colors }: { colors: string[] }) {
  const count = 16;
  const w = 3.4;
  return (
    <group position={[0, 0.45, -17.2]}>
      {Array.from({ length: count }, (_, i) => {
        const color = colors[i % colors.length] ?? "#ffffff";
        return (
          <mesh key={i} position={[(i - (count - 1) / 2) * w, 0, 0]}>
            <boxGeometry args={[w - 0.06, 0.9, 0.12]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.5} />
          </mesh>
        );
      })}
    </group>
  );
}

function Stand({ stand }: { stand: StadiumData["stand"] }) {
  const backZ = STAND_FRONT_Z - STAND_ROWS * ROW_DEPTH;
  const topY = 1.2 + STAND_ROWS * ROW_RISE;
  return (
    <group>
      {Array.from({ length: STAND_ROWS }, (_, row) => {
        const top = 1.2 + row * ROW_RISE;
        return (
          <mesh key={row} position={[0, top / 2, STAND_FRONT_Z - row * ROW_DEPTH - ROW_DEPTH / 2]}>
            <boxGeometry args={[STAND_WIDTH, top, ROW_DEPTH]} />
            <meshStandardMaterial color={stand.concrete} roughness={0.95} />
          </mesh>
        );
      })}
      {/* Seat-row edges, so the tiers read as steps */}
      {Array.from({ length: STAND_ROWS }, (_, row) => (
        <mesh key={`edge-${row}`} position={[0, 1.2 + row * ROW_RISE + 0.01, STAND_FRONT_Z - row * ROW_DEPTH - 0.02]}>
          <boxGeometry args={[STAND_WIDTH, 0.06, 0.06]} />
          <meshStandardMaterial color="#8c97b8" />
        </mesh>
      ))}
      {/* Back wall */}
      <mesh position={[0, (topY + 4) / 2, backZ - 0.3]}>
        <boxGeometry args={[STAND_WIDTH + 1, topY + 4, 0.6]} />
        <meshStandardMaterial color={stand.roof} roughness={0.9} />
      </mesh>
      {/* Roof, cantilevered forward */}
      <mesh position={[0, topY + 4, backZ + 3.5]} rotation={[-0.06, 0, 0]}>
        <boxGeometry args={[STAND_WIDTH + 2, 0.3, 8]} />
        <meshStandardMaterial color={stand.roof} roughness={0.7} metalness={0.3} />
      </mesh>
      {/* Roof edge light strip */}
      <mesh position={[0, topY + 3.75, backZ + 7.5]}>
        <boxGeometry args={[STAND_WIDTH + 2, 0.12, 0.12]} />
        <meshBasicMaterial color="#fff2c4" toneMapped={false} />
      </mesh>
      {/* Pillars */}
      {[-30, -10, 10, 30].map((x) => (
        <mesh key={x} position={[x, (topY + 4) / 2, backZ + 6]}>
          <boxGeometry args={[0.3, topY + 4, 0.3]} />
          <meshStandardMaterial color={stand.steel} metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Mountains() {
  const peaks = [
    { x: -70, h: 34, r: 30 },
    { x: -38, h: 26, r: 24 },
    { x: -5, h: 20, r: 22 },
    { x: 30, h: 30, r: 26 },
    { x: 66, h: 38, r: 32 },
  ];
  return (
    <group position={[0, 0, -105]}>
      {peaks.map((p) => (
        <mesh key={p.x} position={[p.x, p.h / 2 - 2, 0]}>
          <coneGeometry args={[p.r, p.h, 5]} />
          <meshStandardMaterial color="#1a2550" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

export function Stadium({ data }: { data: StadiumData }) {
  return (
    <group>
      <Pitch pitch={data.pitch} />
      <Goal z={-15.4} />
      <Boards colors={data.boards} />
      {/* Concrete apron between the boards and the stand */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -21]}>
        <planeGeometry args={[80, 6.6]} />
        <meshStandardMaterial color={data.stand.concrete} roughness={1} />
      </mesh>
      <Stand stand={data.stand} />
      <Crowd colors={data.crowd} />
      <Floodlight x={-17} z={-34} color={data.floodlight} />
      <Floodlight x={17} z={-34} color={data.floodlight} />
      <Mountains />
    </group>
  );
}
