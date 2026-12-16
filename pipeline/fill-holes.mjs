#!/usr/bin/env node
// Closes holes in a scanned mesh and drops loose fragments, so the room no longer shows the
// background through gaps the phone never saw.
//
//   node pipeline/fill-holes.mjs <in.glb> <out.glb> [--max-hole 1.5] [--max-bend 0.04] [--min-piece 0.25]
//
// Run it after clean-mesh.mjs (which would otherwise treat the new patches as debris).
//  · Loose fragments: pieces of surface not connected to the rest and smaller than --min-piece m²
//    (floating slivers, stray quads) are removed.
//  · Holes: every flat boundary loop (edge within --max-bend 4 cm of a plane) whose perimeter is at
//    most --max-hole metres (1.5) is closed with new triangles (ear clipping on the hole's best-fit plane). The patch is coloured from the scan's own
//    texture around the hole's edge, blended across, so it reads as the surrounding wall or floor.
//    Bigger openings (doorways the scan stopped at, the outer edge of the scan, a whole missing
//    ceiling) are left open and listed, because filling those would invent geometry.
//  · Backdrop shell: large missing areas (a ceiling the phone never pointed at, a gap in a wall,
//    a strip of floor) are covered from behind. From the scan's own floor plan the script builds a
//    floor slab just under the floor, walls just outside the walls and a ceiling just above the
//    ceiling, coloured with the scan's median floor, tile, paint and ceiling colours. Real scanned
//    surface stays in front; only the gaps show the shell. Walls are not built where the scan
//    continues below the floor (a stairwell), and --venue adds the venue's floor patches to the
//    floor plan so a patched passage isn't walled off. Its floor and walls are solid (no falling
//    through a gap, no walking out through one); its ceiling is visual-only. --no-shell skips it.
// Patches and shell are separate primitives with vertex colours and no texture; the viewer shows
// them unlit like the rest of the scan.
import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";
import * as THREE from "three";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : Number(args[i + 1]);
};
const [input, output] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!input || !output) {
  console.error("Usage: node pipeline/fill-holes.mjs <in.glb> <out.glb> [--max-hole 1.5] [--max-bend 0.04] [--flat-holes 0] [--flat-zone x0,z0,x1,z1] [--flat-skip boxes] [--flat-bend-in bend,x0,z0,x1,z1] [--flat-ceiling] [--ceiling-zone zones] [--plain-walls] [--tone f,l,h,c] [--shell-margin 2] [--shell-smooth 0.25] [--shell-floor-depth 0.08] [--panel panels] [--min-piece 0.25] [--venue venue.json] [--no-shell]");
  process.exit(1);
}
const MAX_HOLE = flag("max-hole", 1.5);
/** A hole whose edge strays further than this from its best-fit plane is not flat enough to patch. */
const MAX_BEND = flag("max-bend", 0.04);
const MIN_PIECE = flag("min-piece", 0.25);
/**
 * Off by default. Shiny flat surfaces (a glossy wardrobe door, a mirror, a screen) scan as big holes.
 * With --flat-holes <metres>, holes up to that perimeter are closed too when their edge is flat
 * (within --flat-bend) and they really are holes in a surface, not the outline of a piece of it.
 * A doorway into a room that was scanned separately is such a hole too (each scan's floor stops at the
 * threshold), so name the doorways to leave open: --flat-skip "x0,z0,x1,z1;..." (holes centred inside
 * are left alone). --flat-zone x0,z0,x1,z1 does the opposite: only holes centred inside it are closed.
 */
const FLAT_HOLES = flag("flat-holes", 0);
const FLAT_BEND = flag("flat-bend", 0.08);
const FLAT_ZONE = args.includes("--flat-zone") ? args[args.indexOf("--flat-zone") + 1].split(",").map(Number) : null;
// --flat-bend-in "bend,x0,z0,x1,z1": a looser flatness inside one rectangle, for surfaces so glossy
// that even the edge of their hole is warped (wardrobe doors), without loosening it everywhere.
const FLAT_BEND_IN = args.includes("--flat-bend-in") ? args[args.indexOf("--flat-bend-in") + 1].split(",").map(Number) : null;
const flatBendAt = (x, z) =>
  FLAT_BEND_IN && x >= Math.min(FLAT_BEND_IN[1], FLAT_BEND_IN[3]) && x <= Math.max(FLAT_BEND_IN[1], FLAT_BEND_IN[3]) && z >= Math.min(FLAT_BEND_IN[2], FLAT_BEND_IN[4]) && z <= Math.max(FLAT_BEND_IN[2], FLAT_BEND_IN[4])
    ? FLAT_BEND_IN[0]
    : FLAT_BEND;
const FLAT_SKIP = (args.includes("--flat-skip") ? args[args.indexOf("--flat-skip") + 1] : "").split(";").filter(Boolean).map((b) => b.split(",").map(Number));
const inFlatZone = (x, z) =>
  !FLAT_SKIP.some(([x0, z0, x1, z1]) => x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1)) &&
  (!FLAT_ZONE || (x >= Math.min(FLAT_ZONE[0], FLAT_ZONE[2]) && x <= Math.max(FLAT_ZONE[0], FLAT_ZONE[2]) && z >= Math.min(FLAT_ZONE[1], FLAT_ZONE[3]) && z <= Math.max(FLAT_ZONE[1], FLAT_ZONE[3])));
const venuePath = args.includes("--venue") ? args[args.indexOf("--venue") + 1] : null;
const SHELL = !args.includes("--no-shell");
/**
 * --flat-ceiling: the backdrop ceiling as one level plane just above the scanned ceiling, instead of
 * stepping up over every stray point scanned above it (which shows through ceiling gaps as shards at
 * different heights). For venues with one ceiling height.
 */
const FLAT_CEILING = args.includes("--flat-ceiling");
/**
 * --ceiling-zone "x0,z0,x1,z1,height;...": inside each rectangle the backdrop ceiling sits at that
 * height, BELOW the scanned ceiling, and so replaces it: for a ceiling the phone caught so badly that
 * it hangs in flaps. Pick a height just above the fans and lamps, which stay visible under it.
 */
const CEILING_ZONES = (args.includes("--ceiling-zone") ? args[args.indexOf("--ceiling-zone") + 1] : "")
  .split(";")
  .filter(Boolean)
  .map((zone) => zone.split(",").map(Number));
const ceilingZoneAt = (x, z) => CEILING_ZONES.find(([x0, z0, x1, z1]) => x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1))?.[4];
/**
 * Backdrop colours. --plain-walls: the walls have one finish from floor to ceiling (no tiled lower
 * band), so the lower part takes its colour from the wall above, where less furniture stands in front.
 * --tone floor,low,high,ceiling: which brightness of each surface to take, 0 darkest to 1 brightest
 * (default 0.6,0.6,0.75,0.75); raise the floor's for glossy tiles that mirror the furniture.
 */
