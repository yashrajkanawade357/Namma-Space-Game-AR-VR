import { setVoiceGuide, voiceGuideAvailable } from "./VoiceGuide";
import { useEffect, useRef, useState } from "react";
import { isTouchDevice, toggleOverview, useApp, type Quality } from "../store";
import { toggleEditMode } from "../poi/editorStore";
import { loadVenueList, type VenueListing } from "../venue/loadVenue";
import type { VenueConfig } from "../venue/types";
import { playing } from "../play/mode";

function requestWalk(canvas: HTMLCanvasElement | null) {
  useApp.setState({ helpOpen: false });
  if (!isTouchDevice()) canvas?.requestPointerLock?.()?.catch?.(() => useApp.setState({ mouseLockRefused: true }));
}

export function TopBar({ venue, isDemo }: { venue: VenueConfig; isDemo: boolean }) {
  const set = useApp((s) => s.set);
  const settingsOpen = useApp((s) => s.settingsOpen);
  const voiceGuide = useApp((s) => s.voiceGuide);
  const view = useApp((s) => s.view);
  const [isFs, setIsFs] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  const toggleFs = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  return (
    <header className="panel pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 max-sm:w-full max-sm:gap-x-2">
      <a href="/" className="chip !border-[var(--line)] !bg-transparent !text-[var(--fg)]" aria-label="Return to the Doorway home page" title="Return to the Doorway home page">
        <span aria-hidden="true">←</span><span className="hidden sm:inline">Home</span>
      </a>
      <div className="display hidden text-[15px] leading-none sm:block [@media(max-height:480px)]:!hidden">
        Door<span className="text-[var(--route)]">/</span>way
      </div>
      <div className="hidden h-5 w-px bg-[var(--line)] sm:block" />
      <VenueSwitcher venue={venue} />
      {isDemo && <span className="chip chip-warn hidden sm:inline-flex">Demo layout, not a scan</span>}
      {/* On a phone this group drops to a second row; what a phone has no use for (a file to import, full screen) is left out there. */}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
        <a className="chip max-sm:hidden [@media(max-height:480px)]:hidden" href="?import" title="Import a local GLB">Import GLB</a>
        {/* The arena: meet friends inside this venue and play a match (src/play). */}
        {!venue.local && (
          <a href={playing ? `?venue=${venue.id}` : `?venue=${venue.id}&play`} target={playing ? undefined : "_blank"} rel="noopener" className="chip !border-[var(--route)] !font-semibold !text-[var(--route-fg)]" title={playing ? "Leave the arena and walk the venue" : "Arena: play a match here with friends"}>
            {playing ? "Exit arena" : "Play"}
          </a>
        )}
        {/* The VR walk: the same venue with the device as a window into it (src/vr). */}
        {!venue.local && !playing && (
          <a href={`?venue=${venue.id}&vr`} className="chip !border-[var(--route)] !font-semibold !text-[var(--route-fg)]" title="VR walk: turn the device to look, walk to move" aria-label="Open the VR walk">
            VR
          </a>
        )}
        {/* The AR guide is its own page on the same venue (src/ar): the route drawn over the device's camera. It needs a scan. */}
        {!isDemo && !venue.local && (
          <a href={`?venue=${venue.id}&ar=1`} className="chip mr-1 !border-[var(--route)] !font-semibold !text-[var(--route-fg)]" title="AR guide: the route over your camera" aria-label="Open the AR guide">
            AR
          </a>
        )}
        <IconButton label={view === "overview" ? "Back to walking (V)" : "Overview (V)"} pressed={view === "overview"} onClick={toggleOverview}>
          <path d="M12 3 3 8l9 5 9-5-9-5Z" />
          <path d="m3 13 9 5 9-5" />
        </IconButton>
        <IconButton label={isFs ? "Exit full screen" : "Full screen"} pressed={isFs} onClick={toggleFs} className="max-sm:hidden [@media(max-height:480px)]:hidden">
          <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />
        </IconButton>
        {voiceGuideAvailable() && (
          <IconButton label={voiceGuide ? "Voice guide on: turn it off (M)" : "Voice guide for visitors who cannot see the screen (M)"} pressed={voiceGuide} onClick={() => setVoiceGuide(!voiceGuide)}>
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
            <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
          </IconButton>
        )}
        <IconButton label="Controls" onClick={() => set({ helpOpen: true })}>
          <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4M12 17h.01" />
          <circle cx="12" cy="12" r="9" />
        </IconButton>
        <IconButton label="Back to start" onClick={() => useApp.getState().reset()}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </IconButton>
        <IconButton label="Settings" pressed={settingsOpen} onClick={() => set({ settingsOpen: !settingsOpen })}>
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="18" r="2" />
        </IconButton>
      </div>
    </header>
  );
}

