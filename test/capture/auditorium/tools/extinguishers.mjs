#!/usr/bin/env node
// Stands the outer area's fire extinguisher at each extinguisher place of the auditorium.
//
//   node extinguishers.mjs <repo> <outer-area.glb> <out.glb>
//
// The outer area's is a clean cylinder wearing the scan's own picture of the real label, with its shoulder, valve, lever, hose and
// strap modelled (test/capture/outer-area/blender/toilet-corridor.py). The hall's are the same make, so copies of it stand here:
// one on the step beside the second row in each aisle, in the corner by the low wall, as the pictures of 15 Dec 2026 show them;
// one on the stage floor at the back wall and one hung in the left wing. For looking at only: they are not in the collision mesh.
import path from "node:path"; import { pathToFileURL } from "node:url"; import { createRequire } from "node:module";
const [repo, source, out] = process.argv.slice(2);
const req = createRequire(path.join(repo, "package.json")); const imp = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await imp("@gltf-transform/core"); const { ALL_EXTENSIONS } = await imp("@gltf-transform/extensions"); const { prune } = await imp("@gltf-transform/functions");
const PARTS = ["toilet-corridor-scan-extinguisher-body", "toilet-corridor-extinguisher-parts"];
// where each stands (its foot), and the way its label faces, in degrees about the upright from +x towards +z
const PLACES = [["aisle-left", [-4.975, 0.125, 3.04], 0], ["aisle-right", [4.975, 0.125, 3.04], 180], ["stage", [3.28, 0.5, -5.585], 90], ["wing", [-4.395, 1.12, -5.2], 0]];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(source); const root = doc.getRoot(); const scene = root.getDefaultScene() ?? root.listScenes()[0];
const meshes = PARTS.map((name) => { const n = root.listNodes().find((x) => x.getName() === name); if (!n) throw new Error(`${name} is not in ${source}`); return n.getMesh(); });
// the body's own middle and the lowest point of the whole thing become the origin; in the outer area its label faces +x
let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const v = [0, 0, 0];
const each = (mesh, f) => { for (const p of mesh.listPrimitives()) { const P = p.getAttribute("POSITION"); for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); f(P, i); } } };
each(meshes[0], () => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } });
let foot = 1e9; for (const m of meshes) each(m, () => { foot = Math.min(foot, v[1]); });
const mid = [(lo[0] + hi[0]) / 2, foot, (lo[2] + hi[2]) / 2];
const done = new Set(); for (const m of meshes) for (const p of m.listPrimitives()) { const P = p.getAttribute("POSITION"); if (done.has(P)) continue; done.add(P); for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); P.setElement(i, [v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]]); } }
for (const n of root.listNodes()) n.dispose();
for (const [name, at, deg] of PLACES) {
  const a = -deg * Math.PI / 360;          // half the turn about y that carries +x to the wanted facing
  meshes.forEach((m, k) => scene.addChild(doc.createNode(`extinguisher-${name}-${k ? "fittings" : "body"}`).setMesh(m).setTranslation(at).setRotation([0, Math.sin(a), 0, Math.cos(a)]).setExtras({ doorwayVisualOnly: true })));
}
await doc.transform(prune());
await io.write(out, doc);
console.log(`${PLACES.length} extinguishers -> ${out}; the original is ${(hi[1] - foot).toFixed(2)} m to the top of its body, ${(hi[0] - lo[0]).toFixed(2)} m across`);
