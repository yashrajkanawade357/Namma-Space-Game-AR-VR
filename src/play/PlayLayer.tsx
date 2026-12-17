import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useApp } from "../store";
import type { VenueConfig } from "../venue/types";
import { BLASTER } from "./rules";
import { game, prepare, reload, setScope, tick, toggleMic, usePlay } from "./engine";
import { makeFigure, preloadCharacters, type Figure } from "./characters";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const colour = (hue: number, light = 0.55) => new THREE.Color().setHSL(hue / 360, 0.85, light);

/** A name over a character's head, drawn once to a small picture. */
function nameTag() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(0.9, 0.225, 1);
  sprite.position.y = 2.02;
  let shown = "";
  return {
    sprite,
    set(name: string, hue: number) {
      const key = name + hue;
      if (key === shown) return;
      shown = key;
      const c = canvas.getContext("2d")!;
      c.clearRect(0, 0, 256, 64);
      c.font = "600 30px system-ui, sans-serif";
      const w = Math.min(240, c.measureText(name).width + 28);
      c.fillStyle = "rgba(14,18,16,0.72)";
      c.beginPath();
      c.roundRect(128 - w / 2, 8, w, 46, 12);
      c.fill();
      c.fillStyle = `hsl(${hue} 90% 72%)`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(name, 128, 32, 220);
      texture.needsUpdate = true;
    },
  };
}

/** Another visitor or a bot: their chosen character, a coloured ring at the feet and their name. */
function Avatar({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const parts = useMemo(() => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.38, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide }),
    );
    ring.position.y = 0.03;
    // Shown until the character has downloaded.
    const stand = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.1, 4, 10), new THREE.MeshLambertMaterial());
    stand.position.y = 0.77;
    return { ring, stand, tag: nameTag(), figure: null as Figure | null, model: -1, last: new THREE.Vector3(), pace: 0, size: 0 };
  }, []);

  useEffect(() => {
    const g = group.current!;
    g.add(parts.ring, parts.stand, parts.tag.sprite);
    return () => {
      g.clear();
    };
  }, [parts]);

  useFrame((_, dt) => {
    const f = game.fighters.get(id);
    const g = group.current;
    if (!f || !g) return;
    if (parts.model !== f.model) {
      const want = (parts.model = f.model);
      void makeFigure(want).then((figure) => {
        if (parts.model !== want || !group.current) return;
        if (parts.figure) g.remove(parts.figure.root);
        parts.figure = figure;
        parts.stand.visible = false;
        g.add(figure.root);
      }, () => undefined);
    }
    g.position.set(f.sx, f.sy, f.sz);
    g.rotation.y = f.syaw;
    // Knocked out: the figure folds away, and pops back where it returns.
    parts.size += ((f.alive ? 1 : 0) - parts.size) * (1 - Math.exp(-14 * dt));
    g.visible = parts.size > 0.03;
    g.scale.setScalar(Math.max(0.001, parts.size));

    const speed = dt > 0 ? Math.hypot(f.sx - parts.last.x, f.sz - parts.last.z) / dt : 0;
    parts.last.set(f.sx, f.sy, f.sz);
    parts.pace += (Math.min(1, speed / 2) - parts.pace) * (1 - Math.exp(-8 * dt));
    parts.figure?.update(dt, parts.pace);

    const now = performance.now() / 1000;
    const hurt = now - f.hurtAt < 0.12;
    (parts.ring.material as THREE.MeshBasicMaterial).color.copy(hurt ? new THREE.Color(1, 1, 1) : colour(f.hue));
    (parts.stand.material as THREE.MeshLambertMaterial).color.copy(colour(f.hue, 0.5));
    parts.tag.set(f.name || "Player", f.hue);
  });

  return <group ref={group} />;
}

/**
 * The rifle in the player's hands: the "Assault Rifle" model by Quaternius (poly.pizza/m/Bgvuu4CUMV, CC0).
 */
