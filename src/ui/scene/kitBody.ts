import {
  BufferAttribute,
  CanvasTexture,
  Color,
  Matrix4,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type SkinnedMesh,
} from "three";
import model from "@/content/players/model.json";

/**
 * Paints the plain, untextured body as a footballer in kit.
 *
 * The body is one grey mesh with the kit, hair and face modelled as shape only. A fragment shader
 * picks the colour per pixel from the bind-pose position and the skinning weights, so edges stay
 * crisp and one body can wear any kit, skin tone and hair colour.
 */

const b = model.bands;
const f = model.face;

const prepared = new WeakMap<BufferGeometry, BufferGeometry>();

function bindPosition(mesh: SkinnedMesh, name: string): Vector3 | undefined {
  const bones = mesh.skeleton.bones;
  const i = bones.findIndex((bone) => bone.name === name);
  const inv = mesh.skeleton.boneInverses[i];
  if (i < 0 || !inv) return undefined;
  return new Vector3().setFromMatrixPosition(new Matrix4().copy(inv).invert());
}

/**
 * Returns the body geometry with two extra attributes, computed once per source geometry:
 * kitRest (bind-pose x, height 0..1 from the soles, z; in body heights, centred on the neck) and
 * kitParts (head weight, hand weight, position along the arm 0 = shoulder .. 1 = wrist, arm weight).
 */
export function kitGeometry(mesh: SkinnedMesh): BufferGeometry {
  const cached = prepared.get(mesh.geometry);
  if (cached) return cached;

  const geo = mesh.geometry.clone();
  // Paint coordinates come from the body's original shape when the file keeps it (_rest).
  const pos = (geo.getAttribute("_rest") ?? geo.getAttribute("position")) as BufferAttribute;
  const shape = geo.getAttribute("position") as BufferAttribute;
  const idx = geo.getAttribute("skinIndex");
  const wt = geo.getAttribute("skinWeight");
  const bones = mesh.skeleton.bones;
  const n = pos.count;

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    minY = Math.min(minY, pos.getY(i));
    maxY = Math.max(maxY, pos.getY(i));
  }
  const height = maxY - minY || 1;

  const arms = (["l", "r"] as const).map((side) => {
    const shoulder = bindPosition(mesh, `upperarm_${side}`);
    const wrist = bindPosition(mesh, `hand_${side}`);
    const axis = shoulder && wrist ? wrist.clone().sub(shoulder) : new Vector3(0, -1, 0);
    return { shoulder: shoulder ?? new Vector3(), axis, len2: axis.lengthSq() || 1 };
  });

  const parts = new Float32Array(n * 4);
  const p = new Vector3();
  let nx = 0;
  let nz = 0;
  let nn = 0;
  for (let i = 0; i < n; i++) {
    let head = 0;
    let hand = 0;
    let arm = 0;
    let neck = 0;
    let left = 0;
    for (let k = 0; k < 4; k++) {
      const w = wt.getComponent(i, k);
      const name = bones[idx.getComponent(i, k)]?.name ?? "";
      if (/^head$/i.test(name)) head += w;
      else if (/neck/i.test(name)) neck += w;
      if (/^(hand|index|middle|ring|pinky|thumb)/i.test(name)) hand += w;
      if (/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/i.test(name)) {
        arm += w;
        if (name.endsWith("_l")) left += w;
      }
    }
    if (neck > 0.5) {
      nx += pos.getX(i);
      nz += pos.getZ(i);
      nn++;
    }
    let t = -1;
    if (arm > 0) {
      const a = arms[left >= arm / 2 ? 0 : 1]!;
      p.fromBufferAttribute(shape, i).sub(a.shoulder);
      t = p.dot(a.axis) / a.len2;
    }
    parts[i * 4] = head;
    parts[i * 4 + 1] = hand;
    parts[i * 4 + 2] = t;
    parts[i * 4 + 3] = arm;
  }
  nx /= nn || 1;
  nz /= nn || 1;

  const rest = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    rest[i * 3] = (pos.getX(i) - nx) / height;
    rest[i * 3 + 1] = (pos.getY(i) - minY) / height;
    rest[i * 3 + 2] = (pos.getZ(i) - nz) / height;
  }
  geo.setAttribute("kitRest", new BufferAttribute(rest, 3));
  geo.setAttribute("kitParts", new BufferAttribute(parts, 4));
  geo.deleteAttribute("_rest");
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  prepared.set(mesh.geometry, geo);
  return geo;
}

