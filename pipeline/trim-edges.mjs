#!/usr/bin/env node
// Trims the saw-teeth off the open edges of a scan.
//
//   node pipeline/trim-edges.mjs <in.glb> <out.glb> [--passes 4] [--sliver 14] [--min-piece 0.05]
//
// Where a phone scan stops, or where a cut was made, its outline is a row of spikes: triangles hanging on by one edge,
// and long thin ones bridging to nowhere. Against a clean wall or floor behind, that outline is what reads as "torn".
// Each pass removes the triangles that stick out of an outline (two or three of their edges are open) and the slivers
// along it (one open edge and a corner sharper than --sliver degrees), so the outline pulls back to where the surface
// is solid. Pieces left smaller than --min-piece m² go too. Parts named backdrop* and anything without a texture
// (rebuilt surfaces) are left alone.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";

const [input, output, ...rest] = process.argv.slice(2);
if (!input || !output) {
  console.error("Usage: node pipeline/trim-edges.mjs <in.glb> <out.glb> [--passes 4] [--sliver 14] [--min-piece 0.05]");
  process.exit(1);
}
const opt = (name, fallback) => (rest.includes(`--${name}`) ? Number(rest[rest.indexOf(`--${name}`) + 1]) : fallback);
const PASSES = opt("passes", 4), SLIVER = Math.cos((opt("sliver", 14) * Math.PI) / 180), MIN_PIECE = opt("min-piece", 0.05);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
let removed = 0, total = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || (node.getName() ?? "").startsWith("backdrop")) continue;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION"), indices = prim.getIndices();
    if (!pos || !indices || !prim.getAttribute("TEXCOORD_0") || !prim.getMaterial()?.getBaseColorTexture() || node.getExtras()?.rebuilt) continue;
    const P = pos.getArray(), idx = indices.getArray(), n = idx.length / 3;
    total += n;
    // Corners that share a position are one corner, whatever the texture seam says.
    const id = new Int32Array(pos.getCount()), seen = new Map();
    for (let i = 0; i < id.length; i++) {
      const k = `${Math.round(P[i * 3] * 2000)},${Math.round(P[i * 3 + 1] * 2000)},${Math.round(P[i * 3 + 2] * 2000)}`;
      if (!seen.has(k)) seen.set(k, seen.size);
      id[i] = seen.get(k);
    }
    const V = seen.size, key = (a, b) => (a < b ? a * V + b : b * V + a);
    const alive = new Uint8Array(n).fill(1), corner = (t, c) => id[idx[t * 3 + c]];
    const sharp = (t) => {
      let worst = -1;
      for (let c = 0; c < 3; c++) {
        const a = idx[t * 3 + c] * 3, b = idx[t * 3 + ((c + 1) % 3)] * 3, d = idx[t * 3 + ((c + 2) % 3)] * 3;
        const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]];
        const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
        worst = Math.max(worst, cos);
      }
      return worst > SLIVER;
    };
    for (let pass = 0; pass < PASSES; pass++) {
      const count = new Map();
      for (let t = 0; t < n; t++) if (alive[t]) for (let c = 0; c < 3; c++) { const k = key(corner(t, c), corner(t, (c + 1) % 3)); count.set(k, (count.get(k) ?? 0) + 1); }
      let cut = 0;
      for (let t = 0; t < n; t++) {
        if (!alive[t]) continue;
        let open = 0;
        for (let c = 0; c < 3; c++) if (count.get(key(corner(t, c), corner(t, (c + 1) % 3))) === 1) open++;
        if (open >= 2 || (open === 1 && sharp(t))) { alive[t] = 0; cut++; }
      }
      if (!cut) break;
    }
    // Pieces: joined by a shared corner. Small ones left behind by the trimming go.
    const parent = new Int32Array(V).map((_, i) => i), find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
    for (let t = 0; t < n; t++) if (alive[t]) { const a = find(corner(t, 0)); parent[find(corner(t, 1))] = a; parent[find(corner(t, 2))] = a; }
    const area = new Map(), areaOf = (t) => {
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3;
      const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]];
      return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    };
    for (let t = 0; t < n; t++) if (alive[t]) { const r = find(corner(t, 0)); area.set(r, (area.get(r) ?? 0) + areaOf(t)); }
    const kept = [];
    for (let t = 0; t < n; t++) {
      if (alive[t] && area.get(find(corner(t, 0))) >= MIN_PIECE) kept.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
      else removed++;
    }
    if (kept.length !== idx.length) indices.setArray(new idx.constructor(kept));
  }
}
await doc.transform(prune());
await io.write(output, doc);
console.log(`Trimmed ${removed.toLocaleString()} of ${total.toLocaleString()} scan triangles off open edges`);
