// Builds the web-ready player assets from Quaternius' CC0 packs.
// Usage: node scripts/build-player-assets.mjs <Universal Base Characters dir> <Universal Animation Library dir>
// Output: public/models/players/{body.glb, hair.glb, animations.glb}
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, resample, textureCompress, mergeDocuments, unpartition } from "@gltf-transform/functions";
import sharp from "sharp";
import path from "node:path";
import fs from "node:fs";

const [ubcDir, ualDir] = process.argv.slice(2);
if (!ubcDir || !ualDir) {
  console.error("Usage: node scripts/build-player-assets.mjs <UBC dir> <UAL dir>");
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
const HAIR = ["Hair_Buzzed", "Hair_SimpleParted", "Hair_Long", "Hair_Buns", "Hair_Beard", "Eyebrows_Regular"];

async function shrink(doc, size) {
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size], quality: 82 }));
}

// Body
{
  const doc = await io.read(path.join(ubcDir, "Base Characters/Godot - UE/Superhero_Male_FullBody.gltf"));
  await doc.transform(dedup(), prune(), unpartition());
  await shrink(doc, 1024);
  await io.write(path.join(out, "body.glb"), doc);
}

// Hair: static meshes placed in bind-pose model space, attached to the head bone at runtime.
{
  const hairDir = path.join(ubcDir, "Hairstyles/Origin at 0/glTF (Godot)");
  const doc = await io.read(path.join(hairDir, `${HAIR[0]}.gltf`));
  doc.getRoot().listNodes().forEach((n) => n.getMesh() && n.setName(HAIR[0]));
  for (const name of HAIR.slice(1)) {
    const other = await io.read(path.join(hairDir, `${name}.gltf`));
    other.getRoot().listNodes().forEach((n) => n.getMesh() && n.setName(name));
    mergeDocuments(doc, other);
  }
  const scenes = doc.getRoot().listScenes();
  for (const s of scenes.slice(1)) {
    s.listChildren().forEach((c) => scenes[0].addChild(c));
    s.dispose();
  }
  await doc.transform(dedup(), prune(), unpartition());
  await shrink(doc, 512);
  await io.write(path.join(out, "hair.glb"), doc);
}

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
    // Bone scale is ours to set (stylised proportions), so drop the clips' constant scale tracks.
    for (const ch of anim.listChannels()) {
      if (ch.getTargetPath() === "scale") {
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
