// Rigs the untextured Meshy body (POSITION only, A-pose) to the UBC skeleton so the
// existing UAL animations drive it. Usage:
//   node scripts/rig-meshy-body.mjs <meshy.glb> [out.glb]
// Skeleton: UBC rest rotations are kept (animations are authored against them); only bone
// lengths change. Upper arms are rotated down to the mesh's A-pose for the bind pose.
// Skin weights: distance to bone segments, limited by body region, then smoothed over the mesh.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, quantize } from "@gltf-transform/functions";
import * as THREE from "three";

const [, , src, out = "public/models/players/body.glb"] = process.argv;
if (!src) throw new Error("usage: node scripts/rig-meshy-body.mjs <meshy.glb> [out.glb]");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// ---- Mesh ---------------------------------------------------------------------------------
const meshy = await io.read(src);
const mp = meshy.getRoot().listMeshes()[0].listPrimitives()[0];
const srcPos = mp.getAttribute("POSITION").getArray();
const srcIdx = mp.getIndices().getArray();
const n = srcPos.length / 3;
let minY = Infinity;
for (let i = 0; i < n; i++) minY = Math.min(minY, srcPos[i * 3 + 1]);
const pos = new Float32Array(srcPos.length);
for (let i = 0; i < n; i++) {
  pos[i * 3] = srcPos[i * 3];
  pos[i * 3 + 1] = srcPos[i * 3 + 1] - minY; // feet on the ground
  pos[i * 3 + 2] = srcPos[i * 3 + 2];
}

// ---- Landmarks (measured from slices of the mesh, feet at y = 0, faces +Z, left = +X) ------
const L = {
  pelvis: [0, 0.8, -0.04],
  spine_01: [0, 0.955, -0.04],
  spine_02: [0, 1.09, -0.035],
  spine_03: [0, 1.255, -0.035],
  neck_01: [0, 1.52, -0.045],
  Head: [0, 1.6, -0.035],
  clavicle_l: [0.03, 1.47, -0.01],
  upperarm_l: [0.19, 1.375, -0.06],
  thigh_l: [0.115, 0.79, -0.04],
};
const WRIST_L = [0.575, 1.0, -0.045];
const HAND_TIP_L = [0.665, 0.9, -0.04];
const ANKLE_Y = 0.1;
const HEAD_SCALE = 1; // 0.8 tried for adult proportions; the user preferred the original
const HAND_SCALE = 1;
const FACE = { enabled: false, low: 1.6, high: 1.785, halfWidth: 0.1, back: 0.0, passes: 200 };
const NOSE = { enabled: false, halfWidth: 0.045, low: 1.64, high: 1.73, face: 0.1, keep: 0.004 };
const HEAD_TOP = 1.9;

// Longer legs: everything below the hips is stretched, everything above moves up with it.
// Landmarks above are measured on the original mesh and go through the same mapping.
const LEG_STRETCH = 1; // 1.12 tried; see HEAD_SCALE
const HIP_Y = 0.78;
const ly = (y) => (y < HIP_Y ? y * LEG_STRETCH : y + HIP_Y * (LEG_STRETCH - 1));
const original = Float32Array.from(pos);
for (let i = 0; i < n; i++) pos[i * 3 + 1] = ly(pos[i * 3 + 1]);
for (const p of [...Object.values(L), WRIST_L, HAND_TIP_L]) p[1] = ly(p[1]);
const ankleY = ly(ANKLE_Y);
const headTop = ly(HEAD_TOP);
NOSE.low = ly(NOSE.low);
NOSE.high = ly(NOSE.high);

// ---- Skeleton (taken from the animation library, so rest pose and clips always agree) -------
const doc = await io.read("public/models/players/animations.glb");
for (const a of doc.getRoot().listAnimations()) a.dispose();
const rootJoint = doc.getRoot().listNodes().find((x) => x.getName() === "root");
const joints = [];
(function walk(nd) { joints.push(nd); nd.listChildren().forEach(walk); })(rootJoint);
const skin = doc.createSkin("Skin").setSkeleton(rootJoint);
for (const j of joints) skin.addJoint(j);
const byName = new Map(joints.map((j) => [j.getName(), j]));
const obj = new Map();
const top = new THREE.Object3D();
function build(node, parent) {
  const o = new THREE.Object3D();
  o.name = node.getName();
  o.position.fromArray(node.getTranslation());
  o.quaternion.fromArray(node.getRotation());
  o.scale.fromArray(node.getScale());
  parent.add(o);
  obj.set(node.getName(), o);
  node.listChildren().forEach((c) => build(c, o));
}
doc.getRoot().listScenes()[0].listChildren().forEach((c) => build(c, top));
const O = (name) => obj.get(name);
const world = (name) => { top.updateMatrixWorld(true); return O(name).getWorldPosition(new THREE.Vector3()); };
const mirror = (p) => [-p[0], p[1], p[2]];

