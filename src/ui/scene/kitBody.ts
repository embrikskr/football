import {
  BufferAttribute,
  CanvasTexture,
  Color,
  MeshStandardMaterial,
  SRGBColorSpace,
  type BufferGeometry,
  type SkinnedMesh,
} from "three";
import model from "@/content/players/model.json";

/**
 * Turns the plain base body into a footballer in kit.
 *
 * Geometry (shared by all players using the same body): kit areas are smoothed so the muscle
 * detail under the shirt disappears, then pushed out slightly so they read as fabric.
 * Material (one per player): a fragment shader picks the kit colour per pixel from the bind-pose
 * position and the skinning weights, which keeps edges crisp and lets one body wear any kit.
 */

type Region = "skin" | "shirt" | "shorts" | "socks" | "boots";

const b = model.bands;

/** Rough region per vertex, used only to decide what to smooth and inflate. */
function vertexRegion(h: number, r: number, head: number, hand: number, fore: number, upper: number): Region {
  if (head > 0.5 || hand > 0.5 || fore > 0.5) return "skin";
  if (upper > 0.5) return "shirt";
  if (h >= b.collar) return r > b.neckRadius ? "shirt" : "skin";
  if (h < b.boots) return "boots";
  if (h < b.sockTop) return "socks";
  if (h < b.skinLeg) return "skin";
  if (h < b.shorts) return "shorts";
  return "shirt";
}

const INFLATE: Partial<Record<Region, number>> = model.inflate;

const prepared = new WeakMap<BufferGeometry, BufferGeometry>();