const PLAIN_WALLS = args.includes("--plain-walls");
/**
 * --floor-image / --ceiling-image: a picture for the backdrop floor and ceiling instead of a flat colour, repeated every
 * --floor-tile "w,d" / --ceiling-tile "w,d" metres. Cut it from the scan itself (a clean stretch of scanned floor, the scanned
 * ceiling seen from below), so the filler carries the same tiles, joints and light as the scanned surface next to it.
 */
const imageOpt = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const tileOpt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1].split(",").map(Number) : fallback);
const FLOOR_IMAGE = imageOpt("floor-image"), CEILING_IMAGE = imageOpt("ceiling-image");
const FLOOR_TILE = tileOpt("floor-tile", [1.6, 1.6]), CEILING_TILE = tileOpt("ceiling-tile", [8, 8]);
// --ceiling-turn deg --ceiling-origin "x,z": the ceiling picture as seen from below, standing at the origin and facing
// `deg` (0 = +x, 90 = +z): the picture's top is ahead, its centre is at the origin, and it repeats from there. For a
// picture cut from a scanned ceiling whose grid does not run along the axes (coffers, tile grids), so that the repeats
// fall where the real ones are. Without it the picture is laid along the axes as seen from above.
const CEILING_TURN = args.includes("--ceiling-turn") ? (Number(args[args.indexOf("--ceiling-turn") + 1]) * Math.PI) / 180 : null;
const CEILING_ORIGIN = args.includes("--ceiling-origin") ? args[args.indexOf("--ceiling-origin") + 1].split(",").map(Number) : [0, 0];
// --floor-turn deg --floor-origin "x,z": the same for the floor picture, as seen from above, standing at the origin and
// facing `deg`. With the ceiling's turn and origin, a floor picture twice the ceiling picture's size lines up with it
// (tile joints along the building, light pools under the lights).
const FLOOR_TURN = args.includes("--floor-turn") ? (Number(args[args.indexOf("--floor-turn") + 1]) * Math.PI) / 180 : null;
const FLOOR_ORIGIN = args.includes("--floor-origin") ? args[args.indexOf("--floor-origin") + 1].split(",").map(Number) : [0, 0];
/**
 * How far outside the scan the backdrop walls stand: --shell-margin in 20 cm cells (default 2), and
 * --shell-smooth, how far (metres, default 0.25) their outline may be straightened. The defaults suit
 * venues with slanted walls. Where walls run along the grid, "--shell-margin 0 --shell-smooth 0.05" puts
 * the backdrop wall within 20 cm of the real one, so a gap at the foot of a wall shows wall, not a
 * strip of floor running away under it.
 */
const SHELL_MARGIN = flag("shell-margin", 2);
/** How far under the scanned floor the backdrop floor lies (metres). Less shows less of a step through a floor gap. */
const SHELL_FLOOR_DEPTH = flag("shell-floor-depth", 0.08);
// --flat-floor: lay the backdrop floor as one level sheet instead of following each cell's scanned floor height
// (no deep floors either: a low ghost copy of the floor in a scan would otherwise become a pit)
// (for use with drop-floor.mjs, which then removes the scanned floor above it)
const FLAT_FLOOR = args.includes("--flat-floor");
/**
 * --panel "x0,z0,x1,z1,y0,y1[,r,g,b];...": flat filler panels for surfaces the scan got so badly that
 * they were cut out (clean-mesh --cut): a wall from (x0, z0) to (x1, z1) between heights y0 and y1, or,
 * with y0 = y1, a level rectangle at that height. Coloured like the scan around them, or r,g,b (0-255)
 * when given. For looks only; they don't stop a walker.
 */
const PANELS = (args.includes("--panel") ? args[args.indexOf("--panel") + 1] : "")
  .split(";")
  .filter(Boolean)
  .map((panel) => panel.split(",").map(Number));
const SHELL_SMOOTH = flag("shell-smooth", 0.25);
const TONE = args.includes("--tone") ? args[args.indexOf("--tone") + 1].split(",").map(Number) : [0.6, 0.6, 0.75, 0.75];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

/** Decodes a texture once, downsized for sampling, as raw RGB. */
async function textureSampler(texture) {
  const img = sharp(Buffer.from(texture.getImage())).resize(2048, 2048, { fit: "fill" }).removeAlpha().raw();
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  return (u, v) => {
    // glTF UVs wrap; (0, 0) is the top-left of the image.
    const x = Math.min(info.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * info.width)));
    const y = Math.min(info.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * info.height)));
    // Average a 3x3 neighbourhood so one dark texel doesn't colour a whole patch.
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -2; dy <= 2; dy += 2)
      for (let dx = -2; dx <= 2; dx += 2) {
        const xx = Math.min(info.width - 1, Math.max(0, x + dx));
        const yy = Math.min(info.height - 1, Math.max(0, y + dy));
        const o = (yy * info.width + xx) * 3;
        r += data[o]; g += data[o + 1]; b += data[o + 2]; n++;
      }
    return [srgbToLinear(r / n / 255), srgbToLinear(g / n / 255), srgbToLinear(b / n / 255)];
  };
}

/** Ear clipping of a simple polygon given as 2D points; returns triangles as index triples, or null if it isn't simple. */
function earClip(pts) {
  const n = pts.length;
  const area = pts.reduce((s, p, i) => s + (p[0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * p[1]), 0) / 2;
  const idx = [...Array(n).keys()];
  if (area < 0) idx.reverse();
  const tris = [];
  const inside = (p, a, b, c) => {
    const d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
    const d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1]);
    const d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1]);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0) continue; // reflex corner
      if (idx.some((j) => j !== ia && j !== ib && j !== ic && inside(pts[j], a, b, c))) continue;
      tris.push([ia, ib, ic]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) return null; // the outline crosses itself on the plane
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

let removedPieces = 0, removedTris = 0, filled = 0, fillTris = 0;
const skipped = [];
const filledFlat = [];
// Big flat patches go in a node of their own, for looks only: a patch over a gap at the foot of a wall
// can lean across a walkway, and must never block it. What stops a walker there is the scan or the
// backdrop behind the patch.
const flatFill = { P: [], C: [], I: [] };
let scanNodeForFill = null;
const shellSources = [];
// Rebuilt parts (a counter top from add-counter.mjs, a flight from add-stairs.mjs) have colours but no texture.
// They are not repaired, but the space they stand in is part of the venue, so the backdrop must not wall it off.
const rebuiltTris = [];

