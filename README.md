<div align="center">

  <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room">
    <img src="docs/assets/round2/hero.gif" alt="Doorway — a live walkthrough of a connected indoor digital twin" width="100%" />
  </a>

  <h1>DOORWAY</h1>
  <p><strong>Real spaces. Digital paths.</strong></p>
  <p>Turn a phone-captured space into an explorable, searchable and walkable 3D environment.</p>

  <p>
    <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room"><img src="https://img.shields.io/badge/EXPLORE_THE_LIVE_DEMO-8B5CF6?style=for-the-badge&logo=vercel&logoColor=white" alt="Explore live demo"></a>
    <a href="https://github.com/yashrajkanawade357/Namma-Space-Game-AR-VR/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/yashrajkanawade357/Namma-Space-Game-AR-VR/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI status"></a>
  </p>

  <p>
    <a href="https://namma-space-three.vercel.app/">Project landing page</a> ·
    <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room">3D experience</a> ·
    <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room&edit=1">POI tag studio</a>
  </p>

  <sub>Namma Space · Techfest 2026–27 · IIT Bombay · Round 02</sub>
</div>

---

## Maps get you to the building. Doorway gets you inside.

Finding the building is usually the easy part. Finding the right room, desk, facility or corridor once you're inside is another story.

**Doorway turns indoor spaces into places you can explore and navigate.**

Starting with smartphone captures, we reconstruct real environments as browser-based 3D digital twins. Visitors can move through the space, search for tagged destinations, inspect a floor map and follow a walkable route to where they need to go.

<div align="center">
  <img src="docs/assets/round2/overview.jpg" alt="Connected indoor digital twin with spatial labels and floor-map preview" width="100%" />
  <sub>One connected indoor environment — reconstructed, tagged and ready to navigate.</sub>
</div>

## The experience, at a glance

<table>
  <tr>
    <td align="center" width="25%"><h2>24</h2><sub>Tagged destinations</sub></td>
    <td align="center" width="25%"><h2>552</h2><sub>Directed POI routes tested</sub></td>
    <td align="center" width="25%"><h2>3</h2><sub>Navigation modes</sub></td>
    <td align="center" width="25%"><h2>1</h2><sub>Connected residential scan</sub></td>
  </tr>
</table>

## Step inside

### A digital twin you can actually move through

This isn't a static floor plan or a manually modelled game level. The showcased environment is reconstructed from real smartphone captures, then prepared for browser rendering, collision and navigation.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/hero.gif" alt="Overhead view of the connected digital twin" width="100%" />
      <h3>Explore the space</h3>
      Move through the reconstructed environment and inspect connected areas from a first-person view.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/floor-map.jpg" alt="Interactive floor map with selectable points of interest" width="100%" />
      <h3>Understand the layout</h3>
      Open the floor map, discover destinations and select a place to visit.
    </td>
  </tr>
</table>

### Find a place. Then get there.

Search by a destination name or alias, inspect the result and choose how to reach it.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/search-jump.gif" alt="Searching for a place and jumping to its position in the digital twin" width="100%" />
      <h3>01 · Find & jump</h3>
      Search for a tagged destination and move the camera to a nearby position facing it.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/round2/route-preview.gif" alt="Generated route preview through an indoor environment" width="100%" />
      <h3>02 · Preview the route</h3>
      Calculate a walkable path, inspect it from above and see the route laid out across the floor.
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/assets/round2/auto-walk.gif" alt="Automatic walkthrough following a generated indoor route and confirming arrival" width="88%" />
  <h3>03 · Walk me there</h3>
  <p>Follow directional cues through the scanned environment. Guidance updates as the route progresses and confirms when the destination is reached.</p>
</div>

### Places are more than pins

A destination can carry a name, category, aliases, description, world position and optional room outline. The built-in tagging studio lets an editor place and update points of interest directly in the experience, then export the data for the venue.

<div align="center">
  <img src="docs/assets/round2/tag-editor.jpg" alt="Doorway in-app tagging editor with point-of-interest metadata and export controls" width="100%" />
  <sub>In-app POI editor — place, label and organise destinations without changing viewer code.</sub>
</div>