export interface KitColors {
  skin: string;
  hair: string;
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
    g.font = "900 176px 'Space Grotesk', 'Arial Narrow', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 16;
    g.strokeStyle = outline;
    g.strokeText(String(n), 128, 136);
    g.fillStyle = fill;
    g.fillText(String(n), 128, 136);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const n3 = (v: number) => v.toFixed(4);

/** A standard material whose base colour is the kit, chosen per pixel. */
export function kitMaterial(colors: KitColors, keeper: boolean, shirtNumber: number, bald = false): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
  const u = {
    kSkin: { value: new Color(colors.skin) },
    kHair: { value: new Color(bald ? colors.skin : colors.hair) },
    kBrow: { value: new Color(colors.hair) },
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
uniform vec3 kSkin, kHair, kBrow, kShirt, kTrim, kShorts, kSocks, kBoots, kGloves;
uniform float kKeeper;
uniform sampler2D kNumber;
float kitRough;
vec3 faceColor(float x, float h, float z) {
  float ax = abs(x);
  // Hair: everything above a hairline that drops from the fringe at the front to the nape.
  float hairline = mix(${n3(f.hairBack)}, ${n3(f.hairFront)}, smoothstep(${n3(f.hairZBack)}, ${n3(f.hairZFront)}, z));
  bool ear = ax > ${n3(f.earX)} && h < ${n3(f.earTop)};
  if (h > hairline && !ear) { kitRough = 0.9; return kHair; }
  kitRough = 0.55;
  if (z > ${n3(f.frontZ)}) {
    vec2 e = vec2(ax - ${n3(f.eyeX)}, h - ${n3(f.eyeH)});
    float er = length(e * vec2(1.0, 0.8));
    if (er < ${n3(f.eyeR)}) {
      kitRough = 0.25;
      vec2 pc = e - vec2(${n3(-f.pupilIn)}, ${n3(-f.pupilDown)});
      // Highlight dot, dark iris, white of the eye.
      if (length(pc - vec2(${n3(f.pupilR * 0.35)}, ${n3(f.pupilR * 0.4)})) < ${n3(f.pupilR * 0.3)}) return vec3(1.0);
      return length(pc) < ${n3(f.pupilR)} ? vec3(0.06, 0.045, 0.04) : ${f.sclera ? "vec3(0.97)" : "kSkin"};
    }
    float bx = ax - ${n3(f.browX)};
    float bh = h - ${n3(f.browH)} + ${n3(f.browArch)} * bx * bx / ${n3(f.browHalf * f.browHalf)};
    if (abs(bx) < ${n3(f.browHalf)} && abs(bh) < ${n3(f.browThick)}) { kitRough = 0.9; return kBrow; }
    float mh = h - ${n3(f.mouthH)} - ${n3(f.mouthCurve)} * (x * x) / ${n3(f.mouthHalf * f.mouthHalf)};
    if (ax < ${n3(f.mouthHalf)} && abs(mh) < ${n3(f.mouthThick)}) return vec3(0.32, 0.12, 0.1) * ${n3(f.mouthShade)} + kSkin * 0.25;
  }
  return kSkin;
}
vec3 kitColor() {
  float h = vRest.y;
  float r = length(vRest.xz);
  kitRough = 0.78;
  // Head by weight, or anything above the chin (the jaw underside leans on the neck bone).
  if (vParts.x > 0.5 || (h > ${n3(b.chin)} && vParts.w < 0.5)) return faceColor(vRest.x, h, vRest.z);
  if (vParts.y > 0.5) { kitRough = 0.55; return kKeeper > 0.5 ? kGloves : kSkin; }
  if (vParts.w > 0.5) {
    float t = vParts.z;
    float sleeve = kKeeper > 0.5 ? ${n3(b.longSleeve)} : ${n3(b.sleeve)};
    if (t < sleeve - ${n3(b.cuff)}) return kShirt;
    if (t < sleeve) return kTrim;
    kitRough = 0.55; return kSkin;
  }
  if (h >= ${n3(b.collar)}) {
    if (r > ${n3(b.neckRadius)} + 0.006) return kShirt;
    if (h < ${n3(b.shirt)} || r > ${n3(b.neckRadius)}) return kTrim;
    kitRough = 0.55; return kSkin;
  }
  if (h < ${n3(b.boots)}) { kitRough = 0.35; return kBoots; }
  if (h < ${n3(b.socks)}) return kSocks;
  if (h < ${n3(b.sockTop)}) return kTrim;
  if (h < ${n3(b.skinLeg)}) { kitRough = 0.55; return kSkin; }
  if (h < ${n3(b.shorts)}) {
    // Side stripe on the shorts.
    if (abs(vRest.x) > ${n3(b.stripe)} && h > ${n3(b.skinLeg)} + 0.01) return kTrim;
    return kShorts;
  }
  if (h < ${n3(b.shorts)} + 0.008) return kTrim;
  // Shirt number: planar projection on the back.
  vec2 nuv = vec2(-vRest.x / ${n3(b.numberSize)} + 0.5, (h - ${n3(b.numberLow)}) / ${n3(b.numberSize)});
  if (vRest.z < -0.02 && nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) {
    vec4 tx = texture2D(kNumber, nuv);
    return mix(kShirt, tx.rgb, tx.a);
  }
  return kShirt;
}`,
      )
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( kitColor(), opacity );")
      .replace("float roughnessFactor = roughness;", "float roughnessFactor = kitRough;");
  };
  mat.customProgramCacheKey = () => "kit-v3";
  return mat;
}
