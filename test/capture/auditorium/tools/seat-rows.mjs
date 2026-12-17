#!/usr/bin/env node
// Stands one chair at every seat of the auditorium: 102 nodes that share one mesh and two pictures (navy and charcoal cloth, on
// alternate seats like a chessboard), so the file stays small.
//
//   node seat-rows.mjs <repo> <seat-mesh.glb> <seat-navy.jpg> <seat-charcoal.jpg> <out.glb>
//
// seat-mesh.glb comes from blender/seat-bake.py and holds "seat-body" (a chair with the standard on its +x side) and "seat-end"
// (the standard on the -x side, stood once at the start of each row). The rows are those of blender/auditorium.py, whose plain
// modelled seats stay in the venue unseen, for walking and routing; these chairs are for looking at only.
import path from "node:path"; import fs from "node:fs"; import { pathToFileURL } from "node:url"; import { createRequire } from "node:module";
const [repo, meshFile, navy, charcoal, out] = process.argv.slice(2);
const req = createRequire(path.join(repo, "package.json")); const imp = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await imp("@gltf-transform/core"); const { prune } = await imp("@gltf-transform/functions");
const PITCH = 0.56, DEPTH = 0.045;       // seat to seat; how far behind the model's row line the chair's middle stands
const ROWS = [[0.0, 1.72, 12], ...[12, 12, 12, 12, 12, 12, 9, 9].map((count, i) => [0.125 * (i + 1), 2.2 + i + 0.52, count])];      // floor height, row line, seats

const io = new NodeIO(); const doc = await io.read(meshFile); const root = doc.getRoot(); const scene = root.getDefaultScene() ?? root.listScenes()[0];
const mesh = (name) => root.listNodes().find((n) => n.getName() === name).getMesh();
const body = mesh("seat-body"), end = mesh("seat-end");
const kinds = [["navy", navy], ["charcoal", charcoal]].map(([name, file], k) => {
  const mat = doc.createMaterial(`seat-${name}`).setBaseColorTexture(doc.createTexture(`seat-${name}`).setImage(fs.readFileSync(file)).setMimeType("image/jpeg")).setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(true);
  const dress = (m) => { const copy = k ? doc.createMesh(`${m.getName()}-${name}`) : m; for (const p of m.listPrimitives()) (k ? copy.addPrimitive(p.clone()).listPrimitives().at(-1) : p).setMaterial(mat); return copy; };
  return { body: dress(body), end: dress(end) };
});
for (const n of root.listNodes()) n.dispose();
let seats = 0;
ROWS.forEach(([y, z, count], r) => {
  const x0 = -PITCH * count / 2;
  const stand = (name, m, i) => scene.addChild(doc.createNode(name).setMesh(m).setTranslation([x0 + PITCH * (i + 0.5), y, z + DEPTH]).setExtras({ doorwayVisualOnly: true }));
  const kind = (i) => kinds[(count - 1 - i + r) % 2 === 1 ? 0 : 1];          // as blender/auditorium.py: the front row's house-right end seat is charcoal
  stand(`seat-row${r + 1}-end`, kind(0).end, 0);
  for (let i = 0; i < count; i++) { stand(`seat-row${r + 1}-${i + 1}`, kind(i).body, i); seats++; }
});
await doc.transform(prune());
await io.write(out, doc);
const tris = (m) => m.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
console.log(`${seats} seats in ${ROWS.length} rows -> ${out}: ${tris(body)} + ${tris(end)} triangles stored once, ${seats * tris(body) + ROWS.length * tris(end)} drawn`);