/**
 * The venue's name. When venues/index.json lists other venues too, it opens a menu to switch to them
 * (each venue is its own page load: ?venue=<id>).
 */
function VenueSwitcher({ venue }: { venue: VenueConfig }) {
  const [venues, setVenues] = useState<VenueListing[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    void loadVenueList().then((list) => live && setVenues(list));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const title = (
    <div className="min-w-0 max-w-[230px] text-left lg:max-w-[340px]">
      <div className="truncate text-[13px] font-semibold leading-tight">{venue.name}</div>
      {venue.subtitle && <div className="truncate text-[11px] leading-tight text-[var(--muted)]">{venue.subtitle}</div>}
    </div>
  );
  if (venues.length < 2) return title;
  const href = (id: string) => {
    const url = new URL(window.location.href);
    url.search = `?venue=${id}`;
    return url.toString();
  };
  return (
    <div ref={box} className="relative min-w-0">
      <button
        type="button"
        className="flex min-w-0 max-w-full items-center gap-2 rounded-lg px-2 py-1 hover:bg-[var(--sunk)]"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Switch to another space"
        onClick={() => setOpen(!open)}
      >
        {title}
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[var(--muted)]" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div role="menu" aria-label="Spaces" className="venue-menu absolute left-0 top-full z-30 mt-2 w-64 p-1">
          {venues.map((v) => {
            const current = v.id === venue.id;
            return (
              <a key={v.id} role="menuitem" href={href(v.id)} aria-current={current ? "page" : undefined} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-[var(--sunk)]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold leading-tight">{v.name}</span>
                  {v.subtitle && <span className="block truncate text-[11px] leading-tight text-[var(--muted)]">{v.subtitle}</span>}
                </span>
                {current && <span className="text-[11px] font-semibold text-[var(--route-fg)]">Open</span>}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

function IconButton({ label, onClick, pressed, children, className = "" }: { label: string; onClick: () => void; pressed?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" className={"icon-btn " + className} aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

export function TagPlacesButton({ venueId }: { venueId: string }) {
  const editMode = useApp((s) => s.editMode);
  return (
    <button
      type="button"
      className={`search-trigger pointer-events-auto ${editMode ? "!border-[var(--route)] !bg-[var(--route)] !text-[var(--on-route,#fff)]" : ""}`}
      aria-pressed={editMode}
      title={editMode ? "Close place tagging editor" : "Add or edit place labels"}
      onClick={() => toggleEditMode(venueId)}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
        <circle cx="12" cy="11" r="2.2" />
      </svg>
      <span>{editMode ? "Tagging" : "Tag places"}</span>
    </button>
  );
}

export function SettingsPanel({ venueId }: { venueId: string }) {
  const { speed, quality, showCollider, showNavmesh, showLabels, navReady, settingsOpen, editMode, set } = useApp();
  if (!settingsOpen) return null;
  return (
    <section className="panel pointer-events-auto w-64 p-4" aria-label="Settings">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="display text-[14px]">Settings</h2>
        <button type="button" className="text-[12px] text-[var(--muted)] hover:text-[var(--fg)]" onClick={() => set({ settingsOpen: false })}>
          Close
        </button>
      </div>
      <label htmlFor="speed" className="flex justify-between text-[12px] text-[var(--muted)]">
        <span>Walking speed</span>
        <span className="mono text-[var(--fg)]">{speed.toFixed(1)} m/s</span>
      </label>
      <input id="speed" type="range" min={0.6} max={3.5} step={0.1} value={speed} onChange={(e) => set({ speed: Number(e.target.value) })} className="mt-1 w-full accent-[var(--route)]" />
      <div className="mt-4 text-[12px] text-[var(--muted)]">Render quality</div>
      <div className="mt-1 grid grid-cols-3 gap-1" role="radiogroup" aria-label="Render quality">
        {(["low", "medium", "high"] as Quality[]).map((q) => (
          <button key={q} type="button" role="radio" aria-checked={quality === q} className={`seg ${quality === q ? "seg-on" : ""}`} onClick={() => set({ quality: q })}>
            {q[0].toUpperCase() + q.slice(1)}
          </button>
        ))}
      </div>
      <label htmlFor="collider" className="mt-4 flex items-center justify-between gap-3 text-[13px]">
        <span>
          Show collision mesh
          <span className="block text-[11px] text-[var(--muted)]">What you bump into while walking</span>
        </span>
        <input id="collider" type="checkbox" checked={showCollider} onChange={(e) => set({ showCollider: e.target.checked })} className="h-4 w-4 accent-[var(--route)]" />
      </label>
      <label htmlFor="navmesh" className="mt-3 flex items-center justify-between gap-3 text-[13px]">
        <span>
          Show walkable area
          <span className="block text-[11px] text-[var(--muted)]">Where routes can go, kept 22 cm from obstacles</span>
        </span>
        <input id="navmesh" type="checkbox" checked={showNavmesh} disabled={!navReady} onChange={(e) => set({ showNavmesh: e.target.checked })} className="h-4 w-4 accent-[var(--route)]" />
      </label>
      <label htmlFor="labels" className="mt-3 flex items-center justify-between gap-3 text-[13px]">
        <span>Show place labels</span>
        <input id="labels" type="checkbox" checked={showLabels} onChange={(e) => set({ showLabels: e.target.checked })} className="h-4 w-4 accent-[var(--route)]" />
      </label>
      <label htmlFor="edit-pois" className="mt-3 flex items-center justify-between gap-3 text-[13px]">
        <span>
          Tag / edit places
          <span className="block text-[11px] text-[var(--muted)]">Add labels, draw zones, export JSON</span>
        </span>
        <input id="edit-pois" type="checkbox" checked={editMode} onChange={() => toggleEditMode(venueId)} className="h-4 w-4 accent-[var(--route)]" />
      </label>
    </section>
  );
}

export function HelpOverlay({ canvas, venue }: { canvas: HTMLCanvasElement | null; venue: VenueConfig }) {
  const helpOpen = useApp((s) => s.helpOpen);
  const loading = useApp((s) => s.loading);
  const view = useApp((s) => s.view);
  if (!helpOpen || loading || view !== "walk") return null;
  const touch = isTouchDevice();
  const rows: [string, string][] = touch
    ? [
        ["Left thumb", "Move with the joystick"],
        ["Right side", "Drag to look around"],
      ]
    : [
        ["W A S D", "Walk"],
        ["Mouse", "Look around"],
        ["Q E", "Turn left and right"],
        ["Shift", "Walk faster"],
        ["Ctrl K", "Search for a place"],
        ["Click", "Aim at a room or object to see its name"],
        ["G", "Walk me there, while navigating"],
        ["M", "Voice guide on or off"],
        ["N", "Voice guide: hear what is near you"],
        ["R", "Back to the start"],
        ["V", "Overview of the whole space"],
        ["H", "Show these controls"],
        ["Esc", "Free the mouse"],
      ];
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-[var(--scrim)] p-4">
      <div className="panel max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto p-5">
        <p className="eyebrow">Free roam</p>
        <h2 className="display mt-1 text-[22px] leading-tight">Walk through {venue.name}</h2>
        <p className="mt-2 text-[13px] text-[var(--muted)]">{venue.local ? "Search for Waypoint to follow a test route. Use Tag places to add your own destinations." : "You'll start at the entrance. Walls and furniture block you, just like the real space."}</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="kbd">{k}</kbd>
              </dt>
              <dd className="self-center">{v}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="btn-primary mt-5 w-full" onClick={() => requestWalk(canvas)} autoFocus>
          Start walking
        </button>
        {/* The credits can run to a page: they open on request, so the panel fits a phone. */}
        {venue.credits?.length ? (
          <details className="mt-3 text-[11px] text-[var(--muted)]">
            <summary className="cursor-pointer select-none">Credits</summary>
            <p className="mt-1.5">{venue.credits.join(", ")}</p>
          </details>
        ) : null}
      </div>
    </div>
  );
}

export function FullscreenPrompt() {
  const loading = useApp((s) => s.loading);
  const error = useApp((s) => s.error);
  const [open, setOpen] = useState(() => {
    try {
      return !document.fullscreenElement && sessionStorage.getItem("doorway:exp-fs-asked") !== "1";
    } catch {
      return !document.fullscreenElement;
    }
  });

  const dismiss = (goFs: boolean) => {
    try {
      sessionStorage.setItem("doorway:exp-fs-asked", "1");
    } catch {
      /* ignore private storage errors */
    }
    if (goFs) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    setOpen(false);
  };

  useEffect(() => {
    if (!open || loading || error) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, error]);

  if (!open || loading || error) return null;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-35 grid place-items-center bg-[#080a0d]/70 p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exp-fs-title"
      onClick={() => dismiss(false)}
    >
      <div
        className="w-full max-w-[460px] rounded-[22px] border border-white/15 bg-gradient-to-br from-[#16191e]/95 to-[#0d0f12]/97 p-7 text-left shadow-[0_32px_90px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="display mb-4 inline-block bg-gradient-to-r from-[#4fc49c] to-[#8fd3ff] bg-clip-text text-[22px] text-transparent">
          DW
        </div>
        <p className="eyebrow mb-2.5 text-[11px] tracking-[0.16em]">A small request · Doorway 3D</p>
        <h2 id="exp-fs-title" className="display mb-3.5 text-[30px] leading-[1.03] tracking-tight text-white sm:text-[34px]">
          COULD WE BORROW YOUR{" "}
          <span className="bg-gradient-to-r from-[#4fc49c] to-[#8fd3ff] bg-clip-text text-transparent">
            WHOLE SCREEN?
          </span>
        </h2>
        <p className="mb-6 text-[14px] leading-relaxed text-white/75">
          The 3D room walkthrough and floor map explore much better without browser tabs and toolbars elbowing in. Press{" "}
          <kbd className="kbd">Esc</kbd> whenever you want your window back.
        </p>
        <div className="mb-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#4fc49c] to-[#8fd3ff] px-5 py-2.5 text-[13px] font-semibold text-[#08100d] shadow-lg transition hover:brightness-110"
            onClick={() => dismiss(true)}
            autoFocus
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />
            </svg>
            Sure, take it
          </button>
          <button
            type="button"
            className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-[13px] font-medium text-white/90 transition hover:border-white/35 hover:bg-white/10"
            onClick={() => dismiss(false)}
          >
            I&apos;ll stay in the window
          </button>
        </div>
        <p className="mono text-[11px] text-white/50">Either way, enjoy walking the twin ◈</p>
      </div>
    </div>
  );
}

export function LoadingScreen() {
  const loading = useApp((s) => s.loading);
  if (!loading) return null;
  const pct = Math.round(loading.progress * 100);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[var(--bg)]">
      <div className="w-72 max-w-[85vw]">
        <div className="display text-[20px]">
          Door<span className="text-[var(--route)]">/</span>way
        </div>
        <div className="mt-4 flex justify-between text-[12px] text-[var(--muted)]">
          <span>{loading.label}</span>
          <span className="mono">{pct}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--sunk)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-[var(--route)] transition-[width] duration-200" style={{ width: `${Math.max(4, pct)}%` }} />
        </div>
      </div>
    </div>
  );
}

export function ErrorScreen() {
  const error = useApp((s) => s.error);
  if (!error) return null;
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[var(--bg)] p-6">
      <div className="panel max-w-md p-5">
        <h2 className="display text-[18px]">This venue didn't load</h2>
        <p className="mt-2 text-[13px] text-[var(--muted)]">{error}</p>
        <a className="btn-primary mt-4 mr-2 inline-block" href="?import">Import another GLB</a>
        <a className="btn-secondary mt-4 inline-block" href="?venue=demo">
          Open the demo instead
        </a>
      </div>
    </div>
  );
}

export function WalkHint() {
  const walking = useApp((s) => s.walking);
  const mouseLockRefused = useApp((s) => s.mouseLockRefused);
  const helpOpen = useApp((s) => s.helpOpen);
  const view = useApp((s) => s.view);
  const loading = useApp((s) => s.loading);
  const touch = isTouchDevice();
  if (loading) return null;
  if (view === "intro") return <div className="chip pointer-events-none">{touch ? "Tap" : "Click or press any key"} to skip</div>;
  if (view === "overview") return <div className="chip pointer-events-none">{touch ? "Drag to turn, pinch to zoom" : "Drag to turn, scroll to zoom · V to walk again"}</div>;
  if (walking || helpOpen || touch) return null;
  // Some browsers (embedded ones, frames without the permission) will not capture the mouse: say what works there instead.
  if (mouseLockRefused) return <div className="chip pointer-events-none">Drag to look around · Q and E to turn</div>;
  return <div className="chip pointer-events-none">Click the view to look around</div>;
}

/** Virtual joystick for phones; writes a -1..1 vector to the store. */
export function Joystick() {
  const helpOpen = useApp((s) => s.helpOpen);
  const view = useApp((s) => s.view);
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const R = 44;

  useEffect(() => () => useApp.setState({ stick: { x: 0, y: 0 } }), []);
  if (!isTouchDevice() || helpOpen || view !== "walk") return null;

  const update = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    setKnob({ x: dx, y: dy });
    useApp.setState({ stick: { x: dx / R, y: -dy / R } });
  };
  const end = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    useApp.setState({ stick: { x: 0, y: 0 } });
  };

  return (
    <div
      ref={base}
      className="pointer-events-auto relative h-28 w-28 touch-none rounded-full border border-[var(--line)] bg-[var(--glass)]"
      aria-label="Move"
      onPointerDown={(e) => {
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => active.current === e.pointerId && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-[var(--route)]" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  );
}

export function Fps() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let id = 0;
    const tick = (t: number) => {
      frames++;
      if (t - last >= 1000) {
        setFps(Math.round((frames * 1000) / (t - last)));
        frames = 0;
        last = t;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return <span className="chip mono pointer-events-none">{fps} fps</span>;
}
