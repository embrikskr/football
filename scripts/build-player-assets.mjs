// Builds the player animation library from Quaternius' CC0 Universal Animation Library.
// Usage: node scripts/build-player-assets.mjs <Universal Animation Library dir>
// Output: public/models/players/animations.glb (skeleton + the clips the game uses).
// The body is rigged to this skeleton afterwards by scripts/rig-meshy-body.mjs.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, resample, unpartition } from "@gltf-transform/functions";
import path from "node:path";
import fs from "node:fs";

const [ualDir] = process.argv.slice(2);
if (!ualDir) {
  console.error("Usage: node scripts/build-player-assets.mjs <UAL dir>");
  process.exit(1);
}
const out = path.resolve("public/models/players");
fs.mkdirSync(out, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** Clips the game uses, renamed to the keys in src/content/players/model.json. */
const CLIPS = {
  Idle_Loop: "Idle",
  Idle_Talking_Loop: "Talk",
  Dance_Loop: "Celebrate",
  Jog_Fwd_Loop: "Jog",
  Sprint_Loop: "Run",
  Sitting_Idle_Loop: "Sit",
};
// Animations: the shared rig and the clips we use, without the mannequin mesh.
{
  const doc = await io.read(path.join(ualDir, "Unreal-Godot/UAL1_Standard.glb"));
  const root = doc.getRoot();
  for (const anim of root.listAnimations()) {
    const name = CLIPS[anim.getName()];
    if (!name) {
      anim.dispose();
      continue;
    }
    anim.setName(name);
    // Bone lengths belong to the body, so keep joint rotations and only the hips' translation.
    for (const ch of anim.listChannels()) {
      const path = ch.getTargetPath();
      if (path === "scale" || (path === "translation" && ch.getTargetNode()?.getName() !== "pelvis")) {
        ch.getSampler()?.dispose();
        ch.dispose();
      }
    }
  }
  for (const node of root.listNodes()) {
    if (node.getMesh()) node.setMesh(null).setSkin(null);
  }
  await doc.transform(resample({ tolerance: 1e-4 }), prune(), dedup(), unpartition());
  await io.write(path.join(out, "animations.glb"), doc);
}

for (const f of fs.readdirSync(out)) console.log(f, (fs.statSync(path.join(out, f)).size / 1024).toFixed(0), "KB");
