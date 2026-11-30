// Rebuild the delivery asset without altering positions, triangles or UV seams.
// The original rescan remains available for future editing.
import { NodeIO } from '@gltf-transform/core';
import { dedup, weld, prune } from '@gltf-transform/functions';
import sharp from 'sharp';
import { statSync } from 'node:fs';

const base = 'public/venues/friend-living-room/';
const source = base + 'friend-living-room-sofa-rescan.glb';
const output = base + 'friend-living-room-web.glb';
const io = new NodeIO();
const doc = await io.read(source);
// VenueScene uses unlit MeshBasicMaterial for baked textures/vertex colours.
// Per-face lighting normals/tangents are unused there and prevent shared vertices.
for (const mesh of doc.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
  if (primitive.getMaterial()?.getBaseColorTexture() || primitive.getAttribute('COLOR_0')) {
    primitive.setAttribute('NORMAL', null);
    primitive.setAttribute('TANGENT', null);
  }
}
await doc.transform(dedup(), weld(), prune());
for (const texture of doc.getRoot().listTextures()) {
  const bytes = texture.getImage();
  if (!bytes) continue;
  // Four-kilopixel textures retain readable scan detail with much lower GPU memory use.
  const image = sharp(bytes).resize({ width: 4096, height: 4096, fit: 'inside', withoutEnlargement: true });
  const { hasAlpha } = await sharp(bytes).metadata();
  texture.setImage(await (hasAlpha ? image.png() : image.jpeg({ quality: 85, mozjpeg: true })).toBuffer());
  texture.setMimeType(hasAlpha ? 'image/png' : 'image/jpeg');
}
await io.write(output, doc);
console.log(`${(statSync(source).size / 1e6).toFixed(1)} MB -> ${(statSync(output).size / 1e6).toFixed(1)} MB`);
