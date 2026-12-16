#!/usr/bin/env node
// Rebuilds the top and back of a counter whose front the scan caught but whose top it did not.
//
//   node pipeline/add-counter.mjs <in.glb> <out.glb> --front "x,z;x,z;..." [--side right] [--depth 0.6]
//        [--height 1.02] [--top 52,54,58] [--back 236,236,234] [--front-colour 40,150,214] [--clear 0.7]
//        [--slats 0.12] [--top-image top.jpg] [--back-image panel.jpg --back-tile 1.24]
//
// A shiny stone counter top, or one with a person or a laptop on it, scans as torn shards and smears.
// Give the line of the counter's front edge as seen from above (--front, metres, in walking order) and
// which side of that line the counter lies on (--side, right or left of the walking direction). The script
//  · removes what the scan has on and behind the counter: everything above the front panel, and
//    everything up to --clear metres behind it between the floor and head height (the scanned front panel
//    itself, within 16 cm of the line and below the top, is kept);
//  · adds a level top of --depth metres at --height, with a thin edge, a back panel down to the floor and
//    closed ends, in flat colours (--top and --back, 0-255), and a panel in the front's own colour
//    (--front-colour) just behind the scanned front, so that tears in the scanned front show its colour.
//    --slats <metres> draws the back and the ends as upright slats of that width with a dark groove
//    between them, like a slatted front (give --back the front's colour too, for a counter that is
//    panelled the same all round).
//    --top-image / --back-image use pictures instead of flat colours: best cut from the scan itself (the
//    scanned top of a sound counter, a sound stretch of the scanned front), so the rebuilt parts carry the
//    same light and grain as the scan around them. --back-tile is how many metres one picture covers.
// Run it after fill-holes.mjs, which would take the separate panels for loose fragments.
// The new parts are solid, so a walker goes round the counter as before.
import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const [input, output] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!input || !output || !opt("front")) {
  console.error('Usage: node pipeline/add-counter.mjs <in.glb> <out.glb> --front "x,z;x,z;..." [--side right] [--depth 0.6] [--height 1.02] [--top r,g,b] [--back r,g,b] [--clear 0.7]');
  process.exit(1);
}
const front = opt("front").split(";").map((p) => p.split(",").map(Number));
const sign = opt("side", "right") === "left" ? -1 : 1;
const DEPTH = Number(opt("depth", 0.6)), HEIGHT = Number(opt("height", 1.02)), CLEAR = Number(opt("clear", 0.7));
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const FRONT = opt("front-colour", "40,150,214").split(",").map(Number).map(lin);
const SLATS = Number(opt("slats", 0));
const TOP_IMAGE = opt("top-image"), BACK_IMAGE = opt("back-image"), BACK_TILE = Number(opt("back-tile", 1.24));
const TOP = opt("top", "52,54,58").split(",").map(Number).map(lin), BACK = opt("back", "236,236,234").split(",").map(Number).map(lin);

// Distance behind the front line (positive on the counter's side) and whether the point lies alongside it.
function behind(x, z) {
  let best = Infinity, d = 0, along = false;
  for (let i = 0; i < front.length - 1; i++) {
    const [ax, az] = front[i], [bx, bz] = front[i + 1];
    const ux = bx - ax, uz = bz - az, len = Math.hypot(ux, uz);
    const t = ((x - ax) * ux + (z - az) * uz) / (len * len);
    const tc = Math.max(0, Math.min(1, t)), px = ax + ux * tc, pz = az + uz * tc;
    const dist = Math.hypot(x - px, z - pz);
    if (dist < best) {
      best = dist;
      // right of the walking direction (x east, z south, seen from above) is (-uz, ux)
      d = (((x - ax) * -uz + (z - az) * ux) / len) * sign;
      along = (t >= 0 || i > 0) && (t <= 1 || i < front.length - 2) ? true : Math.abs(t - tc) * len < 0.15;
    }
  }
  return { d, along };
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
let removed = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const m = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION"), indices = prim.getIndices();
    if (!pos || !indices) continue;
    const idx = indices.getArray(), keep = [], e = [0, 0, 0];
    for (let t = 0; t < idx.length; t += 3) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) {
        pos.getElement(idx[t + k], e);
        x += (m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12]) / 3; y += (m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13]) / 3; z += (m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14]) / 3;
      }
      const { d, along } = behind(x, z);
      const onTop = d > -0.15 && d <= 0.16 && y > HEIGHT - 0.04 && y < 2.1;
      const back = d > 0.16 && d < DEPTH + CLEAR && y > 0.03 && y < 2.1;
      if (along && (onTop || back)) removed++;
      else keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (keep.length !== idx.length) indices.setArray(new Uint32Array(keep));
  }
}