for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of [...mesh.listPrimitives()]) {
    const indices = prim.getIndices();
    const pos = prim.getAttribute("POSITION");
    const uv = prim.getAttribute("TEXCOORD_0");
    const texture = prim.getMaterial()?.getBaseColorTexture();
    if (indices && pos && (!uv || !texture)) {
      const id = indices.getArray(), a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
      for (let t = 0; t < id.length; t += 3) {
        pos.getElement(id[t], a); pos.getElement(id[t + 1], b); pos.getElement(id[t + 2], c);
        rebuiltTris.push({ a: [...a], b: [...b], c: [...c], cy: (a[1] + b[1] + c[1]) / 3 });
      }
    }
    if (!indices || !pos || !uv || !texture) continue;
    const idx = indices.getArray();
    const P = (i) => pos.getElement(i, [0, 0, 0]);

    // Join vertices by position: UV seams split one surface into several index islands.
    const weldId = new Int32Array(pos.getCount());
    const byKey = new Map();
    const rep = [];
    for (let i = 0; i < pos.getCount(); i++) {
      const p = P(i);
      const key = `${Math.round(p[0] * 2000)},${Math.round(p[1] * 2000)},${Math.round(p[2] * 2000)}`;
      let id = byKey.get(key);
      if (id === undefined) {
        id = rep.length;
        byKey.set(key, id);
        rep.push(i);
      }
      weldId[i] = id;
    }

    // --- Loose fragments: connected pieces with little surface area ---------------------------------------
    const parent = new Int32Array(rep.length).map((_, i) => i);
    const find = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const a = find(weldId[idx[t]]), b = find(weldId[idx[t + 1]]), c = find(weldId[idx[t + 2]]);
      parent[a] = b;
      parent[find(c)] = find(b);
    }
    const triArea = (t) => len(cross(sub(P(idx[t + 1]), P(idx[t])), sub(P(idx[t + 2]), P(idx[t])))) / 2;
    const pieceArea = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const r = find(weldId[idx[t]]);
      pieceArea.set(r, (pieceArea.get(r) ?? 0) + triArea(t));
    }
    const keep = [];
    for (let t = 0; t < idx.length; t += 3) {
      if (pieceArea.get(find(weldId[idx[t]])) < MIN_PIECE) removedTris++;
      else keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    for (const a of pieceArea.values()) if (a < MIN_PIECE) removedPieces++;
    const kept = new Uint32Array(keep);
    indices.setArray(kept);

    // --- Holes: chain boundary edges (used by exactly one triangle) into loops ---------------------------
    const edgeCount = new Map();
    const ekey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
    for (let t = 0; t < kept.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = weldId[kept[t + k]], b = weldId[kept[t + ((k + 1) % 3)]];
        if (a !== b) edgeCount.set(ekey(a, b), (edgeCount.get(ekey(a, b)) ?? 0) + 1);
      }
    // Directed boundary edges keep each triangle's winding, so loops can be walked one way.
    const next = new Map();
    const uvOf = new Map();
    for (let t = 0; t < kept.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const ia = kept[t + k], ib = kept[t + ((k + 1) % 3)];
        const a = weldId[ia], b = weldId[ib];
        if (a === b || edgeCount.get(ekey(a, b)) !== 1) continue;
        if (!next.has(a)) next.set(a, []);
        next.get(a).push(b);
        uvOf.set(a, uv.getElement(ia, [0, 0]));
        uvOf.set(b, uv.getElement(ib, [0, 0]));
      }
    const used = new Set();
    const loops = [];
    for (const start of next.keys()) {
      for (const first of next.get(start)) {
        if (used.has(`${start}>${first}`)) continue;
        const loop = [start];
        let prev = start, cur = first;
        used.add(`${start}>${first}`);
        let ok = false;
        for (let steps = 0; steps < 5000; steps++) {
          if (cur === start) {
            ok = true;
            break;
          }
          loop.push(cur);
          const outs = (next.get(cur) ?? []).filter((n) => !used.has(`${cur}>${n}`));
          if (!outs.length) break;
          const n = outs[0];
          used.add(`${cur}>${n}`);
          prev = cur;
          cur = n;
        }
        void prev;
        if (ok && loop.length >= 3) loops.push(loop);
      }
    }

    // --- Fill the small loops ---------------------------------------------------------------------------------
    const sample = await textureSampler(texture);
    shellSources.push({ mesh, pos, uv, idx: kept, sample });
    const outPos = [], outCol = [], outIdx = [];
    for (const loop of loops) {
      const pts3 = loop.map((id) => P(rep[id]));
      let perimeter = 0;
      for (let i = 0; i < pts3.length; i++) perimeter += len(sub(pts3[(i + 1) % pts3.length], pts3[i]));
      const big = perimeter > MAX_HOLE;
      if (big && perimeter > FLAT_HOLES) {
        skipped.push(perimeter);
        continue;
      }
      // Best-fit plane (Newell's method) and a 2D frame on it.
      const nrm = [0, 0, 0];
      const c = [0, 0, 0];
      for (let i = 0; i < pts3.length; i++) {
        const p = pts3[i], q = pts3[(i + 1) % pts3.length];
        nrm[0] += (p[1] - q[1]) * (p[2] + q[2]);
        nrm[1] += (p[2] - q[2]) * (p[0] + q[0]);
        nrm[2] += (p[0] - q[0]) * (p[1] + q[1]);
        for (let k = 0; k < 3; k++) c[k] += p[k] / pts3.length;
      }
      const nl = len(nrm) || 1;
      const nn = nrm.map((v) => v / nl);
      const helper = Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let ux = cross(helper, nn);
      ux = ux.map((v) => v / (len(ux) || 1));
      const uy = cross(nn, ux);
      // Only flat holes get a patch. A gap that wraps round a pillar or a sagging piece of ceiling
      // isn't flat, and a flat patch across it becomes a shard cutting through the room; the backdrop
      // shell covers those from behind instead.
      const bend = Math.max(...pts3.map((p) => Math.abs(sub(p, c).reduce((s, v, k) => s + v * nn[k], 0))));
      // A big level hole in mid-air is the gap around a table or a seat, not a hole in a surface.
      const midAir = big && Math.abs(nn[1]) > 0.7 && c[1] > 0.12 && c[1] < 2.2;
      if (midAir || bend > (big ? flatBendAt(c[0], c[2]) : MAX_BEND) || (big && !inFlatZone(c[0], c[2]))) {
        skipped.push(perimeter);
        continue;
      }
      const pts2 = pts3.map((p) => {
        const d = sub(p, c);
        return [d[0] * ux[0] + d[1] * ux[1] + d[2] * ux[2], d[0] * uy[0] + d[1] * uy[1] + d[2] * uy[2]];
      });
      let tris = earClip(pts2);
      if (big) {
        // A big loop can also be the outer edge of a piece of surface. Then the scan has vertices
        // inside it, on its plane, and a patch would cover them: leave those alone.
        const onLoop = new Set(loop);
        const lo2 = [Infinity, Infinity], hi2 = [-Infinity, -Infinity];
        for (const q of pts2) for (let k = 0; k < 2; k++) { lo2[k] = Math.min(lo2[k], q[k]); hi2[k] = Math.max(hi2[k], q[k]); }
        let inside = 0;
        for (let id = 0; id < rep.length && inside <= loop.length; id++) {
          if (onLoop.has(id)) continue;
          const d = sub(P(rep[id]), c);
          if (Math.abs(d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2]) > 0.05) continue;
          const x = d[0] * ux[0] + d[1] * ux[1] + d[2] * ux[2], y = d[0] * uy[0] + d[1] * uy[1] + d[2] * uy[2];
          if (x < lo2[0] || x > hi2[0] || y < lo2[1] || y > hi2[1]) continue;
          let odd = false;
          for (let i = 0, j = pts2.length - 1; i < pts2.length; j = i++) {
            const [xi, yi] = pts2[i], [xj, yj] = pts2[j];
            if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
          }
          if (odd) inside++;
        }
        if (inside > Math.max(20, loop.length / 2)) {
          skipped.push(perimeter);
          continue;
        }
        // A ragged outline can cross itself once flattened; earcut still makes a usable patch of it.
        tris ??= THREE.ShapeUtils.triangulateShape(pts2.map(([x, y]) => new THREE.Vector2(x, y)), []);
        if (!tris.length) tris = null;
      }
      if (!tris) {
        skipped.push(perimeter); // the outline crosses itself on the plane: not a simple hole
        continue;
      }
      // Colour: the scan's texture at each edge vertex. A big patch gets one colour instead, the
      // surface's own (the brighter half of its edge; the rest is shadow in the gap and stray pixels),
      // or it shows as a web of streaks from every dark spot on its edge.
      const base = outPos.length / 3;
      const edge = loop.map((id) => {
        const t = uvOf.get(id);
        return t ? sample(t[0], t[1]) : [0.8, 0.8, 0.8];
      });
      let flat = null;
      if (big) {
        const byLight = [...edge].sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
        const band = byLight.slice(Math.floor(byLight.length * 0.5), Math.max(Math.floor(byLight.length * 0.5) + 1, Math.ceil(byLight.length * 0.85)));
        flat = [0, 1, 2].map((k) => band.reduce((sum, col) => sum + col[k], 0) / band.length);
      }
      if (big) {
        const first = flatFill.P.length / 3;
        for (let i = 0; i < loop.length; i++) {
          flatFill.P.push(...pts3[i]);
          flatFill.C.push(...flat);
        }
        for (const [a, b, d] of tris) flatFill.I.push(first + a, first + d, first + b);
        scanNodeForFill ??= doc.getRoot().listNodes().find((n) => n.getMesh() === mesh) ?? null;
      } else {
        for (let i = 0; i < loop.length; i++) {
          outPos.push(...pts3[i]);
          outCol.push(...edge[i]);
        }
        for (const [a, b, d] of tris) outIdx.push(base + a, base + d, base + b); // opposite winding to the boundary
      }
      filled++;
      if (big) filledFlat.push({ perimeter, at: c, facing: Math.abs(nn[1]) > 0.7 ? (c[1] > 1.5 ? "ceiling" : "floor") : "wall" });
      fillTris += tris.length;
    }

    if (outIdx.length) {
      const buffer = doc.getRoot().listBuffers()[0];
      const patch = doc
        .createPrimitive()
        .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(outPos)).setBuffer(buffer))
        .setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(new Float32Array(outCol)).setBuffer(buffer))
        .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(outIdx)).setBuffer(buffer))
        .setMaterial(doc.createMaterial("hole-fill").setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true));
      mesh.addPrimitive(patch);
    }
  }
}

