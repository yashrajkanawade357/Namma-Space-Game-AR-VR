import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import "./intro.css";

/**
 * ?intro plays an animated introduction to a venue: its floor plan drawn as a hologram, the walls rising into 3D,
 * a stop at each zone where the hologram gives way to the real scan with figures beside it, the whole venue, and
 * then views from inside. Everything shown is the venue's own model and its own numbers (public/venues/<id>/intro.json).
 *
 * The picture depends only on the time asked for, so the same page plays live and can be stepped frame by frame
 * to make a video: window.__intro.seek(seconds).
 */

interface Zone { poi: string; title: string; sub: string; radius: number; turn: number; walk: number; value?: number; unit?: string; label?: string }
interface Plan { zones: Zone[]; walk: Record<string, number | null>; totals: { area: number; width: number; depth: number; places: number; exits: number; seats: number }; views: { at: number[]; look: number[]; label: string }[] }
interface Place { id: string; name: string; position: [number, number, number] }

const params = new URLSearchParams(window.location.search);
const venueId = params.get("venue") ?? "third-floor";
const base = `${import.meta.env.BASE_URL}venues/${venueId}/`;

// The timeline, in seconds.
const PLAN = 5.5; // the floor plan, from above
const RISE = 3; // tilting down as the walls rise
const STOP = 4; // each zone
const WHOLE = 5; // the whole venue
const VIEW = 2.2; // each view from inside
const END = 3;
/** The building is opened at this height (metres) to look into the rooms, and stands this much lower while it is still a plan. */
const OPEN = 2.5;
const LOW = 0.42;

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const ramp = (t: number, from: number, to: number) => ease(clamp01((t - from) / (to - from)));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const pad = (n: number) => String(n).padStart(2, "0");

