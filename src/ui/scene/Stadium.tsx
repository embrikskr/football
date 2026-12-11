"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, Object3D, SRGBColorSpace, type InstancedMesh, type Mesh } from "three";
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
const ROW_DEPTH = 1.1;
const ROW_RISE = 0.72;
const STAND_FRONT_Z = -30;
const STAND_WIDTH = 64;
const SEAT_SPACING = 0.6;
const SKIN = ["#f1c9a8", "#e2ad85", "#c98e66", "#8d5a3b", "#f5d3b8", "#b67a52"];

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) draw(g);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function Crowd({ colors }: { colors: string[] }) {
  const bodies = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const seats = useMemo(() => {
    const rand = lcg(7);
    const out: { x: number; y: number; z: number; color: string; skin: string; h: number; ph: number }[] = [];
    for (let row = 0; row < STAND_ROWS; row++) {
      for (let x = -STAND_WIDTH / 2 + 1; x < STAND_WIDTH / 2 - 1; x += SEAT_SPACING) {
        if (rand() > 0.78) continue;
        out.push({
          x: x + (rand() - 0.5) * 0.12,
          y: 1.2 + row * ROW_RISE,
          z: STAND_FRONT_Z - row * ROW_DEPTH - 0.45,
          color: colors[Math.floor(rand() * colors.length)] ?? "#ffffff",
          skin: SKIN[Math.floor(rand() * SKIN.length)] ?? "#f1c9a8",
          h: 0.85 + rand() * 0.25,
          ph: rand() * 10,
        });
      }
    }
    return out;
  }, [colors]);

  const o = useMemo(() => new Object3D(), []);

  useLayoutEffect(() => {
    const b = bodies.current;
    const hd = heads.current;
    if (!b || !hd) return;
    const c = new Color();
    seats.forEach((s, i) => {
      b.setColorAt(i, c.set(s.color).multiplyScalar(0.62));
      hd.setColorAt(i, c.set(s.skin).multiplyScalar(0.7));
    });
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    if (hd.instanceColor) hd.instanceColor.needsUpdate = true;
  }, [seats]);

  useFrame(({ clock }) => {
    const b = bodies.current;
    const hd = heads.current;
    if (!b || !hd) return;
    const t = clock.elapsedTime;
    seats.forEach((s, i) => {
      const bob = Math.max(0, Math.sin(t * 2.2 + s.ph)) * 0.05 * (i % 4 === 0 ? 2.5 : 0.6);
      o.position.set(s.x, s.y + 0.28 * s.h + bob, s.z);
      o.scale.set(1, s.h, 1);
      o.updateMatrix();
      b.setMatrixAt(i, o.matrix);
      o.position.set(s.x, s.y + 0.6 * s.h + 0.1 + bob, s.z);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      hd.setMatrixAt(i, o.matrix);
    });
    b.instanceMatrix.needsUpdate = true;
    hd.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, seats.length]} frustumCulled={false}>
        <capsuleGeometry args={[0.17, 0.22, 3, 8]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, seats.length]} frustumCulled={false}>
        <sphereGeometry args={[0.12, 10, 8]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

function Floodlight({ x, z, color }: { x: number; z: number; color: string }) {
  const h = 15;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.2, 0.38, h, 10]} />
        <meshStandardMaterial color="#59607a" metalness={0.6} roughness={0.4} />
      </mesh>
      <group position={[0, h + 1.2, 0]} rotation={[0.3, x > 0 ? -0.35 : 0.35, 0]}>
        <mesh>
          <boxGeometry args={[4.4, 2.8, 0.4]} />
          <meshStandardMaterial color="#232838" />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[-1.65 + (i % 4) * 1.1, 0.8 - Math.floor(i / 4) * 0.8, 0.22]}>
            <circleGeometry args={[0.36, 20]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Pitch({ pitch }: { pitch: StadiumData["pitch"] }) {
  const stripes = 16;
  const length = 52;
  const stripe = length / stripes;
  return (
    <group>
      {Array.from({ length: stripes }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12 - stripe / 2 - i * stripe]} receiveShadow>
          <planeGeometry args={[70, stripe]} />
          <meshStandardMaterial color={i % 2 === 0 ? pitch.light : pitch.dark} roughness={0.95} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -1.4]}>
        <planeGeometry args={[40, 0.1]} />
        <meshBasicMaterial color={pitch.lines} transparent opacity={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -1.4]}>
        <ringGeometry args={[3.4, 3.5, 64]} />
        <meshBasicMaterial color={pitch.lines} transparent opacity={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -1.4]}>
        <circleGeometry args={[0.15, 16]} />
        <meshBasicMaterial color={pitch.lines} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -20.4]}>
        <planeGeometry args={[40, 0.1]} />
        <meshBasicMaterial color={pitch.lines} transparent opacity={0.7} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI]} position={[0, 0.006, -20.4]}>
        <ringGeometry args={[4.4, 4.5, 48, 1, 0, Math.PI]} />
        <meshBasicMaterial color={pitch.lines} transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

