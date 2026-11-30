<div align="center">
  <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room">
    <img src="docs/assets/round2/hero.gif" alt="Doorway — Real spaces. Digital paths. A live overhead capture of the connected living room and bedroom." width="100%" />
  </a>

  <h1>Door/way</h1>
  <p><b>Turn a phone scan into a place you can actually navigate.</b></p>
  <p>Namma Space · Techfest 2026–27 · IIT Bombay · Round 02</p>

  <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room"><img alt="Launch live demo" src="https://img.shields.io/badge/LAUNCH_LIVE_DEMO-0F6E56?style=for-the-badge&logo=vercel&logoColor=white"></a>
  <a href="https://github.com/yashrajkanawade357/Namma-Space-Game-AR-VR/actions/workflows/ci.yml"><img alt="CI workflow" src="https://github.com/yashrajkanawade357/Namma-Space-Game-AR-VR/actions/workflows/ci.yml/badge.svg?branch=main"></a>

  <a href="#experience">Experience</a> · <a href="#how-it-works">Engineering</a> · <a href="#round-2-evaluation">Evaluation</a> · <a href="#run-locally">Run locally</a> · <a href="#team">Team</a>
</div>

---

<table>
  <tr>
    <td align="center" width="25%"><h2>24</h2>Tagged destinations</td>
    <td align="center" width="25%"><h2>552</h2>Directed POI pairs tested</td>
    <td align="center" width="25%"><h2>3</h2>Navigation modes</td>
    <td align="center" width="25%"><h2>1</h2>Connected residential scan</td>
  </tr>
</table>

## Experience

**A real home, not a manually modelled level.** Doorway reconstructs indoor environments from smartphone captures and makes them searchable, explorable and walkable directly in a WebGL browser.

The Round 2 showcase connects the living room, dining area and bedroom. Visitors can discover tagged furniture and rooms, inspect distances, jump to a destination or follow a walkable route through the connecting passage.

<p align="center">
  <img src="docs/assets/round2/overview.jpg" alt="Live overhead view of the connected residential scan and its tagged places" width="100%">
  <br><sub>Live capture · Connected room geometry, 3D labels and floor-map preview</sub>
</p>

### Try the actual product in 60 seconds

