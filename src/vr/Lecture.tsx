import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useApp } from "../store";
import { playerView } from "../scene/playerView";
import { getNavWorld, poiGoal, pointAlong } from "../nav/runtime";
import { findRoute, type Point } from "../nav/navmesh";
import { speak, voiceSupported } from "../nav/voice";
import { LECTURER, makeFigure, type Figure } from "../play/characters";
import { useVr } from "./mode";

/** The talk: one slide and what the lecturer says over it. */
export const SLIDES: { title: string; lines: string[]; say: string }[] = [
  { title: "Welcome", lines: ["You walked here in VR,", "on your own two feet."], say: "Good evening, and welcome to the auditorium. You walked here in VR, on your own two feet." },
  { title: "What is Doorway?", lines: ["A real place, scanned in 3D.", "Open it in a browser and walk in."], say: "Doorway is a real place, scanned in three D. You open it in a browser and walk in." },
  { title: "Find your way", lines: ["Pick a place: a route is drawn on the floor.", "In the viewer, in AR, and now in VR."], say: "Pick any place and a route is drawn on the floor. It works in the viewer, in AR over your camera, and now in VR." },
  { title: "For everyone", lines: ["A voice guide reads the way", "for visitors who cannot see the screen."], say: "A voice guide reads the way for visitors who cannot see the screen." },
  { title: "Meet inside the scan", lines: ["Friends join a room with a code,", "talk, and play a match."], say: "Friends can join a room with a code, talk to each other, and play a match inside the scan." },
  { title: "Thank you", lines: ["Look around the hall.", "The stage is yours."], say: "Thank you for coming. Take a look around the hall." },
];

/** The visitor has to come this close to the stage (metres) for the lecturer to walk on. */
const NEAR = 13;
const WALK_SPEED = 1.25;
const BOARD = { width: 3.0, height: 1.69 };

function drawSlide(canvas: HTMLCanvasElement, index: number) {
  const c = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  c.fillStyle = "#0f1614";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#4fc49c";
  c.font = "700 34px system-ui, sans-serif";
  c.textBaseline = "top";
  c.fillText("Door/way", 56, 44);
  c.fillStyle = "#6f7d76";
  c.textAlign = "right";
  c.font = "500 26px system-ui, sans-serif";
  c.fillText(index < 0 ? "" : `${index + 1} / ${SLIDES.length}`, w - 56, 48);
  c.textAlign = "left";
  const slide = SLIDES[index];
  c.fillStyle = "#eef3f0";
  c.font = "700 84px system-ui, sans-serif";
  c.fillText(slide ? slide.title : "The lecture starts when you arrive", 56, slide ? 170 : 220, w - 112);
  c.fillStyle = "#b9c6bf";
  c.font = "400 44px system-ui, sans-serif";
  (slide?.lines ?? []).forEach((line, i) => c.fillText(line, 56, 310 + i * 66, w - 112));
}

/**
 * A lecture in the auditorium. When the visitor comes into the hall, a lecturer walks onto the stage and gives a
 * short talk: slides on a board behind them, the words spoken by the device's voice and shown as captions.
 */