<details>
  <summary><strong>More product moments</strong></summary>
  <br>
  <table>
    <tr>
      <td width="50%"><img src="docs/assets/round2/alias.jpg" alt="Alias-based search" width="100%"><sub>Search with aliases</sub></td>
      <td width="50%"><img src="docs/assets/round2/sofa.jpg" alt="Selected point-of-interest details" width="100%"><sub>Inspect a destination</sub></td>
    </tr>
    <tr>
      <td><img src="docs/assets/round2/map-selection.jpg" alt="Selecting a destination on the floor map" width="100%"><sub>Select from the map</sub></td>
      <td><img src="docs/assets/round2/route.jpg" alt="First-person route guidance" width="100%"><sub>Follow turn guidance</sub></td>
    </tr>
    <tr>
      <td><img src="docs/assets/round2/route-overhead.jpg" alt="Overhead view of the route" width="100%"><sub>Inspect route geometry</sub></td>
      <td><img src="docs/assets/round2/arrival.jpg" alt="Destination arrival confirmation" width="100%"><sub>Know when you arrive</sub></td>
    </tr>
  </table>
</details>

> Product screenshots and animated demonstrations in this showcase were captured from the deployed Round 2 viewer. They document the implemented browser experience and its interactions.

## Under the hood

A useful indoor digital twin needs more than visual geometry. Doorway keeps the **rendered space**, **collision world** and **navigation representation** aligned, so the world a visitor sees and the route they follow describe the same place.

```mermaid
flowchart TD
    A["Smartphone capture"] --> B["Scan alignment & reconstruction"]
    B --> C["Visual 3D environment"]
    B --> D["Collision geometry"]
    E["venue.json + pois.json"] --> F["Spatial POI index"]
    D --> G["Recast navigation mesh"]
    G --> H["Detour route query"]
    F --> I["Search & destination selection"]
    I --> H
    H --> J["Route ribbon & turn guidance"]
    J --> K["Manual or automatic walkthrough"]
    C --> L["Three.js browser experience"]
    D --> K
    K --> L
    F --> L
```

### The building blocks

- **Scan to space:** capture an environment with a phone, clean and align the geometry, and prepare venue assets for the browser.
- **Separate visual and walkable geometry:** the detailed scan is rendered, while collision geometry defines where a visitor can move.
- **Spatial POIs:** destinations live in venue data with world positions, categories, aliases and optional polygon zones.
- **Search that understands names:** Fuse.js provides typo-tolerant matching across destination names and aliases.
- **Obstacle-aware routes:** Recast builds the navigation mesh and Detour queries paths through navigable floor polygons.
- **Guidance in context:** route ribbons, direction prompts, camera previews and the minimap help visitors understand where to go.

### Navigation parameters

| Parameter | Value |
|---|---:|
| Agent radius | 0.22 m |
| Agent headroom | 1.5 m |
| Maximum step height | 0.20 m |
| Floor grid resolution | 0.06 m |
| Maximum slope | 40° |

The scan-processing pipeline also supports floor patches, cleanup zones and invisible barriers to repair scan artifacts for navigation while retaining the visual model.

## Validation & evidence

The Round 2 residential showcase includes **24 tagged places**. The regression suite checks every ordered pair of distinct destinations:

`24 × 23 = 552` route combinations.

The scan tests also check destination reachability, route obstacles and the repaired doorway crossing between connected spaces. Additional tests cover POI parsing, spatial indexing, fuzzy search, navmesh generation and turn guidance.

| Area | What is checked |
|---|---|
| POI data | JSON parsing, validation, spatial lookup and room zones |
| Search | Names, aliases and typo-tolerant matching |
| Navigation | Walkable floor generation, reachability and directed route pairs |
| Route geometry | Obstacle intersection checks and doorway traversal |
| Build health | Type checking, tests, venue validation and production build |

GitHub Actions runs the project's type checks, test suite, venue validation and production build on pushes and pull requests.

## Project architecture

