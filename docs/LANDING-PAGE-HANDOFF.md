# Doorway (Namma Space) — Project & Landing Page Handoff

Use this document to give another LLM full context on the current repository state, live deployment, and the exact design instructions used to build the landing page.

---

## 1. Repository & Live Links
- **GitHub Repository:** `https://github.com/yashrajkanawade357/Namma-Space-Game-AR-VR`
- **Active Branch:** `main` (HEAD at commit `465b59f`)
- **Live Production URL (Vercel):** `https://namma-space-three.vercel.app/`
  - **Landing Page:** `https://namma-space-three.vercel.app/`
  - **3D Viewer:** `https://namma-space-three.vercel.app/experience/`
  - **Direct Route Demo:** `https://namma-space-three.vercel.app/experience/?poi=bedroom-bed`
  - **POI Tagging Editor:** `https://namma-space-three.vercel.app/experience/?edit=1`

---

## 2. What Has Been Completed (Rounds 1 & 2)

### A. 3D Viewer, POIs & Navigation (`src/`)
- **Default & Only Active Menu Venue:** `friend-living-room` (*Friend’s living room* — living room, dining area, and connected bedroom).
  - Removed `hostel-floor`, `house`, and `house-room` from `public/venues/index.json` and deleted their venue/capture folders (`public/venues/hostel-floor`, `public/venues/house`, `public/venues/house-room`, `test/capture/hostel-floor`, `test/capture/house`).
  - Optimized delivery mesh: `public/venues/friend-living-room/friend-living-room-web.glb` (18.8 MiB / 19.8 MB, 542,952 triangles, textures capped at 4K via `pipeline/optimize-living-room.mjs`, while `.vercelignore` excludes the 80 MB / 74 MB unoptimized originals).
- **24 Tagged POIs & Fuzzy Search:** `public/venues/friend-living-room/pois.json` with clickable room zones (`src/poi/spatial.ts`), wall-occluded 3D labels (`src/poi/PoiLayer.tsx`), and typo-tolerant `Fuse.js` search across all 24 places (`src/poi/search.ts`, `src/ui/NavUi.tsx`).
- **Interactive SVG Floor Map:** Upgraded minimap and expandable full-screen floorplan modal with furniture silhouettes, zoom controls, POI list, and one-click route launching (`src/ui/Minimap.tsx`, `src/ui/PoiSilhouette.tsx`, `src/ui/minimap.css`).
- **Recast/Detour WASM Navigation:** Browser-side navmesh (`src/nav/navmesh.ts`), turn-by-turn guidance (`src/nav/guidance.ts`), route preview, jump-there (`J`), auto-walk (`G`), and shareable `?poi=` deep links (`src/nav/useDeepLink.ts`).
- **Built-In Tagging Studio (In-App `?edit=1` Toggle):**
  - Added a **Tag places** button (`TagPlacesButton`) directly in the top HUD (`src/ui/Hud.tsx`, `src/App.tsx`), a **Tag / edit places** toggle in Settings, and a **Done** button in `src/ui/PoiEditorPanel.tsx`, backed by `toggleEditMode` in `src/poi/editorStore.ts`. Judges and users can place/move pins, draw room zones, and export `pois.json` without manually typing `?edit=1`.
- **Recent Commits on `main`:**
  - `09bf8d4` — Optimize `friend-living-room-web.glb`, add 24 POIs, set as default.
  - `0486a0a` — Interactive floor map and complete POI search.
  - `a47cb2c` — In-app **Tag places** editor toggle and removal of `house` / `house-room`.
  - `92cea96` — Round 2 README showcase with live captures and GIFs (`docs/assets/round2/`).
  - `465b59f` — New cyber-spatial GSAP landing page.

### B. Remaining Phase (Round 3 — Not Started)
- On-site capture at IIT Bombay, physical-to-digital alignment, live AR camera guidance, and WebXR VR/AR modes are still planned future work.

---

## 3. Landing Page Design Specification & Instructions (`landing/`)

### Visual Direction & References
The landing page was designed around a **dark cyber-spatial AR/VR aesthetic** (inspired by dark volumetric-portal VR hero pages, bold behind-subject display typography like `"REALIGN"`, GSAP ScrollTrigger scroll choreography, and ReactBits-style spotlight glass cards):

1. **Color Palette & Typography (`landing/index.html`, `landing/src/styles/site.css`):**
   - Deep obsidian-violet backdrop (`#07040e` → `#0f0720`) with neon violet (`#a855f7`), magenta (`#e879f9`), and electric cyan (`#22d3ee`) accents.
   - Fonts: `Space Grotesk` (display/headings), `Plus Jakarta Sans` (body), and `JetBrains Mono` (eyebrows, badges, telemetry).
   - Frosted glassmorphic surfaces (`.glass`) with subtle cursor-tracked radial spotlight gradients (`--mx`, `--my` updated on `mousemove` in `landing/src/ui/shared.js`).