// New parts: per point of the front line, the front edge (2 cm proud of the panel) and the back edge.
const P = [], C = [], I = [];
const quad = (a, b, c, d, col) => {
  const base = P.length / 3;
  P.push(...a, ...b, ...c, ...d);
  for (let k = 0; k < 4; k++) C.push(...col);
  I.push(base, base + 1, base + 2, base, base + 2, base + 3);
};
const normals = front.map((_, i) => {
  const a = front[Math.max(0, i - 1)], b = front[Math.min(front.length - 1, i + 1)];
  const ux = b[0] - a[0], uz = b[1] - a[1], len = Math.hypot(ux, uz);
  return [(-uz / len) * sign, (ux / len) * sign];
});
const edge = (i, d) => [front[i][0] + normals[i][0] * d, front[i][1] + normals[i][1] * d];
const EDGE = [TOP[0] * 0.7, TOP[1] * 0.7, TOP[2] * 0.7];
const textured = { top: { P: [], U: [], I: [] }, back: { P: [], U: [], I: [] } };
const tquad = (into, a, b, c, d, u0, u1, v0 = 1, v1 = 0) => {
  const base = into.P.length / 3;
  into.P.push(...a, ...b, ...c, ...d);
  into.U.push(u0, v0, u1, v0, u1, v1, u0, v1);
  into.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
};
let run = 0; // metres of panel drawn so far, so the picture carries on from one section to the next
/** An upright panel from a to b, floor to `top`: a picture, plain colour, or slats with a 1.2 cm dark groove between them. */
const panel = (a, b, top, col) => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (BACK_IMAGE) {
    tquad(textured.back, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], run / BACK_TILE, (run + len) / BACK_TILE);
    run += len;
    return;
  }
  const n = SLATS ? Math.max(1, Math.round(len / SLATS)) : 1, groove = SLATS ? Math.min(0.012, len / n / 4) / len : 0;
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const dark = [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45], shade = [col[0] * 0.86, col[1] * 0.86, col[2] * 0.86];
  for (let k = 0; k < n; k++) {
    const p0 = at(k / n), p1 = at(k / n + groove), p2 = at((k + 1) / n);
    if (groove) quad([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], top, p1[1]], [p0[0], top, p0[1]], dark);
    // each slat a touch darker at the foot, so the panel doesn't read as one flat sheet
    const base = P.length / 3;
    P.push(p1[0], 0, p1[1], p2[0], 0, p2[1], p2[0], top, p2[1], p1[0], top, p1[1]);
    C.push(...shade, ...shade, ...col, ...col);
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
};
for (let i = 0; i < front.length - 1; i++) {
  const f0 = edge(i, -0.02), f1 = edge(i + 1, -0.02), b0 = edge(i, DEPTH), b1 = edge(i + 1, DEPTH);
  if (TOP_IMAGE) tquad(textured.top, [f0[0], HEIGHT, f0[1]], [f1[0], HEIGHT, f1[1]], [b1[0], HEIGHT, b1[1]], [b0[0], HEIGHT, b0[1]], i * 0.8, (i + 1) * 0.8);
  else quad([f0[0], HEIGHT, f0[1]], [b0[0], HEIGHT, b0[1]], [b1[0], HEIGHT, b1[1]], [f1[0], HEIGHT, f1[1]], TOP); // top, facing up
  quad([f0[0], HEIGHT - 0.04, f0[1]], [f0[0], HEIGHT, f0[1]], [f1[0], HEIGHT, f1[1]], [f1[0], HEIGHT - 0.04, f1[1]], EDGE); // front edge of the top
  panel(b0, b1, HEIGHT, BACK); // back panel
  const g0 = edge(i, 0.17), g1 = edge(i + 1, 0.17); // just behind the scanned front that is kept
  if (BACK_IMAGE) panel(g0, g1, HEIGHT - 0.04, FRONT);
  else quad([g0[0], 0, g0[1]], [g1[0], 0, g1[1]], [g1[0], HEIGHT - 0.04, g1[1]], [g0[0], HEIGHT - 0.04, g0[1]], FRONT); // shows through tears in the scanned front
}
for (const i of [0, front.length - 1]) {
  const f = edge(i, 0.0), b = edge(i, DEPTH);
  panel(f, b, HEIGHT - 0.04, SLATS ? BACK : FRONT); // closed ends
}
const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
const prim = doc
  .createPrimitive()
  .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(P)).setBuffer(buffer))
  .setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(new Float32Array(C)).setBuffer(buffer))
  .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(I)).setBuffer(buffer))
  .setMaterial(doc.createMaterial("counter-top").setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true));
const counterMesh = doc.createMesh("counter-top").addPrimitive(prim);
for (const [name, file] of [["top", TOP_IMAGE], ["back", BACK_IMAGE]]) {
  const part = textured[name];
  if (!part.P.length) continue;
  const texture = doc.createTexture(`counter-${name}`).setImage(readFileSync(file)).setMimeType(file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
  counterMesh.addPrimitive(
    doc
      .createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(part.P)).setBuffer(buffer))
      .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(part.U)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(part.I)).setBuffer(buffer))
      .setMaterial(doc.createMaterial(`counter-${name}`).setBaseColorTexture(texture).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true)),
  );
}
(doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]).addChild(doc.createNode("counter-top").setMesh(counterMesh));
await io.write(output, doc);
console.log(`Counter ${front.length - 1} sections rebuilt: ${removed.toLocaleString()} scanned triangles on and behind it removed, top at ${HEIGHT} m, ${DEPTH} m deep`);
