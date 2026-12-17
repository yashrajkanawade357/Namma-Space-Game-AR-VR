import { cue, rememberVoice, speak } from "../nav/voice";
import { along, nearestPlace, railStep, rest, steadyHeading, turnBetween } from "./locate";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadVenue, venueIdFromUrl } from "../venue/loadVenue";
import { loadPois } from "../poi/loadPois";
import type { Poi } from "../poi/types";
import type { VenueConfig } from "../venue/types";
import { buildCollider, sliceCollider, type FloorSlice } from "../scene/collider";
import { venueExtras } from "../scene/venueExtras";
import { buildNavWorldFromCollider, findRoute, polylineLength, snapToFloor, type NavWorld, type Point } from "../nav/navmesh";
import { ARRIVE_RADIUS, etaLabel, nextInstruction } from "../nav/guidance";
import "../index.css";
import "./ar.css";

/**
 * AR guide (?venue=<id>&ar=1): the route to a tagged place, drawn over the camera on the real floor.
 *
 * The venue's model is not shown. It is only what the route is worked out on; what the visitor sees is the
 * camera, with the route, the destination and nearby place names placed where the model says they are.
 * For that the page has to know where the device is and which way it faces, in the venue's coordinates:
 *
 *   start      the visitor says which tagged place they are standing at, and which one they are facing.
 *   tracking   "xr": the browser's own AR (WebXR immersive-ar: Chrome on ARCore phones, WebXR browsers on
 *              iOS) follows the device exactly. "sensors": browsers without it (Safari on iPhone and iPad)
 *              give only the device's turning, from its motion sensors; distance walked is counted in steps.
 *              "preview": no camera or sensors (a desktop): the scan itself stands in for the camera view,
 *              and you look and walk with the mouse and keys. Good for rehearsing away from the building.
 *   correcting sensors drift, so the visitor can turn the overlay, say "I am at <place>", or tap the map.
 *
 * ?from=<poi>&to=<poi>&face=<poi> preset the three choices (for a QR code at a start point);
 * ?preview=1 forces the preview; ?fov=<degrees> sets the camera's field of view along its long side.
 */

type Mode = "xr" | "sensors" | "preview";
const params = new URLSearchParams(window.location.search);
/**
 * How high the device is held above the floor, metres. Without real tracking the floor is wherever this says it is: too low
 * a figure and the route floats above the real floor, away from the visitor's feet; too high and it sinks under it. A tablet
 * held up to look through is near eye level. The visitor can trim it (the line up and down buttons); the trim is remembered.
 */
let eye = THREE.MathUtils.clamp(Number(localStorage.getItem("doorway:ar-eye")) || 1.5, 0.9, 1.9);
/** Metres per counted step. It starts at a usual stride and is fitted to the visitor between two known places; remembered. */
let STEP = THREE.MathUtils.clamp(Number(localStorage.getItem("doorway:ar-step")) || 0.62, 0.4, 0.9);
const ROUTE = "#35d39a";
/** The camera's field of view along its long side, degrees: ?fov=, else the visitor's own trim (Zoom buttons), else a tablet's. */
let LONG_SIDE_FOV = Number(params.get("fov")) || Number(localStorage.getItem("doorway:ar-fov")) || 62;

const root = document.getElementById("root")!;
root.innerHTML = `
  <div class="ar">
    <video id="ar-cam" playsinline muted></video>
    <canvas id="ar-view"></canvas>
    <div id="ar-ui">
      <div class="ar-top">
        <a class="chip" id="ar-back" href="?venue=${venueIdFromUrl()}">← 3D view</a>
        <div class="panel ar-hud" id="ar-hud" hidden>
          <svg id="ar-arrow" viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5M6 11l6-6 6 6" /></svg>
          <div class="ar-says">
            <strong id="ar-text"></strong>
            <span id="ar-sub"></span>
          </div>
          <button type="button" class="chip" id="ar-voice" aria-pressed="false">Voice</button>
        </div>
        <span class="chip" id="ar-mode" hidden></span>
      </div>
      <div class="ar-cross" id="ar-cross" hidden></div>
      <div class="panel ar-card" id="ar-card">
        <p class="eyebrow">AR guide</p>
        <h1 class="display" id="ar-title">Loading…</h1>
        <p class="ar-note" id="ar-note">Reading the venue and its walkable floor.</p>
        <div id="ar-form" hidden>
          <details id="ar-where">
            <summary id="ar-where-says"></summary>
            <label>I am standing at<select id="ar-from"></select></label>
            <label id="ar-face-row">and facing<select id="ar-face"></select></label>
          </details>
          <label>Take me to<select id="ar-to"></select></label>
          <button type="button" class="btn-primary" id="ar-start">Start</button>
        </div>
        <div id="ar-align" hidden>
          <button type="button" class="btn-primary" id="ar-aligned">Aligned</button>
        </div>
        <div id="ar-next" hidden>
          <label>Take me to<select id="ar-next-to"></select></label>
          <button type="button" class="btn-primary" id="ar-go">Go</button>
          <button type="button" class="chip" id="ar-restart">Line up again</button>
        </div>
      </div>
      <div class="ar-bottom" id="ar-bottom" hidden>
        <canvas id="ar-map" width="360" height="360"></canvas>
        <div class="ar-tools">
          <div class="ar-row">
            <button type="button" class="chip" id="ar-left" title="Turn the overlay left">⟲</button>
            <button type="button" class="chip" id="ar-right" title="Turn the overlay right">⟳</button>
            <button type="button" class="chip" id="ar-step" title="Move one step forward">Step</button>
          </div>
          <div class="ar-row" id="ar-height">
            <button type="button" class="chip" id="ar-lower" title="Bring the line down towards your feet">Line ▼</button>
            <button type="button" class="chip" id="ar-raise" title="Lift the line if it sinks into the floor">Line ▲</button>
            <button type="button" class="chip" id="ar-wider" title="If the line swings wider than the room as you turn">View −</button>
            <button type="button" class="chip" id="ar-narrower" title="If the line swings less than the room as you turn">View +</button>
          </div>
          <label class="chip ar-here">I am at<select id="ar-here"></select></label>
          <button type="button" class="chip" id="ar-end">New route</button>
          <button type="button" class="chip" id="ar-realign" title="Stand at a tagged place and line the view up again by hand">Line up</button>
        </div>
      </div>
    </div>
  </div>`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>("ar-cam");
