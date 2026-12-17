import { ImportRoom } from "./ui/ImportRoom";
import { VoiceGuide } from "./ui/VoiceGuide";
import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { playing } from "./play/mode";
import { useVr, vr } from "./vr/mode";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { QUALITY_DPR, isTouchDevice, useApp } from "./store";
import { loadVenue, venueIdFromUrl } from "./venue/loadVenue";
import type { VenueConfig } from "./venue/types";
import { SCAN_SKY, VenueScene } from "./scene/VenueScene";
import type { FloorSlice } from "./scene/collider";
import { Minimap } from "./ui/Minimap";
import { ErrorScreen, Fps, FullscreenPrompt, HelpOverlay, Joystick, LoadingScreen, SettingsPanel, TagPlacesButton, TopBar, WalkHint } from "./ui/Hud";
import { NavPanel, NavShortcuts, PoiCard, SearchButton, SearchPalette } from "./ui/NavUi";
import { PoiEditorPanel } from "./ui/PoiEditorPanel";
import { useDeepLink } from "./nav/useDeepLink";

const importing = new URLSearchParams(location.search).has("import");
// A match on a phone needs the whole screen for its own controls: the top bar and the floor map stay away
// (the way out is in the arena's own panels).
const pocketMatch = playing && isTouchDevice();
// The arena (?play) is loaded only when asked for.
const PlayHud = lazy(() => import("./play/PlayHud"));
// So is the VR walk (?vr).
const VrHud = lazy(() => import("./vr/VrHud"));

export default function App() {
  const [venue, setVenue] = useState<VenueConfig | null>(null);
  const [slice, setSlice] = useState<FloorSlice | null>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const quality = useApp((s) => s.quality);
  const view = useApp((s) => s.view);
  const pois = useApp((s) => s.pois.length);
  // In split view the page's own panels would sit across both eyes' pictures: they step aside.
  const split = useVr((s) => s.split);
  // While the VR lecture is on, the place card and the route panel leave the floor to the lecturer's captions.
  const lecture = useVr((s) => s.lecture);
  useDeepLink();

  useEffect(() => {
    if (importing) return;
    loadVenue(venueIdFromUrl())
      .then((v) => {
        setVenue(v);
        document.title = `${v.name} · Doorway`;
      })
      .catch((err: Error) => useApp.setState({ loading: null, error: err.message }));
  }, []);

  const onSlice = useCallback((s: FloorSlice) => setSlice(s), []);
  if (importing && !venue) return <ImportRoom onOpen={v => { setVenue(v); document.title = v.name + " · Doorway"; }} />;
  const isDemo = venue?.collider.url === "demo";

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--bg)]">
      {venue && (
        <Canvas
          shadows={!venue.splat}
          dpr={Math.min(QUALITY_DPR[quality], window.devicePixelRatio)}
          camera={{ fov: 75, near: 0.05, far: 200 }}
          gl={{ antialias: quality !== "low", powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            const el = gl.domElement;
            el.addEventListener("webglcontextlost", (e) => {
              e.preventDefault();
              useApp.setState({
                loading: null,
                error: "Graphics context was lost (likely low GPU memory or disk space). Reload the page or switch Render quality to Low in Settings.",
              });
            });
            el.addEventListener("webglcontextrestored", () => {
              useApp.setState({ error: null });
            });
            setCanvas(el);
          }}
          className="!absolute inset-0 touch-none"
        >
          <color attach="background" args={[venue.splat ? "#0e1110" : isDemo ? "#dfe3dc" : SCAN_SKY]} />
          <Suspense fallback={null}>
            <VenueScene venue={venue} onSlice={onSlice} />
          </Suspense>
        </Canvas>
      )}

      {venue && (
        <div className={"hud pointer-events-none absolute inset-0 z-20 flex flex-col" + (split ? " hidden" : "")}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-start gap-2">
              {!pocketMatch && <TopBar venue={venue} isDemo={isDemo} />}
              {pois > 0 && !playing && <SearchButton />}
              {!playing && <TagPlacesButton venueId={venue.id} />}
            </div>
            {!pocketMatch && <Minimap slice={slice} venue={venue} />}
          </div>
          <div className="mt-3 flex items-start justify-between gap-3">
            <PoiEditorPanel />
            <div className="ml-auto">
              {!pocketMatch && <SettingsPanel venueId={venue.id} />}
            </div>
          </div>
          <div className="mt-auto flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-3">
              <Joystick />
              {!playing && !lecture && <PoiCard />}
            </div>
            <div className="sm:absolute sm:bottom-3 sm:left-1/2 sm:-translate-x-1/2">
              {!playing && <NavPanel />}
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              {!playing && <WalkHint />}
              {!playing && <Fps />}
            </div>
          </div>
          {view === "walk" && (
            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 ring-1 ring-black/30" aria-hidden="true" />
          )}
        </div>
      )}

      {venue && !playing && !vr && <FullscreenPrompt />}
      {venue && !playing && !vr && <HelpOverlay canvas={canvas} venue={venue} />}
      {venue && vr && !playing && (
        <Suspense fallback={null}>
          <VrHud venue={venue} canvas={canvas} />
        </Suspense>
      )}
      {venue && !playing && <SearchPalette />}
      {venue && !playing && <NavShortcuts />}
      {venue && !playing && <VoiceGuide venueName={venue.name} />}
      {venue && playing && (
        <Suspense fallback={null}>
          <PlayHud venue={venue} canvas={canvas} />
        </Suspense>
      )}
      <LoadingScreen />
      <ErrorScreen />
    </div>
  );
}
