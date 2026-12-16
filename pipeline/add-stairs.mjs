#!/usr/bin/env node
// Replaces a badly scanned straight flight of stairs between two walls with a clean one.
//
//   node pipeline/add-stairs.mjs <in.glb> <out.glb> --bottom "xl,zl;xr,zr" --run 2.1 --rise 0.87 [--steps 7]
//        [--walls 2.7] [--beyond 1.1] [--clear-left 0.1] [--clear-right 0.4]
//        [--tread 168,168,166] [--riser 128,128,130] [--wall 240,240,238]
//        [--tread-image tread.jpg --riser-image riser.jpg] [--wall-left 0.08] [--wall-right 0.08] [--clear-front 0]
//        [--beyond-left m] [--beyond-right m] [--wall-image wall.jpg --wall-tile 3.5]
//        [--landing-image carpet.jpg --landing-tile 1.0] [--skirting 0.1]
//        [--inner-image wall.jpg] [--door-image door.jpg --door-width 1.56 --door-height 2.1 --door-wall m]
//        [--side-door right|left --side-door-image door.jpg --side-reach 0.85 --side-door-width 0.89 --side-door-height 1.95
//         --side-back 0 --side-door-at m]
//
// Stairs are hard for a phone: the steps come out as a lumpy ramp, the walls beside them as torn sheets,
// and anyone sitting on them is baked in. Give the bottom edge of the flight as you face up it (its left
// end, then its right end, metres as seen from above), how far it runs along the floor and how high it
// rises (to the scanned landing, which is kept). The script
//  · removes what the scan has over the flight, from the floor up, and within --clear-left / --clear-right
//    metres beside it (the torn side walls); beside the landing, for --beyond metres past the top step,
//    it removes only what stands on the two wall lines above landing height;
//  · adds level steps, and a flat wall on each side from the floor to --walls metres, running --beyond
//    metres past the top step. Steps and walls are solid: the walker climbs them and cannot pass the walls.
// --tread-image / --riser-image put a photo of the real stone on the steps (a strip that tiles sideways,
// one tile per --step-tile metres, 0.65 by default); without them the steps are flat grey. --wall-left / --wall-right set how thick each
// side wall is (a thick one is a pier). --clear-front also clears that many metres of floor in front of the
// bottom step, across the flight and its right-hand pier, of anything standing there.
// --beyond-left / --beyond-right set how far each wall runs past the top step, when the landing opens to one side.
// --wall-image puts a picture on the side walls (one picture per --wall-tile metres along the wall, floor to top): a clean
// stretch of the scanned wall nearby makes the new walls carry the same light as the scan. The same goes for the step images.
// Run it after fill-holes.mjs, which would take the separate steps for loose fragments.
import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const [input, output] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!input || !output || !opt("bottom") || !opt("run") || !opt("rise")) {
  console.error('Usage: node pipeline/add-stairs.mjs <in.glb> <out.glb> --bottom "xl,zl;xr,zr" --run 2.1 --rise 0.87 [--steps 7] [--walls 2.7] [--beyond 1.1]');
  process.exit(1);
}
const [[lx, lz], [rx, rz]] = opt("bottom").split(";").map((p) => p.split(",").map(Number));
const RUN = Number(opt("run")), RISE = Number(opt("rise")), STEPS = Number(opt("steps", 7));
const WALLS = Number(opt("walls", 2.7)), BEYOND = Number(opt("beyond", 1.1));
const CLEAR_L = Number(opt("clear-left", 0.1)), CLEAR_R = Number(opt("clear-right", 0.4)), CLEAR_F = Number(opt("clear-front", 0));
const WALL_L = Number(opt("wall-left", 0.08)), WALL_R = Number(opt("wall-right", 0.08));
const BEYOND_L = Number(opt("beyond-left", BEYOND)), BEYOND_R = Number(opt("beyond-right", BEYOND));
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const colour = (name, fallback) => opt(name, fallback).split(",").map(Number).map(lin);
const TREAD = colour("tread", "168,168,166"), RISER = colour("riser", "128,128,130"), WALL = colour("wall", "240,240,238");