const canvas = $<HTMLCanvasElement>("ar-view");
const map = $<HTMLCanvasElement>("ar-map");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
/** Everything in venue coordinates hangs here. Identity, except in WebXR, where it carries venue space into the session's space. */
const world = new THREE.Group();
scene.add(world);

let venue: VenueConfig;
let pois: Poi[] = [];
let nav: NavWorld;
let slice: FloorSlice;
let model: THREE.Object3D | null = null;
let mode: Mode = "preview";
let guiding = false;
let from: Poi, to: Poi, face: Poi;
let goal: Point;

/** Where the visitor is on the venue's floor, and the turn that brings the device's own heading into the venue's. */
const pos = new THREE.Vector2();
/** Height of the floor the visitor stands on: 0 on the main floor, more on a stage or a stepped hall. */
let level = 0;
let yawOffset = 0;
/** The compass, where the device has one (iPhone and iPad): its last settled readings, degrees clockwise from north. */
const compass: { h: number; t: number }[] = [];
const venueKey = (what: string) => `doorway:ar-${what}:${venueIdFromUrl()}`;
const recall = <T>(what: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(venueKey(what)) ?? "null") as T | null;
  } catch {
    return null;
  }
};
const remember = (what: string, value: unknown) => {
  try {
    localStorage.setItem(venueKey(what), JSON.stringify(value));
  } catch {
    /* private browsing: nothing is kept */
  }
};
/**
 * The venue's north for the way the device is held now: learnt on this device by a line-up or a scanned code, else as
 * written into venue.json (collider.north, by quarter turn of the screen) from a device that learnt it, else ?north=.
 */
function northFor(turn: number): { sum: number; turned: number } | null {
  const own = recall<{ sum: number; turned: number }>("north");
  if (own && own.turned === turn) return own;
  const given = Number(params.get("north") ?? venue.collider.north?.[String(turn)]);
  return Number.isFinite(given) && (params.has("north") || venue.collider.north?.[String(turn)] !== undefined) ? { sum: given, turned: turn } : null;
}
const northLearnt = () => {
  const n = recall<{ sum: number; turned: number }>("north");
  return n ? ` · north ${Math.round(n.sum)} at ${n.turned}` : "";
};

/** Walkable floor near a point: on the visitor's own level first, then on any other (a step up or down). */
function floorNear(x: number, z: number, reach: number, at = level): Point | null {
  for (const y of [at, 0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1.0]) {
    const p = snapToFloor(nav, { x, y, z }, reach, y);
    if (p && Math.abs(p.y - y) < 0.3) return p;
  }
  return null;
}
const deviceQ = new THREE.Quaternion(); // the device's attitude as its sensors (or the mouse, in preview) give it
let previewYaw = 0;
let previewPitch = -0.15;
let sensorsSeen = false;

const Y = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
/** Compass-style angle of a floor direction: 0 along +z, growing towards +x. A turn of t about +Y adds t to it. */
const bearing = (x: number, z: number) => Math.atan2(x, z);
const floorOf = (p: Poi): Point => snapToFloor(nav, { x: p.position[0], y: 0, z: p.position[2] }, 2.5, p.floor ?? 0) ?? { x: p.position[0], y: p.floor ?? 0, z: p.position[2] };

// ---------------------------------------------------------------------------------------------- what is drawn

function chevrons(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = ROUTE;
  g.globalAlpha = 0.55;
  g.fillRect(0, 0, 128, 128);
  g.globalAlpha = 1;
  g.strokeStyle = "#ffffff";
  g.lineWidth = 16;
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(26, 92);
  g.lineTo(64, 44);
  g.lineTo(102, 92);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const ribbonMap = chevrons();
const ribbon = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial({ map: ribbonMap, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }),
);
ribbon.frustumCulled = false;
ribbon.renderOrder = 2;
world.add(ribbon);
/**
 * Over a camera the route must not show through walls, or it looks pasted on. The venue's model is drawn unseen (depth only)
 * and hides what lies behind it; so that a turn round a corner is still foreseen, and a model a little out of place cannot
 * swallow the route, the hidden stretch is drawn again as a faint trace.
 */
const ribbonTrace = new THREE.Mesh(
  ribbon.geometry,
  new THREE.MeshBasicMaterial({ map: ribbonMap, transparent: true, opacity: 0.2, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }),
);
ribbonTrace.renderOrder = 2;
ribbonTrace.frustumCulled = false;
world.add(ribbonTrace);
const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

/** A flat strip along the route's corners, half a metre wide, with the chevrons running towards the goal. It starts under the visitor. */
function layRibbon(points: Point[]) {
  const P: number[] = [];
  const UV: number[] = [];
  const half = 0.25;
  let run = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-3) continue;
    const nx = (-(b.z - a.z) / len) * half, nz = ((b.x - a.x) / len) * half;
    const ya = a.y + 0.03, yb = b.y + 0.03;
    const v0 = run / 0.75, v1 = (run + len) / 0.75;
    P.push(a.x - nx, ya, a.z - nz, a.x + nx, ya, a.z + nz, b.x + nx, yb, b.z + nz, a.x - nx, ya, a.z - nz, b.x + nx, yb, b.z + nz, b.x - nx, yb, b.z - nz);
    UV.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    run += len;
  }
  ribbon.geometry.dispose();
  ribbon.geometry = new THREE.BufferGeometry();
  ribbon.geometry.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  ribbon.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  ribbonTrace.geometry = ribbon.geometry;
}