```text
.
├── src/
│   ├── venue/       Venue configuration and asset loading
│   ├── poi/         POI types, validation, spatial index, search and editor
│   ├── nav/         Navmesh generation, route queries and guidance
│   ├── scene/       Rendering, collision, player and camera transitions
│   ├── ui/          Search, POI cards, settings, minimap and HUD
│   ├── align/       Scan alignment utilities
│   ├── play/        Optional interactive arena mode
│   └── vr/          Optional VR experience mode
├── public/venues/   Venue models, configuration and POI data
├── pipeline/        Scan processing, cleanup, stitching and validation
├── landing/         Landing page and deployment experience
├── docs/            Capture SOP, handoff notes and product captures
└── .github/         CI workflow
```

### Technology

<p align="center">
  <img src="https://skillicons.dev/icons?i=react,ts,vite,threejs,tailwind,nodejs,blender,git" alt="React, TypeScript, Vite, Three.js, Tailwind CSS, Node.js, Blender and Git" />
</p>

| Layer | Tools |
|---|---|
| Application | React 19, TypeScript, Vite |
| 3D rendering | Three.js, React Three Fiber |
| Collision | three-mesh-bvh |
| Navigation | Recast / Detour through recast-navigation-js |
| Search | Fuse.js |
| State | Zustand |
| Styling | Tailwind CSS |
| Optional splat rendering | Spark |
| Tests | Vitest |
| Asset processing | glTF Transform, meshoptimizer and custom Node.js scripts |
| Automation | GitHub Actions |
| Deployment | Vercel |

## Run locally

### Prerequisites

- Node.js 24
- npm
- Git
- A modern browser with WebGL support

### Get the project running

```bash
git clone https://github.com/yashrajkanawade357/Namma-Space-Game-AR-VR.git
cd Namma-Space-Game-AR-VR

npm ci
npm run dev
```

Open the local experience:

`http://localhost:5173/experience/?venue=friend-living-room`

### Useful commands

```bash
# Type-check application and tests
npm run typecheck

# Run automated tests
npm test

# Validate a venue folder
npm run check:venue -- public/venues/friend-living-room

# Build for production
npm run build
```

### Run the landing page and viewer together

```bash
cd landing
npm ci
npm start
```

Open `http://localhost:4173/`.

## Controls

| Action | Desktop control |
|---|---|
| Walk | WASD |
| Look around | Mouse |
| Open search | Ctrl + K or / |
| Show route | Enter |
| Jump to destination | J |
| Walk automatically | G |
| Toggle overhead view | V |
| Reset view | R |
| Release pointer / close | Esc |
| Help | H |
| Open tagging editor | Top-bar button or `?edit=1` |

Mobile exploration also supports touch look and a joystick interface.

## Add another venue

1. Capture the indoor space using the [capture SOP](docs/SOP.md).
2. Process, clean and align the scan using the [asset pipeline](pipeline/README.md).
3. Add the model and a `venue.json` file under `public/venues/<venue-id>/`.
4. Open the venue with `?edit=1`, place POIs and export `pois.json`.
5. Validate the venue with `npm run check:venue -- public/venues/<venue-id>`.
6. Test the walkable area and routes before adding the venue to `public/venues/index.json`.

See the [pipeline guide](pipeline/README.md) for model stitching, cleanup, alignment and navigation preparation.

## Roadmap

| Stage | Focus | Status |
|---|---|---|
| Round 01 | Digital reconstruction and browser exploration | Implemented |
| Round 02 | POI tagging, spatial search and indoor navigation | Implemented in the showcase |
| Round 03 | On-site alignment and AR navigation | Planned |

## Team

| Contributor | Focus |
|---|---|
| Yashraj Kanawade | Project coordination, 3D scanning and reconstruction |
| Ashmit Pathak | Web application and software engineering |
| Harshit Gupta | Scanning workflows and 3D model development |

---

<div align="center">
  <h2>Maps get you to the building.</h2>
  <h2>Doorway gets you where you're going inside it.</h2>
  <p>Built for Namma Space · Techfest 2026–27 · IIT Bombay</p>
  <a href="https://namma-space-three.vercel.app/experience/?venue=friend-living-room"><img src="https://img.shields.io/badge/STEP_INSIDE_DOORWAY-8B5CF6?style=for-the-badge&logo=vercel&logoColor=white" alt="Step inside Doorway"></a>
  <br><br>
  <sub>Explore the space. Find your place. Follow the path.</sub>
</div>
