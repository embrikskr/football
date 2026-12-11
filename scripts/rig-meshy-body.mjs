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
const HEAD_SCALE = 0.8;
const HAND_SCALE = 0.8;
const NOSE = { halfWidth: 0.045, low: 1.64, high: 1.73, face: 0.104, keep: 0.008 };
const HEAD_TOP = 1.9;

// Longer legs: everything below the hips is stretched, everything above moves up with it.
// Landmarks above are measured on the original mesh and go through the same mapping.
const LEG_STRETCH = 1.12;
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
const headJ = joints.indexOf(byName.get("Head"));
const headPivot = W("Head");
const handPivot = { l: W("hand_l"), r: W("hand_r") };
const handJ = { l: joints.indexOf(byName.get("hand_l")), r: joints.indexOf(byName.get("hand_r")) };
for (let i = 0; i < n; i++) {
  let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
  // Nose: pull the tip back towards the face so only a soft bump is left.
  if (Math.abs(x) < NOSE.halfWidth && y > NOSE.low && y < NOSE.high) {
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