/** A name tag that keeps its size on screen however near or far it is (`height` is a fraction of the view's height, roughly). */
function label(text: string, colour: string, height: number): THREE.Sprite {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  const font = "600 44px 'IBM Plex Sans', system-ui, sans-serif";
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 56;
  c.height = 76;
  g.font = font;
  g.fillStyle = colour;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 38);
  g.fill();
  g.fillStyle = "#ffffff";
  g.textBaseline = "middle";
  g.fillText(text, 28, 40);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
  s.scale.set((height * c.width) / c.height, height, 1);
  s.renderOrder = 4;
  return s;
}

const pin = new THREE.Group();
const pinCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 20), new THREE.MeshBasicMaterial({ color: ROUTE, depthTest: false, transparent: true }));
pinCone.rotation.x = Math.PI;
pinCone.renderOrder = 3;
const pinRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 40), new THREE.MeshBasicMaterial({ color: ROUTE, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.85 }));
pinRing.rotation.x = -Math.PI / 2;
pinRing.renderOrder = 3;
pin.add(pinCone, pinRing);
/** Where the visitor stands: a ring on the floor at their feet, which the route runs out from. */
const feet = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }));
feet.rotation.x = -Math.PI / 2;
feet.renderOrder = 3;
feet.visible = false;
world.add(feet);
pin.visible = false;
world.add(pin);
const names = new THREE.Group();
world.add(names);

// ---------------------------------------------------------------------------------------------- loading

async function load() {
  venue = await loadVenue(venueIdFromUrl());
  if (venue.collider.url === "demo") throw new Error("The AR guide needs a scanned venue. Open ?venue=<a scan>&ar=1.");
  // the light walking-only copy when the venue has one: the guide draws the route, not the model
  // (a desk has no camera: there the guide is a preview inside the scan itself, so it takes the whole model, pictures and all)
  const handheld = navigator.maxTouchPoints > 0 && !params.has("preview");
  const gltf = await new GLTFLoader().loadAsync((handheld && venue.collider.arUrl) || venue.collider.url, (e) => {
    if (e.total) $("ar-note").textContent = `Reading the venue: ${Math.round((e.loaded / e.total) * 100)}%`;
  });
  const source = gltf.scene;
  const t = venue.collider;
  if (t.position) source.position.set(...t.position);
  if (t.rotation) source.rotation.set(...(t.rotation.map(THREE.MathUtils.degToRad) as [number, number, number]));
  if (t.scale) source.scale.setScalar(t.scale);
  const physics = new THREE.Group();
  physics.add(source, ...venueExtras(venue));
  const collider = buildCollider(physics, venue.cleanup);
  physics.remove(source);
  slice = sliceCollider(collider);
  $("ar-note").textContent = "Mapping the walkable floor.";
  nav = await buildNavWorldFromCollider(collider);
  pois = await loadPois(venue.id);
  if (pois.length < 2) throw new Error("This venue has no tagged places to guide between yet.");
  // The scan is shown only in the preview, as captured (its texture already holds the room's light).
  source.traverse((obj) => {
    if (obj.userData.doorwayColliderOnly) obj.visible = false; // kept for routing only, as in the 3D view
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const std = mesh.material as THREE.MeshStandardMaterial;
    mesh.material = std.map
      ? new THREE.MeshBasicMaterial({ map: std.map, side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ vertexColors: !!mesh.geometry.attributes.color, color: mesh.geometry.attributes.color ? 0xffffff : 0xdedbd4, side: THREE.DoubleSide });
  });
  model = source;
  model.visible = false;
  world.add(model);
}

/** A place to face from the start: the nearest tagged place that is far enough to aim at well. */
function landmarkFor(start: Poi): Poi {
  const s = floorOf(start);
  const others = pois.filter((p) => p.id !== start.id).map((p) => ({ p, d: Math.hypot(p.position[0] - s.x, p.position[2] - s.z) }));
  const good = others.filter((o) => o.d >= 4 && o.d <= 14).sort((a, b) => a.d - b.d);
  return (good[0] ?? others.sort((a, b) => b.d - a.d)[0]).p;
}

function fillForm() {
  const byName = [...pois].sort((a, b) => a.name.localeCompare(b.name));
  const options = (selected: string) => byName.map((p) => `<option value="${p.id}"${p.id === selected ? " selected" : ""}>${p.name}</option>`).join("");
  const has = (id: string | null) => (id && pois.some((p) => p.id === id) ? id : null);
  // where the last route left the visitor, if that was within the last half hour: they need not say again
  const left = recall<{ x: number; z: number; t: number }>("last");
  const lastPlace = left && Date.now() - left.t < 30 * 60 * 1000 ? nearestPlace(pois, left) : null;
  const fromId = has(params.get("from")) ?? lastPlace?.id ?? has("lifts") ?? pois[0].id;
  const toId = has(params.get("to")) ?? pois.find((p) => p.id !== fromId)!.id;
  $<HTMLSelectElement>("ar-from").innerHTML = options(fromId);
  $<HTMLSelectElement>("ar-to").innerHTML = options(toId);
  const setFace = () => {
    const start = pois.find((p) => p.id === $<HTMLSelectElement>("ar-from").value)!;
    $<HTMLSelectElement>("ar-face").innerHTML = options(has(params.get("face")) ?? landmarkFor(start).id);
  };
  setFace();
  // Where the visitor stands is not asked: it comes from the code they scanned, else from where their last route left them,
  // else it is the entrance. It is shown, and can be opened and changed.
  const how = params.get("from") ? "from the code you scanned" : lastPlace ? "where your last route left you" : "the entrance";
  const says = () => {
    const name = (id: string) => pois.find((p) => p.id === $<HTMLSelectElement>(id).value)!.name;
    $("ar-where-says").textContent = `You are at ${name("ar-from")} (${how}). Change`;
  };
  says();
  $("ar-from").addEventListener("change", () => {
    setFace();
    says();
  });
  $<HTMLSelectElement>("ar-here").innerHTML = `<option value="">…</option>` + options("");
  $<HTMLSelectElement>("ar-next-to").innerHTML = options(toId);
  $("ar-title").textContent = venue.name;
  $("ar-note").textContent = "Choose where to go. Once the guide is running you can also tap any place name on the screen.";
  $("ar-form").hidden = false;
}

