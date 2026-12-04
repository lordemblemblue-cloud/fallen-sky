# Hand-back: whole-map biome landscaping of the Fallen Sky atlas (2026-12-04)

This is the detailed record for anyone (owner, Claude, ChatGPT, Gemini, Codex) who picks this up again. It covers
every source used, every piece of code written or changed, every tunable value, and how to re-run the
checks. The feature write-up is `docs/game3d/modular-map/LANDSCAPE_BIOMES_20261204.md`.

## 0. Who did this, with what

| | |
|---|---|
| Agent | Claude (Anthropic), via Claude Code tools in a claude.ai cloud session linked to the owner's PC |
| Model | Claude Opus 5.5, model ID `claude-opus-5-5` |
| Session | https://claude.ai/code/session_01TnNVGgaQV3R8KGTvZ6bmM4 |
| Board claim | `OWNER-20261204-ATLAS-BIOME-LANDSCAPE`, agentSessionId `claude-atlas-biome-landscape-20261204`, on `coordination/fallen-sky-workboard` |
| Branch / PR | `claude/atlas-biome-landscape-20261204` from main `a4ff1131`; draft PR #696 (not merged) |
| Commits | `87aa718d` biome map, mountains, plateaus, surface · `7a1deebd` low-poly forest · `1c433dc9` runtime wiring + botanical rooting · `c70ed165` tests · `1ad3034f` doc + renders · this note and the review tools (next commit) |
| Session tools | Node v22 (`node --test`); three.js 0.171.0. npm installs were blocked in the session, so three was copied from the owner's local worktree `Documents\Codex\fallen-sky-landscape-rebuild-20261202\node_modules\three` (same version as `package.json`). Headless Chrome with SwiftShader WebGL driven by Python Playwright for the pictures. `gh` REST API for the PR. |

## 1. The owner's request (2026-12-04, summarised from the chat)

- Landscape the full sky map. It currently looks bad.
- There should be a snow land, a desert land, a forest land, a mountain area, plus the towns.
- Follow a reference video. **Not received**; the layout follows the atlas's own biome placement until it arrives.
- The territory gated towns are placed on the ground, with the terrain around them so they sit evenly.
- The bridge kit goes over bodies of water.
- The lunar sanctum is the moon quest, with the moon fragment as the piece that fell. The owner would send a
  description with their mouse on the piece. **Not received.**
- A sandstorm appears and goes away every so often.
- Botanical trees can be placed throughout the map, with roots in the ground and never floating.
- RoadForge is for roads.
- Two floating islands (Cryo Vanguard ice, Sirocco Solis desert) are reached by glider through the vortexes.
- The sand/snow studio is for sand and snow terrain.
- Use the procedural foliage low-poly tree studio (preferred) with grass and trees.
- Later in the same chat the owner sent three more files (sanctum again, Aethelgard, Cloudborne). Then:
  "leave a detail note for everything you use and leave the model or code use so you can go over it again" (this file).

## 2. Every source file the owner sent, and what happened to it

How much of each file Claude read is stated plainly. "In main" means another agent had already integrated it
before this session; this branch does not change those parts unless stated.