// --- Backdrop shell ---------------------------------------------------------------------------------------------
let shellReport = "skipped";
if (flatFill.I.length) {
  const buffer = doc.getRoot().listBuffers()[0];
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(flatFill.P)).setBuffer(buffer))
    .setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(new Float32Array(flatFill.C)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(flatFill.I)).setBuffer(buffer))
    .setMaterial(doc.createMaterial("flat-hole-fill").setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true));
  const node = doc.createNode("flat-hole-fill").setMesh(doc.createMesh("flat-hole-fill").addPrimitive(prim)).setExtras({ doorwayVisualOnly: true });
  const parent = scanNodeForFill?.getParentNode();
  if (parent) parent.addChild(node);
  else (doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]).addChild(node);
  if (scanNodeForFill) node.setMatrix(scanNodeForFill.getMatrix());
}
if (SHELL && shellSources.length) shellReport = buildShell(shellSources);

function buildShell(sources) {
  const CELL = 0.2;
  // Every scanned triangle with its centroid, unit normal, area and texture colour at the centroid.
  const tris = [];
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], ua = [0, 0], ub = [0, 0], uc = [0, 0];
  for (const s of sources) {
    for (let t = 0; t < s.idx.length; t += 3) {
      s.pos.getElement(s.idx[t], a); s.pos.getElement(s.idx[t + 1], b); s.pos.getElement(s.idx[t + 2], c);
      const n = cross(sub(b, a), sub(c, a));
      const area = len(n) / 2;
      if (!area) continue;
      s.uv.getElement(s.idx[t], ua); s.uv.getElement(s.idx[t + 1], ub); s.uv.getElement(s.idx[t + 2], uc);
      tris.push({
        a: [...a], b: [...b], c: [...c],
        cy: (a[1] + b[1] + c[1]) / 3,
        ny: n[1] / (2 * area),
        area,
        uvc: [(ua[0] + ub[0] + uc[0]) / 3, (ua[1] + ub[1] + uc[1]) / 3],
        sample: s.sample,
      });
    }
  }
  // Floor: biggest up-facing surface in the lower half; ceiling: biggest down-facing surface above head height.
  const peak = (list) => {
    const bins = new Map();
    for (const t of list) bins.set(Math.round(t.cy / 0.02), (bins.get(Math.round(t.cy / 0.02)) ?? 0) + t.area);
    let best = null, bestA = -1;
    for (const [k, v] of bins) if (v > bestA) [best, bestA] = [k, v];
    return best === null ? null : best * 0.02;
  };
  const ys = tris.map((t) => t.cy).sort((p, q) => p - q);
  const mid = ys[Math.floor(ys.length / 2)];
  const floor = peak(tris.filter((t) => t.ny > 0.9 && t.cy < mid));
  const ceilingSeen = peak(tris.filter((t) => t.ny < -0.9 && t.cy > floor + 1.9));
  const ceiling = Math.max(floor + 2.4, ceilingSeen ?? floor + 2.8);

  // A lighter-than-median colour by brightness: gaps are mostly in well-lit open areas, and the
  // median of a scan surface is pulled down by shadows and dark grout.
  const median = (list, at = 0.65) => {
    if (!list.length) return null;
    const cols = list.slice(0, 4000).map((t) => t.sample(t.uvc[0], t.uvc[1]));
    cols.sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
    const band = cols.slice(Math.floor(cols.length * (at - 0.1)), Math.ceil(cols.length * (at + 0.1)));
    return [0, 1, 2].map((k) => band.reduce((s, c) => s + c[k], 0) / band.length);
  };
  const pick = (list) => list.sort(() => Math.random() - 0.5);
  const floorCol = median(pick(tris.filter((t) => t.ny > 0.9 && Math.abs(t.cy - floor) < 0.1))) ?? [0.6, 0.55, 0.5];
  const ceilCol = median(pick(tris.filter((t) => t.cy > floor + 2.0)), 0.75) ?? [0.85, 0.83, 0.78];
  const lowCol = median(pick(tris.filter((t) => Math.abs(t.ny) < 0.3 && t.cy > floor + 0.2 && t.cy < floor + 1.0))) ?? floorCol;
  const highCol = median(pick(tris.filter((t) => Math.abs(t.ny) < 0.3 && t.cy > floor + 1.4 && t.cy < floor + 2.2))) ?? ceilCol;
  // Local colours: the scan's average colour per metre of floor plan, for each kind of surface, so the
  // filler seen through a hole in a cream wall is cream and through a hole in light tiles is light.
  // (One colour for the whole venue made every hole outline stand out as a dark shard.)
  // --local: the size (metres) of the squares the scan's colours are averaged over. Smaller follows
  // shading along a wall more closely; too small and a square has too few samples to trust.
  const LOCAL = flag("local", 1.0);
  const local = { floor: new Map(), low: new Map(), high: new Map(), ceil: new Map() };
  const kindOf = (t) =>
    t.ny > 0.8 && Math.abs(t.cy - floor) < 0.12 ? "floor"
    : Math.abs(t.ny) < 0.3 && t.cy > floor + 0.15 && t.cy < floor + 1.05 ? "low"
    : Math.abs(t.ny) < 0.3 && t.cy >= floor + 1.05 && t.cy < floor + 2.3 ? "high"
    : t.cy > floor + 2.0 ? "ceil" : null;
  for (const t of tris) {
    const kind = kindOf(t);
    if (!kind) continue;
    const key = `${Math.floor((t.a[0] + t.b[0] + t.c[0]) / 3 / LOCAL)},${Math.floor((t.a[2] + t.b[2] + t.c[2]) / 3 / LOCAL)}`;
    const list = local[kind].get(key) ?? [];
    // A few hundred samples per cell are plenty; keep an even spread of them.
    if (list.length < 400 || Math.random() < 400 / (list.length + 1)) {
      const col = t.sample(t.uvc[0], t.uvc[1]);
      if (list.length < 400) list.push(col);
      else list[Math.floor(Math.random() * 400)] = col;
    }
    local[kind].set(key, list);
  }
  // The surface's own colour rather than its average: shadows, grout and door frames pull an average
  // down, so take the band around a brightness percentile (lighter for walls and ceiling).
  const AT = { floor: TONE[0], low: TONE[1], high: TONE[2], ceil: TONE[3] };
  const pickColour = (kind, cols) => {
    const sorted = [...cols].sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
    const lo = Math.floor(sorted.length * (AT[kind] - 0.15)), hi = Math.max(lo + 1, Math.ceil(sorted.length * (AT[kind] + 0.15)));
    const band = sorted.slice(lo, hi);
    return [0, 1, 2].map((k) => band.reduce((sum, c) => sum + c[k], 0) / band.length);
  };
  /** A cell's colour for that kind: the nearest cells that have some, searching rings outward up to 3 m. */
  const cellMemo = new Map();
  const cellCol = (kind, cx, cz, fallback) => {
    const key = `${kind} ${cx},${cz}`;
    if (!cellMemo.has(key)) cellMemo.set(key, nearestCol(kind, cx, cz) ?? fallback);
    return cellMemo.get(key);
  };
  /** Colour at a point, blended between the four nearest cell centres so it changes smoothly. */
  const colAt = (kind, x, z, fallback) => {
    const gx = x / LOCAL - 0.5, gz = z / LOCAL - 0.5;
    const cx = Math.floor(gx), cz = Math.floor(gz), tx = gx - cx, tz = gz - cz;
    const c00 = cellCol(kind, cx, cz, fallback), c10 = cellCol(kind, cx + 1, cz, fallback);
    const c01 = cellCol(kind, cx, cz + 1, fallback), c11 = cellCol(kind, cx + 1, cz + 1, fallback);
    return [0, 1, 2].map((k) => (c00[k] * (1 - tx) + c10[k] * tx) * (1 - tz) + (c01[k] * (1 - tx) + c11[k] * tx) * tz);
  };
  const nearestCol = (kind, cx, cz) => {
    for (let r = 0; r <= 3; r++) {
      const cols = [];
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const a = local[kind].get(`${cx + dx},${cz + dz}`);
          if (a) cols.push(...a);
        }
      if (cols.length >= 12) return pickColour(kind, cols);
    }
    return null;
  };

  // Footprint on a 20 cm grid of everything scanned at room height (floor, walls, furniture, stairs),
  // with the lowest and highest scanned point per cell. The shell goes below the lowest point, above
  // the highest and outside the footprint, so it can never cover a scanned surface.
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const t of tris) for (const p of [t.a, t.b, t.c]) {
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
  }
  // Floor patches in venue.json may reach beyond the scan (a corridor modelled separately): the plan must cover them too.
  // (Assumes the venue places the scan without turning it, as every venue so far does.)
  if (venuePath) {
    const venue = JSON.parse(readFileSync(venuePath, "utf8")), at = venue.collider?.position ?? [0, 0, 0], k = venue.collider?.scale ?? 1;
    for (const p of venue.walkableFloor ? [].concat(venue.walkableFloor) : []) {
      minX = Math.min(minX, (p.position[0] - p.size[0] / 2 - at[0]) / k); maxX = Math.max(maxX, (p.position[0] + p.size[0] / 2 - at[0]) / k);
      minZ = Math.min(minZ, (p.position[2] - p.size[1] / 2 - at[2]) / k); maxZ = Math.max(maxZ, (p.position[2] + p.size[1] / 2 - at[2]) / k);
    }
  }
  minX -= 1.5; minZ -= 1.5; maxX += 1.5; maxZ += 1.5;
  const W = Math.ceil((maxX - minX) / CELL), H = Math.ceil((maxZ - minZ) / CELL);
  const seen = new Uint8Array(W * H);
  const lo = new Float32Array(W * H).fill(Infinity), hi = new Float32Array(W * H).fill(-Infinity);
  const cellOf = (x, z) => Math.floor((z - minZ) / CELL) * W + Math.floor((x - minX) / CELL);
  const paint = (t) => {
    // Sample points across the triangle so big triangles cover every cell under them.
    const steps = Math.max(1, Math.ceil(Math.max(len(sub(t.b, t.a)), len(sub(t.c, t.a)), len(sub(t.c, t.b))) / (CELL / 2)));
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps - i; j++) {
        const u = i / steps, v = j / steps;
        const y = t.a[1] + u * (t.b[1] - t.a[1]) + v * (t.c[1] - t.a[1]);
        const o = cellOf(t.a[0] + u * (t.b[0] - t.a[0]) + v * (t.c[0] - t.a[0]), t.a[2] + u * (t.b[2] - t.a[2]) + v * (t.c[2] - t.a[2]));
        if (y < floor + 2.2) seen[o] = 1;
        lo[o] = Math.min(lo[o], y);
        hi[o] = Math.max(hi[o], y);
      }
  };
  for (const t of tris) if (t.cy > floor - 4 && t.cy < floor + 4) paint(t);
  for (const t of rebuiltTris) paint(t);
  // Floor patches from venue.json (venue coordinates → this file's coordinates) count as scanned floor.
  if (venuePath) {
    const venue = JSON.parse(readFileSync(venuePath, "utf8"));
    const t = venue.collider ?? {};
    const toVenue = new THREE.Matrix4().compose(
      new THREE.Vector3(...(t.position ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(t.rotation ?? [0, 0, 0]).map(THREE.MathUtils.degToRad))),
      new THREE.Vector3().setScalar(t.scale ?? 1),
    );
    const toFile = toVenue.clone().invert();
    for (const p of venue.walkableFloor ? [].concat(venue.walkableFloor) : []) {
      for (let x = p.position[0] - p.size[0] / 2; x <= p.position[0] + p.size[0] / 2; x += CELL / 2)
        for (let z = p.position[2] - p.size[1] / 2; z <= p.position[2] + p.size[1] / 2; z += CELL / 2) {
          const q = new THREE.Vector3(x, 0, z).applyMatrix4(toFile);
          seen[cellOf(q.x, q.z)] = 1;
        }
    }
  }
  const morph = (src, grow) => {
    const out = new Uint8Array(W * H);
    for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
      const o = z * W + x;
      const n = [src[o], src[o - 1], src[o + 1], src[o - W], src[o + W]];
      out[o] = grow ? (n.some(Boolean) ? 1 : 0) : (n.every(Boolean) ? 1 : 0);
    }
    return out;
  };
  // Close gaps up to 40 cm, fill enclosed holes, then grow 40 cm so the walls stand clear of the scan.
  let plan = seen;
  for (let k = 0; k < 2; k++) plan = morph(plan, true);
  for (let k = 0; k < 2; k++) plan = morph(plan, false);
  const outside = new Uint8Array(W * H);
  const stack = [0];
  outside[0] = 1;
  while (stack.length) {
    const o = stack.pop();
    const x = o % W, z = (o - x) / W;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const n = nz * W + nx;
      if (!outside[n] && !plan[n]) { outside[n] = 1; stack.push(n); }
    }
  }
  for (let i = 0; i < W * H; i++) if (!outside[i] || seen[i]) plan[i] = 1;
  for (let k = 0; k < SHELL_MARGIN; k++) plan = morph(plan, true);

  // Geometry: a floor and ceiling quad per cell at that cell's safe height, walls along the outline.
  // Floor and walls are solid (you can't fall through a floor gap or walk out through a wall gap);
  // the ceiling is for looks only.
  const solid = { P: [], C: [], I: [] }, lid = { P: [], C: [], I: [] };
  const floorPic = { P: [], U: [], I: [] }, ceilingPic = { P: [], U: [], I: [] };
  if (CEILING_TURN !== null) {
    // seen from below, facing (cos, sin): right is (sin, -cos); glTF's v runs down the picture
    const c = Math.cos(CEILING_TURN), sn = Math.sin(CEILING_TURN), [ox, oz] = CEILING_ORIGIN;
    ceilingPic.uv = (p) => [((p[0] - ox) * sn - (p[2] - oz) * c) / CEILING_TILE[0] + 0.5, 0.5 - ((p[0] - ox) * c + (p[2] - oz) * sn) / CEILING_TILE[1]];
  }
  if (FLOOR_TURN !== null) {
    // seen from above, facing (cos, sin): right is (-sin, cos)
    const c = Math.cos(FLOOR_TURN), sn = Math.sin(FLOOR_TURN), [ox, oz] = FLOOR_ORIGIN;
    floorPic.uv = (p) => [(-(p[0] - ox) * sn + (p[2] - oz) * c) / FLOOR_TILE[0] + 0.5, 0.5 - ((p[0] - ox) * c + (p[2] - oz) * sn) / FLOOR_TILE[1]];
  }
  const pquad = (into, tile, p0, p1, p2, p3) => {
    const base = into.P.length / 3;
    into.P.push(...p0, ...p1, ...p2, ...p3);
    for (const p of [p0, p1, p2, p3]) into.U.push(...(into.uv ? into.uv(p) : [p[0] / tile[0], p[2] / tile[1]]));
    into.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  // One colour per corner, looked up where the corner is, so neighbouring pieces share colours along
  // their edges and blend into each other instead of meeting at a hard seam.
  const quad = (into, p0, p1, p2, p3, c0, c1 = c0, c2 = c1, c3 = c0) => {
    const base = into.P.length / 3;
    into.P.push(...p0, ...p1, ...p2, ...p3);
    into.C.push(...c0, ...c1, ...c2, ...c3);
    into.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const X = (x) => minX + x * CELL, Z = (z) => minZ + z * CELL;
  // Neighbourhood min/max so a slab never pokes through a sloped surface next to its cell.
  const near = (arr, o, f) => {
    let v = arr[o];
    for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (Number.isFinite(arr[o + d])) v = f(v, arr[o + d]);
    return v;
  };
  let cells = 0, wallEdges = 0, top = -Infinity;
  const floorY = new Float32Array(W * H).fill(NaN);
  for (let i = 0; i < W * H; i++) if (plan[i] && Number.isFinite(hi[i])) top = Math.max(top, Math.min(hi[i], floor + 4));
  const roof = Math.max(ceiling + 0.06, Math.min(top + 0.05, floor + 4));
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    const o = z * W + x;
    if (!plan[o]) continue;
    cells++;
    const high = near(hi, o, Math.max);
    // Floor: just under this cell's lowest scanned point, but never more than 25 cm below the floor,
    // so a walker who steps into a gap lands on it and can walk on. Only cells where the scan really
    // goes down (a stairwell) get a deep floor.
    const own = lo[o];
    const isDeep = (i) => Number.isFinite(lo[i]) && lo[i] < floor - 0.3;
    const deep = isDeep(o) && [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1].filter((d) => isDeep(o + d)).length >= 5;
    const fy = FLAT_FLOOR ? floor - SHELL_FLOOR_DEPTH : deep ? own - 0.05 : Math.max(floor - 0.25, Math.min(floor - SHELL_FLOOR_DEPTH, Number.isFinite(own) ? own - Math.min(0.05, SHELL_FLOOR_DEPTH) : Infinity));
    const cy = ceilingZoneAt(X(x + 0.5), Z(z + 0.5)) ?? (FLAT_CEILING ? ceiling + 0.12 : Math.max(ceiling + 0.06, Number.isFinite(high) ? Math.min(high + 0.05, roof) : -Infinity));
    // Wound to face up, so it is walkable floor to the routing as well.
    const f = (xx, zz) => colAt("floor", X(xx), Z(zz), floorCol), c = (xx, zz) => colAt("ceil", X(xx), Z(zz), ceilCol);
    if (FLOOR_IMAGE) pquad(floorPic, FLOOR_TILE, [X(x), fy, Z(z)], [X(x), fy, Z(z + 1)], [X(x + 1), fy, Z(z + 1)], [X(x + 1), fy, Z(z)]);
    else quad(solid, [X(x), fy, Z(z)], [X(x), fy, Z(z + 1)], [X(x + 1), fy, Z(z + 1)], [X(x + 1), fy, Z(z)], f(x, z), f(x, z + 1), f(x + 1, z + 1), f(x + 1, z));
    floorY[o] = fy;
    if (CEILING_IMAGE) pquad(ceilingPic, CEILING_TILE, [X(x), cy, Z(z)], [X(x + 1), cy, Z(z)], [X(x + 1), cy, Z(z + 1)], [X(x), cy, Z(z + 1)]);
    else quad(lid, [X(x), cy, Z(z)], [X(x + 1), cy, Z(z)], [X(x + 1), cy, Z(z + 1)], [X(x), cy, Z(z + 1)], c(x, z), c(x + 1, z), c(x + 1, z + 1), c(x, z + 1));
  }
  // Risers: where two neighbouring floor cells sit at different heights, close the step between them,
  // so the background doesn't show through as a zigzag slit along the edge of the scanned floor.
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    const o = z * W + x, a = floorY[o];
    if (Number.isNaN(a)) continue;
    const f = (xx, zz) => colAt("floor", X(xx), Z(zz), floorCol);
    const b = floorY[o + 1], c = floorY[o + W];
    if (!Number.isNaN(b) && Math.abs(a - b) > 0.002) {
      const p = [[X(x + 1), a, Z(z)], [X(x + 1), a, Z(z + 1)], [X(x + 1), b, Z(z + 1)], [X(x + 1), b, Z(z)]];
      quad(solid, ...p, f(x + 1, z), f(x + 1, z + 1)); quad(solid, ...[...p].reverse(), f(x + 1, z), f(x + 1, z + 1));
    }
    if (!Number.isNaN(c) && Math.abs(a - c) > 0.002) {
      const p = [[X(x), a, Z(z + 1)], [X(x + 1), a, Z(z + 1)], [X(x + 1), c, Z(z + 1)], [X(x), c, Z(z + 1)]];
      quad(solid, ...p, f(x, z + 1), f(x + 1, z + 1)); quad(solid, ...[...p].reverse(), f(x, z + 1), f(x + 1, z + 1));
    }
  }
  const TILE = floor + 1.05;
  const base = Math.min(floor - 0.08, ...Array.from(lo).filter(Number.isFinite).map((v) => v - 0.05));
  // Walls follow the outline of the footprint: trace its edges into loops (grid corners, footprint
  // on the left), straighten them (Douglas-Peucker, 25 cm) so diagonals don't come out as steps.
  // A corner where two parts of the footprint touch diagonally has two edges leaving it, so each
  // corner keeps a list.
  const nextEdge = new Map();
  const addEdge = (from, to) => (nextEdge.get(from) ?? nextEdge.set(from, []).get(from)).push(to);
  const corner = (x, z) => z * (W + 1) + x;
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    if (!plan[z * W + x]) continue;
    if (!plan[(z - 1) * W + x]) addEdge(corner(x + 1, z), corner(x, z)); // north edge, walked west
    if (!plan[(z + 1) * W + x]) addEdge(corner(x, z + 1), corner(x + 1, z + 1)); // south edge, walked east
    if (!plan[z * W + x - 1]) addEdge(corner(x, z), corner(x, z + 1)); // west edge, walked south
    if (!plan[z * W + x + 1]) addEdge(corner(x + 1, z + 1), corner(x + 1, z)); // east edge, walked north
  }
  const toXZ = (c) => [X(c % (W + 1)), Z(Math.floor(c / (W + 1)))];
  const simplify = (pts, tol) => {
    if (pts.length < 3) return pts;
    const [a0, b0] = [pts[0], pts[pts.length - 1]];
    let far = -1, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      const dx = b0[0] - a0[0], dz = b0[1] - a0[1];
      const l = Math.hypot(dx, dz) || 1e-9;
      const d = Math.abs(dz * (p[0] - a0[0]) - dx * (p[1] - a0[1])) / l;
      if (d > far) [far, idx] = [d, i];
    }
    if (far <= tol) return [a0, b0];
    return [...simplify(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplify(pts.slice(idx), tol)];
  };
  // Every corner has as many edges arriving as leaving, so following unused edges from a corner
  // always comes back to it: each walk is a closed loop.
  for (const start of nextEdge.keys()) while (nextEdge.get(start).length) {
    const loop = [];
    let c = start;
    do {
      loop.push(toXZ(c));
      c = nextEdge.get(c).pop();
    } while (c !== undefined && c !== start);
    if (c === undefined || loop.length < 3) continue;
    // Split the closed loop at its first point and its farthest point, simplify both halves.
    let farI = 0, farD = -1;
    loop.forEach((p, i) => {
      const d = Math.hypot(p[0] - loop[0][0], p[1] - loop[0][1]);
      if (d > farD) [farD, farI] = [d, i];
    });
    const ring = [...simplify(loop.slice(0, farI + 1), SHELL_SMOOTH).slice(0, -1), ...simplify([...loop.slice(farI), loop[0]], SHELL_SMOOTH).slice(0, -1)];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      wallEdges++;
      // Long straight runs get split so their colour can follow the walls beside them.
      const steps = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / LOCAL));
      for (let k = 0; k < steps; k++) {
        const a = [p[0] + ((q[0] - p[0]) * k) / steps, p[1] + ((q[1] - p[1]) * k) / steps];
        const b = [p[0] + ((q[0] - p[0]) * (k + 1)) / steps, p[1] + ((q[1] - p[1]) * (k + 1)) / steps];
        const lowKind = PLAIN_WALLS ? "high" : "low";
        const la = colAt(lowKind, a[0], a[1], PLAIN_WALLS ? highCol : lowCol), lb = colAt(lowKind, b[0], b[1], PLAIN_WALLS ? highCol : lowCol);
        const ha = colAt("high", a[0], a[1], highCol), hb = colAt("high", b[0], b[1], highCol);
        quad(solid, [a[0], base, a[1]], [b[0], base, b[1]], [b[0], TILE, b[1]], [a[0], TILE, a[1]], la, lb, lb, la);
        quad(solid, [a[0], TILE, a[1]], [b[0], TILE, b[1]], [b[0], roof, b[1]], [a[0], roof, a[1]], ha, hb, hb, ha);
      }
    }
  }
  for (const [x0, z0, x1, z1, y0, y1, r, g, b] of PANELS) {
    const fixed = Number.isFinite(b) ? [r, g, b].map((v) => srgbToLinear(v / 255)) : null;
    if (y0 === y1) {
      const kind = y0 < floor + 1 ? "floor" : "ceil", fallback = kind === "floor" ? floorCol : ceilCol;
      const col = (x, z) => fixed ?? colAt(kind, x, z, fallback);
      const nx = Math.max(1, Math.round(Math.abs(x1 - x0) / 0.5)), nz = Math.max(1, Math.round(Math.abs(z1 - z0) / 0.5));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const ax = x0 + ((x1 - x0) * i) / nx, bx = x0 + ((x1 - x0) * (i + 1)) / nx, az = z0 + ((z1 - z0) * j) / nz, bz = z0 + ((z1 - z0) * (j + 1)) / nz;
        quad(lid, [ax, y0, az], [ax, y0, bz], [bx, y0, bz], [bx, y0, az], col(ax, az), col(ax, bz), col(bx, bz), col(bx, az));
      }
      continue;
    }
    // In pieces of about half a metre, each coloured where it stands, so shading carries across the panel.
    const across = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.5)), up = Math.max(1, Math.round((y1 - y0) / 0.5));
    const col = (x, y, z) => fixed ?? (y < floor + 1.05 ? colAt("low", x, z, lowCol) : colAt("high", x, z, highCol));
    for (let i = 0; i < across; i++) for (let j = 0; j < up; j++) {
      const ax = x0 + ((x1 - x0) * i) / across, az = z0 + ((z1 - z0) * i) / across, bx = x0 + ((x1 - x0) * (i + 1)) / across, bz = z0 + ((z1 - z0) * (i + 1)) / across;
      const ya = y0 + ((y1 - y0) * j) / up, yb = y0 + ((y1 - y0) * (j + 1)) / up;
      quad(lid, [ax, ya, az], [bx, ya, bz], [bx, yb, bz], [ax, yb, az], col(ax, ya, az), col(bx, ya, bz), col(bx, yb, bz), col(ax, yb, az));
    }
  }
  const buffer = doc.getRoot().listBuffers()[0];
  const material = doc.createMaterial("backdrop-shell").setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true);
  // Same parent and transform as the scan.
  const scanNode = doc.getRoot().listNodes().find((n) => n.getMesh() === sources[0].mesh);
  const addNode = (name, part, extras) => {
    const prim = doc
      .createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(part.P)).setBuffer(buffer))
      .setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(new Float32Array(part.C)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(part.I)).setBuffer(buffer))
      .setMaterial(material);
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setExtras(extras);
    const parent = scanNode?.getParentNode();
    if (parent) parent.addChild(node);
    else (doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]).addChild(node);
    if (scanNode) node.setMatrix(scanNode.getMatrix());
  };
  // keepInCollider: cleanup zones in venue.json must not delete the filler floor.
  addNode("backdrop-floor-walls", solid, { keepInCollider: true });
  if (lid.P.length) addNode("backdrop-ceiling", lid, { doorwayVisualOnly: true });
  const addPicture = (name, part, file, extras) => {
    if (!part.P.length) return;
    const texture = doc.createTexture(name).setImage(readFileSync(file)).setMimeType(file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
    const prim = doc
      .createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(part.P)).setBuffer(buffer))
      .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(part.U)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(part.I)).setBuffer(buffer))
      .setMaterial(doc.createMaterial(name).setBaseColorTexture(texture).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true));
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setExtras(extras);
    const parent = scanNode?.getParentNode();
    if (parent) parent.addChild(node);
    else (doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]).addChild(node);
    if (scanNode) node.setMatrix(scanNode.getMatrix());
  };
  addPicture("backdrop-floor", floorPic, FLOOR_IMAGE, { keepInCollider: true });
  addPicture("backdrop-ceiling", ceilingPic, CEILING_IMAGE, { doorwayVisualOnly: true });
  return `${(cells * CELL * CELL).toFixed(0)} m² of floor and ceiling, ${wallEdges} wall segments, floor y ${floor.toFixed(2)}, ceiling y ${ceiling.toFixed(2)}`;
}

await io.write(output, doc);
skipped.sort((a, b) => b - a);
console.log(`Loose pieces removed: ${removedPieces} (${removedTris.toLocaleString()} triangles under ${MIN_PIECE} m² each)`);
console.log(`Holes filled:        ${filled} (${fillTris.toLocaleString()} new triangles, perimeter up to ${MAX_HOLE} m)`);
if (FLAT_HOLES) {
  console.log(`Flat holes closed:   ${filledFlat.length} bigger ones`);
  for (const h of filledFlat.sort((a, b) => b.perimeter - a.perimeter)) console.log(`  · ${h.perimeter.toFixed(1)} m around, ${h.facing} at (${h.at.map((v) => v.toFixed(2)).join(", ")})`);
}
console.log(`Left open:           ${skipped.length} larger openings; biggest perimeters ${skipped.slice(0, 5).map((p) => p.toFixed(1) + " m").join(", ")}`);
console.log(`Backdrop shell:      ${shellReport}`);
