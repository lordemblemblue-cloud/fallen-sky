# Fallen Sky atlas: whole-map biome landscaping (2026-12-04)

> **Superseded the same day.** The owner asked for the landscaping to be redone. The second pass
> (`claude/atlas-relandscape-20261204`, [LANDSCAPE_REDO_20261204.md](LANDSCAPE_REDO_20261204.md))
> rewrites `atlasBiomeLandscape.mjs` and the forest placement described below. It keeps the town
> plateaus, the protection rules, the tree geometry and the rooting. The numbers and pictures on
> this page describe the first pass only.

Branch `claude/atlas-biome-landscape-20261204`. Workboard claim `OWNER-20261204-ATLAS-BIOME-LANDSCAPE`.
Not merged; the owner merges.

Owner, 2026-12-04: landscape the full map. It should have snow land, desert land, forest and a mountain
area, with the town peaks. The gated towns must sit evenly on the ground with the terrain around them.
Trees must have their roots in the ground and never float. Use the procedural low-poly tree studio.
The reference video and the moon-piece description had not arrived at the time of writing, so the layout
follows the atlas's own biome placement and keeps every map, road and story site where it is.

![before and after](landscape-biomes-20261204/before-after.jpg)

## What was wrong (headless render of main a4ff1131)

- The page's studio wire overlay (`inkWireMesh`, a wireframe of the terrain triangles) was drawn over the whole land.
- Vertex colours were linear values written as if they were sRGB, so all the grass came out a pale mint.
- The Stage 03/04 dirt mask covered half of every meadow in large brown blotches.
- The sand mask skipped map footprints, which left light rectangles in the desert.
- Each gated town stood on a square ground sheet that did not meet the land around it.
- The north had only gentle white hills and there were no mountains.
- The water was a flat bright teal.
- The whole 2 km map had 597 trees. None stand within the half-mile sanctum clearing, which covers most of
  the southern two thirds of the map.

## What this branch does

`landscaping/atlasBiomeLandscape.mjs` (new):
- **Biomes** (`biomeWeights`, `biomeAt`): desert in the south-east and snowlands in the north-west, on the
  same borders the storms use (`atlasStormLogic.mjs`). Woodland in the west and south, dry steppe in the
  north-east, meadow elsewhere. The borders are warped by noise so they read as natural edges.
- **Mountains** (`installBiomeTerrain`):
  - A mountain rim on the north, west and south edges, plus seven massifs (`MOUNTAIN_MASSIFS`) in open
    wilderness. Peaks reach up to +125 m and the terrain maximum is now about 176 m.
  - The ground is never raised within 30-120 m of a map footprint, 22-130 m of a road, or near the river,
    the lakes, the waterfall, the vortices, the snow updraft site, the lunar sanctum or the eastern coast.
  - Nothing is raised to within 25 m of a floating aerial map (MAP20, MAP42), or to within 40 m of the
    underside of the sky islands the glider flies to.
- **Town plateaus**: the ground under Wolfveil (MAP05), Frostgate (MAP38) and Sirocco (MAP37) is flat at
  each town's own level and feathers into the land around it. The square ground sheets are hidden and
  removed from the walkable list, so the terrain is the town's ground. The river beside the hub and any
  lake are never filled.
- **Surface** (`installBiomeSurface`):
  - One palette in sRGB: meadow greens, woodland floor, steppe gold, the review's own dune tints, snow,
    rock on steep slopes and peaks, a narrow beach at the real water line, and a lake bed that darkens
    with depth.
  - Dirt patches now cover about 3% of the land, in small patches.
  - The sand texture follows the desert colour, with no holes.
  - The terrain normal map is softened (its ridge pattern read as zig-zags on snow).
  - The water is a natural blue-green.
- Grass blades are removed from snow, sand and peaks (`trimGrassToBiomes`).

`landscaping/atlasLowPolyForest.mjs` (new): the owner's "Interactive Procedural Foliage & Low-Poly Trees
Studio" trees.
- The geometry is the studio's `LowPolyTreeSystem`: same branch tubes, crown clusters, curves, radii and
  palettes for the alpine pine, the broadleaf oak and the autumn maple. A frosted pine is added for the
  snowlands.
