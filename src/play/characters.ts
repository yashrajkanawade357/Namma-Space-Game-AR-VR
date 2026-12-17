import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

export interface Character {
  id: string;
  name: string;
  blurb: string;
  file: string;
  /**
   * Another model whose animations this one borrows. It works where both were built on one skeleton
   * (the same bone names): the figure is one model, the way it moves another's.
   */
  motion?: string;
  idle: string;
  run: string;
  /** Radians to turn the stored model so it faces the way it walks. */
  turn: number;
}

/**
 * The characters a player can be, all free models found online:
 * - Soldier and X Bot: Mixamo figures from the three.js examples (github.com/mrdoob/three.js).
 * - The rest by Quaternius (quaternius.com, CC0): the Ultimate Modular Women and Men packs, moving with
 *   the animations of his Cyberpunk Game Kit character; files from github.com/trebeljahr/quaternius-showcase.
 */
export const CHARACTERS: Character[] = [
  { id: "soldier", name: "Soldier", file: "soldier.glb", idle: "Idle", run: "Run", turn: 0, blurb: "Light on his feet" },
  { id: "w-soldier", name: "Trooper", file: "w-soldier.glb", motion: "cyber.glb", idle: "CharacterArmature|Idle_Gun_Pointing", run: "CharacterArmature|Run_Shoot", turn: Math.PI, blurb: "Steady aim" },
  { id: "m-swat", name: "SWAT", file: "m-swat.glb", motion: "cyber.glb", idle: "CharacterArmature|Idle_Gun_Pointing", run: "CharacterArmature|Run_Shoot", turn: Math.PI, blurb: "Armoured" },
  { id: "w-scifi", name: "Pilot", file: "w-scifi.glb", motion: "cyber.glb", idle: "CharacterArmature|Idle_Gun_Pointing", run: "CharacterArmature|Run_Shoot", turn: Math.PI, blurb: "From orbit" },
  { id: "m-spacesuit", name: "Astronaut", file: "m-spacesuit.glb", motion: "cyber.glb", idle: "CharacterArmature|Idle_Gun_Pointing", run: "CharacterArmature|Run_Shoot", turn: Math.PI, blurb: "Suited up" },
  { id: "xbot", name: "X Bot", file: "xbot.glb", idle: "idle", run: "run", turn: Math.PI, blurb: "Sleek mannequin" },
];

/** Every character is drawn this tall, so what is seen matches what the blaster can hit (rules.ts). */
const HEIGHT = 1.75;

interface Template {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  scale: number;
}

/** The lecturer of the VR lecture (src/vr): Quaternius's man in a suit, CC0. Not one of the players' characters. */
export const LECTURER: Character = { id: "m-suit", name: "Lecturer", blurb: "", file: "m-suit.glb", motion: "cyber.glb", idle: "CharacterArmature|Idle_Neutral", run: "CharacterArmature|Walk", turn: Math.PI };

const cache = new Map<string, Promise<Template>>();
const files = new Map<string, Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }>>();
const file = (name: string) => {
  let f = files.get(name);
  if (!f) files.set(name, (f = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}play/${name}`)));
  return f;
};

/**
 * Another model's animations, made to fit this one: only the turning of bones this figure has. Positions
 * are left out, since two models rarely agree on their units, and a figure is moved by the match anyway.
 */
function borrow(clips: THREE.AnimationClip[], figure: THREE.Object3D, wanted: string[]): THREE.AnimationClip[] {
  const bones = new Set<string>();
  figure.traverse((o) => void bones.add(o.name));
  return clips
    .filter((clip) => wanted.includes(clip.name))
    .map((clip) => new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter((t) => t.name.endsWith(".quaternion") && bones.has(t.name.slice(0, t.name.lastIndexOf("."))))));
}

function load(c: Character): Promise<Template> {
  let t = cache.get(c.id);
  if (!t) {
    t = Promise.all([file(c.file), c.motion ? file(c.motion) : null]).then(([gltf, motion]) => {
      // A model that is both a character and another's source of motion is loaded once: work on a copy.
      const scene = cloneSkinned(gltf.scene);
      const clips = motion ? borrow(motion.animations, scene, [c.idle, c.run]) : gltf.animations;
      // Measure the figure standing (its first idle frame), not in the arms-out pose it is stored in.
      const mixer = new THREE.AnimationMixer(scene);
      const idle = THREE.AnimationClip.findByName(clips, c.idle);
      if (idle) mixer.clipAction(idle).play();
      mixer.setTime(0.01);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene, true);
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        // A skinned figure's bounds are those of its stored pose; never cull it by them.
        m.frustumCulled = false;
        for (const mat of ([] as THREE.Material[]).concat(m.material)) {
          const std = mat as THREE.MeshStandardMaterial;
          if (std.isMeshStandardMaterial) {
            std.metalness = Math.min(std.metalness, 0.2);
            std.roughness = Math.max(std.roughness, 0.6);
          }
        }
      });
      const tall = box.max.y - box.min.y;
      return { scene, clips, scale: tall > 0.01 ? HEIGHT / tall : 1 };
    });
    cache.set(c.id, t);
  }
  return t;
}

export interface Figure {
  root: THREE.Group;
  /** Advances the animation; `pace` is 0 standing to 1 running. */
  update(dt: number, pace: number): void;
}

/** A character of its own to place in the scene: its own skeleton and its own animation. */
export async function makeFigure(who: number | Character): Promise<Figure> {
  const c = typeof who === "number" ? CHARACTERS[who] : who;
  const t = await load(c);
  const body = cloneSkinned(t.scene);
  body.scale.multiplyScalar(t.scale);
  body.rotation.y += c.turn;
  const root = new THREE.Group();
  root.add(body);
  const mixer = new THREE.AnimationMixer(body);
  const clip = (name: string) => THREE.AnimationClip.findByName(t.clips, name);
  const idle = clip(c.idle) ? mixer.clipAction(clip(c.idle)!) : null;
  const run = clip(c.run) ? mixer.clipAction(clip(c.run)!) : null;
  idle?.play();
  run?.play();
  run?.setEffectiveWeight(0);
  return {
    root,
    update(dt, pace) {
      idle?.setEffectiveWeight(1 - pace);
      run?.setEffectiveWeight(pace);
      mixer.update(dt);
    },
  };
}

const portraits = new Map<number, Promise<string>>();

/** A small picture of a character for the picker, drawn once from the model itself. */
export function portrait(index: number, pace = 0): Promise<string> {
  let p = pace ? undefined : portraits.get(index);
  if (!p) {
    p = makeFigure(index).then((figure) => {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(200, 200, false);
      const scene = new THREE.Scene();
      scene.add(new THREE.AmbientLight(0xffffff, 1.7));
      const sun = new THREE.DirectionalLight(0xffffff, 2.2);
      sun.position.set(2, 4, 3);
      scene.add(sun);
      figure.update(0.4, pace);
      // Characters face away from the viewer by default (the way they walk); turn this one to the camera.
      figure.root.rotation.y = Math.PI - 0.45;
      scene.add(figure.root);
      const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
      camera.position.set(0, 1.0, 4.3);
      camera.lookAt(0, 0.9, 0);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL("image/png");
      renderer.dispose();
      renderer.forceContextLoss();
      return url;
    });
    if (!pace) portraits.set(index, p);
  }
  return p;
}

/** Starts the downloads early, so the first opponent does not appear late. */
export const preloadCharacters = () => CHARACTERS.forEach((c) => void load(c).catch(() => undefined));
