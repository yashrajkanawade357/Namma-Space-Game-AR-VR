# VIT Lift Lobby — Unreal Engine 5.6

A procedural, first-person lift-lobby environment built from scratch for the Namma Space project.

## Choose the file you need

| File | Use |
|---|---|
| `VITLiftLobby.uproject` | Full editable Unreal Engine project |
| `Exports/VIT_LiftLobby_Portable.glb` | Portable textured model for Blender, web viewers and compatible 3D tools |
| `Exports/VIT_LiftLobby_Portable.fbx` | Portable model for FBX-based pipelines |
| `Exports/VIT_LiftLobby_Portable.blend` | Editable Blender companion scene |
| `Exports/VIT_LiftLobby_Preview.png` | Quick visual preview |

## Open the Unreal project

1. Install or open Unreal Engine **5.6**.
2. Open `VITLiftLobby.uproject`.
3. Allow Unreal to compile shaders and rebuild local caches on first launch.
4. The startup map is `/Game/LiftLobby/LVL_LiftLobby`.
5. Use the First Person template controls to walk around the lobby.

The Unreal project contains the editable level, first-person template dependencies, custom material assets, imported textures, and project/render settings.

## Environment contents

- Elevator portal with stainless-steel double doors, graphite surround, sill, call station and illuminated floor indicator.
- Cream plaster walls, cream-marble dado, brown stone pillar cladding and walnut corridor door.
- Porcelain tile floor with a 60 cm grid and grout.
- Window and security grille, CCTV dome, fire-exit sign, notice board, switches, dustbin and fire extinguisher.
- Movable rect lights, directional daylight, skylight, Lumen global illumination/reflections and virtual shadow maps.

## Materials and source textures

Custom source colour and normal maps are in `SourceTextures/`. Unreal-imported texture and material assets are under `Content/LiftLobby/`.

The original source texture versions retained before the white-balance pass are in `SourceTextures/_raw_original/`.

## Portable export note

The installed Unreal Engine build did not expose a level-to-glTF exporter. The GLB and FBX are therefore **companion exports reconstructed from the same lobby construction dimensions, object layout and source texture maps**. They are intended to give collaborators without Unreal a useful portable version of the environment.

They are not a byte-for-byte extraction of the Unreal `.umap`, and do not carry Unreal-specific Lumen lighting, gameplay settings or engine-only shader behaviour. Use the Unreal project as the authoritative editable version.

The GLB contains its texture images. The FBX was exported with texture embedding enabled. The Blender companion scene and the export script are included for inspection and regeneration.

## Rebuild tools

Scripts are in `Tools/`:

- `build_lobby_unreal.py` — creates the Unreal level and imports PBR materials.
- `generate_textures.py` / `neutralize_textures.py` — generates the material maps and applies the warm-neutral colour balance.
- `refine_lobby_v02.py`, `fix_lobby_view.py`, `polish_materials_grout.py`, `lift_detail_pass.py`, `add_lobby_props.py`, `position_props.py`, `final_prop_positions.py` — incremental layout and prop passes.
- `export_portable_lobby.py` — creates the GLB, FBX and Blender companion from the same layout/texture source.
- `render_preview.py` — renders the Blender companion preview.

The scripts that modify the Unreal level are intended to run from the Unreal Editor's **Execute Python Script** command with the project's Python Script Plugin enabled.

## Project hygiene

Unreal-generated caches and transient folders (`Binaries`, `DerivedDataCache`, `Intermediate`, `Saved`) are intentionally excluded. Unreal regenerates them locally.

Engine version: Unreal Engine 5.6  
Project: `VITLiftLobby`  
Map: `LVL_LiftLobby`