export default function Lecture() {
  const pois = useApp((s) => s.pois);
  const navReady = useApp((s) => s.navReady);
  const started = useVr((s) => s.started);
  const group = useRef<THREE.Group>(null);

  const plan = useMemo(() => {
    const stage = pois.find((p) => p.id === "stage");
    const seating = pois.find((p) => p.id === "seating");
    if (!stage || !seating) return null;
    const [sx, sy, sz] = stage.position;
    // Towards the audience, and to the lecturer's side of the board.
    const out = new THREE.Vector3(seating.position[0] - sx, 0, seating.position[2] - sz).normalize();
    const side = new THREE.Vector3(out.z, 0, -out.x);
    const floor = stage.floor ?? sy;
    const stand: Point = { x: sx + out.x * 0.5 + side.x * 2.1, y: floor, z: sz + out.z * 0.5 + side.z * 2.1 };
    let route: Point[] = [stand, stand];
    const world = getNavWorld();
    const door = pois.find((p) => p.id === "stage-door");
    const from = world && door ? poiGoal(door) : null;
    if (world && from) {
      const r = findRoute(world, from, stand);
      if (r && r.points.length > 1 && r.length < 14) route = r.points;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    drawSlide(canvas, -1);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return {
      stage: new THREE.Vector3(sx, floor, sz),
      board: new THREE.Vector3(sx - out.x * 2.0, floor + 1.2 + BOARD.height / 2, sz - out.z * 2.0),
      // Both the board and the lecturer face the seats.
      facing: Math.atan2(out.x, out.z),
      walkerFacing: Math.atan2(-out.x, -out.z),
      route,
      length: route.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - route[i].x, p.z - route[i].z), 0),
      canvas,
      texture,
    };
    // The walkable floor is needed for the lecturer's way onto the stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pois, navReady]);

  const state = useRef({ phase: "waiting" as "waiting" | "walking" | "talking" | "done", walked: 0, slide: -1, nextAt: 0, figure: null as Figure | null });

  useEffect(() => {
    const g = group.current;
    if (!plan || !g) return;
    let live = true;
    void makeFigure(LECTURER).then((figure) => {
      if (!live) return;
      state.current.figure = figure;
      figure.root.visible = false;
      g.add(figure.root);
    }, () => undefined);
    return () => {
      live = false;
      if (state.current.figure) g.remove(state.current.figure.root);
      state.current.figure = null;
      useVr.setState({ caption: null, lecture: false });
    };
  }, [plan]);

  useFrame((_, dt) => {
    const s = state.current;
    const figure = s.figure;
    if (!plan || !figure) return;
    const now = performance.now() / 1000;

    if (s.phase === "waiting") {
      const eye = playerView.position;
      const close = Math.hypot(eye.x - plan.stage.x, eye.z - plan.stage.z) < NEAR && Math.abs(eye.y - playerView.eye - plan.stage.y) < 2.5;
      if (started && close && useApp.getState().view === "walk") {
        s.phase = "walking";
        s.walked = 0;
        figure.root.visible = true;
        useVr.setState({ lecture: true });
      } else return;
    }

    if (s.phase === "walking") {
      s.walked = Math.min(plan.length, s.walked + WALK_SPEED * dt);
      const p = pointAlong(plan.route, s.walked);
      const ahead = pointAlong(plan.route, s.walked + 0.4);
      figure.root.position.set(p.x, p.y, p.z);
      if (Math.hypot(ahead.x - p.x, ahead.z - p.z) > 0.02) figure.root.rotation.y = Math.atan2(-(ahead.x - p.x), -(ahead.z - p.z));
      figure.update(dt, 1);
      if (s.walked >= plan.length - 0.01) {
        s.phase = "talking";
        s.nextAt = now + 0.8;
        figure.root.rotation.y = plan.walkerFacing;
      }
      return;
    }

    figure.update(dt, 0);
    if (s.phase === "talking" && now >= s.nextAt) {
      s.slide++;
      const slide = SLIDES[s.slide];
      if (!slide) {
        s.phase = "done";
        useVr.setState({ caption: null, lecture: false });
        return;
      }
      drawSlide(plan.canvas, s.slide);
      plan.texture.needsUpdate = true;
      useVr.setState({ caption: slide.say });
      if (voiceSupported()) speak(slide.say);
      // About as long as the sentence takes to say, and a breath.
      s.nextAt = now + 1.6 + slide.say.split(/\s+/).length * 0.4;
    }
  });

  if (!plan) return null;
  return (
    <group ref={group}>
      {/* The scans carry their own light; this is for the lecturer. */}
      <ambientLight intensity={1.5} />
      <directionalLight position={[3, 9, 4]} intensity={1.6} />
      <group position={plan.board} rotation={[0, plan.facing, 0]}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[BOARD.width + 0.12, BOARD.height + 0.12, 0.05]} />
          <meshBasicMaterial color="#1c2320" toneMapped={false} />
        </mesh>
        <mesh>
          <planeGeometry args={[BOARD.width, BOARD.height]} />
          <meshBasicMaterial map={plan.texture} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
