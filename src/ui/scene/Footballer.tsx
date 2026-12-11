"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, LatheGeometry, SRGBColorSpace, Vector2, type Group } from "three";
import type { Kit } from "@/ui/mock/content";
import type { HairStyle, Pose } from "@/ui/mock/club";

interface KitColors {
  shirt: string;
  trim: string;
  shorts: string;
  socks: string;
  boots: string;
  gloves?: string;
}

export interface FootballerProps {
  kit: Kit;
  keeper?: boolean;
  captain?: boolean;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  pose: Pose;
  shirtNumber: number;
  /** Small offset so the idle animations do not move in sync. */
  phase: number;
  highlighted: boolean;
  /** Target position; the player walks there smoothly when it changes. */
  position: [number, number, number];
  rotationY: number;
  scale?: number;
  onHover?: (hovered: boolean) => void;
  onClick?: () => void;
}

/* ---------- shared geometry ---------- */

const torsoGeo = new LatheGeometry(
  [
    [0.0, -0.02], [0.18, -0.02], [0.195, 0.08], [0.205, 0.2], [0.222, 0.33], [0.232, 0.41], [0.214, 0.47], [0.16, 0.515], [0.075, 0.535], [0.0, 0.54],
  ].map(([x, y]) => new Vector2(x, y)),
  32,
);
const shortsGeo = new LatheGeometry(
  [
    [0.0, 0.0], [0.19, 0.0], [0.205, 0.07], [0.215, 0.16], [0.2, 0.2], [0.0, 0.2],
  ].map(([x, y]) => new Vector2(x, y)),
  28,
);

