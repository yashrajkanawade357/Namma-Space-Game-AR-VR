// Put a modelled, lit venue together as one .glb.
//   node assemble-lit.mjs <repo> <dir with manifest.json, <group>.bin, lm-<group>.jpg> <textures dir> <out.glb> [--groups=a,b] [--push=0.03] [--skins] [--collider-only=a,b] [--visual-only=a,b] [--show=m1,m2] [--without=m1,m2]
// Each surface keeps its own repeating picture (first set of texture coordinates) and, where the light was baked, a "light
// picture" laid over it through the second set. glTF has no slot for baked light, so it rides in the occlusion slot; the viewer
// (src/scene/VenueScene.tsx) reads it from there and multiplies it over the picture.
import { pathToFileURL } from "node:url"; import path from "node:path"; import { createRequire } from "node:module"; import { readFileSync, existsSync } from "node:fs";
const [repo, dir, textures, out, ...options] = process.argv.slice(2);
// --groups=a,b,c keeps only those groups; --push=0.03 moves every surface that far back along its own facing direction, for a
// shell that stands just behind a scan and shows only through the scan's holes.
const option = (name) => options.find((o) => o.startsWith(`--${name}=`))?.split("=")[1];
const only = option("groups")?.split(","), push = Number(option("push") ?? 0);
// --skins: a group that has a skin-<group>.jpg (the scans' pictures laid onto it, blender/auditorium.py in "skin" mode) wears that one
// picture, on the light picture's layout, in place of its textures and baked light.
const skins = options.includes("--skins");
// --collider-only=a,b: those groups are kept for walking and routing but not drawn (the viewer hides objects marked
// doorwayColliderOnly), for a venue that shows something else in their place, such as the scans' own seats.
const colliderOnly = option("collider-only")?.split(",") ?? [];
// --visual-only=a,b: those groups are shown but left out of collision (door leaves a visitor walks through).
const visualOnly = option("visual-only")?.split(",") ?? [];
// --without=m1,m2: surfaces of those materials are left out (the scan venue drops the modelled floor hatches, whose dark wood
// would sit as patches on the scanned floor).
const without = option("without")?.split(",") ?? [];
// --show=m1,m2: in a collider-only group, surfaces of those materials are shown all the same (the scan venue shows the modelled
// stage curtains, which every capture smeared).
const show = option("show")?.split(",") ?? [];
const req = createRequire(path.join(repo, "package.json")); const imp = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO, Document } = await imp("@gltf-transform/core"); const { KHRMaterialsUnlit } = await imp("@gltf-transform/extensions");
const man = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"));
const doc = new Document(); const buffer = doc.createBuffer(); const scene = doc.createScene("auditorium"); const unlit = doc.createExtension(KHRMaterialsUnlit);
const pictures = new Map();
const picture = (file) => { if (!pictures.has(file)) pictures.set(file, doc.createTexture(path.basename(file, ".jpg")).setImage(new Uint8Array(readFileSync(file))).setMimeType("image/jpeg")); return pictures.get(file); };
let surfaces = 0;
for (const g of man.groups) {
  if (only && !only.includes(g.name)) continue;
  const raw = readFileSync(path.join(dir, g.name + ".bin")); const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const n = g.vertices, v = new Float32Array(bytes, 0, n * 10), idx = new Uint32Array(bytes, n * 40);
  const col = (from, size) => { const a = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) a[i * size + k] = v[i * 10 + from + k]; return a; };
  const acc = (name, type, arr) => doc.createAccessor(g.name + "-" + name).setType(type).setArray(arr).setBuffer(buffer);
  if (push) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) v[i * 10 + k] -= v[i * 10 + 3 + k] * push;
  const pos = acc("position", "VEC3", col(0, 3)), nor = acc("normal", "VEC3", col(3, 3)), uv0 = acc("uv", "VEC2", col(6, 2)), uv1 = acc("light-uv", "VEC2", col(8, 2));
  const lightFile = path.join(dir, `lm-${g.name}.jpg`), lit = g.lit && existsSync(lightFile); const mesh = doc.createMesh(g.name); const shown = colliderOnly.includes(g.name) ? doc.createMesh(g.name + "-shown") : null;
  const skinFile = path.join(dir, `skin-${g.name}.jpg`), skinned = skins && g.lit && existsSync(skinFile);
  const skin = skinned ? doc.createMaterial(`${g.name} (scan picture)`).setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(true).setBaseColorTexture(picture(skinFile)) : null;
  for (const p of g.prims) {
    if (without.includes(p.material)) continue;
    if (skinned && !man.materials[p.material].glow) {
      mesh.addPrimitive(doc.createPrimitive().setAttribute("POSITION", pos).setAttribute("NORMAL", nor).setAttribute("TEXCOORD_0", uv1).setMaterial(skin)
        .setIndices(doc.createAccessor(g.name + "-" + p.material + "-indices").setType("SCALAR").setArray(idx.slice(p.start, p.start + p.count)).setBuffer(buffer)));
      surfaces += p.count / 3; continue;
    }
    const spec = man.materials[p.material]; const mat = doc.createMaterial(`${p.material} (${g.name})`).setBaseColorFactor([...spec.color, 1]).setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(true);
    if (spec.texture) mat.setBaseColorTexture(picture(path.join(textures, spec.texture)));
    if (lit && !spec.glow) { mat.setOcclusionTexture(picture(lightFile)); mat.getOcclusionTextureInfo().setTexCoord(1); } else mat.setExtension("KHR_materials_unlit", unlit.createUnlit());
    const prim = doc.createPrimitive().setAttribute("POSITION", pos).setAttribute("NORMAL", nor).setAttribute("TEXCOORD_0", uv0).setMaterial(mat)
      .setIndices(doc.createAccessor(g.name + "-" + p.material + "-indices").setType("SCALAR").setArray(idx.slice(p.start, p.start + p.count)).setBuffer(buffer));
    if (lit) prim.setAttribute("TEXCOORD_1", uv1);
    (shown && show.includes(p.material) ? shown : mesh).addPrimitive(prim); surfaces += p.count / 3;
  }
  if (shown?.listPrimitives().length) scene.addChild(doc.createNode(g.name + "-shown").setMesh(shown));
  const node = doc.createNode(g.name).setMesh(mesh); if (colliderOnly.includes(g.name)) node.setExtras({ doorwayColliderOnly: true }); if (visualOnly.includes(g.name)) node.setExtras({ doorwayVisualOnly: true });
  scene.addChild(node);
}
await new NodeIO().registerExtensions([KHRMaterialsUnlit]).write(out, doc);
console.log(`${out}: ${scene.listChildren().length} groups, ${surfaces} triangles, ${pictures.size} pictures`);
