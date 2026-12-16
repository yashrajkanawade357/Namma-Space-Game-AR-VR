#!/usr/bin/env node
// Turns and shifts a scan into another scan's frame, writing the result into the vertices themselves.
//
//   node pipeline/place-scan.mjs <in.glb> <out.glb> --anchor ax,az --at x,z --yaw deg
//
// Same placement as stitch-scans.mjs: the point (ax, az) of the scan lands at (x, z), turned by yaw about
// the vertical. Use it when a scan needs trimming in the final frame before it is stitched in (clean-mesh
// boxes are square to the axes): place it, cut it, then stitch with --anchor 0,0 --at 0,0 --yaw 0.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const args = process.argv.slice(2);
const opt = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const [input, output] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!input || !output || !opt("anchor") || !opt("at") || opt("yaw") === undefined) {
  console.error("Usage: node pipeline/place-scan.mjs <in.glb> <out.glb> --anchor ax,az --at x,z --yaw deg");
  process.exit(1);
}
const [ax, az] = opt("anchor").split(",").map(Number), [tx, tz] = opt("at").split(",").map(Number);
const yaw = (Number(opt("yaw")) * Math.PI) / 180, c = Math.cos(yaw), s = Math.sin(yaw);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const done = new Set(), e = [0, 0, 0];
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute("POSITION"), nrm = prim.getAttribute("NORMAL");
  if (pos && !done.has(pos)) {
    done.add(pos);
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, e);
      const x = e[0] - ax, z = e[2] - az;
      pos.setElement(i, [x * c + z * s + tx, e[1], -x * s + z * c + tz]);
    }
  }
  if (nrm && !done.has(nrm)) {
    done.add(nrm);
    for (let i = 0; i < nrm.getCount(); i++) {
      nrm.getElement(i, e);
      nrm.setElement(i, [e[0] * c + e[2] * s, e[1], -e[0] * s + e[2] * c]);
    }
  }
}
await io.write(output, doc);
console.log(`Placed ${input}: (${ax}, ${az}) -> (${tx}, ${tz}), turned ${opt("yaw")}°`);