async function start() {
  const root = document.getElementById("root")!;
  root.innerHTML = `<div id="intro"><canvas></canvas><div class="vignette"></div><div class="shade"></div>
    <svg class="lines"></svg><div class="tags"></div><div class="bar top"></div><div class="bar bottom"></div>
    <div class="hud">
    <div class="brand"></div><div class="step"></div><div class="num"></div><div class="title"></div><div class="sub"></div>
    <div class="panel"><div class="plabel"></div><div class="pvalue"></div><svg class="chart" viewBox="0 0 200 54" preserveAspectRatio="none"></svg><div class="pfoot"></div></div>
    <div class="legend"></div><div class="caption"></div><div class="walk"></div><div class="steps"></div>
    <div class="end"><div><h1>Door<b>/</b>way</h1><p>Walk it. Find your way. Meet inside.</p><small>VIEWER · AR GUIDE · VR WALK · ARENA</small></div></div>
  </div></div>`;
  const $ = (c: string) => root.querySelector<HTMLElement>("." + c)!;
  const canvas = root.querySelector("canvas")!;

  const json = (file: string) => fetch(base + file).then((r) => r.json());
  const [venue, placeFile, plan] = (await Promise.all([json("venue.json"), json("pois.json"), json("intro.json")])) as [{ name: string; collider: { url: string; hiResUrl?: string } }, { pois: Place[] } | Place[], Plan];
  const places = Array.isArray(placeFile) ? placeFile : placeFile.pois;
  const at = (id: string) => new THREE.Vector3(...(places.find((p) => p.id === id)?.position ?? [0, 0, 0]));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040a14);
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);

  // The picture is drawn with light that can be brighter than white, and the brightest of it glows.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.7, 0.8, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // What every surface of the model shares: where the real scan shows through the hologram, and how much of it is drawn.
  const shared = {
    uFocus: { value: new THREE.Vector3() },
    uRadius: { value: 6 },
    uReveal: { value: 0 },
    uAll: { value: 0 },
    uCut: { value: 99 },
    uDrawC: { value: new THREE.Vector3() },
    uDraw: { value: 0 },
    uSweep: { value: 1e6 },
  };
  const hologram = (m: THREE.Material) => {
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;").replace("#include <project_vertex>", "#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nuniform vec3 uFocus;\nuniform float uRadius;\nuniform float uReveal;\nuniform float uAll;\nuniform float uCut;\nuniform vec3 uDrawC;\nuniform float uDraw;\nuniform float uSweep;")
        .replace(
          "#include <dithering_fragment>",
          /* glsl */ `#include <dithering_fragment>
          {
            // Above the cut the building is open, so the rooms can be looked into; beyond the drawing front nothing is drawn yet.
            if (vAt.y > uCut) discard;
            float reach = distance(vAt.xz, uDrawC.xz);
            if (reach > uDraw) discard;
            // The scan has slivers of triangles with no area: they get a plain upward face, not a broken one
            // (one broken pixel would spread through the glow and blank the picture).
            vec3 n = cross(dFdx(vAt), dFdy(vAt));
            n = dot(n, n) > 1e-16 ? normalize(n) : vec3(0.0, 1.0, 0.0);
            float level = smoothstep(0.6, 0.85, abs(n.y));
            // Floors: deep blue under a fine one-metre grid, with a bolder line every five.
            vec2 cell = abs(fract(vAt.xz) - 0.5);
            vec2 block = abs(fract(vAt.xz / 5.0) - 0.5);
            float fine = smoothstep(0.468, 0.5, max(cell.x, cell.y));
            float bold = smoothstep(0.492, 0.5, max(block.x, block.y));
            vec3 ground = vec3(0.022, 0.105, 0.26) + vec3(0.05, 0.3, 0.6) * (fine * 0.32 + bold * 0.55);
            // Walls: glass that brightens towards its top and its edges, ruled with level lines.
            float height = clamp(vAt.y / max(uCut, 0.01), 0.0, 1.0);
            float rim = pow(1.0 - abs(dot(n, normalize(cameraPosition - vAt))), 2.5);
            float rule = smoothstep(0.44, 0.5, abs(fract(vAt.y * 2.5) - 0.5));
            vec3 wall = vec3(0.05, 0.3, 0.78) * (0.3 + 0.7 * height) + vec3(0.2, 0.55, 1.0) * (rim * 0.55 + rule * 0.16);
            vec3 holo = pow(mix(wall, ground, level), vec3(2.2));
            // Light that glows: the cut tops of the walls, the front the plan is drawn from, and the scanning beam.
            float top = smoothstep(uCut - 0.07, uCut, vAt.y);
            float front = smoothstep(uDraw - 0.5, uDraw, reach);
            float beam = smoothstep(0.55, 0.0, abs(vAt.x - uSweep));
            holo += vec3(0.4, 0.85, 1.0) * (top * 1.5 + front * 2.6 + beam * 1.3);
            // Around a stop the hologram dims, so the eye goes to the part that has become real.
            holo *= mix(1.0, 0.42, uReveal);
            float away = distance(vAt.xz, uFocus.xz);
            float real = max(uAll, uReveal * smoothstep(uRadius, uRadius - 2.2, away));
            // A ring of light on the floor marks where the hologram turns into the scan.
            float ring = smoothstep(0.28, 0.0, abs(away - (uRadius - 1.1))) * uReveal * (1.0 - uAll) * level;
            vec3 lit = mix(holo, gl_FragColor.rgb, real) + vec3(0.35, 0.85, 1.0) * ring * 1.4;
            gl_FragColor.rgb = clamp(real >= 1.0 ? gl_FragColor.rgb : lit, vec3(0.0), vec3(6.0));
          }`,
        );
    };
    m.customProgramCacheKey = () => "intro-hologram-3";
    m.side = THREE.DoubleSide;
    return m;
  };

  const gltf = await new GLTFLoader().loadAsync(base + (venue.collider.hiResUrl ?? venue.collider.url));
  const model = gltf.scene;
  model.traverse((obj) => {
    // Parts kept only for walking are not drawn, as in the viewer.
    if (obj.userData.doorwayColliderOnly) obj.visible = false;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    mesh.material = ([] as THREE.Material[]).concat(mesh.material).map((m) => {
      const std = m as THREE.MeshStandardMaterial;
      // The scan's pictures already hold the room's light: shown unlit, as the viewer shows them.
      if (std.aoMap) {
        std.aoMap.colorSpace = THREE.SRGBColorSpace;
        return hologram(new THREE.MeshBasicMaterial({ map: std.map, color: std.color, lightMap: std.aoMap, lightMapIntensity: 2 * Math.PI, toneMapped: false }));
      }
      if (std.map) return hologram(new THREE.MeshBasicMaterial({ map: std.map, toneMapped: false }));
      if (mesh.geometry.attributes.color) return hologram(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
      return hologram(new THREE.MeshBasicMaterial({ color: std.color ?? 0x888888, toneMapped: false }));
    })[0];
  });
  const lift = new THREE.Group();
  lift.add(model);
  scene.add(lift);

  const box = new THREE.Box3().setFromObject(model);
  const middle = box.getCenter(new THREE.Vector3()).setY(0);
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  shared.uDrawC.value.copy(middle);

  // A drawing board under everything: a grid that fades into the dark.
  const grid = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 9, span * 9).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uC: { value: middle }, uSpan: { value: span } },
      vertexShader: "varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }",
      fragmentShader: /* glsl */ `varying vec3 vP; uniform vec3 uC; uniform float uSpan;
        float lines(vec2 p) { vec2 a = 0.5 - abs(fract(p) - 0.5); vec2 w = fwidth(p); return 1.0 - smoothstep(0.0, 1.4, min(a.x / w.x, a.y / w.y)); }
        void main() {
          float small = lines(vP.xz / 2.0), big = lines(vP.xz / 10.0);
          float fade = 1.0 - smoothstep(uSpan * 0.5, uSpan * 1.9, distance(vP.xz, uC.xz));
          gl_FragColor = vec4(vec3(0.03, 0.2, 0.5) * small * 0.5 + vec3(0.06, 0.34, 0.75) * big, (small * 0.45 + big * 0.8) * fade);
        }`,
    }),
  );
  grid.position.y = -0.08;
  scene.add(grid);

  // Motes of light drifting up through the picture.
  const MOTES = 520, TALL = 14;
  const seeds = Array.from({ length: MOTES }, (_, i) => {
    const r = (k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    return { x: middle.x + (r(1) - 0.5) * span * 2.2, z: middle.z + (r(2) - 0.5) * span * 2.2, y: r(3) * TALL, v: 0.15 + r(4) * 0.4, p: r(5) * 6.28 };
  });
  const moteAt = new Float32Array(MOTES * 3);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(moteAt, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: new THREE.Color(0.5, 1.2, 2.2), size: 0.11, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  motes.frustumCulled = false;
  scene.add(motes);

  const zones = plan.zones.map((z) => ({ ...z, at: at(z.poi) }));
  const near = (z: (typeof zones)[number]) => places.filter((p) => Math.hypot(p.position[0] - z.at.x, p.position[2] - z.at.z) < z.radius);
  // A few of each zone's places are named on the picture: ones well apart, so their names do not sit on each other.
  const named = zones.map((z) => {
    const picked: Place[] = [];
    for (const p of near(z).filter((q) => q.id !== z.poi).sort((a, b) => a.name.length - b.name.length)) {
      if (picked.length < 4 && picked.every((q) => Math.hypot(q.position[0] - p.position[0], q.position[2] - p.position[2]) > 2.4)) picked.push(p);
    }
    return picked;
  });
  const steps = zones.length + 1;
  const T1 = PLAN + RISE;
  const T2 = T1 + zones.length * STOP;
  const T3 = T2 + WHOLE;
  const T4 = T3 + plan.views.length * VIEW;
  const duration = T4 + END;

  /** The camera looks at `target` from `far` away, turned `turn` degrees round it and `down` degrees above the floor. */
  const pose = (target: THREE.Vector3, far: number, turn: number, down: number) => {
    const a = THREE.MathUtils.degToRad(turn), e = THREE.MathUtils.degToRad(down);
    return { target, eye: new THREE.Vector3(target.x + Math.sin(a) * Math.cos(e) * far, target.y + Math.sin(e) * far, target.z + Math.cos(a) * Math.cos(e) * far) };
  };
  const fromAbove = pose(middle, span * 2.05, 0, 80);
  const overall = (turn: number) => pose(middle, span * 1.55, turn, 42);
  const stop = (i: number, drift: number) => pose(zones[i].at, zones[i].radius * 3.9, zones[i].turn + drift, 44);
  const eye = new THREE.Vector3(), target = new THREE.Vector3();
  const between = (a: { eye: THREE.Vector3; target: THREE.Vector3 }, b: { eye: THREE.Vector3; target: THREE.Vector3 }, k: number) => {
    eye.lerpVectors(a.eye, b.eye, k);
    target.lerpVectors(a.target, b.target, k);
  };

  const chart = root.querySelector<SVGElement>(".chart")!;
  const lines = root.querySelector<SVGElement>(".lines")!;
  const bars = (values: number[], grow: number) => {
    const top = Math.max(...values, 1), w = 200 / values.length;
    chart.innerHTML = values.map((v, i) => { const h = (v / top) * 50 * grow; return `<rect x="${(i * w + w * 0.2).toFixed(1)}" y="${(54 - h).toFixed(1)}" width="${(w * 0.6).toFixed(1)}" height="${h.toFixed(1)}" rx="0.8" fill="url(#rise)" />`; }).join("") + `<defs><linearGradient id="rise" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fe0ff"/><stop offset="1" stop-color="#1f6fc4"/></linearGradient></defs>`;
  };
  const show = (el: Element, opacity: number) => {
    (el as HTMLElement).style.opacity = String(clamp01(opacity));
    (el as HTMLElement).style.visibility = opacity <= 0.001 ? "hidden" : "visible";
  };
  /** The picture's size in pixels. On a phone held upright it is drawn on its side, so it is as wide as the screen is tall. */
  let wide = window.innerWidth, tall = window.innerHeight;
  /** Where a point of the venue falls on the picture, in pixels. */
  const spot = new THREE.Vector3();
  const onScreen = (p: THREE.Vector3 | number[]) => {
    if (Array.isArray(p)) spot.set(p[0], p[1], p[2]);
    else spot.copy(p);
    spot.project(camera);
    return { x: (spot.x * 0.5 + 0.5) * wide, y: (-spot.y * 0.5 + 0.5) * tall };
  };

  $("steps").innerHTML = Array.from({ length: steps + 1 }, () => `<i></i>`).join("");
  const dots = Array.from($("steps").children) as HTMLElement[];
  const tagBox = $("tags");

  function frame(t: number) {
    t = Math.min(duration - 0.001, Math.max(0, t));
    let blur = 0;
    camera.fov = 30;
    shared.uCut.value = OPEN;
    shared.uReveal.value = 0;
    shared.uAll.value = 0;
    shared.uDraw.value = 999;
    shared.uSweep.value = 1e6;
    lift.scale.y = 1;
    grid.visible = motes.visible = true;
    bloom.strength = 0.75;
    const hud = { num: "", title: "", sub: "", step: "", panel: 0, legend: 0, caption: "", captionOn: 0, walk: "", end: 0, text: 1, at: -1, zone: -1, u: 0, inside: 0 };

    if (t < PLAN) {
      // 00: the plan is drawn outwards from the middle, seen from above.
      between(fromAbove, fromAbove, 0);
      eye.y *= mix(1.06, 1, ramp(t, 0, PLAN));
      shared.uDraw.value = ramp(t, 0.2, 3.2) * span * 0.8;
      // The building stands low with its top cut away, so the walls read as the lines of a plan.
      shared.uCut.value = OPEN * LOW;
      lift.scale.y = LOW;
      // Once drawn, a beam of light is passed over it.
      shared.uSweep.value = mix(box.min.x - 2, box.max.x + 2, clamp01((t - 3.1) / 2.2));
      Object.assign(hud, { num: "00", title: "Floor plan", sub: `${venue.name}<br>${plan.totals.width} m × ${plan.totals.depth} m · ${plan.totals.area} m² of walkable floor`, step: "FROM OUR OWN 3D SCAN", legend: ramp(t, 2.2, 3.2), text: ramp(t, 0.1, 0.8), at: 0 });
    } else if (t < T1) {
      // The walls rise as the view comes down beside the building.
      const k = ramp(t, PLAN, T1);
      between(fromAbove, overall(-30), k);
      lift.scale.y = mix(LOW, 1, ramp(t, PLAN + 0.3, T1 - 0.4));
      shared.uCut.value = OPEN * lift.scale.y;
      Object.assign(hud, { num: "00", title: "Floor plan", sub: "The plan rises into the building", step: "FROM OUR OWN 3D SCAN", legend: 1 - ramp(t, PLAN, PLAN + 0.6), at: 0 });
    } else if (t < T2) {
      // 01 … : a stop at each zone, where the hologram gives way to the real scan.
      const i = Math.floor((t - T1) / STOP), u = t - T1 - i * STOP, z = zones[i];
      const before = i === 0 ? overall(-30) : stop(i - 1, STOP * 4);
      between(before, stop(i, u * 4), ramp(u, 0, 0.9));
      blur = Math.sin(Math.PI * clamp01(u / 0.7)) * 14;
      shared.uFocus.value.copy(z.at);
      shared.uRadius.value = z.radius;
      shared.uReveal.value = ramp(u, 0.5, 1.6);
      // The beam crosses the zone as it becomes real.
      shared.uSweep.value = mix(z.at.x - z.radius - 1, z.at.x + z.radius + 1, clamp01((u - 0.45) / 1.3));
      const here = near(z), grow = ramp(u, 0.9, 2.2);
      const value = z.value ?? z.walk;
      $("plabel").textContent = z.label ?? "Walk from the entrance";
      $("pvalue").innerHTML = `${(value * grow).toFixed(z.value ? 0 : 1)}<span>${z.unit ?? "m"}</span>`;
      const walks = here.map((p) => plan.walk[p.id] ?? 0).filter((v) => v > 0).sort((a, b) => a - b).slice(0, 10);
      bars(walks.length > 2 ? walks : [1, 2, 3], grow);
      $("pfoot").innerHTML = `<div><b>${Math.round(here.length * grow)}</b>places tagged here</div><div><b>${Math.round((z.walk / 1.3) * grow)} s</b>walk from the entrance</div>`;
      Object.assign(hud, { num: pad(i + 1), title: z.title, sub: z.sub, step: `STEP ${pad(i + 1)} / ${pad(steps)}`, panel: ramp(u, 0.7, 1.3), text: ramp(u, 0.35, 0.8), at: i + 1, zone: i, u });
    } else if (t < T3) {
      // The whole venue, all of it now the real scan.
      const u = t - T2;
      between(stop(zones.length - 1, STOP * 4), overall(40 + u * 7), ramp(u, 0, 1.1));
      blur = Math.sin(Math.PI * clamp01(u / 0.7)) * 14;
      shared.uFocus.value.copy(zones[zones.length - 1].at);
      shared.uRadius.value = mix(zones[zones.length - 1].radius, span * 2, ramp(u, 0.3, 2.2));
      shared.uReveal.value = 1;
      bloom.strength = mix(0.75, 0.4, ramp(u, 0.5, 2.2));
      const grow = ramp(u, 0.9, 2.4);
      $("plabel").textContent = "Places you can be guided to";
      $("pvalue").innerHTML = `${Math.round(plan.totals.places * grow)}<span>places</span>`;
      bars(Object.values(plan.walk).filter((v): v is number => !!v).sort((a, b) => a - b).filter((_, k) => k % 2 === 0), grow);
      $("pfoot").innerHTML = `<div><b>${Math.round(plan.totals.area * grow)} m²</b>walkable floor</div><div><b>${Math.round(plan.totals.seats * grow)}</b>seats</div><div><b>${Math.round(plan.totals.exits * grow)}</b>exits marked</div><div><b>${plan.totals.width} × ${plan.totals.depth} m</b>across</div>`;
      Object.assign(hud, { num: pad(steps), title: "The whole venue", sub: "Every room, corridor and seat, as it stands", step: `STEP ${pad(steps)} / ${pad(steps)}`, panel: ramp(u, 0.7, 1.3), text: ramp(u, 0.35, 0.8), caption: "FROM SCAN TO SPACE", captionOn: ramp(u, 2.4, 3.2) * (1 - ramp(u, WHOLE - 0.4, WHOLE)), at: steps });
    } else if (t < T4) {
      // Inside: what a visitor sees, walking through it. Shown wide, like a film.
      const i = Math.floor((t - T3) / VIEW), u = t - T3 - i * VIEW, v = plan.views[i];
      const from = new THREE.Vector3(...v.at), to = new THREE.Vector3(...v.look);
      eye.copy(from).addScaledVector(to.clone().sub(from).normalize(), u * 0.35);
      target.copy(to);
      camera.fov = 66;
      shared.uAll.value = 1;
      shared.uCut.value = 99;
      grid.visible = motes.visible = false;
      bloom.strength = 0.16;
      blur = Math.sin(Math.PI * clamp01(u / 0.5)) * 18;
      Object.assign(hud, { walk: `<span>WALK IT</span><b>${pad(i + 1)}</b><em>/ ${pad(plan.views.length)}</em><i>${v.label}</i>`, text: 0, inside: ramp(t, T3, T3 + 0.5) * (1 - ramp(t, T4 - 0.3, T4)) });
    } else {
      between(overall(60), overall(60), 0);
      shared.uAll.value = 1;
      Object.assign(hud, { end: ramp(t, T4, T4 + 0.5), text: 0 });
    }

    for (let i = 0; i < MOTES; i++) {
      const s = seeds[i];
      moteAt[i * 3] = s.x + Math.sin(t * 0.3 + s.p) * 0.4;
      moteAt[i * 3 + 1] = (s.y + t * s.v) % TALL;
      moteAt[i * 3 + 2] = s.z + Math.cos(t * 0.24 + s.p) * 0.4;
    }
    moteGeo.attributes.position.needsUpdate = true;

    camera.position.copy(eye);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    canvas.style.filter = blur > 0.3 ? `blur(${blur.toFixed(1)}px) brightness(${(1 + blur / 40).toFixed(2)})` : "";

    $("brand").innerHTML = `Door<b>/</b>way · ${venue.name}`;
    $("step").textContent = hud.step;
    $("num").textContent = hud.num;
    $("title").textContent = hud.title;
    $("sub").innerHTML = hud.sub;
    for (const c of ["brand", "step", "num", "title", "sub"]) show($(c), hud.text);
    show($("panel"), hud.panel);
    show($("legend"), hud.legend);
    $("caption").textContent = hud.caption;
    show($("caption"), hud.captionOn);
    $("walk").innerHTML = hud.walk;
    show($("walk"), hud.inside);
    show($("end"), hud.end);
    show($("shade"), hud.text);
    show($("steps"), hud.at >= 0 ? hud.text : 0);
    dots.forEach((d, i) => {
      d.classList.toggle("on", i === hud.at);
      d.classList.toggle("done", i < hud.at);
    });
    for (const b of root.querySelectorAll<HTMLElement>(".bar")) b.style.height = `${(hud.inside * 12.2).toFixed(2)}%`;

    // The figures are tied to the place they describe: a line from the panel to the zone, and names on a few of its places.
    let drawn = "", tags = "";
    if (hud.zone >= 0 && blur < 0.3) {
      const z = zones[hud.zone], k = ramp(hud.u, 1.1, 1.9), p = onScreen(z.at);
      const panelBox = $("panel"), sx = panelBox.offsetLeft, sy = panelBox.offsetTop + panelBox.offsetHeight * 0.5, mx = sx - 60;
      const ex = mx + (p.x - mx) * k, ey = sy + (p.y - sy) * k;
      const pulse = 9 + ((hud.u * 0.9) % 1) * 16;
      drawn += `<polyline points="${sx},${sy} ${mx},${sy} ${ex.toFixed(1)},${ey.toFixed(1)}" fill="none" stroke="#5fd0ff" stroke-width="1.3" opacity="${(0.85 * hud.panel).toFixed(2)}"/>`;
      if (k > 0.98) drawn += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#bff0ff"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${pulse.toFixed(1)}" fill="none" stroke="#5fd0ff" stroke-width="1.2" opacity="${(1 - (pulse - 9) / 16).toFixed(2)}"/>`;
      named[hud.zone].forEach((place, n) => {
        const on = ramp(hud.u, 1.5 + n * 0.28, 1.9 + n * 0.28) * (1 - ramp(hud.u, STOP - 0.35, STOP));
        if (on <= 0.01) return;
        const q = onScreen([place.position[0], Math.min(place.position[1], OPEN - 0.2), place.position[2]]);
        const up = 46 + (n % 2) * 26;
        drawn += `<line x1="${q.x.toFixed(1)}" y1="${q.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${(q.y - up).toFixed(1)}" stroke="#9fe2ff" stroke-width="1" opacity="${(on * 0.8).toFixed(2)}"/><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="3" fill="#9fe2ff" opacity="${on.toFixed(2)}"/>`;
        tags += `<span style="left:${q.x.toFixed(1)}px;top:${(q.y - up).toFixed(1)}px;opacity:${on.toFixed(2)}">${place.name}</span>`;
      });
    }
    lines.innerHTML = drawn;
    tagBox.innerHTML = tags;

    composer.render();
  }

  $("legend").innerHTML = zones.map((z, i) => `<div><span><i>${pad(i + 1)}</i>${z.title}</span><b>${z.walk.toFixed(1)} m</b></div>`).join("") + `<div><span style="color:#6f93b3">walking distance from the entrance</span></div>`;

  const fit = () => {
    // The introduction is a wide picture. A phone held upright shows it turned a quarter, filling the screen,
    // to be watched with the phone on its side.
    const upright = window.innerHeight > window.innerWidth * 1.15;
    const w = (wide = upright ? window.innerHeight : window.innerWidth), h = (tall = upright ? window.innerWidth : window.innerHeight);
    const stage = root.querySelector<HTMLElement>("#intro")!;
    stage.style.width = `${w}px`;
    stage.style.height = `${h}px`;
    stage.style.transform = upright ? "rotate(90deg) translateY(-100%)" : "";
    stage.style.setProperty("--u", `${Math.min(w, h * 1.778) / 100}px`);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    lines.setAttribute("viewBox", `0 0 ${w} ${h}`);
  };
  window.addEventListener("resize", fit);
  fit();

  // Played live it loops; a recorder asks for each frame by its time instead (?intro&capture).
  let held = params.has("capture");
  (window as unknown as { __intro?: unknown }).__intro = { duration, seek: (t: number) => { held = true; frame(t); } };
  const began = performance.now();
  const tick = () => {
    if (!held) frame(((performance.now() - began) / 1000) % (duration + 1.5));
    requestAnimationFrame(tick);
  };
  frame(0);
  tick();
  document.title = `${venue.name} · Doorway`;
}

void start();