- The bark texture is seeded, so it is the same every run.
- Each tree has a full near version and a light far version. A 160 m cell shows one or the other, never both.
- **Placement**: about 8,000 trees. Woodland in the west and south, conifer belts on the mountain flanks up
  to the tree line, frosted pines in the snowlands, groves in the meadows and a few on the steppe.
  - There are none on sand, water, roads, map footprints, slopes steeper than 0.62, near vortices, or
    within 180 m of the lunar sanctum.
- **Roots**: each tree stands at the lowest ground under its root spread, minus a small sink, so every root
  tip touches or enters the ground. The test checks every tree.
- Hidden trunk colliders are indexed like the owner's trunks (`atlas-tree-trunk`).

Existing files:
- `ownerAtlasRuntime.mjs` gets the install calls and keeps the forest trunk colliders out of the
  scatter trim.
- `atlasBotanicalReview.mjs` stands each Stage 01 botanical tree at the lowest ground under its root
  spread and skips slopes steeper than 0.3. That takes the count from 597 to 369, because the steep sites
  were the floating ones. It also takes snow and sand from the biome map when that map is installed, so
  snow pines no longer grow on green hills.

## Evidence

- `node --test tests/game3d/worlds/fallenSkyAtlas/biomeLandscape.test.mjs`: 7/7 pass. The tests cover:
  - the biomes;
  - that mountains rise only in the wilderness;
  - that map footprints and roads keep their heights;
  - flat town plateaus at each town's level;
  - the four tree archetypes;
  - every forest root tip on or below the ground, with no tree on a road, on sand or in the sanctum clearing;
  - trunk blockers;
  - no grass on snow or sand;
  - the three sky islands at least 30 m clear of the ground.
- The full atlas suite (`tests/game3d/worlds/fallenSkyAtlas/`, its storms tests, `tests/atlas*.test.mjs`,
  `tests/roadForgeBridge.test.mjs`, `tests/game3d/world-atlas/`, `tests/game3d/story/`) has 101 tests:
  95 pass and 6 fail. The same 6 fail on unmodified main a4ff1131, and none are new.
- Walk probe (`atlasWalkProbe.mjs`): the same stops as main, and no tree trunk on any route. Road 2 now
  walks 34 m into the desert town instead of 1.5 m.
- Build time in Node is 5.8 s (main 4.9 s). `updateFocus` takes 0.09 ms.
- In the densest forest the forest adds about 0.8 M near and 0.8 M far triangles. At 300 m altitude it
  adds about 1.7 M far triangles.
- Pictures are headless WebGL renders (SwiftShader) of the atlas runtime under a plain sun and sky, not
  the game's renderer.
- Live WebGPU check in the game: NOT RUN (no dev server in this session).

Full record (every source file, every function and value, how to re-run):
`docs/project-record/handoffs/20261204-claude-atlas-biome-landscape.md`. Review tools:
`tools/fallen-sky-atlas/landscape-review/`.

## Open points for the owner

1. The half-mile clearing around the lunar sanctum (`OWNER_MOON_SANCTUM_CLEAR_RADIUS_METERS`, 805 m)
   still applies to the older scatter and botanical trees. The new forest keeps 180 m clear instead (the
   sanctum shows within 180 m), or most of the southern map would stay bare. Which radius do you want?
2. PR #677 also grades the desert town (MAP37). Whichever lands second should keep one of the two gradings.
3. The storms still call ground above 52 m "snow". New mountain flanks between 52 m and the visual snow
   line (about 108 m outside the snowlands) can host snowstorms while showing grass and pines.
4. The Cloudborne 500×500 m sky island (sent 2026-12-04) is not placed yet. It would suit the ocean
   vortex, which has no island.
5. Reference video: once it arrives, the massifs and biome borders are plain data
   (`MOUNTAIN_MASSIFS`, `biomeWeights`) and can be moved to match it.