// ---------------------------------------------------------------------------------------------- tracking

/**
 * How far the page is turned on the screen from the device's own upright (portrait), in degrees, in the sense of
 * window.orientation: 90 when the device's right edge is up. The sensors report the device's attitude, not the page's, so a
 * landscape page needs this quarter turn taken out, or everything is drawn lying on its side.
 *
 * Browsers are meant to say (screen.orientation.angle, window.orientation), but Safari on an iPad asks for desktop sites,
 * where window.orientation does not exist and the angle reads 0 in landscape. So on iPhone and iPad it is worked out from
 * gravity instead: which way is up in the device's own axes, read from the same three angles. The page's shape says whether
 * it is upright or on its side; gravity says which of the two ways. Held flat (looking straight down) gravity says nothing,
 * so the last answer stands.
 */
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let turned = 0;
function screenTurn(beta: number, gamma: number): number {
  if (!IOS) return (window.screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
  const upX = -Math.cos(beta) * Math.sin(gamma), upY = Math.sin(beta); // "up" along the device's right edge and its top edge
  if (window.innerWidth > window.innerHeight) {
    if (Math.abs(upX) > 0.3 || Math.abs(turned) !== 90) turned = upX >= 0 ? 90 : -90;
  } else if (Math.abs(upY) > 0.3 || Math.abs(turned) === 90) turned = upY >= 0 ? 0 : 180;
  return turned;
}

/** The device's attitude from its orientation sensors, as a camera rotation (the W3C device orientation angles). */
function onOrientation(e: DeviceOrientationEvent) {
  if (e.alpha === null || e.beta === null || e.gamma === null) return;
  sensorsSeen = true;
  const c = e as DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
  if (typeof c.webkitCompassHeading === "number" && (c.webkitCompassAccuracy ?? 0) >= 0 && (c.webkitCompassAccuracy ?? 0) <= 30) {
    compass.push({ h: c.webkitCompassHeading, t: performance.now() });
    if (compass.length > 40) compass.shift();
  }
  const rad = THREE.MathUtils.degToRad;
  const screen = rad(screenTurn(rad(e.beta), rad(e.gamma)));
  deviceQ.setFromEuler(new THREE.Euler(rad(e.beta), rad(e.alpha), -rad(e.gamma), "YXZ"));
  deviceQ.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)); // the camera looks out of the back of the device
  deviceQ.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -screen)); // and the page may be turned on the screen
}

/** Counts steps from the bounce in the device's acceleration: one step each time it rises clear of its resting level. */
let gravity = 9.81, bounce = 0, above = false, lastStep = 0, swing = 0.9, steps = 0, motionSeen = false;
function onMotion(e: DeviceMotionEvent) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null || a.y === null || a.z === null || !guiding || mode !== "sensors") return;
  motionSeen = true;
  const m = Math.hypot(a.x, a.y, a.z);
  gravity += (m - gravity) * 0.02;
  bounce += (m - gravity - bounce) * 0.35;
  // A tablet held in both hands bounces far less than a phone in one: the bar a step must clear follows how hard the device
  // has lately been bouncing (half its recent peak), between a floor that standing still does not reach and the old fixed bar.
  swing = Math.max(swing * 0.997, Math.abs(bounce));
  const bar = THREE.MathUtils.clamp(swing * 0.5, 0.35, 1.0);
  const now = performance.now();
  if (!above && bounce > bar && now - lastStep > 300) {
    above = true;
    lastStep = now;
    steps++;
    stepForward(STEP);
  } else if (above && bounce < bar * 0.3) above = false;
}

/** The way the camera faces along the floor, in venue coordinates. */
function forward(): THREE.Vector2 {
  if (mode === "xr") {
    const m = renderer.xr.getCamera().matrixWorld;
    tmpV.set(-m.elements[8], 0, -m.elements[10]).applyAxisAngle(Y, -world.rotation.y);
  } else tmpV.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0);
  if (tmpV.lengthSq() < 1e-6) tmpV.set(0, 0, -1);
  tmpV.normalize();
  return new THREE.Vector2(tmpV.x, tmpV.z);
}

/** Walks a distance the way the camera faces, staying on the walkable floor. */
function stepForward(distance: number) {
  if (mode === "xr") return;
  if (mode === "preview" && params.has("follow") && route.length > 1) {
    // rehearsing on a desk (?follow=1): each step also turns the view along the route, as a walker would turn
    const a = along(route, 1.2);
    if (Math.hypot(a.x - pos.x, a.z - pos.y) > 0.05) faceAlong(a.x - pos.x, a.z - pos.y);
    deviceQ.setFromEuler(new THREE.Euler(previewPitch, previewYaw, 0, "YXZ"));
    camera.quaternion.copy(deviceQ);
  }
  const f = forward();
  // Following the guide, the visitor walks the line it draws: the step is taken along that line, and the device's heading,
  // which drifts, is eased towards it. Facing away from the line (?free=1 always), the heading is believed.
  const rail = guiding && !arrived && !params.has("free") ? railStep({ x: f.x, z: f.y }, route, distance) : null;
  // On the line the visitor is where the line is, and what is left of it stays the route: it is not worked out afresh from
  // a point that, between two floors a hand apart (a landing and the hall beyond its door), could land on the wrong one.
  const next = rail ? rail.point : floorNear(pos.x + f.x * distance, pos.y + f.y * distance, 0.7);
  if (!next) return;
  pos.set(next.x, next.z);
  level = next.y;
  onLine = !!rail;
  if (rail) route = rest(route, distance);
  if (rail && mode === "sensors") yawOffset += THREE.MathUtils.clamp(turnBetween(bearing(f.x, f.y), bearing(rail.dir.x, rail.dir.z)), -0.6, 0.6) * 0.08;
}

