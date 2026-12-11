"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { Kit } from "@/ui/mock/content";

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
  skin: string;
  hair: string;
  /** Small offset so the idle animations do not move in sync. */
  phase: number;
  highlighted: boolean;
  position: [number, number, number];
  rotationY: number;
  onHover: (hovered: boolean) => void;
}

/**
 * Placeholder footballer built from primitives. Roughly 1.8 units tall.
 * Will be replaced by a rigged model once art exists.
 */
export function Footballer(props: FootballerProps) {
  const { kit, keeper, skin, hair, phase, highlighted, position, rotationY, onHover } = props;
  const c: KitColors = keeper ? kit.keeper : kit.outfield;
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    if (body.current) {
      body.current.position.y = Math.sin(t * 1.6) * 0.012;
      body.current.rotation.y = Math.sin(t * 0.45) * 0.06;
    }
    if (leftArm.current) leftArm.current.rotation.z = 0.12 + Math.sin(t * 1.6) * 0.03;
    if (rightArm.current) rightArm.current.rotation.z = -0.12 - Math.sin(t * 1.6) * 0.03;
    if (root.current) {
      const target = highlighted ? 1.05 : 1;
      const s = root.current.scale.x + (target - root.current.scale.x) * 0.15;
      root.current.scale.setScalar(s);
    }
  });

  const gloves = c.gloves ?? skin;

  return (
    <group
      ref={root}
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {/* Legs */}
      {[-0.11, 0.11].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0.0, 0.04, 0.04]} castShadow>
            <boxGeometry args={[0.13, 0.08, 0.28]} />
            <meshStandardMaterial color={c.boots} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.27, 0]} castShadow>
            <cylinderGeometry args={[0.065, 0.058, 0.42, 14]} />
            <meshStandardMaterial color={c.socks} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.6, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.068, 0.28, 14]} />
            <meshStandardMaterial color={skin} roughness={0.7} />
          </mesh>
        </group>
      ))}

      <group ref={body}>
        {/* Shorts */}
        <mesh position={[0, 0.9, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.21, 0.16, 18]} />
          <meshStandardMaterial color={c.shorts} roughness={0.75} />
        </mesh>
        {[-0.11, 0.11].map((x) => (
          <mesh key={x} position={[x, 0.76, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.095, 0.18, 14]} />
            <meshStandardMaterial color={c.shorts} roughness={0.75} />
          </mesh>
        ))}

        {/* Torso */}
        <mesh position={[0, 1.2, 0]} castShadow>
          <capsuleGeometry args={[0.2, 0.36, 8, 18]} />
          <meshStandardMaterial color={c.shirt} roughness={0.6} />
        </mesh>
        {/* Chest band */}
        <mesh position={[0, 1.26, 0]}>
          <cylinderGeometry args={[0.205, 0.205, 0.07, 18]} />
          <meshStandardMaterial color={c.trim} roughness={0.5} />
        </mesh>
        {/* Collar */}
        <mesh position={[0, 1.48, 0]}>
          <torusGeometry args={[0.085, 0.022, 8, 18]} />
          <meshStandardMaterial color={c.trim} />
        </mesh>

        {/* Arms */}
        {[
          { ref: leftArm, x: -0.27 },
          { ref: rightArm, x: 0.27 },
        ].map(({ ref, x }) => (
          <group key={x} ref={ref} position={[x, 1.42, 0]}>
            <mesh position={[0, -0.1, 0]} castShadow>
              <capsuleGeometry args={[0.07, 0.14, 6, 12]} />
              <meshStandardMaterial color={c.shirt} roughness={0.6} />
            </mesh>
            <mesh position={[0, -0.36, 0]} castShadow>
              <capsuleGeometry args={[0.055, 0.22, 6, 12]} />
              <meshStandardMaterial color={keeper ? c.shirt : skin} roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.54, 0]} castShadow>
              <sphereGeometry args={[keeper ? 0.08 : 0.055, 12, 12]} />
              <meshStandardMaterial color={gloves} roughness={0.6} />
            </mesh>
          </group>
        ))}

        {/* Neck and head */}
        <mesh position={[0, 1.55, 0]}>
          <cylinderGeometry args={[0.055, 0.06, 0.1, 12]} />
          <meshStandardMaterial color={skin} roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.7, 0]} castShadow>
          <sphereGeometry args={[0.13, 24, 24]} />
          <meshStandardMaterial color={skin} roughness={0.65} />
        </mesh>
        {/* Hair cap */}
        <mesh position={[0, 1.73, -0.012]} rotation={[-0.25, 0, 0]}>
          <sphereGeometry args={[0.138, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2.1]} />
          <meshStandardMaterial color={hair} roughness={0.9} />
        </mesh>
        {/* Eyes */}
        {[-0.045, 0.045].map((x) => (
          <mesh key={x} position={[x, 1.71, 0.118]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshStandardMaterial color="#14161c" />
          </mesh>
        ))}
      </group>

      {/* Highlight ring on the ground */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.46, 40]} />
        <meshBasicMaterial color="#c6f432" transparent opacity={highlighted ? 0.9 : 0} />
      </mesh>
    </group>
  );
}