function placeAt(name, target) {
  top.updateMatrixWorld(true);
  const o = O(name);
  const parent = o.parent;
  const local = parent.worldToLocal(new THREE.Vector3(...target));
  o.position.copy(local);
}
function scaleChain(name, s) { O(name).position.multiplyScalar(s); }
function descendants(name) { const r = []; O(name).traverse((o) => { if (o.name !== name) r.push(o.name); }); return r; }

const ubcArm = world("hand_l").distanceTo(world("upperarm_l"));
const ubcLeg = world("thigh_l").y - world("foot_l").y;

for (const name of ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head"]) placeAt(name, L[name]);
for (const side of ["l", "r"]) {
  const m = (p) => (side === "l" ? p : mirror(p));
  placeAt(`clavicle_${side}`, m(L.clavicle_l));
  placeAt(`upperarm_${side}`, m(L.upperarm_l));
  placeAt(`thigh_${side}`, m(L.thigh_l));
  const armScale = new THREE.Vector3(...WRIST_L).distanceTo(new THREE.Vector3(...L.upperarm_l)) / ubcArm;
  for (const d of descendants(`upperarm_${side}`)) scaleChain(d, armScale);
  const legScale = (L.thigh_l[1] - ankleY) / ubcLeg;
  for (const d of descendants(`thigh_${side}`)) scaleChain(d, legScale);
  // Rotate the upper arm so the T-pose arm points at the mesh's wrist (A-pose bind).
  top.updateMatrixWorld(true);
  const shoulder = world(`upperarm_${side}`);
  const from = world(`hand_${side}`).sub(shoulder).normalize();
  const to = new THREE.Vector3(...m(WRIST_L)).sub(shoulder).normalize();
  const delta = new THREE.Quaternion().setFromUnitVectors(from, to);
  const ua = O(`upperarm_${side}`);
  const parentQ = ua.parent.getWorldQuaternion(new THREE.Quaternion());
  const worldQ = ua.getWorldQuaternion(new THREE.Quaternion());
  ua.quaternion.copy(parentQ.clone().invert().multiply(delta.multiply(worldQ)));
}
top.updateMatrixWorld(true);

// ---- Skin weights -------------------------------------------------------------------------
const W = (n) => world(n);
const seg = [];
const addSeg = (bone, a, b) => seg.push({ bone, j: joints.indexOf(byName.get(bone)), a, b });
const v3 = (p) => new THREE.Vector3(...p);
addSeg("pelvis", W("pelvis").add(new THREE.Vector3(0, -0.06, 0)), W("spine_01"));
addSeg("spine_01", W("spine_01"), W("spine_02"));
addSeg("spine_02", W("spine_02"), W("spine_03"));
addSeg("spine_03", W("spine_03"), W("neck_01").add(new THREE.Vector3(0, -0.06, 0)));
addSeg("neck_01", W("neck_01"), W("Head"));
addSeg("Head", W("Head").add(new THREE.Vector3(0, 0.08, 0.02)), v3([0, headTop - 0.1, 0]));
for (const side of ["l", "r"]) {
  const m = (p) => (side === "l" ? p : mirror(p));
  addSeg(`clavicle_${side}`, W(`clavicle_${side}`), W(`upperarm_${side}`));
  addSeg(`upperarm_${side}`, W(`upperarm_${side}`), W(`lowerarm_${side}`));
  addSeg(`lowerarm_${side}`, W(`lowerarm_${side}`), W(`hand_${side}`));
  addSeg(`hand_${side}`, W(`hand_${side}`), v3(m(HAND_TIP_L)));
  addSeg(`thigh_${side}`, W(`thigh_${side}`), W(`calf_${side}`));
  addSeg(`calf_${side}`, W(`calf_${side}`), W(`foot_${side}`));
  addSeg(`foot_${side}`, W(`foot_${side}`), W(`ball_${side}`));
  addSeg(`ball_${side}`, W(`ball_${side}`), W(`ball_leaf_${side}`));
}
for (const s of seg) if (s.j < 0) throw new Error(`no joint ${s.bone}`);
const crotchY = ly(0.74);
const shoulderY = L.upperarm_l[1];

function allowed(bone, x, y) {
  const side = bone.endsWith("_l") ? 1 : bone.endsWith("_r") ? -1 : 0;
  if (side && Math.sign(x || 1) !== side && Math.abs(x) > 0.02) return false;
  const ax = Math.abs(x);
  if (/thigh|calf|foot|ball/.test(bone)) return y < crotchY + 0.14;
  if (/upperarm|lowerarm|hand/.test(bone)) return y > ly(0.75) && (ax > 0.215 || (y > shoulderY - 0.09 && ax > 0.14));
  if (/clavicle/.test(bone)) return y > shoulderY - 0.15 && ax > 0.04;
  if (bone === "Head" || bone === "neck_01") return y > ly(1.42);
  // torso: not in the legs, not in the free-hanging arms
  if (y < crotchY - 0.12) return false;
  if (ax > 0.24 && y < shoulderY - 0.05) return false;
  return true;
}

const B = seg.length;
const wts = new Float32Array(n * B);
const p = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3();
for (let i = 0; i < n; i++) {
  p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const ds = [];
  for (let s = 0; s < B; s++) {
    const g = seg[s];
    if (!allowed(g.bone, p.x, p.y)) continue;
    ab.subVectors(g.b, g.a);
    const t = Math.min(1, Math.max(0, ap.subVectors(p, g.a).dot(ab) / ab.lengthSq()));
    const d = ap.copy(g.a).addScaledVector(ab, t).distanceTo(p);
    ds.push([s, d]);
  }
  if (!ds.length) throw new Error(`vertex ${i} has no bone at ${p.toArray()}`);
  ds.sort((a, b) => a[1] - b[1]);
  let sum = 0;
  const k = ds.slice(0, 3).map(([s, d]) => { const w = 1 / Math.pow(d + 0.01, 4); sum += w; return [s, w]; });
  for (const [s, w] of k) wts[i * B + s] = w / sum;
}

// Smooth over mesh neighbours so joints bend softly.
const nb = Array.from({ length: n }, () => new Set());
for (let t = 0; t < srcIdx.length; t += 3) {
  const a = srcIdx[t], b = srcIdx[t + 1], c = srcIdx[t + 2];
  nb[a].add(b); nb[a].add(c); nb[b].add(a); nb[b].add(c); nb[c].add(a); nb[c].add(b);
}
const nbs = nb.map((s) => Int32Array.from(s));
let cur = wts, next = new Float32Array(n * B);
const SMOOTH = 6;
for (let it = 0; it < SMOOTH; it++) {
  for (let i = 0; i < n; i++) {
    const ns = nbs[i];
    for (let s = 0; s < B; s++) {
      let acc = cur[i * B + s];
      for (const j of ns) acc += cur[j * B + s];
      next[i * B + s] = acc / (ns.length + 1);
    }
  }
  [cur, next] = [next, cur];
}

const J = new Uint16Array(n * 4), WT = new Float32Array(n * 4);
for (let i = 0; i < n; i++) {
  const best = [];
  for (let s = 0; s < B; s++) { const w = cur[i * B + s]; if (w > 1e-4) best.push([s, w]); }
  best.sort((a, b) => b[1] - a[1]);
  const four = best.slice(0, 4);
  const sum = four.reduce((a, [, w]) => a + w, 0);
  four.forEach(([s, w], k) => { J[i * 4 + k] = seg[s].j; WT[i * 4 + k] = w / sum; });
}

// ---- Restyle -------------------------------------------------------------------------------
// The game paints kit and face from the original shape (kept as _REST); the shape itself is
// toned towards adult proportions: longer legs (above), smaller head and hands, flatter nose.
const rest = original;

let faceNormal = null; // (i) => [nx, ny, nz] blended towards the fitted face surface, set below
// Face: smooth away the modelled nose, brow ridge and eye bumps so painted features read cleanly.
if (FACE.enabled) {
  const mask = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = Math.abs(original[i * 3]), y = original[i * 3 + 1], z = original[i * 3 + 2];
    const inY = Math.min((y - FACE.low) / 0.03, (FACE.high - y) / 0.015, 1);
    const inX = Math.min((FACE.halfWidth - x) / 0.025, 1);
    const inZ = Math.min((z - FACE.back) / 0.03, 1);
    mask[i] = Math.max(0, Math.min(inY, inX, inZ));
  }
  // Fit a smooth surface z(x, y) to the face around the features, then pull the face onto it.
  const basis = (x, y) => { const v = y - 1.7; return [1, x * x, v, v * v, x * x * v, x * x * x * x]; };
  const K = 6;
  const A = Array.from({ length: K }, () => new Float64Array(K));
  const rhs = new Float64Array(K);
  for (let i = 0; i < n; i++) {
    const x = Math.abs(original[i * 3]), y = original[i * 3 + 1], z = original[i * 3 + 2];
    if (mask[i] < 0.5) continue;
    const feature = (x < 0.075 && y > 1.64 && y < 1.775);
    if (feature) continue;
    const bv = basis(x, y);
    for (let r = 0; r < K; r++) { rhs[r] += bv[r] * z; for (let c = 0; c < K; c++) A[r][c] += bv[r] * bv[c]; }
  }
  // Gaussian elimination.
  for (let c = 0; c < K; c++) {
    let piv = c;
    for (let r = c + 1; r < K; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]]; [rhs[c], rhs[piv]] = [rhs[piv], rhs[c]];
    for (let r = 0; r < K; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < K; k++) A[r][k] -= f * A[c][k];
      rhs[r] -= f * rhs[c];
    }
  }
  const coef = rhs.map((v, c) => v / A[c][c]);
  const yOff = ly(1.7) - 1.7; // face is above the hips, so the stretch moved it up by a constant
  const project = () => {
    for (let i = 0; i < n; i++) {
      const m = mask[i];
      if (!m) continue;
      const bv = basis(Math.abs(pos[i * 3]), pos[i * 3 + 1] - yOff);
      const zf = bv.reduce((acc, v, k) => acc + v * coef[k], 0);
      pos[i * 3 + 2] += m * (zf - pos[i * 3 + 2]);
    }
  };
  // Alternate relaxing (evens out folded triangles from the old creases) and projecting.
  const tmp = new Float32Array(pos.length);
  project();
  for (let it = 0; it < FACE.passes; it++) {
    tmp.set(pos);
    for (let i = 0; i < n; i++) {
      const m = mask[i];
      if (!m) continue;
      const ns = nbs[i];
      for (let c = 0; c < 3; c++) {
        let a = 0;
        for (const j of ns) a += tmp[j * 3 + c];
        pos[i * 3 + c] = tmp[i * 3 + c] + m * 0.5 * (a / ns.length - tmp[i * 3 + c]);
      }
    }
    project();
  }
  // Shade the face from the fitted surface, so folds left from the old features don't show.
  const zf = (xx, yy) => basis(xx, yy).reduce((acc, v, k) => acc + v * coef[k], 0);
  const fn = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    const x = pos[i * 3], y = pos[i * 3 + 1] - yOff, ax = Math.abs(x), e = 1e-3;
    const x0 = Math.max(0, ax - e);
    const dzdx = ((zf(ax + e, y) - zf(x0, y)) / (ax + e - x0)) * Math.sign(x || 1);
    const dzdy = (zf(ax, y + e) - zf(ax, y - e)) / (2 * e);
    const l = Math.hypot(dzdx, dzdy, 1);
    fn.set([-dzdx / l, -dzdy / l, 1 / l], i * 3);
  }
  // Paint the face from its new, smooth shape: the old creases would make painted lines wobble.
  for (let i = 0; i < n; i++) {
    const m = mask[i];
    if (!m) continue;
    rest[i * 3] += m * (pos[i * 3] - rest[i * 3]);
    rest[i * 3 + 1] += m * (pos[i * 3 + 1] - yOff - rest[i * 3 + 1]);
    rest[i * 3 + 2] += m * (pos[i * 3 + 2] - rest[i * 3 + 2]);
  }
  faceNormal = (i, nrm) => {
    const m = mask[i];
    if (!m) return nrm;
    const out = nrm.map((v, k) => v * (1 - m) + fn[i * 3 + k] * m);
    const ol = Math.hypot(...out) || 1;
    return out.map((v) => v / ol);
  };
}

