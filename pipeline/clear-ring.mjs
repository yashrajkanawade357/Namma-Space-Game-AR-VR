#!/usr/bin/env node
// Clears the scan inside part of an upright ring: for torn scan around something round that is rebuilt clean (a curved
// canopy, a column).
//
//   node pipeline/clear-ring.mjs <in.glb> <out.glb> --centre "x,z" --radius "r0,r1" --height "y0,y1" [--angles "a0,a1"]
//
// A triangle goes when its middle lies between r0 and r1 metres from the centre, between heights y0 and y1, and (if given)
// between the directions a0 and a1 seen from the centre, in degrees (0 = +x, 90 = +z, counted the way the angle grows).
// Parts named backdrop* are left alone.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";

const [input, output, ...rest] = process.argv.slice(2);
const pair = (name, fallback) => (rest.includes(`--${name}`) ? rest[rest.indexOf(`--${name}`) + 1].split(",").map(Number) : fallback);
const C = pair("centre"), [R0, R1] = pair("radius", []), [Y0, Y1] = pair("height", []), [A0, A1] = pair("angles", [0, 360]);
if (!input || !output || !C || R1 === undefined || Y1 === undefined) {
  console.error('Usage: node pipeline/clear-ring.mjs <in.glb> <out.glb> --centre "x,z" --radius "r0,r1" --height "y0,y1" [--angles "a0,a1"]');
  process.exit(1);
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
let removed = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || (node.getName() ?? "").startsWith("backdrop")) continue;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION"), indices = prim.getIndices();
    if (!pos || !indices) continue;
    const P = pos.getArray(), idx = indices.getArray(), left = [];
    for (let t = 0; t < idx.length; t += 3) {
      const c = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) c[a] += P[idx[t + k] * 3 + a] / 3;
      const r = Math.hypot(c[0] - C[0], c[2] - C[1]), a = ((Math.atan2(c[2] - C[1], c[0] - C[0]) * 180) / Math.PI + 360) % 360;
      if (r >= R0 && r <= R1 && c[1] >= Y0 && c[1] <= Y1 && a >= A0 && a <= A1) removed++;
      else left.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (left.length !== idx.length) indices.setArray(new idx.constructor(left));
  }
}
await doc.transform(prune());
await io.write(output, doc);
console.log(`Ring cleared: ${removed.toLocaleString()} scan triangles`);
