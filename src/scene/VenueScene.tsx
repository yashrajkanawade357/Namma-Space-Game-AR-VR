import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { playing } from "../play/mode";
import { vr } from "../vr/mode";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { alignRoom, planWalk } from "../venue/importGlb";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import { isTouchDevice, useApp } from "../store";
import { polishFloor } from "./polishedFloor";
import type { Vec3, VenueConfig } from "../venue/types";
import { buildCollider, sliceCollider, type FloorSlice } from "./collider";
import { venueExtras } from "./venueExtras";
import { buildDemoLayout } from "./demoLayout";
import { Player } from "./Player";
import { CameraDirector } from "./CameraDirector";
import { ScanGrade } from "./ScanGrade";
import { buildNavWorldFromCollider } from "../nav/navmesh";
import { setNavWorld } from "../nav/runtime";
import { NavLayer } from "../nav/NavLayer";
import { loadPois } from "../poi/loadPois";
import { PoiLayer } from "../poi/PoiLayer";
import { PoiEditorScene } from "../poi/PoiEditor";
import { loadDraft } from "../poi/editorStore";

// The arena (?play): other players, the blaster and the match, loaded only when asked for.
const PlayLayer = lazy(() => import("../play/PlayLayer"));
// The VR walk (?vr): the device's sensors steer the walker, the picture can split in two, and a lecture waits in the hall.
const VrRig = lazy(() => import("../vr/VrRig"));
const Lecture = lazy(() => import("../vr/Lecture"));
const vrWalk = vr && !playing;

const deg = (v?: Vec3) => (v ? new THREE.Euler(...v.map(THREE.MathUtils.degToRad) as Vec3) : new THREE.Euler());

function place(obj: THREE.Object3D, t: { position?: Vec3; rotation?: Vec3; scale?: number }) {
  if (t.position) obj.position.set(...t.position);
  obj.rotation.copy(deg(t.rotation));
  if (t.scale) obj.scale.setScalar(t.scale);
}

/** Background and fog colour for scanned rooms: a soft ceiling tone that fills the open top of a scan. */
export const SCAN_SKY = "#ebe7e0";

/**
 * A baked light picture stores light from none to this many times "fully lit", so lamps' bright pools keep
 * some headroom (test/capture/auditorium/light-pictures.py writes them to match).
 */
export const BAKED_LIGHT_RANGE = 2;

const isBaked = (venue: VenueConfig) => venue.collider.url !== "demo" && (venue.collider.shading ?? "baked") === "baked";

async function loadColliderSource(venue: VenueConfig, maxAnisotropy: number, onProgress: (p: number) => void): Promise<THREE.Object3D> {
  if (venue.collider.url === "demo") return buildDemoLayout();
  // Phones get the lighter texture; desktops can afford the sharper one.
  const url = venue.collider.hiResUrl && !isTouchDevice() ? venue.collider.hiResUrl : venue.collider.url;
  const manager = new THREE.LoadingManager();
  if (venue.local) manager.setURLModifier(path => {
    if (!/^(blob:|data:)/i.test(path)) throw new Error("Embed all GLB assets.");
    return path;
  });
  const gltf = await new GLTFLoader(manager).loadAsync(url, (e) => {
    if (e.total) onProgress(e.loaded / e.total);
  });
  const baked = isBaked(venue);
  // Photogrammetry rooms are wound for viewing from outside, so every material renders
  // both sides to show the walls from within.
  gltf.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = ([] as THREE.Material[]).concat(mesh.material).map((m) => {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) std.map.anisotropy = maxAnisotropy;
      // A phone scan's texture already holds the room's real light. Showing it unlit keeps
      // the captured colours instead of shading them a second time into grey plastic.
      // A modelled room (pipeline/assemble-lit.mjs) carries its light apart from its textures: a baked
      // "light picture" on a second set of texture coordinates, which glTF can only hold in the
      // occlusion slot. Multiplying it over the repeating texture keeps the grain sharp up close.
      if (baked && std.aoMap) {
        const light = std.aoMap;
        light.colorSpace = THREE.SRGBColorSpace;
        m.dispose();
        return new THREE.MeshBasicMaterial({
          map: std.map,
          color: std.color,
          lightMap: light,
          lightMapIntensity: BAKED_LIGHT_RANGE * Math.PI,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
      }
      if (baked && std.map) {
        m.dispose();
        return new THREE.MeshBasicMaterial({ map: std.map, side: THREE.DoubleSide, toneMapped: false });
      }
      // Lamps and lit signs in a modelled room arrive unlit already; show their colour as it is.
      if (baked && (m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        m.side = THREE.DoubleSide;
        m.toneMapped = false;
        return m;
      }
      // Hole patches and the backdrop shell (pipeline/fill-holes.mjs) carry scan colours per vertex.
      if (baked && mesh.geometry.attributes.color) {
        m.dispose();
        return new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
      }
      // Lit fallback: exports often skip normals and leave glTF's default metalness of 1,
      // which renders black without an environment map.
      if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
      if (std.isMeshStandardMaterial && !std.metalnessMap) std.metalness = 0;
      m.side = THREE.DoubleSide;
      return m;
    });
    if (Array.isArray(mesh.material) && mesh.material.length === 1) mesh.material = mesh.material[0];
  });
  return gltf.scene;
}