const BLASTER_LENGTH = 0.62;
/**
 * The hand is drawn at this fraction of its size, this much closer to the eye: it looks the same, but it
 * never reaches as far as a wall the player is standing against, so it cannot poke through one.
 */
const HAND_SCALE = 0.3;

function Blaster() {
  const camera = useThree((s) => s.camera);
  const hand = useRef<THREE.Group>(null);
  const gun = useMemo(() => {
    const g = new THREE.Group();
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    flash.position.set(0, 0.055, -BLASTER_LENGTH / 2 - 0.04);
    flash.visible = false;
    g.add(flash);
    return { g, flash };
  }, []);

  useEffect(() => {
    let live = true;
    void new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}play/rifle.glb`).then((gltf) => {
      if (!live) return;
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      // The model is stored barrel towards +x, a few units long: turn it to point ahead and size it for the hands.
      const holder = new THREE.Group();
      model.position.sub(centre);
      holder.add(model);
      holder.rotation.y = Math.PI / 2;
      holder.scale.setScalar(BLASTER_LENGTH / Math.max(size.x, size.z, 0.001));
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.frustumCulled = false;
      });
      gun.g.add(holder);
    }, () => undefined);
    return () => {
      live = false;
    };
  }, [gun]);

  useFrame(() => {
    const h = hand.current;
    if (!h) return;
    const ui = usePlay.getState();
    // Through the scope the rifle itself is out of sight.
    h.visible = ui.entered && ui.alive && !ui.scoped && useApp.getState().view === "walk";
    if (!h.visible) return;
    const now = performance.now() / 1000;
    h.position.copy(camera.position);
    h.quaternion.copy(camera.quaternion);
    const since = now - game.shotAt;
    const kick = Math.exp(-since * 22);
    // Reloading: the rifle dips out of view and comes back.
    const dip = game.reloadUntil ? Math.sin(Math.PI * Math.min(1, 1 - (game.reloadUntil - now) / BLASTER.reload)) : 0;
    const sway = Math.sin(now * 1.7) * 0.003;
    gun.g.position.set(0.17, -0.2 - dip * 0.18 + sway, -0.46 + kick * 0.035);
    gun.g.rotation.set(kick * 0.09 - dip * 0.9, 0.07, 0);
    gun.flash.visible = since < 0.045;
  });

  return (
    <group ref={hand} scale={HAND_SCALE}>
      <primitive object={gun.g} />
    </group>
  );
}

/** Shots in flight: a thin streak from each rifle that is gone in a blink, and a spark where it lands. */
function Tracers() {
  const pool = useMemo(() => {
    const beam = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
    const dot = new THREE.SphereGeometry(1, 8, 6);
    const group = new THREE.Group();
    const items = game.tracers.map(() => {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const line = new THREE.Mesh(beam, mat);
      const spark = new THREE.Mesh(dot, mat);
      line.visible = spark.visible = false;
      line.frustumCulled = spark.frustumCulled = false;
      group.add(line, spark);
      return { line, spark, mat };
    });
    return { group, items };
  }, []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const dir = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const now = performance.now() / 1000;
    game.tracers.forEach((t, i) => {
      const { line, spark, mat } = pool.items[i];
      const age = now - t.born;
      const live = age < 0.075;
      line.visible = spark.visible = live;
      if (!live) return;
      const fade = 1 - age / 0.075;
      dir.subVectors(t.b, t.a);
      const length = dir.length();
      line.position.copy(t.a).addScaledVector(dir, 0.5);
      line.quaternion.setFromUnitVectors(up, dir.normalize());
      line.scale.set(0.0045, length, 0.0045);
      spark.position.copy(t.b);
      spark.scale.setScalar(0.02 + age * 0.5);
      // The streak of a bullet: the same warm white whoever fired it.
      mat.color.setRGB(1, 0.86, 0.55);
      mat.opacity = fade;
    });
  });

  return <primitive object={pool.group} />;
}

/** The view's normal width in degrees (as the app sets it), and its width through the scope: about three times closer. */
const VIEW_FOV = 75;
const SCOPE_FOV = 24;

/** Everything the arena adds to the scene: the other players, my rifle, the shots, and the match itself. */
export default function PlayLayer({ venue, collider }: { venue: VenueConfig; collider: THREE.Mesh }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const ids = usePlay((s) => s.ids);

  useEffect(() => {
    prepare(venue, collider);
    preloadCharacters();
  }, [venue, collider]);

  useEffect(() => {
    const el = gl.domElement;
    const typing = (e: KeyboardEvent) => e.target instanceof Element && !!e.target.closest("input, textarea, select");
    const inPlay = () => usePlay.getState().entered;
    const mouseDown = (e: MouseEvent) => {
      if (document.pointerLockElement !== el || !inPlay()) return;
      if (e.button === 0) game.firing = true;
      // Hold the right button to look through the scope.
      else if (e.button === 2) setScope(true);
    };
    const mouseUp = (e: MouseEvent) => {
      if (e.button === 0) game.firing = false;
      else if (e.button === 2) setScope(false);
    };
    const noMenu = (e: Event) => {
      if (inPlay()) e.preventDefault();
    };
    const keyDown = (e: KeyboardEvent) => {
      if (typing(e) || !inPlay()) return;
      // Space and F fire too, for laptops and for browsers that will not capture the mouse.
      if (e.code === "Space" || e.code === "KeyF") {
        e.preventDefault();
        game.firing = true;
      } else if (e.code === "KeyR") reload();
      // Z puts the scope up or down, for laptops without an easy right click.
      else if (e.code === "KeyZ" && !e.repeat) setScope(!game.scoped);
      else if (e.code === "KeyT" && !e.repeat) void toggleMic();
      else if (e.code === "Tab") {
        e.preventDefault();
        usePlay.setState({ board: true });
      }
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "KeyF") game.firing = false;
      else if (e.code === "Tab") usePlay.setState({ board: false });
    };
    const release = () => {
      game.firing = false;
      setScope(false);
      usePlay.setState({ board: false });
    };
    const lockChange = () => {
      if (document.pointerLockElement !== el) game.firing = false;
    };
    document.addEventListener("mousedown", mouseDown);
    document.addEventListener("mouseup", mouseUp);
    document.addEventListener("contextmenu", noMenu);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", release);
    document.addEventListener("pointerlockchange", lockChange);
    return () => {
      document.removeEventListener("mousedown", mouseDown);
      document.removeEventListener("mouseup", mouseUp);
      document.removeEventListener("contextmenu", noMenu);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", release);
      document.removeEventListener("pointerlockchange", lockChange);
    };
  }, [gl]);

  useFrame((_, dt) => {
    tick(Math.min(dt, 0.1));
    // The scope narrows the view; it eases in and out rather than snapping.
    const cam = camera as THREE.PerspectiveCamera;
    const want = game.scoped ? SCOPE_FOV : VIEW_FOV;
    if (Math.abs(cam.fov - want) > 0.05) {
      cam.fov += (want - cam.fov) * (1 - Math.exp(-18 * dt));
      cam.updateProjectionMatrix();
    }
  });
  useEffect(
    () => () => {
      const cam = camera as THREE.PerspectiveCamera;
      cam.fov = VIEW_FOV;
      cam.updateProjectionMatrix();
    },
    [camera],
  );

  return (
    <>
      {/* The scans carry their own light; these are for the characters and the rifle. */}
      <ambientLight intensity={1.5} />
      <directionalLight position={[3, 9, 4]} intensity={1.6} />
      {ids.map((id) => (
        <Avatar key={id} id={id} />
      ))}
      <Tracers />
      <Blaster />
    </>
  );
}
