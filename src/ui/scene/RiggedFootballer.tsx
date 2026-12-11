"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { Box3, MeshStandardMaterial, type AnimationClip, type Group, type Object3D, type SkinnedMesh } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import model from "@/content/players/model.json";
import type { FootballerProps } from "./Footballer";
import { kitGeometry, kitMaterial } from "./kitBody";

/**
 * A rigged, animated footballer loaded from a glTF model (see src/content/players/model.json).
 * The kit is drawn on the base body by kitBody.ts; hair meshes ride on the head bone.
 */

const CLIP_FOR_POSE: Record<FootballerProps["pose"], keyof typeof model.clips> = {
  relaxed: "idle",
  hips: "talk",
  ball: "idle",
  crossed: "idle",
  wave: "celebrate",
};

export function RiggedFootballer(props: FootballerProps) {
  const { kit, keeper = false, skin, hair, hairStyle, pose, shirtNumber, phase, highlighted, position, rotationY, scale = 1, onHover, onClick } = props;
  const body = useGLTF(model.body);
  const anims = useGLTF(model.animations);
  const hairGltf = useGLTF(model.hair);
  const root = useRef<Group>(null);
  const c = keeper ? kit.keeper : kit.outfield;

  const { object, fit } = useMemo(() => {
    const obj = cloneSkinned(body.scene) as Object3D;
    obj.updateMatrixWorld(true);
    const box = new Box3().setFromObject(obj);
    const height = box.max.y - box.min.y || 1;
    const kitMat = kitMaterial({ ...c, skin }, keeper, shirtNumber);
    const hairRe = new RegExp(model.hairMeshPattern, "i");
    obj.traverse((o) => {
      const m = o as SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const matName = (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? "";
      if (hairRe.test(m.name) || hairRe.test(matName)) {
        m.material = new MeshStandardMaterial({ color: hair, roughness: 0.8 });
        return;
      }
      if (/eye/i.test(m.name) || /eye/i.test(matName)) return;
      if (m.isSkinnedMesh) {
        m.geometry = kitGeometry(m);
        m.material = kitMat;
      }
    });
    // Hair meshes are modelled in bind-pose model space; parent them to the head bone.
    let headBone: Object3D | undefined;
    obj.traverse((o) => {
      if (!headBone && (o as { isBone?: boolean }).isBone && /^head$/i.test(o.name)) headBone = o;
    });
    const hairMat = new MeshStandardMaterial({ color: hair, roughness: 0.85 });
    for (const name of model.hairStyles[hairStyle] ?? []) {
      const src = hairGltf.scene.getObjectByName(name);
      if (!src || !headBone) continue;
      const piece = src.clone(true);
      piece.traverse((o) => {
        const m = o as SkinnedMesh;
        if (m.isMesh) {
          m.material = hairMat;
          m.castShadow = true;
        }
      });
      obj.add(piece);
      obj.updateMatrixWorld(true);
      headBone.attach(piece);
    }
    // Stylised proportions (bigger head, hands and feet). Set after the hair is attached so it scales too.
    const proportions: Record<string, number> = model.proportions;
    obj.traverse((o) => {
      const k = proportions[o.name];
      if (k && (o as { isBone?: boolean }).isBone) o.scale.setScalar(k);
    });
    return { object: obj, fit: model.height / height };
  }, [body.scene, hairGltf.scene, skin, hair, hairStyle, keeper, c, shirtNumber]);

  const clips = anims.animations as AnimationClip[];
  const { actions } = useAnimations(clips, root);

  useEffect(() => {
    const wanted = model.clips[CLIP_FOR_POSE[pose]];
    const action = actions[wanted] ?? actions[model.clips.idle] ?? Object.values(actions)[0];
    if (!action) return;
    action.reset().fadeIn(0.3).play();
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
useGLTF.preload(model.hair);
