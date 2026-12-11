"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, type Points, ShaderMaterial } from "three";
import type { Stadium as StadiumData } from "@/ui/mock/content";

/**
 * Painted dusk sky with a northern-lights band. All procedural, no textures.
 */
export function Sky({ sky }: { sky: StadiumData["sky"] }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new Color(sky.top) },
          uMid: { value: new Color(sky.middle) },
          uHorizon: { value: new Color(sky.horizon) },
          uTime: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform float uTime;
          varying vec3 vDir;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }
          void main() {
            float h = clamp(vDir.y, -0.2, 1.0);
            vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.22, h));
            col = mix(col, uTop, smoothstep(0.18, 0.75, h));
            // Warm glow low behind the stand, slightly left
            float az = atan(vDir.x, -vDir.z);
            float glow = exp(-pow((az + 0.35) * 1.6, 2.0)) * exp(-max(h, 0.0) * 7.0);
            col += vec3(1.0, 0.55, 0.35) * glow * 0.55;
            // Northern lights: a few wavy ribbons
            float a = 0.0;
            for (int i = 0; i < 3; i++) {
              float fi = float(i);
              float wave = 0.19 + fi * 0.06 + 0.05 * sin(az * (3.0 + fi) + uTime * 0.12 + fi * 2.0) + 0.03 * noise(vec2(az * 6.0, uTime * 0.05 + fi));
              float band = exp(-pow((h - wave) * (22.0 - fi * 4.0), 2.0));
              float streak = 0.55 + 0.45 * noise(vec2(az * 40.0 + fi * 13.0, uTime * 0.2));
              a += band * streak * (0.7 - fi * 0.18);
            }
            a *= smoothstep(-1.4, -0.2, az) * smoothstep(1.6, 0.4, az);
            vec3 aurora = mix(vec3(0.15, 0.95, 0.65), vec3(0.45, 0.4, 1.0), smoothstep(0.3, 0.5, h));
            col += aurora * a * 0.6;
            // Stars, only high up
            vec2 sp = vec2(az * 120.0, h * 120.0);
            float star = step(0.995, hash(floor(sp))) * smoothstep(0.25, 0.6, h);
            col += vec3(star) * 0.8;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [sky.top, sky.middle, sky.horizon],
  );
  useFrame(({ clock }) => {
    mat.uniforms.uTime!.value = clock.elapsedTime;
  });
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[320, 48, 24]} />
    </mesh>
  );
}

function flakeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.4, "rgba(255,255,255,0.6)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

/** Light snowfall in front of the stand. */
export function Snow({ count = 1400 }: { count?: number }) {
  const ref = useRef<Points>(null);
  const tex = useMemo(() => (typeof document === "undefined" ? null : flakeTexture()), []);
  const { geo, speeds } = useMemo(() => {
    let s = 12345;
    const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const pos = new Float32Array(count * 3);
    const sp = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 50;
      pos[i * 3 + 1] = rand() * 18;
      pos[i * 3 + 2] = 8 - rand() * 36;
      sp[i] = 0.4 + rand() * 0.6;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    return { geo: g, speeds: sp };
  }, [count]);

  useLayoutEffect(() => () => geo.dispose(), [geo]);

  useFrame(({ clock }, dt) => {
    const attr = geo.getAttribute("position") as BufferAttribute;
    const arr = attr.array as Float32Array;
    const t = clock.elapsedTime;
    const d = Math.min(dt, 0.1);
    for (let i = 0; i < count; i++) {
      const sp = speeds[i]!;
      arr[i * 3 + 1]! -= d * sp * 0.9;
      arr[i * 3]! += Math.sin(t * 0.6 + i) * d * 0.15;
      if (arr[i * 3 + 1]! < 0) arr[i * 3 + 1] = 18;
    }
    attr.needsUpdate = true;
  });

  if (!tex) return null;
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial map={tex} size={0.09} sizeAttenuation transparent depthWrite={false} opacity={0.85} blending={AdditiveBlending} color="#e8eeff" />
    </points>
  );
}
