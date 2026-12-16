#!/usr/bin/env node
// Removes the scanned floor where the solid backdrop floor lies right under it, so the floor reads as one clean surface
// instead of a patchwork of scan pieces with torn edges and different tones.
//
//   node pipeline/drop-floor.mjs <in.glb> <out.glb> [--floor 0] [--above 0.07] [--below 0.3] [--level 0.85] [--keep "x0,z0,x1,z1;..."] [--only "x0,z0,x1,z1;..."]
//
// Only near-level triangles lying wholly between --below under the floor and --above over it go (--level: how level,
// as the upward part of the surface's direction; 1 is flat, lower lets the floor's curled-up edges go too). Steps, landings and
// everything standing on the floor stay. Run it after fill-holes.mjs (with --flat-floor, so the backdrop floor is one
// level sheet), and before the rebuild steps.
//
// --ceiling h does the same for the ceiling instead: near-level triangles lying wholly above h go, so the backdrop
// ceiling is the only one (scanned ceilings come in torn sheets at several heights, which overlap from below).
// --keep boxes are left as scanned; with --only, nothing outside those boxes is touched.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";

const [input, output, ...rest] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: node pipeline/drop-floor.mjs <in.glb> <out.glb> [--floor 0] [--above 0.07] [--below 0.3] [--level 0.85] [--keep "x0,z0,x1,z1;..."] [--only "x0,z0,x1,z1;..."]');
  process.exit(1);
}
const opt = (name, fallback) => (rest.includes(`--${name}`) ? rest[rest.indexOf(`--${name}`) + 1] : fallback);
const FLOOR = Number(opt("floor", 0)), ABOVE = Number(opt("above", 0.07)), BELOW = Number(opt("below", 0.3)), LEVEL = Number(opt("level", 0.85));
const CEILING = rest.includes("--ceiling") ? Number(opt("ceiling")) : null;
const boxes = (name) => String(opt(name, "")).split(";").filter(Boolean).map((b) => b.split(",").map(Number));
const KEEP = boxes("keep"), ONLY = boxes("only");
const inside = (list, x, z) => list.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
let dropped = 0, area = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || (node.getName() ?? "").startsWith("backdrop")) continue;
  const m = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION"), indices = prim.getIndices();
    if (!pos || !indices) continue;
    const src = pos.getArray(), idx = indices.getArray(), kept = [];
    const at = (i) => [
      m[0] * src[i * 3] + m[4] * src[i * 3 + 1] + m[8] * src[i * 3 + 2] + m[12],
      m[1] * src[i * 3] + m[5] * src[i * 3 + 1] + m[9] * src[i * 3 + 2] + m[13],
      m[2] * src[i * 3] + m[6] * src[i * 3 + 1] + m[10] * src[i * 3 + 2] + m[14],
    ];
    for (let t = 0; t < idx.length; t += 3) {
      const a = at(idx[t]), b = at(idx[t + 1]), c = at(idx[t + 2]);
      const low = Math.min(a[1], b[1], c[1]), high = Math.max(a[1], b[1], c[1]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...n);
      const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[2] + b[2] + c[2]) / 3;
      const floor = len > 0 && Math.abs(n[1]) / len >= LEVEL && (CEILING !== null ? low >= CEILING : low >= FLOOR - BELOW && high <= FLOOR + ABOVE)
        && !inside(KEEP, cx, cz) && (!ONLY.length || inside(ONLY, cx, cz));
      if (floor) { dropped++; area += len / 2; } else kept.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (kept.length !== idx.length) indices.setArray(new idx.constructor(kept));
  }
}
await doc.transform(prune());
await io.write(output, doc);
const what = CEILING !== null ? "ceiling" : "floor";
console.log(`Dropped ${dropped.toLocaleString()} scanned ${what} triangles (${area.toFixed(0)} m²); the backdrop ${what} shows instead`);