const headJ = joints.indexOf(byName.get("Head"));
const headPivot = W("Head");
const handPivot = { l: W("hand_l"), r: W("hand_r") };
const handJ = { l: joints.indexOf(byName.get("hand_l")), r: joints.indexOf(byName.get("hand_r")) };
for (let i = 0; i < n; i++) {
  let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
  // Nose: pull the tip back towards the face so only a soft bump is left.
  if (NOSE.enabled && Math.abs(x) < NOSE.halfWidth && y > NOSE.low && y < NOSE.high) {
    const along = Math.sin(((y - NOSE.low) / (NOSE.high - NOSE.low)) * Math.PI);
    const across = 1 - Math.abs(x) / NOSE.halfWidth;
    const limit = NOSE.face + NOSE.keep * along * across;
    if (z > limit) z = limit + (z - limit) * 0.25;
  }
  let wHead = 0, wHand = { l: 0, r: 0 };
  for (let k = 0; k < 4; k++) {
    const j = J[i * 4 + k], w = WT[i * 4 + k];
    if (j === headJ) wHead += w;
    if (j === handJ.l) wHand.l += w;
    if (j === handJ.r) wHand.r += w;
  }
  const shrink = (pivot, w, s) => {
    const f = 1 - w * (1 - s);
    x = pivot.x + (x - pivot.x) * f;
    y = pivot.y + (y - pivot.y) * f;
    z = pivot.z + (z - pivot.z) * f;
  };
  if (wHead > 0) shrink(headPivot, wHead, HEAD_SCALE);
  if (wHand.l > 0) shrink(handPivot.l, wHand.l, HAND_SCALE);
  if (wHand.r > 0) shrink(handPivot.r, wHand.r, HAND_SCALE);
  pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
}