function numberTexture(n: number, fg: string, accent: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  if (g) {
    g.clearRect(0, 0, 256, 256);
    g.font = "italic 900 170px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 14;
    g.strokeStyle = accent;
    g.strokeText(String(n), 128, 138);
    g.fillStyle = fg;
    g.fillText(String(n), 128, 138);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---------- poses ---------- */

/** Joint angles for one arm: shoulder forward (x), abduction (z, outward), elbow bend (x), forearm twist (y), elbow sideways (z). */
interface ArmPose {
  sx: number;
  sz: number;
  ex: number;
  ey: number;
  ez: number;
}
const RELAXED: ArmPose = { sx: 0.05, sz: 0.14, ex: -0.18, ey: 0, ez: 0 };
const POSES: Record<Pose, { left: ArmPose; right: ArmPose; stance: number }> = {
  relaxed: { left: RELAXED, right: RELAXED, stance: 0.1 },
  hips: {
    left: { sx: 0.1, sz: 0.75, ex: -0.2, ey: 0, ez: -1.75 },
    right: { sx: 0.1, sz: 0.75, ex: -0.2, ey: 0, ez: -1.75 },
    stance: 0.15,
  },
  crossed: {
    left: { sx: -0.45, sz: 0.28, ex: -1.75, ey: 0.95, ez: 0 },
    right: { sx: -0.5, sz: 0.3, ex: -1.6, ey: 1.15, ez: 0 },
    stance: 0.13,
  },
  ball: { left: RELAXED, right: { sx: -0.1, sz: 0.38, ex: -1.05, ey: 0.55, ez: 0 }, stance: 0.11 },
  wave: { left: RELAXED, right: { sx: 0.0, sz: 2.55, ex: -0.25, ey: 0, ez: 0.25 }, stance: 0.12 },
};

/* ---------- parts ---------- */

function Hair({ style, color, trim }: { style: HairStyle; color: string; trim: string }) {
  const mat = <meshStandardMaterial color={color} roughness={0.95} />;
  switch (style) {
    case "bald":
      return (
        <mesh position={[0, -0.06, 0.02]} scale={[1, 0.6, 1]}>
          <sphereGeometry args={[0.152, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2.6]} />
          <meshStandardMaterial color={color} roughness={1} transparent opacity={0.55} />
        </mesh>
      );
    case "buzz":
      return (
        <mesh position={[0, 0.012, -0.006]} rotation={[-0.3, 0, 0]}>
          <sphereGeometry args={[0.156, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2.15]} />
          {mat}
        </mesh>
      );
    case "curly":
      return (
        <group>
          {Array.from({ length: 18 }, (_, i) => {
            const a = (i / 18) * Math.PI * 2;
            const ring = i % 3;
            const rr = 0.1 + ring * 0.025;
            return (
              <mesh key={i} position={[Math.cos(a) * rr * (ring === 0 ? 0.5 : 1), 0.1 - ring * 0.028, Math.sin(a) * rr - 0.015]}>
                <sphereGeometry args={[0.058, 12, 10]} />
                {mat}
              </mesh>
            );
          })}
          <mesh position={[0, 0.02, -0.01]}>
            <sphereGeometry args={[0.158, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2.2]} />
            {mat}
          </mesh>
        </group>
      );
    case "long":
      return (
        <group>
          <mesh position={[0, 0.015, -0.008]} rotation={[-0.2, 0, 0]}>
            <sphereGeometry args={[0.162, 28, 16, 0, Math.PI * 2, 0, Math.PI / 1.95]} />
            {mat}
          </mesh>
          <mesh position={[0, -0.09, -0.1]} rotation={[0.2, 0, 0]}>
            <boxGeometry args={[0.26, 0.2, 0.09]} />
            {mat}
          </mesh>
          <mesh position={[0, 0.055, 0]} rotation={[-0.12, 0, 0]}>
            <torusGeometry args={[0.154, 0.016, 8, 32]} />
            <meshStandardMaterial color={trim} roughness={0.6} />
          </mesh>
        </group>
      );
    case "mohawk":
      return (
        <group>
          <mesh position={[0, 0.008, -0.006]} rotation={[-0.3, 0, 0]}>
            <sphereGeometry args={[0.153, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2.3]} />
            <meshStandardMaterial color={color} roughness={1} transparent opacity={0.6} />
          </mesh>
          {[0.11, 0.06, 0.0, -0.06, -0.11].map((z) => (
            <mesh key={z} position={[0, 0.145, z]} rotation={[z * 2.2, 0, 0]}>
              <coneGeometry args={[0.04, 0.11, 8]} />
              {mat}
            </mesh>
          ))}
        </group>
      );
    default:
      return (
        <group>
          <mesh position={[0, 0.018, -0.01]} rotation={[-0.32, 0, 0]}>
            <sphereGeometry args={[0.16, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2.05]} />
            {mat}
          </mesh>
          <mesh position={[0.03, 0.1, 0.105]} rotation={[0.6, 0.25, -0.35]}>
            <capsuleGeometry args={[0.045, 0.12, 6, 10]} />
            {mat}
          </mesh>
        </group>
      );
  }
}

function Head({ skin, hair, hairStyle, trim }: { skin: string; hair: string; hairStyle: HairStyle; trim: string }) {
  return (
    <group>
      <mesh castShadow scale={[0.94, 1.05, 0.98]}>
        <sphereGeometry args={[0.15, 32, 32]} />
        <meshStandardMaterial color={skin} roughness={0.55} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.142, -0.005, 0]} scale={[0.5, 1, 0.8]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial color={skin} roughness={0.6} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.052, 0.01, 0.128]}>
          <mesh scale={[1, 1.15, 0.5]}>
            <sphereGeometry args={[0.024, 16, 16]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.002, 0.01]}>
            <sphereGeometry args={[0.014, 12, 12]} />
            <meshStandardMaterial color="#1b1410" roughness={0.2} />
          </mesh>
          <mesh position={[0.004, 0.004, 0.022]}>
            <sphereGeometry args={[0.004, 6, 6]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.038, 0.004]} rotation={[0, 0, s * -0.12]}>
            <boxGeometry args={[0.05, 0.011, 0.012]} />
            <meshStandardMaterial color={hair} roughness={1} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.025, 0.148]} scale={[0.8, 1, 1]}>
        <sphereGeometry args={[0.022, 12, 12]} />
        <meshStandardMaterial color={skin} roughness={0.5} />
      </mesh>
      <mesh position={[0, -0.062, 0.128]} rotation={[0.25, 0, Math.PI]}>
        <torusGeometry args={[0.03, 0.0065, 6, 16, Math.PI]} />
        <meshStandardMaterial color="#6b2a24" roughness={0.6} />
      </mesh>
      <Hair style={hairStyle} color={hair} trim={trim} />
    </group>
  );
}