const width = Math.hypot(rx - lx, rz - lz);
const v = [(rx - lx) / width, (rz - lz) / width]; // across the flight, left to right
const f = [v[1], -v[0]]; // up the flight (with x east and z south, your right is your heading turned clockwise)
const at = (s, w) => [lx + f[0] * s + v[0] * w, lz + f[1] * s + v[1] * w];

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
      const s = (x - lx) * f[0] + (z - lz) * f[1], w = (x - lx) * v[0] + (z - lz) * v[1];
      const overFlight = s > -0.25 && s <= RUN && w > -CLEAR_L && w < width + CLEAR_R && y > 0.04 && y < WALLS - 0.1;
      const besideLanding = s > RUN && y > RISE + 0.06 && y < WALLS - 0.1 && ((s <= RUN + BEYOND_L && w > -CLEAR_L && w < 0.12) || (s <= RUN + BEYOND_R && w > width - 0.12 && w < width + CLEAR_R));
      const inFront = CLEAR_F > 0 && s > -CLEAR_F && s <= -0.25 && w > 0 && w < width + WALL_R + 0.2 && y > 0.02 && y < WALLS - 0.1;
      const atDoor = !!opt("door-image") && s > RUN && s <= RUN + BEYOND + 0.7 && w > -0.02 && w < width + 0.02 && y > (s > RUN + 0.3 ? RISE - 0.12 : RISE + 0.03) && y < WALLS - 0.1;
      const doorSpan = Number(opt("door-wall", 0)) || width;
      const atDoorWall = !!opt("door-image") && s > RUN + BEYOND - 0.35 && s <= RUN + BEYOND + 0.7 && w > (width - doorSpan) / 2 - 0.05 && w < (width + doorSpan) / 2 + 0.05 && y > RISE - 0.12 && y < WALLS - 0.1;
      const sideSign = opt("side-door") === "right" ? 1 : opt("side-door") === "left" ? -1 : 0, sideReach = Number(opt("side-reach", 0.85));
      const across = sideSign > 0 ? w - width : -w;   // metres into the recess side
      const sideBack = Number(opt("side-back", 0)), wallThick = sideSign > 0 ? WALL_R : WALL_L;
      const inRecess = sideSign !== 0 && s > RUN - sideBack - 0.35 && s <= RUN + BEYOND + 0.4 && across > (s > RUN ? 0.02 : wallThick + 0.04) && across < sideReach + 0.7 && y > RISE - 0.12 && y < WALLS - 0.1;
      // scraps of scanned landing floor reaching in over the carpet from beside the flight
      const overCarpet = !!opt("landing-image") && s > RUN && s <= RUN + BEYOND && w > -0.3 && w < width + 0.3 && y > RISE - 0.12 && y < RISE + 0.3;
      if (overFlight || besideLanding || inFront || atDoor || atDoorWall || inRecess || overCarpet) removed++;
      else keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (keep.length !== idx.length) indices.setArray(new Uint32Array(keep));
  }
}