/** Puts the visitor at a point of the venue's floor, whatever the tracking is. */
/** A place the visitor is known to be at (a code seen, "I am at"): what the steps counted since the last one say about their stride. */
let anchor: { x: number; y: number; z: number; steps: number } | null = null;
function knownAt(p: Point) {
  if (anchor && mode === "sensors") {
    const walked = steps - anchor.steps;
    const way = walked >= 8 ? findRoute(nav, anchor, p) : null;
    if (way?.complete && way.length > 4) {
      STEP = THREE.MathUtils.clamp(STEP + (THREE.MathUtils.clamp(way.length / walked, 0.4, 0.9) - STEP) * 0.6, 0.4, 0.9);
      localStorage.setItem("doorway:ar-step", STEP.toFixed(3));
    }
  }
  anchor = { x: p.x, y: p.y, z: p.z, steps };
}

function standAt(p: { x: number; z: number; y?: number }) {
  if (p.y !== undefined) level = p.y;
  onLine = false;
  if (mode === "xr") {
    // Slide venue space so that the place the device is now becomes that point.
    const c = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
    const r = tmpV.set(p.x, 0, p.z).applyAxisAngle(Y, world.rotation.y);
    world.position.set(c.x - r.x, 0, c.z - r.z);
  }
  pos.set(p.x, p.z);
}

/** Turns venue space about the visitor so that the camera's present heading becomes the direction (dx, dz). */
function faceAlong(dx: number, dz: number) {
  const want = bearing(dx, dz);
  if (mode === "xr") {
    const m = renderer.xr.getCamera().matrixWorld;
    world.rotation.y = bearing(-m.elements[8], -m.elements[10]) - want;
    standAt({ x: pos.x, z: pos.y });
  } else if (mode === "sensors") {
    tmpV.set(0, 0, -1).applyQuaternion(deviceQ);
    yawOffset = want - bearing(tmpV.x, tmpV.z);
  } else previewYaw = want - Math.PI; // the preview's own camera: yaw 0 looks along -z
}

function turnOverlay(by: number) {
  if (mode === "xr") {
    world.rotation.y += by;
    standAt({ x: pos.x, z: pos.y });
  } else if (mode === "sensors") yawOffset += by;
  else previewYaw += by;
}

async function startCamera(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = stream;
    await video.play();
    return true;
  } catch {
    return false;
  }
}

async function startXr(): Promise<boolean> {
  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  if (!xr || params.has("preview") || !(await xr.isSessionSupported("immersive-ar").catch(() => false))) return false;
  try {
    const session = await xr.requestSession("immersive-ar", { requiredFeatures: ["local-floor"], optionalFeatures: ["dom-overlay"], domOverlay: { root: $("ar-ui") } });
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local-floor");
    await renderer.xr.setSession(session);
    session.addEventListener("end", () => window.location.reload());
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------------- the three stages

async function start() {
  // iOS hands out the motion sensors only from inside a tap, so this comes before anything that waits.
  const ask = (ev: unknown) => (typeof (ev as { requestPermission?: () => Promise<string> })?.requestPermission === "function" ? (ev as { requestPermission: () => Promise<string> }).requestPermission().catch(() => "denied") : Promise.resolve("granted"));
  const asked = params.has("preview") ? null : Promise.all([ask(window.DeviceOrientationEvent), ask(window.DeviceMotionEvent)]);
  const pick = (id: string) => pois.find((p) => p.id === $<HTMLSelectElement>(id).value)!;
  [from, to, face] = [pick("ar-from"), pick("ar-to"), pick("ar-face")];
  if (from.id === to.id) return void ($("ar-note").textContent = "Choose a destination other than where you are.");
  if (voiceOn) speak(`Starting the guide to ${to.name}.`); // said inside the tap: an iPhone or iPad lets a page speak only once it has
  if (face.id === from.id) return void ($("ar-note").textContent = "Choose a place to face other than where you are.");
  goal = floorOf(to);
  const here = floorOf(from);
  pos.set(here.x, here.z);
  level = here.y;
  $("ar-form").hidden = true;
  $("ar-note").textContent = "Starting the camera…";

  if (await startXr()) mode = "xr";
  else if (asked && (await asked).every((r) => r === "granted")) {
    window.addEventListener("deviceorientation", onOrientation);
    window.addEventListener("devicemotion", onMotion);
    await new Promise((r) => setTimeout(r, 900)); // a desktop has the events' names but never sends one: no camera asked for there
    mode = sensorsSeen && (await startCamera()) ? "sensors" : "preview";
  } else mode = "preview";

  if (model) {
    model.visible = true;
    if (mode !== "preview") {
      // over the camera the model is not shown: it only hides the route where a wall stands in front of it
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.material = unseen;
          m.renderOrder = -1;
        }
      });
    }
  }
  video.hidden = mode !== "sensors";
  scene.background = mode === "preview" ? new THREE.Color("#ebe7e0") : null;
  $("ar-mode").textContent = mode === "xr" ? "Tracking: device AR" : mode === "sensors" ? "Tracking: motion sensors" : "Preview: no camera";
  $("ar-mode").hidden = false;
  fitCamera();
  faceAlong(face.position[0] - here.x, face.position[2] - here.z); // the preview needs no aiming; the others are aimed next
  const wall = { x: from.position[0] - here.x, z: from.position[2] - here.z };
  if (params.has("scan") && mode !== "preview" && !params.has("manual") && Math.hypot(wall.x, wall.z) > 0.35) {
    // A code scanned at a place is on the wall there, and whoever scanned it is standing in front of it, facing it: that is
    // both where they are and which way they face, so nothing is lined up. It also tells this venue's north for later.
    faceAlong(wall.x, wall.z);
    await new Promise((r) => setTimeout(r, 400));
    const h = steadyHeading(compass, performance.now());
    const f = forward();
    if (h !== null) remember("north", { sum: (h + THREE.MathUtils.radToDeg(bearing(f.x, f.y)) + 720) % 360, turned });
    return void aligned(true);
  }
  if (mode === "sensors" && !params.has("manual")) {
    // The compass says which way the device faces, once one line-up by hand has told this venue's north (kept on this device,
    // for this way of holding it). Then nothing is asked: the guide starts at once. "Line up" is there if it looks wrong.
    await new Promise((r) => setTimeout(r, 400));
    const north = northFor(turned);
    const h = steadyHeading(compass, performance.now());
    if (north && h !== null) {
      const b = THREE.MathUtils.degToRad(north.sum - h);
      faceAlong(Math.sin(b), Math.cos(b));
      $("ar-mode").textContent = "Tracking: motion sensors, facing from the compass";
      return void aligned(true);
    }
  }
  $("ar-title").textContent = "Line up";
  $("ar-note").textContent =
    mode === "preview"
      ? `This device has no camera tracking, so this is a preview in the scan. You are at ${from.name}, facing ${face.name}. Drag to look, W A S D or Step to walk.`
      : `Stand at ${from.name}. Point the mark in the middle of the screen at ${face.name}, hold the device upright, and press Aligned.`;
  $("ar-cross").hidden = mode === "preview";
  $("ar-align").hidden = false;
}