/** Soft round dot, so a point cloud reads as surfaces rather than square pixels. */
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.7, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

async function loadPoints(p: NonNullable<VenueConfig["points"]>): Promise<THREE.Points> {
  const geometry = await new PLYLoader().loadAsync(p.url);
  const material = new THREE.PointsMaterial({
    size: p.size ?? 0.022,
    vertexColors: true,
    map: dotTexture(),
    alphaTest: 0.5,
    toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  place(points, p);
  return points;
}

export function VenueScene({ venue, onSlice }: { venue: VenueConfig; onSlice: (s: FloorSlice) => void }) {
  const gl = useThree((s) => s.gl);
  const showCollider = useApp((s) => s.showCollider);
  const quality = useApp((s) => s.quality);
  const editMode = useApp((s) => s.editMode);
  const [world, setWorld] = useState<{ visual: THREE.Object3D | null; collider: THREE.Mesh } | null>(null);
  const spark = useMemo(() => new SparkRenderer({ renderer: gl }), [gl]);

  useEffect(() => {
    let cancelled = false;
    const set = useApp.getState().set;
    // Splat and mesh download in parallel; progress shows the slower of the two.
    const progress = { mesh: 0, splat: venue.splat ? 0 : 1 };
    const report = () =>
      set({ loading: { label: venue.splat ? "Loading the 3D scan" : "Loading the walkable mesh", progress: Math.min(progress.mesh, progress.splat) } });
    report();

    (async () => {
      try {
        const meshTask = loadColliderSource(venue, gl.capabilities.getMaxAnisotropy(), (p) => {
          progress.mesh = p * 0.9;
          report();
        });

        let splat: SplatMesh | null = null;
        const splatTask = venue.splat
          ? (async () => {
              splat = new SplatMesh({
                url: venue.splat!.url,
                onProgress: (e: ProgressEvent) => {
                  if (e.total) {
                    progress.splat = (e.loaded / e.total) * 0.95;
                    report();
                  }
                },
              });
              place(splat, venue.splat!);
              await splat.initialized;
              progress.splat = 1;
            })()
          : Promise.resolve();

        const pointsTask = venue.points ? loadPoints(venue.points) : Promise.resolve(null);
        const [source, , points] = await Promise.all([meshTask, splatTask, pointsTask]);
        if (cancelled) return;
        if (venue.local) alignRoom(source, venue.local);
        else place(source, venue.collider);
        // Collision is built in venue coordinates: the placed scan, plus floor patches and railings.
        const physics = new THREE.Group();
        physics.add(source, ...venueExtras(venue));
        const collider = buildCollider(physics, venue.cleanup, !!venue.local);
        physics.remove(source);
        // Parts kept only for walking and routing (a venue that shows scanned seats still collides with
        // the clean modelled ones) are in the collision mesh now and are not drawn.
        source.traverse((obj) => {
          if (obj.userData.doorwayColliderOnly) obj.visible = false;
        });
        // A polished floor mirrors the room; phones skip it, since it draws the scene twice.
        if (venue.collider.floorGloss && isBaked(venue) && !isTouchDevice()) {
          const haze = venue.collider.enclosed ? { color: SCAN_SKY, near: 1e5, far: 2e5 } : { color: SCAN_SKY, near: 7, far: 24 };
          polishFloor(source, venue.collider.floorGloss, haze, venue.collider.glossMesh);
        }
        progress.mesh = 1;
        if (cancelled) return;

        onSlice(sliceCollider(collider));
        // The walkable area for routing comes from the same collision mesh, so routes and walking agree.
        set({ loading: { label: "Mapping the walkable floor", progress: 0.97 } });
        const [nav, pois] = await Promise.all([
          buildNavWorldFromCollider(collider).catch((err: Error) => {
            if (venue.local) throw new Error("No navigable floor found. Check the scale and up axis.");
            console.warn(err.message);
            return null;
          }),
          venue.local ? Promise.resolve([]) : loadPois(venue.id),
        ]);
        if (cancelled) { nav?.query.destroy(); nav?.navMesh.destroy(); return; }
        if (venue.local && nav) {
          try {
            const plan = planWalk(nav);
            venue.spawn = plan.spawn;
            pois.push(...plan.pois);
          } catch (error) {
            nav.query.destroy(); nav.navMesh.destroy();
            throw error;
          }
        }
        setNavWorld(nav);
        // With a splat or point cloud, the mesh stays hidden and only drives physics; otherwise it is the view.
        setWorld({ visual: splat ?? points ?? source, collider });
        // The editor picks up where it left off in this browser.
        set({ loading: null, pois: (useApp.getState().editMode && loadDraft(venue.id)) || pois });
      } catch (err) {
        if (!cancelled) set({ loading: null, error: err instanceof Error ? err.message : String(err) });
      }
    })();

    return () => {
      cancelled = true;
      setNavWorld(null);
    };
  }, [venue, onSlice, gl]);

  // Splats and baked scans carry their own lighting; only the demo and "lit" meshes need lights.
  const meshLit = !venue.splat && !isBaked(venue);

  return (
    <>
      <primitive object={spark} />
      {isBaked(venue) && !venue.splat && !venue.collider.enclosed && <fog attach="fog" args={[SCAN_SKY, 7, 24]} />}
      <hemisphereLight args={[0xffffff, 0xb9ae9c, meshLit ? 0.9 : 0.4]} />
      {meshLit && (
        <directionalLight
          position={[-4, 9, 6]}
          intensity={1.1}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={6}
          shadow-camera-bottom={-6}
        />
      )}
      {world?.visual && <primitive object={world.visual} />}
      {world && <primitive object={world.collider} visible={showCollider} />}
      {world && <Player venue={venue} collider={world.collider} />}
      {world && <CameraDirector bounds={world.collider.geometry.boundingBox!} />}
      {/* The VR walk draws the picture itself (one or two), so the grading pass, which also draws it, stays out. */}
      {world && isBaked(venue) && !venue.splat && quality !== "low" && !vrWalk && <ScanGrade />}
      {world && vrWalk && (
        <Suspense fallback={null}>
          <VrRig />
          <Lecture />
        </Suspense>
      )}
      {world && !playing && <NavLayer />}
      {world && !playing && <PoiLayer collider={world.collider} />}
      {world && playing && (
        <Suspense fallback={null}>
          <PlayLayer venue={venue} collider={world.collider} />
        </Suspense>
      )}
      {world && editMode && <PoiEditorScene collider={world.collider} />}
    </>
  );
}