| # | File (owner upload) | Read by Claude | Used how |
|---|---|---|---|
| 1 | `low_poly_rolling_mound_terrain_3d_viewer.html` | Whole file | No new port. Its noise (`OrganicTerrainNoise.fbm`, domain-warped spot field) was already in main as `landscaping/atlasSurfaceReview.mjs` (`fbm`, `meadowField`). The new biome pass reuses that `fbm`. The viewer's "tan dirt coverage" (0.46) is what painted half of each meadow brown; the new pass cuts the dirt to about 3 % in smaller patches. Its "Level brush" idea is what the town plateaus do. |
| 2 | `territory_gated_towns_translucent_alpha_3d_viewer.html` | Whole file | In main as `fallenSkyAtlas/territoryGatedTowns.mjs` (Winter/Desert/Forest towns on MAP38/MAP37/MAP05). Its ground sizes (`groundSizes`: winter 115×100, desert 110×95, forest 140×140) set the plateaus. Its square ground plane is now hidden and the terrain is the town's ground. |
| 3 | `modular_bridge_kit_translucent_3d_webgpu_viewer.html` | Not opened | In main as `bridgeKit/nativeBridgeKit.mjs` and `bridgeKit/waterCrossings.mjs` (PR #685/#686). Untouched; rivers, lakes and roads are protected from the mountains. |
| 4 | `sacred_lunar_sanctum_3d_webgpu_viewer (1).html`, sent twice | Compared only: the two copies are byte-for-byte the same | In main as `story/threads/ownerMoonSanctum.mjs` / `ownerMoonSanctumDragonFree.mjs`, with fragment wiring in main (#692) and open PR #673. Untouched; terrain within 150–250 m of MAP03 is not raised and no new trees stand within 180 m. |
| 5 | `3d_volumetric_sand_smoke_storm_viewer.html` | Not opened | In main as `storms/atlasStorm*.mjs` (periodic sandstorms and snowstorms). Untouched. The new desert and snowland borders follow the storms' biome rules (`atlasStormLogic.mjs`). |
| 6 | `3d_botanical_wood_structure_biome_viewer (1).html` | Not opened | In main as `landscaping/botanicalReviewFactory.mjs` and `atlasBotanicalReview.mjs` (Stage 01 trees). This branch changes their placement only: each stands at the lowest ground under its roots, and slopes over 0.3 are skipped. Their snow/sand choice now comes from the new biome map. |
| 7 | `roadforge_modular_webgpu_directx_12_road_builder (1).html` | Not opened | In main as `roadForge/roadForgeTerrain.mjs` (PR #687). Untouched. It is installed after the terrain pass, so it drapes the roads on the new ground. |
| 8 | `cryo_vanguard_translucent_sky_drift_sanctum (1).html` | Not opened | In main as `worlds/fallenSky2/cryo.mjs` (Kazehana Celestia), loaded by `vortex/windGlider.mjs` at the snow vortex. Untouched; the mountains are kept 40 m under its underside. |
| 9 | `sirocco_solis_desert_dunes_sand_coaster (1).html` | Not opened | In main as `worlds/fallenSky2/sirocco.mjs`, at the sand vortex. Untouched. |
| 10 | `interactive_low_poly_sand_snow_physics_studio.html` | Not opened | **Not used.** Sand and snow colours come from the existing review's dune tints and a new snow palette. A future pass could port its surfaces. |
| 11 | `interactive_procedural_foliage_low_poly_trees_studio.html` | Lines 255–1515 (texture generators, the start of `GrassClusterSystem`, all of `LowPolyTreeSystem`) | **Ported**: `LowPolyTreeSystem._buildBranchTube`, `_buildFoliageCluster`, the pine/oak/maple archetypes (curves, radii, palettes, vertex shading) and `createBarkTextures` (seeded, 256 px). Not ported: `GrassClusterSystem` (main already has the Stage 02 grass), the touch sway shader and falling leaves (the game's WebGPU renderer ignores `onBeforeCompile`), and the foley audio. |
| 12 | `aethelgard_ruins_adrift_in_time (1).html` | Function list only | In main as `worlds/fallenSky2/aethel.mjs`, the grass-vortex island. Untouched. |
| 13 | `500x500_cloudborne_sky_island_ruins.html` | Function list only | **Not integrated.** Suggested as the island for the ocean vortex, which has none. Follow-up. |

Not received: the reference video and the moon-piece description.

## 3. What was measured before changing anything (main a4ff1131)

Headless renders and Node probes of `createOwnerAtlasRuntime` showed:

- `world.inkWireMesh` (the page's 8 %-opacity wireframe of the terrain) was visible everywhere.
- The vertex colours were linear values (for example `grassLow [0.22,0.49,0.30]`), so they rendered as pale mint.
- The dirt mask was set at 50 % of the eligible meadow vertices (`atlasSurfaceReview`, median threshold).
- The sand mask skipped protected map footprints, which left rectangles in the desert.
- The towns stood on PlaneGeometry ground sheets at their map's centre height.
- The terrain ranged from −7.5 to 103 m.
- The water was `#14b8a6` at opacity 0.78.
- There were 597 botanical trees. Each is about 30 k triangles near and 6 k far.
- `OWNER_MOON_SANCTUM_CLEAR_RADIUS_METERS` = 805 m: no scatter or botanical trees within half a mile of MAP03 (−75, −330).

## 4. Code written or changed

Coordinates: atlas world metres, +x east, +z north ("north" in the atlas page means z > 220), terrain grid
241 × 241 vertices over 2000 m (8.33 m cells). In the top-down pictures −z is at the top, so north is at the bottom.

### 4.1 `src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs` (new)

| Export | What it does |
|---|---|
| `biomeWeights(x, z)` | Soft 0–1 weights for `desert`, `steppe`, `snow`, `forest` and `ocean`. Borders are warped ±45 m by `fbm` (seeds 501/777).<br>- desert: x ≳ 320–375 and z ≲ −100…−155<br>- steppe: x ≳ 235–300 and z ≳ 115–180<br>- snow: x ≲ −300…−400 and z ≳ 530–620<br>- forest: west (x ≲ −130…−230, z < 430…530) or south (z ≲ −165…−260, x < 240…340)<br>- ocean: x > 770–820 |
| `biomeAt(x, z, y)` | Returns one of `water` (y < 0.2), `desert`, `snow`, `alpine` (y > 34), `steppe`, `forest` or `meadow`. Used by trees, grass and botanical placement. |
| `snowLine(x, z)` | `lerp(108, 30, snowWeight)` ± 8 m noise: low in the snowlands, high elsewhere so mountains carry caps. |
| `MOUNTAIN_MASSIFS` | Seven ellipses (name, centre, radii, rotation, height):<br>- north-east range (610, 700) 260×230, 125 m<br>- northern highlands (330, 790) 190×150, 105 m<br>- snowland peaks (−720, 590) 240×280, 130 m<br>- frost spine (−380, 880) 230×110, 95 m<br>- western woodland hills (−690, 230) 150×220, 70 m<br>- south-west forest hills (−700, −700) 260×240, 60 m<br>- north-central crag (−120, 610) 95×70, 60 m |
| `mountainShape(x, z)` | Rim masks are north `smooth(z, 770, 965)`, west `smooth(−x, 650, 950)` and south `smooth(−z, 830, 975) × 0.55`, at 105 m (north/west) and 60 m (south). The result is `mask × amp × (0.28 + 0.72 × ridged) × (0.7 + 0.6 × broad)`. |
| `TOWN_PLATEAUS` | Plateau for each town (half sizes, lift, feather):<br>- MAP05 forest town: 47 × 50 m, lift 0.16, feather 40 m (kept clear of the river at x ≈ 74)<br>- MAP38 winter town: 57.5 × 50 m, feather 70 m<br>- MAP37 desert town: 55 × 47.5 m, feather 60 m |
| `buildMountainProtection(world)` | Returns a 0–1 weight; nothing is raised where it is 0. The feathers:<br>- map footprints 30→120 m (MAP01/45 excepted)<br>- roads half-width + 22 → +130 m<br>- river (z < 500) 55→160 m<br>- the MAP23 lake ellipse<br>- the waterfall (−215, −245) 105→180 m<br>- snow updraft (256, 943) 45→120 m<br>- MAP03 sanctum 150→250 m<br>- each vortex 60→150 m<br>- the coast x 700→790 |
| `installBiomeTerrain(THREE, world)` | Runs after `installAtlasReliefReview`:<br>1. Hides `inkWireMesh`.<br>2. Raises the mountains (also only where the ground is above 0.6–3 m). Each raise is capped to stay 25 m under the aerial maps (MAP20, MAP42) and 40 m under the sky islands (box from the vortex out 540 m to the island side, ±260 m in z, cap `vortex.y + vortex.height − 120`).<br>3. Smooths the added height (`smoothReliefDelta`, 2 passes).<br>4. Flattens the three plateaus to `computedY + lift − 0.03`; river and lake vertices (< 0.4 m) are never filled.<br>5. Recomputes normals and moves the owner's instanced scatter by the same delta.<br>6. Sets `world.landscapeBiome = biomeAt`.<br>Returns `{ mountainVertices, townVertices, maxRaise, regrounded, towns, deltaAt }`. |
| `seatTownsOnTerrain(townGrounds)` | Hides each town's ground sheet, drops its walkable role and empties the array, so the terrain is the ground. |
| `installBiomeSurface(THREE, world, { towns })` | Runs after `installAtlasSurfaceReview`.<br>- Repaints every terrain vertex from the `PALETTE` (sRGB hex values): meadow (3 greens + dry), forest floor, steppe, desert (the review's trough/mid/crest from `sandTintFactor`), alpine green above 28–40 m, rock on slopes > 0.22–0.40 and above 70–95 m, snow (snowlands and above `snowLine`), a narrow beach at the real water line (`waterMesh.position.y`), and the lake bed darkening with depth. Each town area gets its own ground tone, feathered over 22 m.<br>- Rewrites `reviewDirtMask` (small patches: `fbm(0.045)` field, threshold 0.64–0.70, only on grassy, gentle ground away from towns) and `reviewSandMask` (= desert colour weight, no holes).<br>- Softens `terrainMat.normalScale` to 0.3.<br>- Water: `#2b6f86`, opacity 0.82, roughness 0.12, metalness 0.15, emissive `#0b2a36`.<br>Returns vertex counts per surface. |
| `trimGrassToBiomes(THREE, world)` | Removes Stage 02 grass instances (`atlas-natural-grass-*`) on snow, sand, water or above 40 m. |

### 4.2 `src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasLowPolyForest.mjs` (new)

| Export | What it does |
|---|---|
| `FOREST_SPECIES` | `pine`, `oak`, `maple` (the studio's three archetypes) and `frostPine` (the pine geometry with palette shadow `#24402f`, mid `#557364`, highlight `#eef4f8`). |
| `buildLowPolyTreeData(THREE, species, lod)` | The studio's builder, base at the origin, about 4 m tall.<br>- `near`: as authored.<br>- `far`: tubes of at most 5 sides (3 for minor tubes) with a third of the segments, no roots, twigs or branch tubes, and 20-facet crowns. The pine has one wide pad per tier; the oak drops its fork clouds.<br>Returns raw arrays. |
| `createLowPolyTreeTemplates(THREE, document)` | Per species: near = bark mesh (seeded studio bark texture, 256 px) + crown mesh (vertex colours, roughness 0.62); far = one merged vertex-coloured mesh (bark in the bark ridge colour). |
| `FOREST_LAYOUT` | cell 8.5 m, maxTrees 9000, sanctumClearing 180 m, vortexClearing 55 m, maxSlope 0.62, nearDistance 120 m (cells within ~190 m show full trees), farDistance 640 m (+2 × the player's height above ground when flying). |
| `forestDensity(x, z, y, slope)` | Density and species per site:<br>- none on water, desert, below 0.9 m or on slopes > 0.5<br>- snowlands: frosted pines up to ~150 m<br>- alpine: pine belts (86 % pine) up to `snowLine − 8`<br>- steppe: rare oaks/maples<br>- forest: 0.35–0.77 (maple patches, 38 % pine, rest oak) with clearings<br>- meadow: groves where the grove noise > 0.66 |
| `rootedBase(heightAt, x, z, spread)` | Lowest ground on a 6-point ring of the root spread, and the slope across it. |
| `planForest(world, { layout, sanctum, avoid })` | Jittered 8.5 m grid over ±970 m. A site is skipped if it fails the guard: map footprints and roads (`atlasLandscapeProtection`), road clearance, the sanctum, the river (30 m) or vortices; or if it is within 4.5 m of another tree or a botanical tree. Scale: pine 2.4, oak 2.0, maple 2.1, each × 0.78–1.33. The base y is `rootedBase(spread).y − 0.06 × scale`. |
| `installAtlasLowPolyForest(THREE, world, opts)` | Builds the templates and groups trees by 160 m cell and species; each group has a near and a far `InstancedMesh` set (no shadow casting, `raycast` disabled).<br>- Adds `atlas-forest-trunk-proxies`, a hidden `CylinderGeometry(0.5, 0.5, 4.2, 6)` batch scaled to each trunk, to `world.scatterGroup`. The runtime indexes it as `atlas-tree-trunk` blockers.<br>- `update(position)` switches each cell between near, far and hidden; `dispose()` frees everything. |

### 4.3 Changed files

- `fallenSkyAtlas/ownerAtlasRuntime.mjs`:
  - Imports.
  - `installBiomeTerrain` right after `installAtlasReliefReview`.
  - `seatTownsOnTerrain(territoryTowns.townGrounds)` after `installTerritoryTowns`.
  - `installBiomeSurface` after `installAtlasSurfaceReview`; `trimGrassToBiomes` after `installNaturalAtlasGrass`.
  - `installAtlasLowPolyForest` after `installAtlasGardenLighting` (inside try/catch: the map keeps working without it).
  - The scatter trim skips `atlas-forest-trunk-proxies`.
  - `updateFocus` calls the forest's `update`; `dispose` frees the forest.
- `fallenSkyAtlas/landscaping/atlasBotanicalReview.mjs`:
  - `surface()` takes snow/desert from `world.landscapeBiome` when installed.
  - Each Stage 01 tree stands at `min(centre, rootedBase(2.6 × scale)) − 0.05 × scale`, and sites whose slope over that spread is above 0.3 are skipped.

### 4.4 Runtime order (`createOwnerAtlasRuntime`)

1. `buildOwnerAtlasWorld` (the owner's page, generated)
2. `installAtlasReliefReview` (Stage 05 relief)
3. **`installBiomeTerrain`** (mountains, town plateaus, scatter regrounded, `landscapeBiome`)
4. Hide studio overlays and map placeholders; MAP08 platform; road gaps
5. `installTerritoryTowns`, then **`seatTownsOnTerrain`**
6. `installOwnerWaterCrossings`, `installRoadForgeTerrain` (drape on the new ground)
7. Moon sanctum
8. `installAtlasSurfaceReview`, then **`installBiomeSurface`**
9. `installNaturalAtlasGrass`, then **`trimGrassToBiomes`**
10. `installAtlasBotanicalReview` (now rooted and biome-aware)
11. `installAtlasGardenLighting`
12. **`installAtlasLowPolyForest`**
13. Classification of solids and floors, scatter trim, cell index

## 5. Results (Node, this branch)

From `node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs`:

- Build time is 5.7 s (main 4.9 s). `updateFocus` takes 0.09 ms per call.
- 20,293 terrain vertices raised, by up to 124.7 m; the highest ground is now 176.1 m. 1,822 vertices are town plateau. 3,533 scatter instances were regrounded.
- Plateaus: MAP05 at 2.13 m, MAP38 at 95.77 m, MAP37 at 3.91 m.
- Surface vertices: meadow 10,389; forest 20,068; steppe 6,171; desert 6,794; snow 5,757; rock 3,387; under water 5,515; town 467. Dirt-dominant vertices: 1,579.
- Grass: 1,250 blades removed from snow, sand and peaks; 8,254 kept.
- Low-poly forest: 8,187 trees (pine 3,954, oak 2,631, maple 1,152, frosted pine 450) in 309 cells. No root tip above the ground.
- Botanical trees: 369 (597 on main; the steep-slope sites were dropped so none float). Flowers: 1,568.
- Sky island underside vs highest ground under it: Aethelgard 102.0 / 5.7 m, Sirocco Solis 77.7 / 10.4 m, Kazehana 148.7 / 108.8 m.
- Forest triangles visible (no frustum culling): 0.82 M near + 0.79 M far in the densest woodland; 0.59 M far at the hub; 1.72 M far at 300 m altitude.

## 6. How to go over it again

From the repository root, with `node_modules/three` installed:

```
node --test tests/game3d/worlds/fallenSkyAtlas/biomeLandscape.test.mjs                       # 7 tests
node --test tests/game3d/worlds/fallenSkyAtlas/*.test.mjs tests/game3d/worlds/fallenSkyAtlas/storms/*.test.mjs \
  tests/atlas*.test.mjs tests/roadForgeBridge.test.mjs tests/game3d/world-atlas/ tests/game3d/story/*.test.mjs
node tests/game3d/worlds/fallenSkyAtlas/atlasWalkProbe.mjs "$PWD"                            # ~1 min
node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs                              # numbers in section 5
python3 -m http.server 8765 --bind 127.0.0.1 &                                               # pictures (needs Python,
python3 tools/fallen-sky-atlas/landscape-review/shoot.py \
  tools/fallen-sky-atlas/landscape-review/views.json out/ 1280 800                           #  Playwright, Chrome)
python3 tools/fallen-sky-atlas/landscape-review/sheet.py out/ out/sheet.jpg top_full hub_oblique north_mountains
```

The owner's Windows PC has no Python (protocol §8). There, use the game itself: `npm run dev`, then `/gameview`.

To change the look, edit the data:
- `MOUNTAIN_MASSIFS` to move or resize mountains;
- `biomeWeights` to move biome borders;
- `snowLine` for the snow caps;
- `PALETTE` for colours;
- `TOWN_PLATEAUS` for town ground;
- `FOREST_LAYOUT` and `forestDensity` for tree density, distances and species.

The tests in `biomeLandscape.test.mjs` check that maps, roads, water and sky islands stay protected, whatever these values are.

## 7. Hand-back record

```
Project / feature:            Fallen Sky (Game 3D): whole-map biome landscaping of the owner's atlas
                              (owner request 2026-12-04). Board claim OWNER-20261204-ATLAS-BIOME-LANDSCAPE.
Branch / head commit / PR:    claude/atlas-biome-landscape-20261204 from main a4ff1131; draft PR #696.
Completed:                    Sections 4.1–4.3 above: biome map, mountain rim and 7 massifs, town plateaus with the
                              ground sheets retired, biome surface colours, dirt and sand masks, natural water, grass
                              trimmed to its biomes, ~8,200 rooted low-poly studio trees with trunk colliders,
                              botanical trees rooted and biome-aware; review tools in tools/fallen-sky-atlas/landscape-review/.
Approved:                     Request only (chat, 2026-12-04). Nothing on this branch is owner-approved yet.
Left incomplete:              Matching the reference video (not received); Cloudborne island (not placed); the
                              sand/snow physics studio (not used); tree sway on WebGPU (not ported).
Next step:                    Owner checks /gameview on the branch, answers the open questions, sends the video.
Files changed:                landscaping/atlasBiomeLandscape.mjs (new), landscaping/atlasLowPolyForest.mjs (new),
                              ownerAtlasRuntime.mjs, landscaping/atlasBotanicalReview.mjs,
                              tests/game3d/worlds/fallenSkyAtlas/biomeLandscape.test.mjs (new),
                              docs/game3d/modular-map/LANDSCAPE_BIOMES_20261204.md (+ before-after.jpg),
                              tools/fallen-sky-atlas/landscape-review/* (new), this file.
Decisions to preserve:        Desert and snow borders follow atlasStormLogic.mjs. No map, road, river, lake,
                              vortex, sanctum, aerial map or sky island is moved or built over. Trees stand at the
                              lowest ground under their roots. The towns' ground is the terrain, not a sheet.
Assets required:              None new. All tree geometry is the owner's procedural studio code; no downloads.
Unresolved dependencies:      PR #677 (MAP37 grading) overlaps the desert plateau; PR #673 edits the same runtime file.
Tests performed:              Cloud session, Linux, Node v22, three 0.171.0. biomeLandscape.test.mjs 7/7 pass.
                              Atlas suite (section 6): 101 tests, 95 pass, 6 fail; the same 6 fail on main a4ff1131
                              (RoadForge profile, storyDragon, world-atlas, mounds/oasis, ownerAtlasRuntime l.42, water-bridge id).
                              Walk probe: same stops as main, no tree trunk on any route.
Live / visual checks:         Headless Chrome, SwiftShader WebGL, plain sun and sky: pictures in the doc. In-game
                              WebGPU /gameview: NOT RUN.
Remaining problems:           Storms still treat ground above 52 m as snow, but the visible snow line is ~108 m
                              outside the snowlands. The forest adds up to ~1.6 M triangles in dense woods (check
                              FPS on low-end GPUs). The older scatter still clears 805 m around the sanctum.
                              Botanical trees fell from 597 to 369 (steep sites dropped).
Missing information filed:    None in MISSING_INFORMATION.md yet; open questions are in PR #696 and the doc.
```