function Arm({
  side,
  pose,
  c,
  skin,
  keeper,
  captain,
  armRef,
}: {
  side: -1 | 1;
  pose: ArmPose;
  c: KitColors;
  skin: string;
  keeper?: boolean;
  captain?: boolean;
  armRef: React.RefObject<Group | null>;
}) {
  const gloves = c.gloves ?? skin;
  const limb = keeper ? c.shirt : skin;
  return (
    <group position={[side * 0.245, 1.43, 0]}>
      <mesh castShadow>
        <sphereGeometry args={[0.085, 16, 16]} />
        <meshStandardMaterial color={c.shirt} roughness={0.7} />
      </mesh>
      <group ref={armRef} rotation={[pose.sx, 0, side * pose.sz]}>
        <mesh position={[0, -0.09, 0]} castShadow>
          <cylinderGeometry args={[0.078, 0.07, 0.17, 16]} />
          <meshStandardMaterial color={c.shirt} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.175, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.07, 0.012, 8, 20]} />
          <meshStandardMaterial color={c.trim} roughness={0.6} />
        </mesh>
        {captain && (
          <mesh position={[0, -0.12, 0]}>
            <cylinderGeometry args={[0.081, 0.081, 0.045, 16, 1, true]} />
            <meshStandardMaterial color="#c6f432" emissive="#c6f432" emissiveIntensity={0.3} side={2} />
          </mesh>
        )}
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.052, 0.1, 6, 12]} />
          <meshStandardMaterial color={limb} roughness={keeper ? 0.7 : 0.55} />
        </mesh>
        <group position={[0, -0.29, 0]} rotation={[pose.ex, side * pose.ey, side * pose.ez]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.15, 6, 12]} />
            <meshStandardMaterial color={limb} roughness={keeper ? 0.7 : 0.55} />
          </mesh>
          <mesh position={[0, -0.25, 0]} castShadow scale={keeper ? [1.3, 1.35, 1.05] : [1, 1.15, 0.8]}>
            <sphereGeometry args={[0.052, 14, 14]} />
            <meshStandardMaterial color={keeper ? gloves : skin} roughness={0.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/**
 * Stylised footballer built from primitives, about 1.85 units tall.
 * Placeholder until rigged models exist, but detailed enough to read as a squad.
 */
export function Footballer(props: FootballerProps) {
  const { kit, keeper, captain, skin, hair, hairStyle, pose, shirtNumber, phase, highlighted, position, rotationY, scale = 1, onHover, onClick } = props;
  const c: KitColors = keeper ? kit.keeper : kit.outfield;
  const p = POSES[pose];
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const head = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const numTex = useMemo(() => numberTexture(shirtNumber, c.trim, c.shirt), [shirtNumber, c.trim, c.shirt]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + phase;
    const breath = Math.sin(t * 1.7);
    if (body.current) {
      body.current.position.y = breath * 0.008;
      body.current.rotation.y = Math.sin(t * 0.4) * 0.05;
    }
    if (head.current) {
      head.current.rotation.y = Math.sin(t * 0.33 + 1) * 0.18;
      head.current.rotation.x = Math.sin(t * 0.5) * 0.04;
    }
    if (leftArm.current) leftArm.current.rotation.z = -p.left.sz - breath * 0.02;
    if (rightArm.current) {
      rightArm.current.rotation.z = p.right.sz + breath * 0.02 + (pose === "wave" ? Math.sin(t * 5) * 0.18 : 0);
    }
    const g = root.current;
    if (g) {
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * 3);
      g.position.x += (position[0] - g.position.x) * k;
      g.position.z += (position[2] - g.position.z) * k;
      g.rotation.y += (rotationY - g.rotation.y) * k;
      const target = (highlighted ? 1.06 : 1) * scale;
      g.scale.setScalar(g.scale.x + (target - g.scale.x) * 0.15);
    }
  });

  return (
    <group
      ref={root}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover?.(true);
      }}
      onPointerOut={() => onHover?.(false)}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      {[-1, 1].map((s) => (
        <group key={s} position={[s * p.stance, 0, 0]} rotation={[0, s * 0.12, s * -0.03]}>
          <mesh position={[0, 0.048, 0.045]} castShadow>
            <boxGeometry args={[0.12, 0.085, 0.26]} />
            <meshStandardMaterial color={c.boots} roughness={0.35} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0.008, 0.045]}>
            <boxGeometry args={[0.125, 0.018, 0.27]} />
            <meshStandardMaterial color="#c6f432" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.09, 0.13]} rotation={[0.5, 0, 0]}>
            <sphereGeometry args={[0.058, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={c.boots} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.056, 0.4, 16]} />
            <meshStandardMaterial color={c.socks} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.46, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 0.05, 16]} />
            <meshStandardMaterial color={c.trim} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.62, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.2, 6, 14]} />
            <meshStandardMaterial color={skin} roughness={0.55} />
          </mesh>
        </group>
      ))}

      <group ref={body}>
        <mesh geometry={shortsGeo} position={[0, 0.78, 0]} castShadow>
          <meshStandardMaterial color={c.shorts} roughness={0.75} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.1, 0.77, 0]} castShadow>
            <cylinderGeometry args={[0.105, 0.1, 0.16, 16]} />
            <meshStandardMaterial color={c.shorts} roughness={0.75} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`st${s}`} position={[s * 0.205, 0.86, 0]}>
            <boxGeometry args={[0.02, 0.16, 0.05]} />
            <meshStandardMaterial color={c.trim} />
          </mesh>
        ))}

        <mesh geometry={torsoGeo} position={[0, 0.96, 0]} castShadow>
          <meshStandardMaterial color={c.shirt} roughness={0.68} />
        </mesh>
        <mesh position={[0, 1.2, 0]} rotation={[0, 0, -0.5]}>
          <cylinderGeometry args={[0.226, 0.226, 0.055, 32, 1, true]} />
          <meshStandardMaterial color={c.trim} roughness={0.6} side={2} />
        </mesh>
        <mesh position={[0, 1.48, 0.01]} rotation={[Math.PI / 2 - 0.25, 0, 0]}>
          <torusGeometry args={[0.078, 0.02, 8, 24]} />
          <meshStandardMaterial color={c.trim} roughness={0.6} />
        </mesh>
        <mesh position={[0.075, 1.3, 0.225]} rotation={[0, 0.3, 0]}>
          <planeGeometry args={[0.13, 0.13]} />
          <meshStandardMaterial map={numTex} transparent roughness={0.6} />
        </mesh>
        <mesh position={[-0.09, 1.33, 0.216]} rotation={[0, -0.38, 0]}>
          <circleGeometry args={[0.032, 20]} />
          <meshStandardMaterial color={c.trim} roughness={0.5} />
        </mesh>

        <Arm side={-1} pose={p.left} c={c} skin={skin} keeper={keeper} captain={captain} armRef={leftArm} />
        <Arm side={1} pose={p.right} c={c} skin={skin} keeper={keeper} armRef={rightArm} />

        {pose === "ball" && (
          <group position={[0.3, 1.02, 0.17]}>
            <mesh castShadow>
              <icosahedronGeometry args={[0.11, 1]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} flatShading />
            </mesh>
            <mesh rotation={[0.4, 0.3, 0]}>
              <icosahedronGeometry args={[0.112, 0]} />
              <meshStandardMaterial color="#111827" wireframe />
            </mesh>
          </group>
        )}

        <mesh position={[0, 1.53, 0]}>
          <cylinderGeometry args={[0.055, 0.062, 0.1, 14]} />
          <meshStandardMaterial color={skin} roughness={0.55} />
        </mesh>
        <group ref={head} position={[0, 1.7, 0.01]}>
          <Head skin={skin} hair={hair} hairStyle={hairStyle} trim={c.trim} />
        </group>
      </group>

      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.5, 48]} />
        <meshBasicMaterial color="#c6f432" transparent opacity={highlighted ? 0.95 : 0} toneMapped={false} />
      </mesh>
    </group>
  );
}