function Goal({ z }: { z: number }) {
  const white = <meshStandardMaterial color="#f4f6fb" roughness={0.3} />;
  return (
    <group position={[0, 0, z]}>
      {[-1.5, 1.5].map((x) => (
        <mesh key={x} position={[x, 1, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 2, 10]} />
          {white}
        </mesh>
      ))}
      <mesh position={[0, 2, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.06, 0.06, 3.12, 10]} />
        {white}
      </mesh>
      <mesh position={[0, 1, -0.7]}>
        <boxGeometry args={[3, 2, 0.02, 12, 8]} />
        <meshStandardMaterial color="#dfe6f5" transparent opacity={0.35} wireframe />
      </mesh>
    </group>
  );
}

function Boards({ colors, clubName }: { colors: string[]; clubName: string }) {
  const tex = useMemo(
    () =>
      canvasTex(2048, 96, (g) => {
        const words = [clubName.toUpperCase(), "FEMMERFOTBALL", "FJORDARENA", "MØRKETID"];
        const w = 2048 / words.length;
        words.forEach((word, i) => {
          const bg = colors[i % colors.length] ?? "#ffffff";
          g.fillStyle = bg;
          g.fillRect(i * w, 0, w, 96);
          g.fillStyle = bg === "#c6f432" || bg === "#f2f5ff" ? "#0b1230" : "#ffffff";
          g.font = "italic 900 58px 'Barlow Condensed', 'Arial Narrow', sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(word, i * w + w / 2, 52, w - 40);
        });
      }),
    [colors, clubName],
  );
  const count = 4;
  const w = 16;
  return (
    <group position={[0, 0.5, -21.4]}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[(i - (count - 1) / 2) * w, 0, 0]}>
          <boxGeometry args={[w - 0.08, 1, 0.14]} />
          <meshStandardMaterial map={tex ?? undefined} emissiveMap={tex ?? undefined} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function Scoreboard({ text }: { text: string }) {
  const tex = useMemo(
    () =>
      canvasTex(512, 160, (g) => {
        g.fillStyle = "#070b1c";
        g.fillRect(0, 0, 512, 160);
        g.strokeStyle = "#c6f432";
        g.lineWidth = 6;
        g.strokeRect(6, 6, 500, 148);
        g.fillStyle = "#c6f432";
        g.font = "italic 900 74px 'Barlow Condensed', 'Arial Narrow', sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(text, 256, 84);
      }),
    [text],
  );
  return (
    <group position={[0, 12.6, -37]}>
      <mesh>
        <boxGeometry args={[7.4, 2.5, 0.4]} />
        <meshStandardMaterial color="#1a2033" />
      </mesh>
      <mesh position={[0, 0, 0.21]}>
        <planeGeometry args={[7, 2.15]} />
        <meshBasicMaterial map={tex ?? undefined} toneMapped={false} />
      </mesh>
      {[-2.5, 2.5].map((x) => (
        <mesh key={x} position={[x, -2.2, -0.2]}>
          <boxGeometry args={[0.2, 2.2, 0.2]} />
          <meshStandardMaterial color="#59607a" />
        </mesh>
      ))}
    </group>
  );
}

function StringLights({ y, z, width }: { y: number; z: number; width: number }) {
  const ref = useRef<InstancedMesh>(null);
  const n = 72;
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const colors = ["#fff1b8", "#c6f432", "#7dd3fc", "#fca5a5"];
    const o = new Object3D();
    const c = new Color();
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = -width / 2 + t * width;
      const sag = Math.sin(((t * 8) % 1) * Math.PI) * 0.35;
      o.position.set(x, y - sag, z);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(colors[i % colors.length] ?? "#ffffff").multiplyScalar(3));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [y, z, width]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]} frustumCulled={false}>
      <sphereGeometry args={[0.09, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Flag({ x, y, z, color, phase }: { x: number; y: number; z: number; color: string; phase: number }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 2 + phase) * 0.3;
  });
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 2.4, 6]} />
        <meshStandardMaterial color="#c9ced9" metalness={0.5} />
      </mesh>
      <mesh ref={ref} position={[0.55, 2.05, 0]}>
        <planeGeometry args={[1.1, 0.65]} />
        <meshStandardMaterial color={color} side={2} roughness={0.7} />
      </mesh>
    </group>
  );
}