function aligned(auto = false) {
  const here = floorOf(from);
  if (!auto && mode !== "preview") faceAlong(face.position[0] - here.x, face.position[2] - here.z);
  if (!auto && mode === "sensors") {
    // lined up by hand: the compass reading now, against the direction now known, is this venue's north
    const h = steadyHeading(compass, performance.now());
    const f = forward();
    if (h !== null) remember("north", { sum: (h + THREE.MathUtils.radToDeg(bearing(f.x, f.y)) + 720) % 360, turned });
  }
  $("ar-card").hidden = true;
  $("ar-cross").hidden = true;
  $("ar-hud").hidden = false;
  $("ar-bottom").hidden = false;
  $("ar-step").hidden = mode === "xr";
  $("ar-height").hidden = mode === "xr"; // real AR finds the floor itself
  feet.visible = true;
  markGoal();
  anchor = { x: pos.x, y: level, z: pos.y, steps };
  guiding = true;
}

/** The destination's pin and the names of the other places, for the route in hand. */
function markGoal() {
  pin.position.set(goal.x, goal.y, goal.z);
  pin.visible = true;
  if (pin.userData.tall) pin.remove(pin.userData.tall as THREE.Object3D);
  names.clear();
  arrived = false;
  saidKey = "";
  const tall = label(to.name, "#12805c", 0.055);
  tall.position.set(0, 1.75, 0);
  pin.add(tall);
  pin.userData.tall = tall;
  for (const p of pois) {
    if (p.id === to.id) continue;
    const s = label(p.name, "rgba(18,22,20,0.82)", 0.036);
    s.position.set(p.position[0], Math.max(p.position[1], 1.2) + 0.25, p.position[2]);
    s.userData.at = new THREE.Vector2(p.position[0], p.position[2]);
    s.userData.poi = p.id;
    names.add(s);
  }
}

/** A new destination from where the visitor already is: position and direction are kept, so nothing is lined up again. */
function nextRoute() {
  const near = nearestPlace(pois, { x: pos.x, z: pos.y });
  $("ar-title").textContent = "Where next?";
  $("ar-note").textContent = `You are ${near ? `near ${near.name}` : "where the last route left you"}. Your place and direction are kept: just choose where to go.`;
  for (const id of ["ar-form", "ar-align"]) $(id).hidden = true;
  $("ar-next").hidden = false;
  $("ar-card").hidden = false;
}
function go(id?: string) {
  const next = pois.find((p) => p.id === (id ?? $<HTMLSelectElement>("ar-next-to").value));
  if (!next) return;
  to = next;
  goal = floorOf(to);
  lastRoute = 0;
  onLine = false;
  route = [];
  markGoal();
  $("ar-card").hidden = true;
}

// ---------------------------------------------------------------------------------------------- every frame

let route: Point[] = [];
let lastRoute = 0;
let arrived = false;
let saidKey = "";
/** In the AR guide the voice is on unless the visitor has turned it off: their eyes are on where they walk. */
let voiceOn = localStorage.getItem("doorway.voice") !== "off";
let lastKept = 0;
/** True while the visitor is walking the drawn line: the route is then what is left of that line, not a fresh search. */
let onLine = false;
function guide(now: number) {
  if (mode === "xr") {
    const c = renderer.xr.getCamera().getWorldPosition(tmpV);
    c.sub(world.position).applyAxisAngle(Y, -world.rotation.y);
    pos.set(c.x, c.z);
  }
  if (now - lastRoute < 350) return;
  lastRoute = now;
  const far = Math.hypot(goal.x - pos.x, goal.z - pos.y) > ARRIVE_RADIUS * 2;
  let r = onLine && route.length > 1 ? { points: route, length: polylineLength(route), complete: true } : findRoute(nav, { x: pos.x, y: level, z: pos.y }, goal);
  // a search that goes nowhere while the goal is still far off started from a stray scrap of floor: the line in hand is kept
  if (r && far && r.length < ARRIVE_RADIUS && route.length > 1) r = { points: route, length: polylineLength(route), complete: true };
  if (now - lastKept > 2000) {
    lastKept = now;
    remember("last", { x: pos.x, z: pos.y, t: Date.now() });
  }
  if (!r) return void ($("ar-text").textContent = "No walkable way from here. Tap the map where you are.");
  route = r.points;
  layRibbon(route);
  const left = Math.hypot(goal.x - pos.x, goal.z - pos.y) < ARRIVE_RADIUS ? 0 : r.length;
  const next = nextInstruction(route, left);
  arrived = next.turn === "arrive";
  $("ar-text").textContent = arrived ? `You have arrived: ${to.name}` : next.text;
  const TURN: Record<string, number> = { straight: 0, "slight-left": -40, left: -90, "sharp-left": -135, "slight-right": 40, right: 90, "sharp-right": 135, arrive: 180 };
  $("ar-arrow").style.transform = `rotate(${TURN[next.turn] ?? 0}deg)`;
  {
    // spoken as in the 3D view, and felt: each turn when it comes up, when it is a few steps away and when it is time to make it
    const c = arrived ? { key: "arrive", text: `You have arrived at ${to.name}` } : cue(next);
    if (c.key !== saidKey) {
      if (voiceOn) speak((saidKey ? "" : `Route to ${to.name}. `) + c.text + ".");
      if (saidKey) navigator.vibrate?.(c.key.endsWith("now") || c.key === "arrive" ? [120, 80, 120] : 60); // not on an iPhone or iPad, which have no such call
    }
    saidKey = c.key;
  }
  $("ar-sub").textContent = arrived ? "" : `${to.name} · ${left < 10 ? left.toFixed(1) : Math.round(left)} m · ${etaLabel(left)}`;
  if (mode === "sensors") $("ar-mode").textContent = (motionSeen ? `Motion sensors · ${steps} steps of ${STEP.toFixed(2)} m` : "No step sensor: tap Step as you walk") + northLearnt();
  for (const s of names.children) {
    const d = (s.userData.at as THREE.Vector2).distanceTo(pos);
    s.visible = d > 1.2 && d < 9; // not the place you are standing at, nor ones too far to matter
  }
}

