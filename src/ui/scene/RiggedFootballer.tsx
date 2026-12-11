"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { Box3, type AnimationClip, type Group, type Object3D, type SkinnedMesh } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import model from "@/content/players/model.json";
import type { FootballerProps } from "./Footballer";
import { kitGeometry, kitMaterial } from "./kitBody";

/**
 * A rigged, animated footballer loaded from a glTF model (see src/content/players/model.json).
 * The body is one untextured mesh; kitBody.ts paints kit, skin, hair and face on it.
 */

// Lineups pose calmly: every standing pose uses the same quiet idle, slowed down, with a different
// start time per player so they don't move in step. Livelier clips (talk, celebrate) are for later.
const CLIP_FOR_POSE: Record<FootballerProps["pose"], keyof typeof model.clips> = {
  relaxed: "idle",
  hips: "idle",
  ball: "idle",
  crossed: "idle",
  wave: "idle",
};

export function RiggedFootballer(props: FootballerProps) {
  const { kit, keeper = false, skin, hair, hairStyle, pose, shirtNumber, phase, highlighted, position, rotationY, scale = 1, onHover, onClick } = props;
  const body = useGLTF(model.body);
  const anims = useGLTF(model.animations);
  const root = useRef<Group>(null);
  const c = keeper ? kit.keeper : kit.outfield;

  const { object, fit } = useMemo(() => {
    const obj = cloneSkinned(body.scene) as Object3D;
    obj.updateMatrixWorld(true);
    const box = new Box3().setFromObject(obj);
    const height = box.max.y - box.min.y || 1;
    const kitMat = kitMaterial({ ...c, skin, hair }, keeper, shirtNumber, hairStyle === "bald");
    obj.traverse((o) => {
      const m = o as SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.geometry = kitGeometry(m);
      m.material = kitMat;
    });
    return { object: obj, fit: model.height / height };
  }, [body.scene, skin, hair, hairStyle, keeper, c, shirtNumber]);

  // The body keeps the animation skeleton's joint rotations but has its own bone lengths, so
  // joint translations from the clips are dropped except for the hips, which are rescaled.
  const clips = useMemo(() => {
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
  const { actions } = useAnimations(clips, root);

  useEffect(() => {
    const wanted = model.clips[CLIP_FOR_POSE[pose]];
    const action = actions[wanted] ?? actions[model.clips.idle] ?? Object.values(actions)[0];
    if (!action) return;
    action.reset().fadeIn(0.3).play();
    action.timeScale = model.idleSpeed;
    action.time = (phase * 0.37) % action.getClip().duration;
    return () => {
      action.fadeOut(0.3);
    };
  }, [actions, pose, phase]);

  useFrame((_, dt) => {
    const g = root.current;
    if (!g) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 3);
    g.position.x += (position[0] - g.position.x) * k;
    g.position.z += (position[2] - g.position.z) * k;
    g.rotation.y += (rotationY - g.rotation.y) * k;
    const target = (highlighted ? 1.06 : 1) * scale;
    g.scale.setScalar(g.scale.x + (target - g.scale.x) * 0.15);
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
      <primitive object={object} scale={fit} />
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.5, 48]} />
        <meshBasicMaterial color="#c6f432" transparent opacity={highlighted ? 0.95 : 0} toneMapped={false} />
      </mesh>
    </group>
  );
}

useGLTF.preload(model.body);
useGLTF.preload(model.animations);
