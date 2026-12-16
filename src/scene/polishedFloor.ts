import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

/**
 * A polished floor: the rebuilt floor of a scan (the `backdrop-floor` mesh from pipeline/fill-holes.mjs), or a
 * modelled room's flat floor named in its venue.json, drawn with a live mirror image of the room mixed into its tile picture.
 *
 * Vitrified tile is glossy, and in a walkthrough it is the reflections of the lights, walls and doors
 * that make the floor read as a floor. A flat picture cannot show them because they move with the viewer,
 * so the room is rendered a second time from below the floor and laid over the tiles: faint when looking
 * straight down, strong at a glancing angle, slightly blurred, which is how a real polished floor behaves.
 */
const vertexShader = /* glsl */ `
  uniform mat4 textureMatrix;
  attribute vec2 uv1;
  varying vec4 vMirror;
  varying vec2 vTile;
  varying vec2 vLight;
  varying vec3 vWorld;
  void main() {
    vMirror = textureMatrix * vec4(position, 1.0);
    vTile = uv;
    vLight = uv1;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 color;
  uniform sampler2D tDiffuse;
  uniform sampler2D tTile;
  uniform sampler2D tLight;
  uniform float lightRange;
  uniform float gloss;
  uniform vec2 texel;
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying vec4 vMirror;
  varying vec2 vTile;
  varying vec2 vLight;
  varying vec3 vWorld;
  void main() {
    vec3 tile = texture2D(tTile, vTile).rgb;
    // A modelled floor's baked light, laid over its planks (lightRange is 0 for a scan, whose picture is already lit).
    if (lightRange > 0.0) tile *= texture2D(tLight, vLight).rgb * lightRange;
    vec3 toEye = cameraPosition - vWorld;
    float distance = length(toEye);
    // The mirror image, softened: a real tile's micro-texture spreads the reflection a little.
    vec2 p = vMirror.xy / vMirror.w;
    float spread = 1.5 + 2.5 * clamp(distance / 8.0, 0.0, 1.0);
    vec3 mirror = vec3(0.0);
    for (int i = -1; i <= 1; i++) {
      for (int j = -1; j <= 1; j++) {
        float w = (i == 0 && j == 0) ? 0.28 : ((i == 0 || j == 0) ? 0.12 : 0.06);
        mirror += w * texture2D(tDiffuse, p + texel * spread * vec2(float(i), float(j))).rgb;
      }
    }
    // Faint from straight above, strong at a glancing angle (Fresnel).
    float facing = clamp(toEye.y / distance, 0.0, 1.0);
    float amount = gloss * (0.18 + 0.82 * pow(1.0 - facing, 2.2));
    vec3 lit = mix(tile, mirror * color, amount);
    float fog = clamp((distance - fogNear) / (fogFar - fogNear), 0.0, 1.0);
    gl_FragColor = vec4(mix(lit, fogColor, fog), 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Swaps the scan's rebuilt floor for a polished one. `gloss` is how mirror-like it is at a glancing
 * angle (0 to 1; polished tile is about 0.5). Returns false when the model has no rebuilt floor.
 */
export function polishFloor(
  source: THREE.Object3D,
  gloss: number,
  fog: { color: THREE.ColorRepresentation; near: number; far: number },
  meshName = "backdrop-floor",
): boolean {
  let floor: THREE.Mesh | null = null;
  source.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj.name === meshName) floor = obj as THREE.Mesh;
  });
  const mesh = floor as THREE.Mesh | null;
  const shown = mesh && (([] as THREE.Material[]).concat(mesh.material)[0] as THREE.MeshBasicMaterial);
  const tile = shown && shown.map;
  const light = shown ? shown.lightMap : null;
  if (!mesh || !tile || !mesh.parent) return false;

  // The mirror helper wants its surface in the local XY plane facing +Z: lay the floor down that way,
  // then stand the helper back up where the floor was.
  const geometry = mesh.geometry.clone();
  mesh.updateMatrix();
  geometry.applyMatrix4(mesh.matrix);
  geometry.computeBoundingBox();
  const level = geometry.boundingBox!.max.y;
  geometry.translate(0, -level, 0);
  geometry.rotateX(Math.PI / 2);

  const size = 1024;
  const mirror = new Reflector(geometry, {
    textureWidth: size,
    textureHeight: size,
    clipBias: 0.003,
    color: 0xffffff,
    shader: {
      name: "PolishedFloor",
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        tTile: { value: tile },
        tLight: { value: light },
        lightRange: { value: light ? shown!.lightMapIntensity / Math.PI : 0 },
        gloss: { value: gloss },
        texel: { value: new THREE.Vector2(1 / size, 1 / size) },
        fogColor: { value: new THREE.Color(fog.color) },
        fogNear: { value: fog.near },
        fogFar: { value: fog.far },
      },
      vertexShader,
      fragmentShader,
    },
  });
  (mirror.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
  mirror.name = "polished-floor";
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = level;
  mesh.parent.add(mirror);
  mesh.visible = false;
  return true;
}