function drawMap() {
  const g = map.getContext("2d")!;
  const b = slice.bounds, pad = 14;
  const k = Math.min((map.width - 2 * pad) / (b.max.x - b.min.x), (map.height - 2 * pad) / (b.max.z - b.min.z));
  const ox = (map.width - k * (b.max.x - b.min.x)) / 2, oz = (map.height - k * (b.max.z - b.min.z)) / 2;
  const X = (x: number) => ox + (x - b.min.x) * k, Z = (z: number) => oz + (z - b.min.z) * k;
  map.dataset.k = String(k);
  map.dataset.ox = String(ox - b.min.x * k);
  map.dataset.oz = String(oz - b.min.z * k);
  g.clearRect(0, 0, map.width, map.height);
  g.lineCap = "round";
  g.strokeStyle = "rgba(231,235,232,0.75)";
  g.lineWidth = 1.5;
  g.beginPath();
  for (const [x1, z1, x2, z2] of slice.walls) {
    g.moveTo(X(x1), Z(z1));
    g.lineTo(X(x2), Z(z2));
  }
  g.stroke();
  if (route.length > 1) {
    g.strokeStyle = ROUTE;
    g.lineWidth = 5;
    g.beginPath();
    route.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))));
    g.stroke();
  }
  g.fillStyle = ROUTE;
  g.beginPath();
  g.arc(X(goal.x), Z(goal.z), 8, 0, Math.PI * 2);
  g.fill();
  const f = forward();
  g.save();
  g.translate(X(pos.x), Z(pos.y));
  g.rotate(Math.atan2(f.y, f.x));
  g.fillStyle = "#ffffff";
  g.strokeStyle = "#12805c";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(15, 0);
  g.lineTo(-9, 9);
  g.lineTo(-4, 0);
  g.lineTo(-9, -9);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** The camera's field of view up the screen, from the video's shape and how much of it the screen crops away. */
function fitCamera() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  let fov = 55;
  if (mode === "sensors" && video.videoWidth) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const half = Math.tan(THREE.MathUtils.degToRad(LONG_SIDE_FOV / 2));
    const up = vw >= vh ? (half * vh) / vw : half; // half-tangent of the video's own view up its frame
    fov = 2 * THREE.MathUtils.radToDeg(Math.atan(vw / vh > w / h ? up : (up * (vw / vh)) / (w / h)));
  }
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------- places seen by the camera

/**
 * A place's code (tools/qr-sheets.py) coming into the camera's view says where the visitor is, with nothing tapped: they are
 * in front of that place, looking at it. Read with the browser's own code reader where it has one (Chrome on Android); Safari
 * on an iPad has none, so there the picture is handed to jsQR, twice a second and at a reduced size, which a tablet does
 * without the view stuttering. The library is fetched only once a guide is running on such a device.
 */
type CodeReader = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };
const Reader = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => CodeReader }).BarcodeDetector;
const reader = Reader && !params.has("jsqr") ? new Reader({ formats: ["qr_code"] }) : null;
let lastLook = 0, lastSeen = "", lastSeenAt = 0, looking = false;
let jsqr: typeof import("jsqr").default | null = null;
const still = document.createElement("canvas");
const stillG = still.getContext("2d", { willReadFrequently: true });
function lookForCodes(now: number) {
  if (looking || mode !== "sensors" || !guiding || now - lastLook < 500 || video.readyState < 2 || !video.videoWidth) return;
  lastLook = now;
  looking = true;
  const done = () => (looking = false);
  if (reader) return void reader.detect(video).then((found) => found.forEach((c) => seenCode(c.rawValue, now))).catch(() => undefined).finally(done);
  if (!jsqr) return void import("jsqr").then((m) => (jsqr = m.default)).catch(() => undefined).finally(done);
  if (stillG) {
    const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
    still.width = Math.round(video.videoWidth * k);
    still.height = Math.round(video.videoHeight * k);
    stillG.drawImage(video, 0, 0, still.width, still.height);
    const found = jsqr(stillG.getImageData(0, 0, still.width, still.height).data, still.width, still.height, { inversionAttempts: "dontInvert" });
    if (found?.data) seenCode(found.data, now);
  }
  done();
}
function seenCode(text: string, now: number) {
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return;
  }
  const p = u.searchParams.get("venue") === venue.id ? pois.find((x) => x.id === u.searchParams.get("from")) : undefined;
  if (!p || (p.id === lastSeen && now - lastSeenAt < 8000)) return;
  [lastSeen, lastSeenAt] = [p.id, now];
  const f = floorOf(p);
  knownAt(f);
  standAt({ x: f.x, z: f.z, y: f.y });
  if (Math.hypot(p.position[0] - f.x, p.position[2] - f.z) > 0.35) faceAlong(p.position[0] - f.x, p.position[2] - f.z);
  lastRoute = 0;
  $("ar-mode").textContent = `Seen by the camera: you are at ${p.name}`;
}

