import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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
  root.innerHTML = `<div id="intro"><canvas></canvas><div class="shade"></div><div class="hud">
    <div class="brand"></div><div class="step"></div><div class="num"></div><div class="title"></div><div class="sub"></div>
    <div class="panel"><div class="plabel"></div><div class="pvalue"></div><svg class="chart" viewBox="0 0 200 54" preserveAspectRatio="none"></svg><div class="pfoot"></div></div>
    <div class="legend"></div><div class="caption"></div><div class="walk"></div>
    <div class="end"><div><h1>Door<b>/</b>way</h1><p>Walk it. Find your way. Meet inside.</p><small>VIEWER · AR GUIDE · VR WALK · ARENA</small></div></div>
  </div></div>`;
  const $ = (c: string) => root.querySelector<HTMLElement>("." + c)!;
  const canvas = root.querySelector("canvas")!;

  const json = (file: string) => fetch(base + file).then((r) => r.json());
  const [venue, placeFile, plan] = (await Promise.all([json("venue.json"), json("pois.json"), json("intro.json")])) as [{ name: string; collider: { url: string; hiResUrl?: string } }, { pois: Place[] } | Place[], Plan];
  const places = Array.isArray(placeFile) ? placeFile : placeFile.pois;
  const at = (id: string) => new THREE.Vector3(...(places.find((p) => p.id === id)?.position ?? [0, 0, 0]));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);

  // What every surface of the model shares: where the real scan shows through the hologram, and how much of it is drawn.
  const shared = {
    uFocus: { value: new THREE.Vector3() },
    uRadius: { value: 6 },
    uReveal: { value: 0 },
    uAll: { value: 0 },
    uCut: { value: 99 },
    uDrawC: { value: new THREE.Vector3() },
    uDraw: { value: 0 },
  };
  const hologram = (m: THREE.Material) => {
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;").replace("#include <project_vertex>", "#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nuniform vec3 uFocus;\nuniform float uRadius;\nuniform float uReveal;\nuniform float uAll;\nuniform float uCut;\nuniform vec3 uDrawC;\nuniform float uDraw;")
        .replace(
          "#include <dithering_fragment>",
          /* glsl */ `#include <dithering_fragment>
          {
            // Above the cut the building is open, so the rooms can be looked into; beyond the drawing front nothing is drawn yet.
            if (vAt.y > uCut) discard;
            float reach = distance(vAt.xz, uDrawC.xz);
            if (reach > uDraw) discard;
            vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
            vec2 cell = abs(fract(vAt.xz) - 0.5);
            float line = smoothstep(0.465, 0.5, max(cell.x, cell.y));
            vec3 ground = vec3(0.025, 0.13, 0.31) + vec3(0.06, 0.34, 0.66) * line * 0.55;
            float rim = pow(1.0 - abs(dot(n, normalize(cameraPosition - vAt))), 2.0);
            vec3 wall = vec3(0.09, 0.42, 0.93) * (0.5 + 0.5 * rim) + vec3(0.25, 0.62, 1.0) * smoothstep(uCut - 0.1, uCut, vAt.y);
            vec3 holo = mix(wall, ground, smoothstep(0.6, 0.85, abs(n.y)));
            holo += vec3(0.35, 0.8, 1.0) * smoothstep(uDraw - 0.7, uDraw, reach);
            // Around a stop the hologram dims, so the eye goes to the part that has become real.
            holo *= mix(1.0, 0.5, uReveal);
            float real = max(uAll, uReveal * smoothstep(uRadius, uRadius - 2.2, distance(vAt.xz, uFocus.xz)));
            gl_FragColor.rgb = mix(holo, gl_FragColor.rgb, real);
          }`,
        );
    };
    m.customProgramCacheKey = () => "intro-hologram";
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

  // A faint grid under everything, like a drawing board.
  const grid = new THREE.GridHelper(span * 3, Math.round(span * 3), 0x1f6fb8, 0x0f3a66);
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.35;
  grid.position.set(middle.x, -0.08, middle.z);
  scene.add(grid);

  const zones = plan.zones.map((z) => ({ ...z, at: at(z.poi) }));
  const near = (z: (typeof zones)[number]) => places.filter((p) => Math.hypot(p.position[0] - z.at.x, p.position[2] - z.at.z) < z.radius);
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
  const bars = (values: number[], grow: number, hot = -1) => {
    const top = Math.max(...values, 1), w = 200 / values.length;
    chart.innerHTML = values.map((v, i) => { const h = (v / top) * 50 * grow; return `<rect x="${(i * w + w * 0.18).toFixed(1)}" y="${(54 - h).toFixed(1)}" width="${(w * 0.64).toFixed(1)}" height="${h.toFixed(1)}" fill="${i === hot ? "#5fd0ff" : "#2f7fc4"}" />`; }).join("");
  };
  const show = (el: HTMLElement, opacity: number) => {
    el.style.opacity = String(clamp01(opacity));
    el.style.visibility = opacity <= 0.001 ? "hidden" : "visible";
  };

  function frame(t: number) {
    t = Math.min(duration - 0.001, Math.max(0, t));
    let blur = 0;
    camera.fov = 30;
    shared.uCut.value = OPEN;
    shared.uReveal.value = 0;
    shared.uAll.value = 0;
    shared.uDraw.value = 999;
    lift.scale.y = 1;
    grid.visible = true;
    const hud = { num: "", title: "", sub: "", step: "", panel: 0, legend: 0, caption: "", captionOn: 0, walk: "", end: 0, text: 1 };

    if (t < PLAN) {
      // 00: the plan is drawn outwards from the middle, seen from straight above.
      between(fromAbove, fromAbove, 0);
      eye.y *= mix(1.06, 1, ramp(t, 0, PLAN));
      shared.uDraw.value = ramp(t, 0.2, 3.2) * span * 0.8;
      // The building stands at half its height with its top cut away, so the walls read as the lines of a plan.
      shared.uCut.value = OPEN * LOW;
      lift.scale.y = LOW;
      Object.assign(hud, { num: "00", title: "Floor plan", sub: `${venue.name}<br>${plan.totals.width} m × ${plan.totals.depth} m · ${plan.totals.area} m² of walkable floor`, step: "FROM OUR OWN 3D SCAN", legend: ramp(t, 2.2, 3.2), text: ramp(t, 0.1, 0.8) });
    } else if (t < T1) {
      // The walls rise as the view comes down beside the building.
      const k = ramp(t, PLAN, T1);
      between(fromAbove, overall(-30), k);
      lift.scale.y = mix(LOW, 1, ramp(t, PLAN + 0.3, T1 - 0.4));
      shared.uCut.value = OPEN * lift.scale.y;
      Object.assign(hud, { num: "00", title: "Floor plan", sub: "The plan rises into the building", step: "FROM OUR OWN 3D SCAN", legend: 1 - ramp(t, PLAN, PLAN + 0.6) });
    } else if (t < T2) {
      // 01 … : a stop at each zone, where the hologram gives way to the real scan.
      const i = Math.floor((t - T1) / STOP), u = t - T1 - i * STOP, z = zones[i];
      const before = i === 0 ? overall(-30) : stop(i - 1, STOP * 4);
      between(before, stop(i, u * 4), ramp(u, 0, 0.9));
      blur = Math.sin(Math.PI * clamp01(u / 0.7)) * 14;
      shared.uFocus.value.copy(z.at);
      shared.uRadius.value = z.radius;
      shared.uReveal.value = ramp(u, 0.5, 1.6);
      const here = near(z), grow = ramp(u, 0.9, 2.2);
      const value = z.value ?? z.walk;
      $("plabel").textContent = z.label ?? "Walk from the entrance";
      $("pvalue").innerHTML = `${(value * grow).toFixed(z.value ? 0 : 1)}<span>${z.unit ?? "m"}</span>`;
      const walks = here.map((p) => plan.walk[p.id] ?? 0).filter((v) => v > 0).sort((a, b) => a - b).slice(0, 10);
      bars(walks.length > 2 ? walks : [1, 2, 3], grow);
      $("pfoot").innerHTML = `<div><b>${Math.round(here.length * grow)}</b>places tagged here</div><div><b>${Math.round((z.walk / 1.3) * grow)} s</b>walk from the entrance</div>`;
      Object.assign(hud, { num: pad(i + 1), title: z.title, sub: z.sub, step: `STEP ${pad(i + 1)} / ${pad(steps)}`, panel: ramp(u, 0.7, 1.3), text: ramp(u, 0.35, 0.8) });
    } else if (t < T3) {
      // The whole venue, all of it now the real scan.
      const u = t - T2;
      between(stop(zones.length - 1, STOP * 4), overall(40 + u * 7), ramp(u, 0, 1.1));
      blur = Math.sin(Math.PI * clamp01(u / 0.7)) * 14;
      shared.uFocus.value.copy(zones[zones.length - 1].at);
      shared.uRadius.value = mix(zones[zones.length - 1].radius, span * 2, ramp(u, 0.3, 2.2));
      shared.uReveal.value = 1;
      const grow = ramp(u, 0.9, 2.4);
      $("plabel").textContent = "Places you can be guided to";
      $("pvalue").innerHTML = `${Math.round(plan.totals.places * grow)}<span>places</span>`;
      bars(Object.values(plan.walk).filter((v): v is number => !!v).sort((a, b) => a - b).filter((_, k) => k % 2 === 0), grow);
      $("pfoot").innerHTML = `<div><b>${Math.round(plan.totals.area * grow)} m²</b>walkable floor</div><div><b>${Math.round(plan.totals.seats * grow)}</b>seats</div><div><b>${Math.round(plan.totals.exits * grow)}</b>exits marked</div><div><b>${plan.totals.width} × ${plan.totals.depth} m</b>across</div>`;
      Object.assign(hud, { num: pad(steps), title: "The whole venue", sub: "Every room, corridor and seat, as it stands", step: `STEP ${pad(steps)} / ${pad(steps)}`, panel: ramp(u, 0.7, 1.3), text: ramp(u, 0.35, 0.8), caption: "FROM SCAN TO SPACE", captionOn: ramp(u, 2.4, 3.2) * (1 - ramp(u, WHOLE - 0.4, WHOLE)) });
    } else if (t < T4) {
      // Inside: what a visitor sees, walking through it.
      const i = Math.floor((t - T3) / VIEW), u = t - T3 - i * VIEW, v = plan.views[i];
      const from = new THREE.Vector3(...v.at), to = new THREE.Vector3(...v.look);
      eye.copy(from).addScaledVector(to.clone().sub(from).normalize(), u * 0.35);
      target.copy(to);
      camera.fov = 68;
      shared.uAll.value = 1;
      shared.uCut.value = 99;
      grid.visible = false;
      blur = Math.sin(Math.PI * clamp01(u / 0.5)) * 18;
      Object.assign(hud, { walk: `Walk it<b>${pad(i + 1)}</b> <span style="font-size:.6em;color:#cfe3f5;margin-left:.6em">${v.label}</span>`, text: 0 });
    } else {
      between(overall(60), overall(60), 0);
      shared.uAll.value = 1;
      Object.assign(hud, { end: ramp(t, T4, T4 + 0.5), text: 0 });
    }

    camera.position.copy(eye);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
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
    show($("walk"), hud.walk ? 1 : 0);
    show($("end"), hud.end);
    show($("shade"), hud.text);
    renderer.render(scene, camera);
  }

  $("legend").innerHTML = zones.map((z, i) => `<div><span><i>${pad(i + 1)}</i>${z.title}</span><b>${z.walk.toFixed(1)} m</b></div>`).join("") + `<div><span style="color:#6f93b3">walking distance from the entrance</span></div>`;

  const fit = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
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