// ---- Write ---------------------------------------------------------------------------------
for (const [name, o] of obj) {
  const node = doc.getRoot().listNodes().find((x) => x.getName() === name);
  node.setTranslation(o.position.toArray()).setRotation(o.quaternion.toArray()).setScale(o.scale.toArray());
}
const ibm = new Float32Array(joints.length * 16);
joints.forEach((j, k) => { new THREE.Matrix4().copy(O(j.getName()).matrixWorld).invert().toArray(ibm, k * 16); });
const buffer = doc.getRoot().listBuffers()[0];
skin.setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(ibm).setBuffer(buffer));

const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
const body = doc.createNode("Body").setSkin(skin);
(rootJoint.getParentNode() ?? doc.getRoot().listScenes()[0]).addChild(body);
const mat = doc.createMaterial("Body").setBaseColorFactor([0.85, 0.85, 0.85, 1]).setRoughnessFactor(0.7);
const g = new THREE.BufferGeometry();
g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
g.setIndex(new THREE.BufferAttribute(Uint32Array.from(srcIdx), 1));
g.computeVertexNormals();
{
  const na = g.getAttribute("normal");
  for (let i = 0; i < n; i++) {
    const v = !faceNormal ? [na.getX(i), na.getY(i), na.getZ(i)] : faceNormal(i, [na.getX(i), na.getY(i), na.getZ(i)]);
    na.setXYZ(i, v[0], v[1], v[2]);
  }
}
const prim = doc.createPrimitive()
  .setAttribute("POSITION", acc("VEC3", pos))
  .setAttribute("_REST", acc("VEC3", rest))
  .setAttribute("NORMAL", acc("VEC3", g.getAttribute("normal").array))
  .setAttribute("JOINTS_0", acc("VEC4", J))
  .setAttribute("WEIGHTS_0", acc("VEC4", WT))
  .setIndices(acc("SCALAR", n < 65536 ? Uint16Array.from(srcIdx) : Uint32Array.from(srcIdx)))
  .setMaterial(mat);
const mesh = doc.createMesh("Body").addPrimitive(prim);
body.setMesh(mesh);
await doc.transform(prune(), quantize({ pattern: /^(NORMAL|JOINTS|WEIGHTS)/, quantizeNormal: 10 }));
for (const ext of doc.getRoot().listExtensionsUsed()) ext.dispose();
await io.write(out, doc);

const report = ["pelvis", "spine_03", "neck_01", "Head", "upperarm_l", "lowerarm_l", "hand_l", "thigh_l", "calf_l", "foot_l", "ball_l"]
  .map((k) => `${k} ${W(k).toArray().map((v) => v.toFixed(3)).join(" ")}`);
console.log(report.join("\n"));
console.log(`wrote ${out}: ${n} vertices`);