2. **Hero Layering & Composition (Critical Stacking Rules):**
   - **Layer 0 (`z-index: 0`):** Three.js WebGL canvas (`#gl` in `landing/src/spatial/scene.js`) rendering a multi-colored additive particle starfield and rotating 3D wireframe/torus spatial portal rings, plus `.hero-aura` radial violet/cyan glow.
   - **Layer 1 (`z-index: 1`):** Giant full-width uppercase display word **`DOORWAY`** (`.hero-back-text` / `.hero-giant`) spanning across the upper-center of the hero **behind** the foreground person.
   - **Layer 2 (`z-index: 2`):** Transparent alpha cutout PNG of the VR explorer (`landing/assets/hero-man.png`, 721×1102, white/obsidian headset with glowing cyan visor and dark techwear jacket) inside `.hero-man-stage` (`position: fixed; left: 50%; bottom: 0;`), centered **in front of** the `DOORWAY` text.
     - *Important CSS rule:* `#hero` must **not** set a `z-index` (keep `z-index: auto`), otherwise `#hero` creates a stacking context that traps `.hero-back-text` in front of `.hero-man-stage`.
   - **Layer 3 (`z-index: 3`):** Symmetrical flanking HUD & copy around the explorer:
     - **Left column (`.hero-left-col`):** `NAMMA SPACE · IIT BOMBAY` pulse pill, `01 Scan / 02 Tag POIs / 03 Navigate` step pills, `Spatial Twin Active` badge, and the `552 Routes` telemetry glass card.
     - **Right column (`.hero-copy`):** Headline (`Explore Beyond Physical Walls.`), concise summary, primary CTA (`Explore 3D Twin ↗` → `/experience/`), secondary CTA (`Tag Studio` → `/experience/?edit=1`), and rotating circular SVG `"SCROLL DOWN • EXPLORE •"` stamp.
   - **Bottom of Hero:** Infinite scrolling tech-stack marquee (`.marquee-wrap` / `.marquee-track`) showing `Three.js WebGL`, `React Three Fiber`, `Recast / Detour WASM`, `three-mesh-bvh`, `Spark Gaussian Splats`, `Fuse.js Spatial Search`, `Scaniverse 4K Pipeline`, `In-App POI Tagging`.

3. **GSAP ScrollTrigger Choreography & Alternating Split Lanes (`landing/src/ui/landing-screen.js`):**
   - **Important GSAP rule:** `Hero` runs `gsap.from('.hero-anim', { opacity: 0, ... })` on mount, while `Landing` scrubs the giant background text on scroll. Always animate the parent wrapper `.hero-back-text` with `gsap.fromTo('.hero-back-text', { y: 0, scale: 1, opacity: 1 }, ...)` rather than `.hero-giant` directly, so ScrollTrigger does not capture `.hero-giant`'s initial `opacity: 0` and hide `DOORWAY` at `scrollY = 0`.
   - **Anti-overlap alternating lanes:** On desktop (`> 1060px`), each scroll section restricts its content column to `max-width: min(720px, 60vw)` on one side while GSAP moves `.hero-man-stage` into the opposite open lane:
     - **Section 01 (`#modes`, `.lane-left`):** 3 mode launcher cards (`First-Person Walkthrough`, `Guided Route & Auto-Walk`, `In-App POI Tagging`) align **left**; explorer glides **right** (`+30vw`, `scale: 0.86`).
     - **Section 02 (`#engine`, `.lane-right`):** 2×2 animated metric bento cards (`24`, `0.1 s`, `18.8 MB`, `552`) align **right**; explorer glides **left** (`-30vw`, `scale: 0.86`).
     - **Section 03 (`#roadmap`, `.lane-left`):** 3 milestone cards (`Round 01`, `Round 02`, `Round 03`) align **left**; explorer glides **right** (`+30vw`, `scale: 0.86`).
     - **Final CTA (`#final-cta`):** Centered holographic portal banner (`Step inside the scanned world.`); explorer fades out (`opacity: 0`) before entering it.
   - **Portal Warp Transition:** Clicking any launch CTA triggers `window.NS.enter(targetUrl)` in `landing/src/spatial/scene.js`, zooming the Three.js camera through the portal rings into `#veil` before navigating to `/experience/`.

---

## 4. Key Commands & Verification
- **Landing syntax check:** `npm --prefix landing run check:landing`
- **Combined local server (landing at `/` + built viewer at `/experience/`):** `cd landing && npm start` (runs `http://localhost:4173/`)
- **Typecheck, unit + scan route tests, and Vite build:**
  - `npm run typecheck`
  - `npm test` (4 test files, 23 tests)
  - `npm run check:venue -- public/venues/friend-living-room`
  - `npm run build` (outputs viewer bundle to `landing/experience/`, which is git-ignored and rebuilt on Vercel)
