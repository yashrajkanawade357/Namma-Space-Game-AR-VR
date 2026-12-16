#!/usr/bin/env node
// Adds the contents of one or more GLB files to a venue GLB, as they stand (no moving, no repair).
//
//   node pipeline/merge-glb.mjs <venue.glb> <out.glb> <part.glb> [<part.glb> ...]
//
// For parts modelled separately in the venue's own coordinates (in Blender, say): a corridor the scans did not reach,
// a door, a piece of furniture. Run it last, after fill-holes.mjs and the rebuild steps, so nothing treats the part as scan.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { mergeDocuments, unpartition } from "@gltf-transform/functions";

const [base, output, ...parts] = process.argv.slice(2);
if (!base || !output || !parts.length) {
  console.error("Usage: node pipeline/merge-glb.mjs <venue.glb> <out.glb> <part.glb> [<part.glb> ...]");
  process.exit(1);
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(base);
const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
let added = 0;
for (const file of parts) {
  mergeDocuments(doc, await io.read(file));
  for (const other of doc.getRoot().listScenes()) {
    if (other === scene) continue;
    for (const node of other.listChildren()) { scene.addChild(node); added++; }
    other.dispose();
  }
}
await doc.transform(unpartition());
await io.write(output, doc);
console.log(`Merged ${parts.length} part file(s), ${added} object(s), into ${output}`);
