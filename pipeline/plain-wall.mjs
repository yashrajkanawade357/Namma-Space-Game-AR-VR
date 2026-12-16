#!/usr/bin/env node
// Clears the scanned fragments of one plain wall, keeping only the real things on it, for a clean wall to stand in their place.
//
//   node pipeline/plain-wall.mjs <in.glb> <out.glb> --from "x,z" --to "x,z" --room "x,z" [--reach "0.7,0.8"]
//        [--keep "s0,s1,y0,y1;..."] [--snap 0.012 | off] [--patches-only]
//
// A long plain wall often comes out of two or three scans as overlapping sheets, a little apart, torn at every edge. When the
// wall's true line is known (from a plan), it is better rebuilt as one clean surface. This removes the scan's triangles in a
// slab along that line (--from to --to, reaching --reach metres in front of it and behind; --room is any point on the room's
// side). Things worth keeping are named by --keep: stretches s0..s1 metres along the line from --from, between heights y0 and y1
// (a sign, an extinguisher). Each kept patch is moved square to the wall so that its own wall surface sits --snap metres in
// front of the line, which is where the clean wall will be (--snap off leaves them where they are: for things standing in front
// of the wall rather than hanging on it). Parts named backdrop* are left alone; hole patches in the slab go.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";

const [input, output, ...rest] = process.argv.slice(2);
const opt = (name, fallback) => (rest.includes(`--${name}`) ? rest[rest.indexOf(`--${name}`) + 1] : fallback);
const pair = (name) => String(opt(name, "")).split(",").map(Number);
if (!input || !output || !opt("from") || !opt("to") || !opt("room")) {
  console.error('Usage: node pipeline/plain-wall.mjs <in.glb> <out.glb> --from "x,z" --to "x,z" --room "x,z" [--reach "0.7,0.8"] [--keep "s0,s1,y0,y1;..."] [--snap 0.012]');
  process.exit(1);
}
const A = pair("from"), B = pair("to"), ROOM = pair("room"), [FRONT, BACK] = String(opt("reach", "0.7,0.8")).split(",").map(Number);
const KEEP = String(opt("keep", "")).split(";").filter(Boolean).map((k) => k.split(",").map(Number));
const SNAP = opt("snap", 0.012) === "off" ? null : Number(opt("snap", 0.012));
// --patches-only: leave the scan alone and clear only the flat-coloured hole patches in the slab (on a glass wall they read
// as paper stuck over the view)
const PATCHES_ONLY = rest.includes("--patches-only");
const L = Math.hypot(B[0] - A[0], B[1] - A[1]), along = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
let out = [-along[1], along[0]];
if ((ROOM[0] - A[0]) * out[0] + (ROOM[1] - A[1]) * out[1] < 0) out = [-out[0], -out[1]];   // towards the room

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
let removed = 0, kept = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || (node.getName() ?? "").startsWith("backdrop")) continue;
  const m = node.getWorldMatrix();
  if (Math.abs(m[0] - 1) + Math.abs(m[5] - 1) + Math.abs(m[10] - 1) + Math.abs(m[12]) + Math.abs(m[13]) + Math.abs(m[14]) > 1e-6) continue;  // placed scans only
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION"), indices = prim.getIndices();
    if (!pos || !indices) continue;
    const scanned = !!prim.getMaterial()?.getBaseColorTexture();   // untextured parts here are hole patches: cleared, never kept
    const P = pos.getArray(), idx = indices.getArray(), left = [], patches = KEEP.map(() => new Set());
    for (let t = 0; t < idx.length; t += 3) {
      const c = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) c[a] += P[idx[t + k] * 3 + a] / 3;
      const s = (c[0] - A[0]) * along[0] + (c[2] - A[1]) * along[1], d = (c[0] - A[0]) * out[0] + (c[2] - A[1]) * out[1];
      if (s < 0 || s > L || d > FRONT || d < -BACK) { left.push(idx[t], idx[t + 1], idx[t + 2]); continue; }
      if (PATCHES_ONLY && scanned) { left.push(idx[t], idx[t + 1], idx[t + 2]); continue; }
      const k = scanned ? KEEP.findIndex(([s0, s1, y0, y1]) => s >= s0 && s <= s1 && c[1] >= y0 && c[1] <= y1) : -1;
      if (k < 0) { removed++; continue; }
      kept++; left.push(idx[t], idx[t + 1], idx[t + 2]);
      for (let j = 0; j < 3; j++) patches[k].add(idx[t + j]);
    }
    // Each kept patch: most of it is wall, so its middle depth is the wall's; bring that to the line.
    for (const patch of patches) {
      if (!patch.size || SNAP === null) continue;
      const depth = [...patch].map((i) => (P[i * 3] - A[0]) * out[0] + (P[i * 3 + 2] - A[1]) * out[1]).sort((a, b) => a - b);
      const shift = SNAP - depth[Math.floor(depth.length / 2)];
      for (const i of patch) { P[i * 3] += out[0] * shift; P[i * 3 + 2] += out[1] * shift; }
    }
    pos.setArray(P);
    if (left.length !== idx.length) indices.setArray(new idx.constructor(left));
  }
}
await doc.transform(prune());
await io.write(output, doc);
console.log(`Plain wall, ${L.toFixed(1)} m: ${removed.toLocaleString()} scan triangles cleared, ${kept.toLocaleString()} kept in ${KEEP.length} patch(es)`);
