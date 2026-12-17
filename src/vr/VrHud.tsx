import { useEffect } from "react";
import { isTouchDevice, useApp } from "../store";
import { playerView } from "../scene/playerView";
import type { VenueConfig } from "../venue/types";
import { useVr } from "./mode";
import { startNavigation } from "../nav/runtime";

type Asker = { requestPermission?: () => Promise<string> };

/** iOS hands out the motion sensors only when asked from inside a tap. */
const ask = (source: unknown) => {
  const s = source as Asker | undefined;
  return typeof s?.requestPermission === "function" ? s.requestPermission().catch(() => "denied") : Promise.resolve("granted");
};

/** The VR walk's own controls: the start panel, the full / split switch, and the lecturer's captions. */
export default function VrHud({ venue, canvas }: { venue: VenueConfig; canvas: HTMLCanvasElement | null }) {
  const started = useVr((s) => s.started);
  const split = useVr((s) => s.split);
  const sensors = useVr((s) => s.sensors);
  const steps = useVr((s) => s.steps);
  const caption = useVr((s) => s.caption);
  const loading = useApp((s) => s.loading);
  const view = useApp((s) => s.view);
  const hall = useApp((s) => s.pois.find((p) => p.id === "seating"));
  const navReady = useApp((s) => s.navReady);
  const routing = useApp((s) => !!s.nav);
  const lecture = useVr((s) => s.lecture);
  const touch = isTouchDevice();

  // No fly-through before the walk: straight to the eyes.
  useEffect(() => {
    if (loading || view !== "intro") return;
    playerView.flying = false;
    useApp.setState({ view: "walk" });
  }, [loading, view]);

  if (loading || view !== "walk") return null;

  const start = () => {
    // Asked first, inside the tap; and a first quiet word, so the device lets the lecturer speak later.
    void Promise.all([ask(window.DeviceOrientationEvent), ask(window.DeviceMotionEvent)]).then(() => useVr.setState({ started: true }));
    try {
      window.speechSynthesis?.speak(new SpeechSynthesisUtterance(" "));
    } catch {
      /* no voice on this device: captions still show */
    }
    useApp.setState({ helpOpen: false });
    if (!touch) canvas?.requestPointerLock?.()?.catch?.(() => useApp.setState({ mouseLockRefused: true }));
  };

  if (!started)
    return (
      <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-[var(--scrim)] p-4">
        <div className="panel w-full max-w-md p-5">
          <p className="eyebrow">VR walk</p>
          <h2 className="display mt-1 text-[22px] leading-tight">Walk through {venue.name}</h2>
          <p className="mt-2 text-[13px] text-[var(--muted)]">
            Hold the {touch ? "iPad or phone" : "device"} up like a window. Turn it to look around, and walk: each real step is a step inside the building. Any open space will do.
          </p>
          <ul className="mt-3 space-y-1.5 text-[13px]">
            <li>
              <b>Full view</b>: the screen is your window into the scan.
            </li>
            <li>
              <b>Split view</b>: one picture for each eye, for VR glasses.
            </li>
            <li>
              <b>Lecture</b>: walk to the auditorium and a lecturer comes on stage.
            </li>
          </ul>
          <button type="button" className="btn-primary mt-5 w-full" onClick={start}>
            Start VR
          </button>
          <a href={`?venue=${venue.id}`} className="mt-3 inline-block text-[12px] text-[var(--muted)] underline">
            ← Back to the normal view
          </a>
          {!touch && <p className="mt-3 text-[11px] text-[var(--muted)]">On a computer there are no motion sensors: use the mouse to look and W A S D to walk.</p>}
        </div>
      </div>
    );

  return (
    <div className="pointer-events-none absolute inset-0 z-30 select-none">
      {caption && !split && (
        <div className="absolute inset-x-0 bottom-24 flex justify-center px-4">
          <p className="max-w-2xl rounded-xl bg-black/70 px-4 py-2 text-center text-[15px] leading-snug text-white">{caption}</p>
        </div>
      )}
      {/* In split view each eye gets its own caption. */}
      {caption && split && (
        <div className="absolute inset-x-0 bottom-10 grid grid-cols-2">
          {[0, 1].map((eye) => (
            <p key={eye} className="mx-auto max-w-[80%] rounded-lg bg-black/70 px-3 py-1.5 text-center text-[12px] leading-snug text-white">
              {caption}
            </p>
          ))}
        </div>
      )}
      <div className={"pointer-events-auto absolute flex items-center gap-2 " + (split ? "bottom-2 left-1/2 -translate-x-1/2 opacity-60" : "bottom-3 right-3")}>
        {!split && (
          <span className="chip">
            {sensors === "on" ? `Motion on · ${steps} steps` : sensors === "off" ? (touch ? "No motion sensors: drag to look, joystick to walk" : "Mouse to look · W A S D to walk") : "Waiting for motion…"}
          </span>
        )}
        {/* The way to the hall, drawn on the floor as in the AR guide. */}
        {!split && hall && navReady && !routing && !lecture && (
          <button type="button" className="chip" onClick={() => startNavigation(hall.id, { preview: false })}>
            Guide me to the lecture
          </button>
        )}
        {!split && sensors === "on" && (
          <button type="button" className="chip" onClick={() => useVr.setState((s) => ({ recentre: s.recentre + 1 }))}>
            Recentre
          </button>
        )}
        {!split && (
          <a href={`?venue=${venue.id}`} className="chip">
            Exit VR
          </a>
        )}
        <button type="button" className="chip !border-[var(--route)] !font-semibold !text-[var(--route-fg)]" aria-pressed={split} onClick={() => useVr.setState({ split: !split })}>
          {split ? "Full view" : "Split view"}
        </button>
      </div>
    </div>
  );
}