| Step | What to do |
|:--:|---|
| 01 | [Open the live environment](https://namma-space-three.vercel.app/experience/?venue=friend-living-room). |
| 02 | Press **Ctrl+K** to browse all 24 places. Search for `couch` to find Sofa. |
| 03 | Choose **Jump** and watch the viewpoint fly to the selected object. |
| 04 | Search for `study desk` and select the result to generate a route. |
| 05 | Press **V** to inspect the route from above, then choose **Walk me there**. |
| 06 | Open the interactive floor map, or click **Tag places** to inspect POI metadata. |

## Three ways to navigate

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/search-jump.gif" alt="Live search for couch and camera jump to sofa" width="100%">
      <h3>01 / Jump there</h3>
      Search using a name, alias or typo-tolerant query. Fly to a nearby walkable position facing the chosen POI.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/route-preview.gif" alt="Live study desk search and generated route preview" width="100%">
      <h3>02 / Show the way</h3>
      Generate a floor route, inspect the camera preview and follow the directional chevrons and turn guidance.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/round2/auto-walk.gif" alt="Actual automatic walk through the passage into the bedroom, ending with the study desk arrival confirmation" width="82%">
</p>

### 03 / Walk me there

The automatic walker follows the computed route through the scanned interior. Guidance updates as it moves, and the UI confirms arrival at the selected destination. The GIF above is an actual browser recording, including the arrival state.

<details>
  <summary><b>View full-resolution navigation evidence</b></summary>
  <p align="center">
    <img src="docs/assets/round2/route-overhead.jpg" alt="Computed green floor route connecting the living area with the bedroom" width="100%">
    <br><sub>Route geometry in overview mode</sub>
  </p>
  <p align="center">
    <img src="docs/assets/round2/arrival.jpg" alt="Study desk arrival confirmation in the actual viewer" width="100%">
    <br><sub>Destination reached</sub>
  </p>
</details>

## Spatial search & POI tagging

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/all-places.jpg" alt="Search palette listing the tagged places and walking distances" width="100%">
      <h3>Find any place</h3>
      Ctrl+K opens the full venue search list. Fuse.js matches names, aliases, descriptions and categories; results display walking distances.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/floor-map.jpg" alt="Interactive floor plan with furniture icons and searchable POI list" width="100%">
      <h3>Understand the layout</h3>
      Expand the floor map, zoom, filter destinations and select a marker to inspect its details. Live route and player position are reflected in the map.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/round2/tag-editor.jpg" alt="Live Tag places editor showing Sofa metadata, coordinates, aliases and JSON export" width="100%">
  <br><sub>Built-in tagging editor · name, category, aliases, position, zone and JSON export</sub>
</p>

**Tag a new destination without rewriting the viewer.** The in-app **Tag places** editor allows placement, movement, renaming and polygon zone drawing. Export the result as `pois.json` to persist it in a venue folder. Browser edits are drafts until exported and published.

<details>
  <summary><b>More live product captures</b></summary>
  <table>
    <tr>
      <td><img src="docs/assets/round2/alias.jpg" alt="Alias search for couch" width="100%"><br>Alias matching</td>
      <td><img src="docs/assets/round2/sofa.jpg" alt="Sofa point-of-interest card" width="100%"><br>POI details</td>
    </tr>
    <tr>
      <td><img src="docs/assets/round2/map-selection.jpg" alt="Study desk selected in the floor map" width="100%"><br>Map selection</td>
      <td><img src="docs/assets/round2/route.jpg" alt="First-person turn guidance and floor ribbon" width="100%"><br>Turn guidance</td>
    </tr>
  </table>
</details>

> All product screenshots and gameplay loops in this README were captured from the deployed Round 2 viewer on 30 November 2026. The animated banner is a graphic treatment of the actual overhead capture. No generated or simulated interface is used as product evidence.

---

## How it works

### One scan. Two complementary representations.

```mermaid
flowchart TD
    A["Smartphone capture / Scaniverse"] --> B["Clean, align and stitch scans"]
    B --> C["Visible 3D scan"]
    B --> D["World-space collision mesh"]
    P["venue.json + pois.json"] --> I["POI grid and polygon zones"]
    P --> D
    C --> V["React + Three.js viewer"]
    D --> BVH["BVH capsule collision"]
    D --> N["Recast navmesh"]
    N --> R["Detour route query"]
    I --> S["Fuse.js search / spatial picking"]
    S --> R
    R --> U["Route ribbon / minimap / turn guidance"]
    U --> W["Manual or automatic walking"]
    BVH --> W
    W --> V
    S --> V
    classDef input fill:#12382e,stroke:#6bbd9d,color:#eaf9f1;
    classDef engine fill:#17304a,stroke:#82afe1,color:#eaf5ff;
    classDef output fill:#4a3820,stroke:#d7b46f,color:#fff3d9;
    class A,B,P input;
    class D,I,BVH,N,R,S engine;
    class V,U,W output;
```

### Spatial indexing

POIs use stable IDs, world-space positions, categories, aliases and optional room polygons. A uniform spatial grid narrows click-to-reveal candidates before polygon containment testing; the smallest enclosing room can be identified when no object is directly selected. The search index supports fuzzy text matching independently of spatial picking.

### Obstacle-aware pathfinding

The walkable mesh is generated in the browser using Recast from the same world-space collision geometry used by the capsule walker. Detour computes a route over the navigable floor polygons. POI positions on furniture snap to nearby floor locations, rather than treating the top of a desk or bed as a destination.

| Navigation parameter | Value |
|---|---:|
| Agent radius | 0.22 m |
| Headroom | 1.5 m |
| Maximum step height | 0.20 m |
| Floor grid resolution | 0.06 m |
| Maximum slope | 40° |

Scan gaps can be addressed with configurable floor patches, artifact cleanup zones and invisible barriers. The visual scan is preserved while the walkable collision representation is repaired.

### Camera & UI

First-person movement, overhead orbit, spatial labels, route previews and camera jumps share the venue coordinate system. The HUD includes live instructions, a floor ribbon, a destination beacon and a navigable floor map. POI deep links use `?poi=<id>`.

## Round 2 evaluation

| Judging criterion | Implemented evidence | Relevant source |
|---|---|---|
| **Spatial Indexing & POI Tagging** | 24 tagged places, spatial grid, room polygons, built-in editor | [src/poi](src/poi), [venue POIs](public/venues/friend-living-room/pois.json) |
| **Pathfinding Accuracy** | Recast/Detour, shared collision geometry, clearance and directed-pair checks | [src/nav](src/nav), [real-scan tests](src/nav/scans.test.ts) |
| **Search UI & Transition** | Alias/typo search, camera jump, overview preview, automatic walking, floor-map selection | [search.ts](src/poi/search.ts), [NavUi.tsx](src/ui/NavUi.tsx), [Minimap.tsx](src/ui/Minimap.tsx) |
| **Code Cleanliness & Repository Setup** | Modular TypeScript, JSON venue configuration, npm lockfile, test suite and CI | [src](src), [package.json](package.json), [CI](.github/workflows/ci.yml) |

### Test strategy

The real-scan regression suite checks POI reachability and every ordered pair of distinct destinations in the 24-POI living room: **24 × 23 = 552** route combinations. It includes segment-obstacle checks. The synthetic flat tests cover doorway routing and clearance, and the POI tests cover indexing, fuzzy search and JSON validation.

GitHub Actions runs type checking, automated tests, venue validation and a production build. See the CI badge for the current remote status.

## Project architecture

```text
src/
  venue/       Venue configuration and asset loading
  poi/         POI types, validation, spatial index, search, editor
  nav/         Navmesh generation, route queries, guidance, tests
  scene/       Rendering, collision, player, camera transitions
  ui/          Search palette, POI cards, settings, minimap
  align/       Scan alignment tool
public/venues/
  friend-living-room/   Round 2 model + venue.json + pois.json
  demo/                Procedural routing fixture
  hostel/ classroom/   Earlier scanned environments
  katpadi/             Optional splat example
pipeline/              Scan processing and venue checks
landing/               Landing page and viewer deployment
test/                  Capture recipes and test fixtures
docs/                  Capture SOP and product imagery
.github/workflows/     Automated CI
```

<details>
  <summary><b>Technology stack</b></summary>
  <br>
  <p align="center"><img src="https://skillicons.dev/icons?i=react,ts,vite,threejs,tailwind,nodejs,blender,git" alt="React, TypeScript, Vite, Three.js, Tailwind, Node.js, Blender and Git"></p>

  | Layer | Implementation |
  |---|---|
  | Frontend | React, TypeScript, Vite, Tailwind CSS |
  | 3D rendering | Three.js, React Three Fiber |
  | Collision | three-mesh-bvh |
  | Navigation | Recast/Detour via recast-navigation-js (WASM) |
  | Search | Fuse.js |
  | State | Zustand |
  | Optional splat rendering | Spark |
  | Tests / CI | Vitest / GitHub Actions |
  | Capture and processing | Scaniverse, glTF Transform, meshoptimizer, custom alignment/stitching/repair pipeline |
</details>

---

## Run locally

**Requirements:** Node.js 24 (matches the CI environment), npm, Git and a modern WebGL browser.

```bash
git clone https://github.com/yashrajkanawade357/Namma-Space-Game-AR-VR.git
cd Namma-Space-Game-AR-VR
npm ci
npm run dev
```

Open [http://localhost:5173/experience/?venue=friend-living-room](http://localhost:5173/experience/?venue=friend-living-room).

```bash
npm run typecheck
npm test
npm run check:venue -- public/venues/friend-living-room
npm run build
```

To run the landing page and production viewer together:

```bash
cd landing
npm ci
npm start
```

Open `http://localhost:4173/`.

### Controls

| Action | Desktop |
|---|---|
| Walk / look | WASD / mouse |
| Overview | V |
| Reset | R |
| Search places | Ctrl+K or / |
| Show the way | Enter |
| Jump there | J or Shift+Enter in search |
| Walk me there | G |
| Release mouse / close | Esc |
| Tag places | Top-bar button or `?edit=1` |
| Help | H |

Mobile exploration supports joystick and touch look. The Round 2 evaluation targets desktop search and pathfinding.

<details>
  <summary><b>Add a new scanned venue</b></summary>

  1. Capture a space using the [capture SOP](docs/SOP.md).
  2. Clean and reconstruct the model using the [processing pipeline](pipeline/README.md). Align scale and floor height using the alignment tool.
  3. Add the model and `venue.json` in `public/venues/<id>/`.
  4. Open the venue with `?edit=1`, place POIs and export `pois.json`.
  5. Validate with `npm run check:venue -- public/venues/<id>`. Inspect the walkable area in Settings and test routes.
  6. Add the venue to `public/venues/index.json` if it should appear in the menu.

  See the [capture and test notes](test/README.md) for reconstruction examples.
</details>

## Roadmap

| Stage | Focus | Status |
|---|---|---|
| Round 01 | Digital reconstruction and browser exploration | Implemented |
| Round 02 | POI labeling, spatial search and obstacle-aware navigation | Implemented in the live showcase |
| Round 03 | On-site alignment and AR navigation | Planned |

## Team

| Contributor | Responsibility |
|---|---|
| Yashraj Kanawade | Project coordination, 3D scanning and reconstruction |
| Ashmit | Web application and software engineering |
| Harshit | Scanning workflows and 3D model development |

<div align="center">
  <br>
  <h2>Real spaces. Digital paths.</h2>
  <p>Built for Namma Space · Techfest 2026–27 · IIT Bombay</p>
  <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room"><img alt="Explore Doorway" src="https://img.shields.io/badge/STEP_INSIDE_DOORWAY-0F6E56?style=for-the-badge&logo=vercel&logoColor=white"></a>
</div>