/** Returns the kit-ready copy of a body geometry, computed once per source geometry. */
export function kitGeometry(mesh: SkinnedMesh): BufferGeometry {
  const cached = prepared.get(mesh.geometry);
  if (cached) return cached;

  const geo = mesh.geometry.clone();
  const pos = geo.getAttribute("position") as BufferAttribute;
  const nrm = geo.getAttribute("normal") as BufferAttribute;
  const idx = geo.getAttribute("skinIndex");
  const wt = geo.getAttribute("skinWeight");
  const bones = mesh.skeleton.bones;
  const n = pos.count;

  geo.computeBoundingBox();
  const minY = geo.boundingBox!.min.y;
  const height = geo.boundingBox!.max.y - minY || 1;

  // Per-vertex weight of each limb group, so the shader can split them with smooth edges.
  const parts = new Float32Array(n * 4);
  let nx = 0;
  let nz = 0;
  let nn = 0;
  for (let i = 0; i < n; i++) {
    let neck = 0;
    for (let k = 0; k < 4; k++) {
      const w = wt.getComponent(i, k);
      const name = (bones[idx.getComponent(i, k)]?.name ?? "").toLowerCase();
      const slot = /head|eye|jaw/.test(name) ? 0 : /hand|finger|thumb|index|middle|ring|pinky/.test(name) ? 1 : /lowerarm|forearm/.test(name) ? 2 : /upperarm/.test(name) ? 3 : -1;
      if (slot >= 0) parts[i * 4 + slot] = (parts[i * 4 + slot] ?? 0) + w;
      else if (/neck/.test(name)) neck += w;
    }
    if (neck > 0.5) {
      nx += pos.getX(i);
      nz += pos.getZ(i);
      nn++;
    }
  }
  nx /= nn || 1;
  nz /= nn || 1;

  // Bind-pose position in body units: x across, h up from the soles (0..1), z front/back.
  const rest = new Float32Array(n * 3);
  const regions: Region[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const x = (pos.getX(i) - nx) / height;
    const h = (pos.getY(i) - minY) / height;
    const z = (pos.getZ(i) - nz) / height;
    rest[i * 3] = x;
    rest[i * 3 + 1] = h;
    rest[i * 3 + 2] = z;
    regions[i] = vertexRegion(h, Math.hypot(x, z), parts[i * 4]!, parts[i * 4 + 1]!, parts[i * 4 + 2]!, parts[i * 4 + 3]!);
  }

  // Vertices split along UV seams share a key, so smoothing and inflating never open cracks.
  const keyOf = Array.from({ length: n }, (_, i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`);
  const normalSum = new Map<string, [number, number, number]>();
  const offset = new Map<string, number>();
  const centre = new Map<string, [number, number, number]>();
  for (let i = 0; i < n; i++) {
    const k = keyOf[i]!;
    const s = normalSum.get(k) ?? [0, 0, 0];
    s[0] += nrm.getX(i);
    s[1] += nrm.getY(i);
    s[2] += nrm.getZ(i);
    normalSum.set(k, s);
    const d = (INFLATE[regions[i]!] ?? 0) * height;
    offset.set(k, Math.min(offset.get(k) ?? d, d));
    centre.set(k, [pos.getX(i), pos.getY(i), pos.getZ(i)]);
  }

  const nbrs = new Map<string, Set<string>>();
  const index = geo.getIndex();
  const vert = (a: number) => (index ? index.getX(a) : a);
  const count = index ? index.count : n;
  for (let t = 0; t < count; t += 3) {
    const ks = [keyOf[vert(t)]!, keyOf[vert(t + 1)]!, keyOf[vert(t + 2)]!];
    for (const a of ks) {
      let set = nbrs.get(a);
      if (!set) nbrs.set(a, (set = new Set()));
      for (const c of ks) if (c !== a) set.add(c);
    }
  }
  const smooth = new Set<string>();
  // Everything but head and hands is smoothed: the base body is anatomical, our style is not.
  for (let i = 0; i < n; i++) if (parts[i * 4]! < 0.5 && parts[i * 4 + 1]! < 0.5) smooth.add(keyOf[i]!);
  for (let pass = 0; pass < model.smoothPasses; pass++) {
    const next: [string, [number, number, number]][] = [];
    for (const k of smooth) {
      const ns = nbrs.get(k);
      if (!ns || ns.size === 0) continue;
      const c0 = centre.get(k)!;
      const avg: [number, number, number] = [0, 0, 0];
      for (const m of ns) {
        const c = centre.get(m)!;
        avg[0] += c[0] / ns.size;
        avg[1] += c[1] / ns.size;
        avg[2] += c[2] / ns.size;
      }
      next.push([k, [(c0[0] + avg[0]) / 2, (c0[1] + avg[1]) / 2, (c0[2] + avg[2]) / 2]]);
    }
    for (const [k, v] of next) centre.set(k, v);
  }

  for (let i = 0; i < n; i++) {
    const k = keyOf[i]!;
    const c = centre.get(k)!;
    const d = offset.get(k) ?? 0;
    const s = normalSum.get(k)!;
    const len = Math.hypot(s[0], s[1], s[2]) || 1;
    pos.setXYZ(i, c[0] + (s[0] / len) * d, c[1] + (s[1] / len) * d, c[2] + (s[2] / len) * d);
  }
  pos.needsUpdate = true;
  geo.setAttribute("kitRest", new BufferAttribute(rest, 3));
  geo.setAttribute("kitParts", new BufferAttribute(parts, 4));
  geo.deleteAttribute("color");
  geo.computeVertexNormals();
  prepared.set(mesh.geometry, geo);
  return geo;
}

export interface KitColors {
  skin: string;
  shirt: string;
  trim: string;
  shorts: string;
  socks: string;
  boots: string;
  gloves?: string;
}

function numberTexture(n: number, fill: string, outline: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  if (g) {
    g.font = "italic 900 180px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 16;
    g.strokeStyle = outline;
    g.strokeText(String(n), 128, 132);
    g.fillStyle = fill;
    g.fillText(String(n), 128, 132);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A standard material whose base colour is the kit, chosen per pixel. */
export function kitMaterial(colors: KitColors, keeper: boolean, shirtNumber: number): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
  const u = {
    kSkin: { value: new Color(colors.skin) },
    kShirt: { value: new Color(colors.shirt) },
    kTrim: { value: new Color(colors.trim) },
    kShorts: { value: new Color(colors.shorts) },
    kSocks: { value: new Color(colors.socks) },
    kBoots: { value: new Color(colors.boots) },
    kGloves: { value: new Color(colors.gloves ?? colors.trim) },
    kKeeper: { value: keeper ? 1 : 0 },
    kNumber: { value: numberTexture(shirtNumber, colors.trim, colors.shirt) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 kitRest;\nattribute vec4 kitParts;\nvarying vec3 vRest;\nvarying vec4 vParts;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = kitRest;\nvParts = kitParts;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vRest;
varying vec4 vParts;
uniform vec3 kSkin, kShirt, kTrim, kShorts, kSocks, kBoots, kGloves;
uniform float kKeeper;
uniform sampler2D kNumber;
float kitRough;
vec3 kitColor() {
  float h = vRest.y;
  float r = length(vRest.xz);
  kitRough = 0.78;
  if (vParts.x > 0.5) { kitRough = 0.55; return kSkin; }
  if (vParts.y > 0.5) { kitRough = 0.55; return kKeeper > 0.5 ? kGloves : kSkin; }
  if (vParts.z > 0.5) {
    if (kKeeper > 0.5) return vParts.y > 0.18 ? kTrim : kShirt;
    kitRough = 0.55; return kSkin;
  }
  if (vParts.w > 0.5) return (kKeeper < 0.5 && vParts.z > ${b.cuff.toFixed(3)}) ? kTrim : kShirt;
  if (h >= ${b.collar.toFixed(3)}) {
    if (r > ${b.neckRadius.toFixed(3)} + 0.006) return kShirt;
    if (h < ${b.shirt.toFixed(3)} || r > ${b.neckRadius.toFixed(3)}) return kTrim;
    kitRough = 0.55; return kSkin;
  }
  if (h < ${b.boots.toFixed(3)}) { kitRough = 0.35; return kBoots; }
  if (h < ${b.socks.toFixed(3)}) return kSocks;
  if (h < ${b.sockTop.toFixed(3)}) return kTrim;
  if (h < ${b.skinLeg.toFixed(3)}) { kitRough = 0.55; return kSkin; }
  if (h < ${b.shorts.toFixed(3)}) {
    // Side stripe on the shorts.
    if (abs(vRest.x) > ${b.stripe.toFixed(3)} && h > ${b.skinLeg.toFixed(3)} + 0.01) return kTrim;
    return kShorts;
  }
  if (h < ${b.shorts.toFixed(3)} + 0.012) return kTrim;
  // Shirt number: planar projection on the back.
  vec2 nuv = vec2(-vRest.x / ${b.numberSize.toFixed(3)} + 0.5, (h - ${b.numberLow.toFixed(3)}) / ${b.numberSize.toFixed(3)});
  if (vRest.z < -0.02 && nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) {
    vec4 t = texture2D(kNumber, nuv);
    return mix(kShirt, t.rgb, t.a);
  }
  return kShirt;
}`,
      )
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( kitColor(), opacity );")
      .replace("float roughnessFactor = roughness;", "float roughnessFactor = kitRough;");
  };
  mat.customProgramCacheKey = () => "kit-v1";
  return mat;
}