const P = [], C = [], I = [];
const quad = (a, b, c, d, col, col2 = col) => {
  const base = P.length / 3;
  P.push(...a, ...b, ...c, ...d);
  C.push(...col, ...col, ...col2, ...col2);
  I.push(base, base + 1, base + 2, base, base + 2, base + 3);
};
const p3 = (s, w, y) => { const [x, z] = at(s, w); return [x, y, z]; };
const going = RUN / STEPS, up = RISE / STEPS;
const treadImage = opt("tread-image"), riserImage = opt("riser-image");
const WALL_IMAGE = opt("wall-image"), WALL_TILE = Number(opt("wall-tile", 3.5));
const STEP_TILE = Number(opt("step-tile", 0.65)); // metres of step one tread or riser picture covers
// --landing-image: a picture (carpet, say) laid on the landing between the walls, for --beyond metres past the top step,
// a few centimetres over the scanned landing; --landing-tile is how many metres one picture covers.
const LANDING_IMAGE = opt("landing-image"), LANDING_TILE = Number(opt("landing-tile", 1.0));
// --inner-image: a different picture for the faces of the two walls that look onto the flight (a recess painted another colour).
// --door-image: closes the landing --beyond metres past the top step with a wall in the inner picture and a door on it,
// centred, --door-width by --door-height (no wider than the flight); the scan in the way, a torn copy of that door, is cleared.
const INNER_IMAGE = opt("inner-image"), DOOR_IMAGE = opt("door-image");
const DOOR_W = Number(opt("door-width", 1.56)), DOOR_H = Number(opt("door-height", 2.1));
// --door-wall: how wide that end wall is, centred on the flight (default: the flight's width). Wider than the flight when the
// landing opens to the sides there and the door's wall runs on past the flight's own walls.
const DOOR_WALL = Number(opt("door-wall", 0));
// --side-door right|left: a small recess beside the top of the flight on that side, with a door on its end wall facing the
// landing (--side-door-image, --side-door-width by --side-door-height), --side-reach metres from the flight's edge. For a
// side door the scan has only in shreds: the scan in the recess is cleared, and the recess is built with the landing's
// carpet, the plain wall picture and the door. The wall towards the room is closed from the floor up.
const SIDE = opt("side-door"), SIDE_IMAGE = opt("side-door-image"), SIDE_REACH = Number(opt("side-reach", 0.85));
const SIDE_W = Number(opt("side-door-width", 0.89)), SIDE_H = Number(opt("side-door-height", 1.95));
// --side-back: how far the recess also runs back beside the top steps, behind the flight's own wall (0 = it starts at the top
// step); --side-door-at: where the door's middle is, in metres past the top step (default: the middle of the landing).
const SIDE_BACK = Number(opt("side-back", 0)), SIDE_AT = opt("side-door-at") !== undefined ? Number(opt("side-door-at")) : null;
// the recess between its near wall line and its end wall, as distances across the flight
const sideNear = SIDE === "right" ? width : 0, sideEnd = SIDE === "right" ? width + SIDE_REACH : -SIDE_REACH;
// --skirting: a band of the tread stone that many metres high, stepping up both side walls with the flight.
const SKIRTING = Number(opt("skirting", 0));
const textured = { tread: { P: [], U: [], I: [] }, riser: { P: [], U: [], I: [] }, wall: { P: [], U: [], I: [] }, landing: { P: [], U: [], I: [] }, skirt: { P: [], U: [], I: [] }, inner: { P: [], U: [], I: [] }, door: { P: [], U: [], I: [] }, sideDoor: { P: [], U: [], I: [] } };
const wquad = (a, b, c, d, u0, u1, into = textured.wall) => {
  const base = into.P.length / 3;
  into.P.push(...a, ...b, ...c, ...d);
  into.U.push(u0, 1, u1, 1, u1, 0, u0, 0);
  into.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
};
const tquad = (into, a, b, c, d) => {
  const base = into.P.length / 3, tiles = width / STEP_TILE;
  into.P.push(...a, ...b, ...c, ...d);
  into.U.push(0, 1, tiles, 1, tiles, 0, 0, 0); // a and b along the bottom of the picture, c and d along its top
  into.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
};
for (let k = 0; k < STEPS; k++) {
  const s0 = k * going, s1 = (k + 1) * going, y0 = k * up, y1 = (k + 1) * up;
  if (treadImage && riserImage) {
    tquad(textured.riser, p3(s0, 0, y0), p3(s0, width, y0), p3(s0, width, y1), p3(s0, 0, y1));
    tquad(textured.tread, p3(s0, 0, y1), p3(s0, width, y1), p3(s1, width, y1), p3(s1, 0, y1));
  } else {
    quad(p3(s0, 0, y0), p3(s0, width, y0), p3(s0, width, y1), p3(s0, 0, y1), RISER); // riser, facing down the flight
    quad(p3(s0, 0, y1), p3(s0, width, y1), p3(s1, width, y1), p3(s1, 0, y1), TREAD); // tread, facing up
  }
}
if (LANDING_IMAGE) {
  const into = textured.landing, y = RISE + 0.035, s1 = RUN + BEYOND;   // clear of the scanned landing's bumps
  const c0 = SIDE === "left" ? sideEnd : 0, c1 = SIDE === "right" ? sideEnd : width;   // the carpet runs on into a side recess
  into.P.push(...p3(RUN, c0, y), ...p3(RUN, c1, y), ...p3(s1, c1, y), ...p3(s1, c0, y));
  into.U.push(c0 / LANDING_TILE, 0, c1 / LANDING_TILE, 0, c1 / LANDING_TILE, BEYOND / LANDING_TILE, c0 / LANDING_TILE, BEYOND / LANDING_TILE);
  into.I.push(0, 1, 2, 0, 2, 3);
}
if (SKIRTING && treadImage) {
  const into = textured.skirt;
  const band = (w, s0, s1, y0, y1) => {
    const base = into.P.length / 3;
    into.P.push(...p3(s0, w, y0), ...p3(s1, w, y0), ...p3(s1, w, y1), ...p3(s0, w, y1));
    into.U.push(s0 / STEP_TILE, y0 / going, s1 / STEP_TILE, y0 / going, s1 / STEP_TILE, y1 / going, s0 / STEP_TILE, y1 / going);
    into.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (const [w, beyond] of [[0.006, BEYOND_L], [width - 0.006, BEYOND_R]]) {
    for (let k = 0; k < STEPS; k++) {
      const s0 = k * going, s1 = (k + 1) * going, y1 = (k + 1) * up;
      band(w, s0, s1, y1, y1 + SKIRTING);                                                   // along the tread
      if (k < STEPS - 1) band(w, s1 - SKIRTING, s1, y1 + SKIRTING, y1 + up + SKIRTING);     // up beside the next riser
    }
    if (beyond > 0) band(w, RUN, RUN + beyond, RISE, RISE + SKIRTING);                      // and along the landing
  }
}
// Side walls, a little darker at the foot so they don't read as flat sheets: two faces and the end facing the room.
const foot = [WALL[0] * 0.88, WALL[1] * 0.88, WALL[2] * 0.88];
for (const [w0, w1, far] of [[-WALL_L, 0, RUN + BEYOND_L], [width, width + WALL_R, RUN + BEYOND_R]]) {
  if (WALL_IMAGE) {
    for (const w of [w0, w1]) wquad(p3(-0.05, w, 0), p3(far, w, 0), p3(far, w, WALLS), p3(-0.05, w, WALLS), 0, (far + 0.05) / WALL_TILE, INNER_IMAGE && (w === 0 || w === width) ? textured.inner : textured.wall);
    wquad(p3(far, w0, 0), p3(far, w1, 0), p3(far, w1, WALLS), p3(far, w0, WALLS), 0, (w1 - w0) / WALL_TILE);
    wquad(p3(-0.05, w0, 0), p3(-0.05, w1, 0), p3(-0.05, w1, WALLS), p3(-0.05, w0, WALLS), 0, (w1 - w0) / WALL_TILE);
    continue;
  }
  for (const w of [w0, w1]) quad(p3(-0.05, w, 0), p3(far, w, 0), p3(far, w, WALLS), p3(-0.05, w, WALLS), foot, WALL);
  quad(p3(far, w0, 0), p3(far, w1, 0), p3(far, w1, WALLS), p3(far, w0, WALLS), foot, WALL); // the far end
  quad(p3(-0.05, w0, 0), p3(-0.05, w1, 0), p3(-0.05, w1, WALLS), p3(-0.05, w0, WALLS), foot, WALL); // the end facing the room
}
if (DOOR_IMAGE) {
  const span = DOOR_WALL || width, e0 = (width - span) / 2, e1 = (width + span) / 2;
  const s1 = RUN + BEYOND, dw = Math.min(DOOR_W, span - 0.06), w0 = (width - dw) / 2;
  wquad(p3(s1, e0, RISE), p3(s1, e1, RISE), p3(s1, e1, WALLS), p3(s1, e0, WALLS), 0, span / WALL_TILE, INNER_IMAGE ? textured.inner : textured.wall);
  const into = textured.door;
  into.P.push(...p3(s1 - 0.008, w0, RISE), ...p3(s1 - 0.008, w0 + dw, RISE), ...p3(s1 - 0.008, w0 + dw, RISE + DOOR_H), ...p3(s1 - 0.008, w0, RISE + DOOR_H));
  into.U.push(0, 1, 1, 1, 1, 0, 0, 0);
  into.I.push(0, 1, 2, 0, 2, 3);
}
if (SIDE && SIDE_IMAGE) {
  const s0 = RUN - 0.02 - SIDE_BACK, s1 = RUN + BEYOND, plain = textured.wall;
  // the recess's near edge: the flight's edge past the top step, the outer face of the flight's wall beside the steps
  const near = SIDE_BACK > 0 ? (SIDE === "right" ? width + WALL_R : -WALL_L) : SIDE === "right" ? width : 0;
  // end wall of the recess, and the wall that closes it towards the room (from the floor, since the room is a level lower)
  wquad(p3(s0, sideEnd, RISE), p3(s1, sideEnd, RISE), p3(s1, sideEnd, WALLS), p3(s0, sideEnd, WALLS), 0, (s1 - s0) / WALL_TILE, plain);
  wquad(p3(s0, near, 0), p3(s0, sideEnd, 0), p3(s0, sideEnd, WALLS), p3(s0, near, WALLS), 0, SIDE_REACH / WALL_TILE, plain);
  if (SIDE_BACK > 0 && LANDING_IMAGE) {   // carpet in the part beside the steps
    const into = textured.landing, base = into.P.length / 3, y = RISE + 0.035, [c0, c1] = SIDE === "right" ? [near, sideEnd] : [sideEnd, near];
    into.P.push(...p3(s0, c0, y), ...p3(s0, c1, y), ...p3(RUN, c1, y), ...p3(RUN, c0, y));
    into.U.push(c0 / LANDING_TILE, (s0 - RUN) / LANDING_TILE, c1 / LANDING_TILE, (s0 - RUN) / LANDING_TILE, c1 / LANDING_TILE, 0, c0 / LANDING_TILE, 0);
    into.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const mid = RUN + (SIDE_AT ?? BEYOND / 2), proud = sideEnd + (SIDE === "right" ? -0.008 : 0.008), into = textured.sideDoor;
  const a = mid - SIDE_W / 2, b = mid + SIDE_W / 2, [left, right] = SIDE === "right" ? [a, b] : [b, a];   // as seen from the landing
  into.P.push(...p3(left, proud, RISE), ...p3(right, proud, RISE), ...p3(right, proud, RISE + SIDE_H), ...p3(left, proud, RISE + SIDE_H));
  into.U.push(0, 1, 1, 1, 1, 0, 0, 0);
  into.I.push(0, 1, 2, 0, 2, 3);
}
const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
const prim = doc
  .createPrimitive()
  .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(P)).setBuffer(buffer))
  .setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(new Float32Array(C)).setBuffer(buffer))
  .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(I)).setBuffer(buffer))
  .setMaterial(doc.createMaterial("stairs").setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true));
const stairsMesh = doc.createMesh("stairs").addPrimitive(prim);
for (const [name, file] of [["tread", treadImage], ["riser", riserImage], ["wall", WALL_IMAGE], ["landing", LANDING_IMAGE], ["skirt", SKIRTING ? treadImage : null], ["inner", INNER_IMAGE], ["door", DOOR_IMAGE], ["sideDoor", SIDE ? SIDE_IMAGE : null]]) {
  const part = textured[name];
  if (!part.P.length) continue;
  const texture = doc.createTexture(`stairs-${name}`).setImage(readFileSync(file)).setMimeType(file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
  stairsMesh.addPrimitive(
    doc
      .createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(part.P)).setBuffer(buffer))
      .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(part.U)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(part.I)).setBuffer(buffer))
      .setMaterial(doc.createMaterial(`stairs-${name}`).setBaseColorTexture(texture).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true)),
  );
}
(doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]).addChild(doc.createNode("stairs").setMesh(stairsMesh));
await io.write(output, doc);
console.log(`Stairs ${STEPS} steps of ${(up * 100).toFixed(1)} cm, ${width.toFixed(2)} m wide, rebuilt: ${removed.toLocaleString()} scanned triangles over and beside the flight removed`);