function Stand({ stand, colors, banner }: { stand: StadiumData["stand"]; colors: string[]; banner: string }) {
  const backZ = STAND_FRONT_Z - STAND_ROWS * ROW_DEPTH;
  const topY = 1.2 + STAND_ROWS * ROW_RISE;
  const bannerTex = useMemo(
    () =>
      canvasTex(2048, 128, (g) => {
        const stripe = 128;
        for (let x = 0; x < 2048; x += stripe) {
          g.fillStyle = (x / stripe) % 2 === 0 ? colors[1] ?? "#1f6feb" : "#0b1230";
          g.fillRect(x, 0, stripe, 128);
        }
        g.fillStyle = "#0b1230";
        g.fillRect(640, 0, 768, 128);
        g.fillStyle = colors[0] ?? "#c6f432";
        g.font = "italic 900 92px 'Barlow Condensed', 'Arial Narrow', sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(banner, 1024, 70);
      }),
    [colors, banner],
  );
  return (
    <group>
      {Array.from({ length: STAND_ROWS }, (_, row) => {
        const top = 1.2 + row * ROW_RISE;
        return (
          <group key={row}>
            <mesh position={[0, top / 2, STAND_FRONT_Z - row * ROW_DEPTH - ROW_DEPTH / 2]}>
              <boxGeometry args={[STAND_WIDTH, top, ROW_DEPTH]} />
              <meshStandardMaterial color={stand.concrete} roughness={0.95} />
            </mesh>
            <mesh position={[0, top + 0.12, STAND_FRONT_Z - row * ROW_DEPTH - 0.75]}>
              <boxGeometry args={[STAND_WIDTH, 0.24, 0.28]} />
              <meshStandardMaterial color={row % 2 === 0 ? "#1f4fb8" : "#173a8a"} roughness={0.8} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, 0.62, STAND_FRONT_Z + 0.01]}>
        <planeGeometry args={[STAND_WIDTH, 1.1]} />
        <meshStandardMaterial map={bannerTex ?? undefined} emissiveMap={bannerTex ?? undefined} emissive="#ffffff" emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[0, (topY + 4) / 2, backZ - 0.3]}>
        <boxGeometry args={[STAND_WIDTH + 1, topY + 4, 0.6]} />
        <meshStandardMaterial color={stand.roof} roughness={0.9} />
      </mesh>
      <mesh position={[0, topY + 3.6, backZ + 3.5]} rotation={[-0.06, 0, 0]}>
        <boxGeometry args={[STAND_WIDTH + 2, 0.3, 8]} />
        <meshStandardMaterial color={stand.roof} roughness={0.7} metalness={0.3} />
      </mesh>
      <mesh position={[0, topY + 3.82, backZ + 3.5]} rotation={[-0.06, 0, 0]}>
        <boxGeometry args={[STAND_WIDTH + 2.2, 0.12, 8.1]} />
        <meshStandardMaterial color="#eef3ff" roughness={1} />
      </mesh>
      <StringLights y={topY + 3.3} z={backZ + 7.6} width={STAND_WIDTH} />
      {[-30, -10, 10, 30].map((x) => (
        <mesh key={x} position={[x, (topY + 3.6) / 2, backZ + 6.5]}>
          <boxGeometry args={[0.3, topY + 3.6, 0.3]} />
          <meshStandardMaterial color={stand.steel} metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {[-24, -12, 12, 24].map((x, i) => (
        <Flag key={x} x={x} y={topY + 3.9} z={backZ + 4} color={i % 2 ? colors[0] ?? "#c6f432" : colors[1] ?? "#1f6feb"} phase={i} />
      ))}
    </group>
  );
}

/** Low-poly fjord mountains in layers, lighter with distance, with snow caps. */
function Mountains() {
  const layers = [
    { z: -150, color: "#6a5a9c", snow: "#c9c4ec", seed: 3, h: [40, 62], r: [36, 50], n: 7 },
    { z: -110, color: "#43407e", snow: "#b5b6e6", seed: 9, h: [26, 42], r: [26, 36], n: 8 },
    { z: -75, color: "#2b2f63", snow: "#a6acd9", seed: 17, h: [14, 24], r: [18, 26], n: 9 },
  ];
  return (
    <group>
      {layers.map((l) => {
        const rand = lcg(l.seed);
        return (
          <group key={l.z} position={[0, 0, l.z]}>
            {Array.from({ length: l.n }, (_, i) => {
              const x = -150 + (i / (l.n - 1)) * 300 + (rand() - 0.5) * 20;
              const h = l.h[0]! + rand() * (l.h[1]! - l.h[0]!);
              const rad = l.r[0]! + rand() * (l.r[1]! - l.r[0]!);
              const rot = rand() * Math.PI;
              return (
                <group key={i} position={[x, 0, (rand() - 0.5) * 10]} rotation={[0, rot, 0]}>
                  <mesh position={[0, h / 2 - 1, 0]}>
                    <coneGeometry args={[rad, h, 6]} />
                    <meshStandardMaterial color={l.color} roughness={1} flatShading />
                  </mesh>
                  <mesh position={[0, h - 1 - h * 0.14, 0]}>
                    <coneGeometry args={[rad * 0.285, h * 0.29, 6]} />
                    <meshStandardMaterial color={l.snow} roughness={1} flatShading />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

function Trees() {
  const trees = useMemo(() => {
    const rand = lcg(42);
    return Array.from({ length: 46 }, () => ({
      x: (rand() > 0.5 ? 1 : -1) * (34 + rand() * 30),
      z: -10 - rand() * 50,
      s: 2 + rand() * 2.5,
    }));
  }, []);
  return (
    <group>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} scale={t.s}>
          <mesh position={[0, 1.4, 0]}>
            <coneGeometry args={[0.8, 2.2, 7]} />
            <meshStandardMaterial color="#1c3a3a" roughness={1} flatShading />
          </mesh>
          <mesh position={[0, 2.15, 0]}>
            <coneGeometry args={[0.6, 1.5, 7]} />
            <meshStandardMaterial color="#21474a" roughness={1} flatShading />
          </mesh>
          <mesh position={[0, 2.6, 0]}>
            <coneGeometry args={[0.32, 0.6, 7]} />
            <meshStandardMaterial color="#eef3ff" roughness={1} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Stadium({ data, clubName, scoreboard }: { data: StadiumData; clubName: string; scoreboard: string }) {
  return (
    <group>
      <Pitch pitch={data.pitch} />
      <Goal z={-19.4} />
      <Boards colors={data.boards} clubName={clubName} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -26]}>
        <planeGeometry args={[90, 8]} />
        <meshStandardMaterial color={data.stand.concrete} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -60]}>
        <planeGeometry args={[600, 200]} />
        <meshStandardMaterial color="#b9bde3" roughness={1} />
      </mesh>
      <Stand stand={data.stand} colors={data.boards} banner={clubName.toUpperCase()} />
      <Crowd colors={data.crowd} />
      <Floodlight x={-27} z={-36} color={data.floodlight} />
      <Floodlight x={27} z={-36} color={data.floodlight} />
      <Scoreboard text={scoreboard} />
      <Trees />
      <Mountains />
    </group>
  );
}