const keys = new Set<string>();
let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (mode !== "xr") {
    if (mode === "preview") {
      deviceQ.setFromEuler(new THREE.Euler(previewPitch, previewYaw, 0, "YXZ"));
      const walk = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      if (walk && guiding) stepForward(walk * 1.4 * dt);
      previewYaw += ((keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) - (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0)) * 1.6 * dt;
      camera.quaternion.copy(deviceQ);
    } else camera.quaternion.setFromAxisAngle(Y, yawOffset).multiply(deviceQ);
    camera.position.set(pos.x, level + eye, pos.y);
  }
  if (guiding) {
    lookForCodes(now);
    guide(now);
    feet.position.set(pos.x, level + 0.04, pos.y);
    ribbonMap.offset.y -= dt * 0.9;
    pinCone.position.y = 1.15 + Math.sin(now / 300) * 0.06;
    drawMap();
  }
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------------------------- wiring

$("ar-start").addEventListener("click", () => void start());
$("ar-aligned").addEventListener("click", () => aligned());
$("ar-left").addEventListener("click", () => turnOverlay(THREE.MathUtils.degToRad(4)));
$("ar-right").addEventListener("click", () => turnOverlay(THREE.MathUtils.degToRad(-4)));
$("ar-step").addEventListener("click", () => stepForward(STEP));
// Holding the device higher than assumed makes the drawn floor sit above the real one: raising the figure brings the line down.
const trimEye = (by: number) => {
  eye = THREE.MathUtils.clamp(eye + by, 0.9, 1.9);
  localStorage.setItem("doorway:ar-eye", eye.toFixed(2));
};
const trimView = (by: number) => {
  LONG_SIDE_FOV = THREE.MathUtils.clamp(LONG_SIDE_FOV + by, 45, 80);
  localStorage.setItem("doorway:ar-fov", String(LONG_SIDE_FOV));
  fitCamera();
};
$("ar-wider").addEventListener("click", () => trimView(-2));
$("ar-narrower").addEventListener("click", () => trimView(2));
$("ar-lower").addEventListener("click", () => trimEye(0.08));
$("ar-raise").addEventListener("click", () => trimEye(-0.08));
$("ar-end").addEventListener("click", nextRoute);
$("ar-go").addEventListener("click", () => go());
const showVoice = () => {
  $("ar-voice").textContent = voiceOn ? "Voice on" : "Voice off";
  $("ar-voice").setAttribute("aria-pressed", String(voiceOn));
};
showVoice();
$("ar-voice").addEventListener("click", () => {
  voiceOn = !voiceOn;
  rememberVoice(voiceOn);
  speak(voiceOn ? "Voice on." : "Voice off.");
  showVoice();
});

/** The place whose name on the screen is nearest a tap, if one is close enough to have been meant. */
function placeAt(clientX: number, clientY: number): string | null {
  const r = canvas.getBoundingClientRect();
  const cam = mode === "xr" ? renderer.xr.getCamera() : camera;
  let best: string | null = null, bestD = 64; // a finger's width, in CSS pixels
  for (const s of names.children) {
    if (!s.visible) continue;
    const v = s.getWorldPosition(tmpV).project(cam);
    if (v.z > 1 || v.z < -1) continue; // behind the camera
    const d = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - clientX, r.top + ((1 - v.y) / 2) * r.height - clientY);
    if (d < bestD) [best, bestD] = [s.userData.poi as string, d];
  }
  return best;
}
$("ar-restart").addEventListener("click", () => window.location.reload());
$("ar-realign").addEventListener("click", () => {
  // by hand again, from a tagged place: the compass is not asked this time
  const u = new URL(window.location.href);
  u.searchParams.set("manual", "1");
  window.location.href = u.toString();
});
$<HTMLSelectElement>("ar-here").addEventListener("change", (e) => {
  const p = pois.find((x) => x.id === (e.target as HTMLSelectElement).value);
  if (p) {
    const f = floorOf(p);
    knownAt(f);
    standAt({ x: f.x, z: f.z, y: f.y });
  }
  (e.target as HTMLSelectElement).value = "";
});
map.addEventListener("click", (e) => {
  const r = map.getBoundingClientRect();
  const k = Number(map.dataset.k), sx = map.width / r.width;
  const p = floorNear(((e.clientX - r.left) * sx - Number(map.dataset.ox)) / k, ((e.clientY - r.top) * sx - Number(map.dataset.oz)) / k, 1.5);
  if (p) standAt({ x: p.x, z: p.z, y: p.y });
});
let drag: { x: number; y: number } | null = null;
let press: { x: number; y: number; t: number } | null = null;
canvas.addEventListener("pointerdown", (e) => {
  press = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (mode !== "preview") return;
  drag = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  previewYaw += (e.clientX - drag.x) * 0.004;
  previewPitch = THREE.MathUtils.clamp(previewPitch + (e.clientY - drag.y) * 0.004, -1.2, 1.2);
  drag = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("pointerup", (e) => {
  drag = null;
  // a tap, not a drag: on a place's name it means "take me there"
  if (guiding && press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10 && performance.now() - press.t < 600) {
    const id = placeAt(e.clientX, e.clientY);
    if (id) go(id);
  }
  press = null;
});
window.addEventListener("keydown", (e) => keys.add(e.code));
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("resize", fitCamera);
video.addEventListener("loadedmetadata", fitCamera);

load()
  .then(() => {
    fillForm();
    fitCamera();
    renderer.setAnimationLoop(frame);
  })
  .catch((err: Error) => {
    $("ar-title").textContent = "Couldn't start";
    $("ar-note").textContent = err.message;
  });
