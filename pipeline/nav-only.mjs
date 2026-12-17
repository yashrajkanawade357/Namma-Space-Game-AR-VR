#!/usr/bin/env node
// Writes a light copy of a venue model for the AR guide: the shapes a visitor walks on and around, and nothing else.
//
//   node pipeline/nav-only.mjs <venue.glb> <out.glb>
//
// The AR guide draws the route over the camera; of the model it needs only the walkable floor and the walls, to find the
// way. A venue's full model can be tens of megabytes of pictures, which a tablet on a venue's Wi-Fi may take minutes to
// fetch. This copy leaves out every picture, the parts that are for looking at only (doorwayVisualOnly), and all but the
// corner positions of the rest. Name it in venue.json as collider.arUrl.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup, weld } from "@gltf-transform/functions";

const [input, output] = process.argv.slice(2);
if (!input || !output) { console.error("Usage: node pipeline/nav-only.mjs <venue.glb> <out.glb>"); process.exit(1); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input); const root = doc.getRoot();
let dropped = 0;
for (const node of root.listNodes()) if (node.getExtras()?.doorwayVisualOnly) { node.setMesh(null); dropped++; }
const plain = doc.createMaterial("plain").setBaseColorFactor([0.87, 0.86, 0.83, 1]).setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(true);
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  for (const name of prim.listSemantics()) if (name !== "POSITION") prim.setAttribute(name, null);
  prim.setMaterial(plain);
}
for (const t of root.listTextures()) t.dispose();
for (const m of root.listMaterials()) if (m !== plain) m.dispose();
for (const e of root.listExtensionsUsed()) e.dispose();
await doc.transform(prune(), weld(), dedup());
await io.write(output, doc);
const tris = root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0), 0);
console.log(`${output}: ${Math.round(tris)} triangles, ${dropped} look-only parts left out`);
