# Hand-back: the Fallen Sky atlas landscaping redone (2026-12-04, second pass)

This is the detailed record for anyone (owner, Claude, ChatGPT, Gemini, Codex) who picks this up again:
every source used, every piece of code written or changed, every tunable value, what was measured, and
how to re-run the checks. The feature write-up, with the before and after picture, is
`docs/game3d/modular-map/LANDSCAPE_REDO_20261204.md`. This pass replaces the first pass of the same
day (PR #696, `docs/project-record/handoffs/20261204-claude-atlas-biome-landscape.md`).

## 0. Who did this, with what

| | |
|---|---|
| Agent | Claude (Anthropic), in a claude.ai cloud session linked to the owner's PC |
| Model | Claude Fable 5.2, model ID `claude-fable-5-2` |
| Session | https://claude.ai/code/session_014yTTuPZkZi38bpWRjCsL9H |
| Branch | `claude/atlas-relandscape-20261204`. Built and measured on main `0b561e43` (the merge of PR #697; PR #696 was merged just before it), then rebased onto main `7a2005c7` (PR #698, battle music: no atlas files) before the push |
| GitHub | The owner was shown before and after pictures first and said to push (voice, 2026-12-04 20:42 EST). Workboard claim `OWNER-20261204-ATLAS-RELANDSCAPE` on `coordination/fallen-sky-workboard`; a draft PR from this branch. Not merged: the owner merges. |
| Session tools | Node v22 (`node --test`). three.js 0.171.0, copied from the owner's worktree `Documents\Codex\fallen-sky-landscape-rebuild-20261202\node_modules\three` (the same version as `package.json`), because package installs were blocked in the session. Headless Chrome with SwiftShader WebGL and Python Playwright for the pictures. `gh` REST API to read PRs and issues. |

## 1. The owner's request

- 2026-12-04: "i want you to pick up from the github and redo the landscaping for fallen sky map".
- Asked which parts to redo, the owner answered: "you can use these to help you re landscape the
  current map there in fallen sky", and attached the eight studio files in section 2.
- Three other questions went unanswered (what looks wrong, a reference, how to deliver on GitHub). The
  assumptions made, and told to the owner:
  - The whole map still looks bad, so this is a full re-landscape.
  - No reference arrived, so the work follows the owner's written requests of 2026-12-04 (snow land,
    desert land, forest land, mountain area, gated towns evenly on the ground, rooted trees, the
    low-poly tree studio) and of 2026-12-03 in issue #680 (a continuous Egypt-style desert with high
    crescent dunes, the green band between the two sandy regions as a tropical oasis with water,
    clustered small woods, rocks, flowers, town-edge planting, the connecting town road untouched).
    Issue #680 was never built by the first pass.
  - Nothing is pushed until the owner has seen pictures.

## 2. The eight files the owner attached, and what happened to each

How much of each file Claude read is stated plainly.

| # | File (owner upload) | Read by Claude | Used how |
|---|---|---|---|
| 1 | `low_poly_rolling_mound_terrain_3d_viewer.html` | Lines 396-570 (noise, ground maps), 1321-1760 (`RollingMoundTerrain`: palette, shape, facets, colour), 1927-2021 (prop scatter). The rest by outline | **Ported:** the faceted ground (`syncGeometry` / `_emitTopVert`: unshared triangles, one normal and one colour per facet), `createNatureGroundMaps` as seeded grit maps, the palette (three greens, three dirt tones), the tan dirt spots |
| 2 | `interactive_low_poly_sand_snow_physics_studio.html` | Lines 261-1239: texture generator, faceted slab base, `SandSurfaceSystem`, `SnowSurfaceSystem` through their colours. Not read: snow footprints and puffs, audio, the studio UI | **Ported:** the dune profile and wind direction (0.86, 0.51) of `SandSurfaceSystem.computeInitialHeight`, the two snow drifts of `SnowSurfaceSystem.computeInitialHeight`, the sand palette (trough, mid, crest) and the snow palette (shadow, mid, crest) |
| 3 | `interactive_low_poly_environment_assets_studio.html` | Lines 216-1094: textures, `CarvedRockSystem`, `FoliagePropSystem` bush and wildflowers. Not read: `DirtRoadSystem`, the UI | **Ported facet for facet:** the crag, monolith and mossy boulders, the forest bush pair, the 26-flower wildflower cluster. The rock palettes also colour the mountain faces |
| 4 | `interactive_procedural_foliage_low_poly_trees_studio.html` | Lines 556-965 (`GrassClusterSystem`). The rest by outline; the first pass read lines 255-1515 | **Ported:** the grass blade (tapered, V-folded, leaning) and its four tints, as baked tufts. The three tree archetypes were ported by the first pass and are kept |
| 5 | `3d_webgpu_low_poly_water_vortex_lagoon_viewer.html` | Whole file | **Ported:** the atoll basin of `getTerrainHeight` (bowl, sandbar, beach) as the oasis lagoon, the body of water's polar facets and shallow-to-deep colours, the shore and bed colours of `rebuildTerrainGeometry`. Its vortex mode was already in main as `vortex/ownerLagoonVortex.mjs` |
| 6 | `3d_volumetric_sand_smoke_storm_viewer.html` | Whole file | Nothing new: already in main as `storms/atlasStorm*.mjs`. One constant of the storm rules changed (section 4.6) |
| 7 | `3d_botanical_wood_structure_biome_viewer (1).html` | Function outline only | Nothing new: already in main as `landscaping/botanicalReviewFactory.mjs` and `atlasBotanicalReview.mjs`. One line stops its trees standing in the lagoon |
| 8 | `aethelgard_ruins_adrift_in_time (1).html` | Not opened beyond its size and structure | Nothing new: already in main as `worlds/fallenSky2/aethel.mjs`, the grass-vortex sky island |

**Added by Claude and not the owner's (each is marked in the code):**
- the oasis palm (`atlasLowPolyForest.mjs`), built with the studio's trunk tube and vertex shading,
  because issue #680 notes that neither kit supplies a palm;
- a sandstone and a snow-capped boulder (`atlasStudioProps.mjs`): the studio's crag and mossy shapes
  in other tones;
- the far versions of the trees, bushes and flowers;
- the frosted pine of the first pass (the studio's pine in a snow palette).

**Not ported:** the studios' wind and touch sway, falling leaves, snow footprints and puffs, foam
animation, stone sparks and drifting petals, their texture maps for props, their audio, and the 9,600
separate grass blades with a wind shader. Those are WebGL `onBeforeCompile` hooks, which the game's
default WebGPU renderer ignores, and they do not carry across a 2 km map.

Still not received: the reference video and the moon-piece description (asked for by the owner's
2026-12-04 brief to the first pass).

## 3. What was measured before changing anything (main `0b561e43`)

Headless renders and Node probes of `createOwnerAtlasRuntime`:

- The ground is the atlas page's indexed 241 x 241 grid (8.33 m cells) with one colour per shared
  vertex, so colours blend across every cell and no facet reads on its own.
- The first pass's mountains are smooth domes: `mask x amp x (0.28 + 0.72 x ridged)`, then smoothed
  twice. Their colours band by height.
- The desert is the page's single sine wave under the Stage 03/04 ripple texture. No dunes.
- The green band between the two sandy regions has no water. Its eastern part, where the lagoon now
  lies, stands 6 m or more above the atlas water plane (y -0.35).
- The water is one flat sheet, `#2b6f86` at opacity 0.82.
- `OWNER_MOON_SANCTUM_CLEAR_RADIUS_METERS` = 805 m empties the older scatter round the hub. The first
  pass added 8,187 trees and nothing else.
- The page's biomes are rectangles (sand where x > 340 and z < -120; tan where x > 260 and z > 140;
  snow where x < -360 and z > 580). The first pass moved its borders off those lines by only 3-29 m
  (measured: the desert's north edge spans z -120 to -117), so they still read as ruled lines from
  above.
- The page's sand is a raised block: a straight bank of 3-10 m along x ~358 and z ~-137. Parts of it
  lie in protected ground (MAP04, MAP41, the road to the desert town, the river, the MAP23 lake).
- Build time in Node: 5.6-5.8 s. `updateFocus`: 0.05-0.06 ms.
- Tests: section 5.

## 4. Code written or changed

Coordinates: atlas world metres, +x east, +z north. The terrain grid has 241 x 241 vertices over
2000 m. In the top-down pictures -z (south) is at the top.

### 4.1 `landscaping/atlasTerrainForms.mjs` (new; pure maths, no three.js)

| Export | What it does |
|---|---|
| `cellHash(ix, iz, seed)` | Integer hash to 0-1 (`Math.imul`), the same on every engine. Placement jitter and per-facet tone |
| `gnoise(x, z, seed)` | Perlin gradient noise, about -1 to 1 |
| `gfbm(x, z, octaves, seed, lacunarity = 2.03, gain = 0.5)` | Fractal `gnoise`, 0-1 |
| `ridgedField(x, z, { octaves = 4, seed, lacunarity = 2.09, gain = 2.1 })` | Ridged multifractal, 0-1: sharp crest lines, each octave weighted by the one before |
| `mountainRelief(x, z, seed = 1234)` | Relief 0-1: the point is warped by 55 m (`gnoise` at 0.0035), ridges at 0.0059 (about 170 m apart, gain 2.4), remapped `(ridge - 0.06) / 0.46`, raised to 1.25, times `0.4 + 1.1 x broad` (a 3-octave field at 0.0023) |
| `carveAndSettle(height, weight, side, cell, { passes = 2, cut = 1.7, maxCut = 26, talus = 1.12, talusPasses = 14, floor = 0.9 })` | Streams: every cell drains to its lowest of 8 neighbours; the cut is `cut x (sqrt(area) - 1)`, capped, spread one cell either side twice, and never takes ground below `floor`. Talus: a step steeper than `talus x cell x (0.72 + 0.62 x hash)` slumps a quarter of the excess onto the lower cell, up to 14 passes. Cells with weight 0 never change. Returns `{ carved, maxCut }` |
| `blurGrid(field, side, radius)` | Box blur in cells |
| `DUNE_WIND` | The sand studio's wind (0.86, 0.51), normalised |
| `barchanHeight(x, z, dune, wind)` | One crescent dune: crest `height x (1 - q^2)^0.8` across the wind, horns trailing downwind by `horn x halfWidth x q^2`, a convex windward rise over `windward` metres (exponent 1.9), a straight slip face of length `max(14, crest x 1.55)` (about 33 degrees) |
| `layoutDunes({ minX, maxX, minZ, maxZ, seed, rowGap, colGap, accept, wind, sizes })` | Staggered, jittered rows across the wind. `accept(x, z)` (0-1) is read at the crest centre and at 0.45 of the half width either side: under 0.3 the dune is dropped, otherwise its height is scaled by `smooth(ok, 0.2, 0.85)`. `windward` = height x 3.3-4.3, `horn` 0.5-0.9 |
| `createDuneField(dunes, { swell = 3.2, ripple = 1.5, seed = 51 })` | `sample(x, z)` returns `{ height, dune }`: the tallest crescent there, plus the low sand sea (the studio's ridge-along-the-wind formula at about 85 m spacing, faded out on the crescents) |
| `snowDrift(x, z)` | The snow studio's two drifts scaled to about 70 m and 45 m (2.1 m), plus 3.2 m of 3-octave noise |
| `lagoonBasin(x, z, pool, waterY)` | Returns `{ level, blend, rim, rimBlend }`. Inside the shore: a bowl `depth x (1 - r^2)^1.15` with a sandbar at r 0.62. On the bank: a beach rising 3.4 m, its pull fading by 85 % of the bank. `rim` is the least height the banks may have (0.2-0.85 m over the water), which eases out past the bank, so the hollow holds its water on every side |

### 4.2 `landscaping/atlasTerrainFacets.mjs` (new)

| Export | What it does |
|---|---|
| `createGroundGritMaps(THREE, { size = 256, pebbles = 110, strength = 3.1, seed = 4117 })` | Seeded normal and roughness `DataTexture`s after the rolling-mound studio's ground maps: fine grit, turf clumps in 3 px blocks, pebbles. Tiled, with mipmaps |
| `buildFacetGeometry(THREE, { position, side }, shade, { uvTile = 5 })` | The grid as a non-indexed geometry with `position`, `normal` (one per triangle), `color`, `uv` (world metres / 5), `reviewSandMask`, `reviewDirtMask`. It emits `(a, b, a+1)` then `(b, b+1, a+1)` per cell, which is `PlaneGeometry`'s own split, so the height sampler, RoadForge's draping and the bridge kit agree with it. `shade(ia, ib, ic, normal, out)` writes the corner colours into `out[0..8]`, a sand weight in `out[9]` and a dirt weight in `out[10]` |

### 4.3 `landscaping/atlasBiomeLandscape.mjs` (rewritten; the first pass's export names are kept)

| Export | What it does |
|---|---|
| `OASIS_POOLS` | One lagoon: centre (742, -72), radii 35 x 26 m, turned 0.25 rad, 2.7 m deep, a 46 m bank, water level 6.6 m. Chosen by scanning the band for the most open ground: 58 m or more from every map footprint and road |
| `biomeWeights(x, z)` | 0-1 weights `{ desert, oasis, steppe, snow, forest, ocean }`. The point is warped first: `gnoise` at 0.0041 x 78 m, at 0.0125 x 22 m, and the surface review's `fbm` at 0.019 x 16 m. Measured, the 0.5 line wanders: desert north edge z -104 to -182 (page: -120), desert west edge x 297 to 400 (page: 340), snow south edge z 532 to 615 (page: 580), snow east edge x -297 to -384 (page: -360). Rules on the warped point: desert `smooth(wx, 320, 375) x smooth(-wz, 100, 155)`, and never within 91 m of the lagoon, fading back by 161 m; oasis = the band `smooth(wx, 455, 530) x smooth(wz, -160, -112) x (1 - smooth(wz, 105, 160))` or the lagoon's surroundings, outside the desert; steppe `smooth(wx, 235, 300) x smooth(wz, 115, 180)`; snow `smooth(-wx, 300, 400) x smooth(wz, 530, 620)`; forest west (`-wx` 130-230, `wz` under 430-530) or south (`-wz` 165-260, `wx` under 240-340); ocean x 770-820 |
| `snowLine(x, z)` | `lerp(66, 24, snow) +- 9 m`, plus 300 m in the desert (never snow there) |
| `waterLevelAt(x, z, atlasWaterY = -0.35)` | The lagoon's level within 1.3 of its radii, otherwise the atlas water plane |
| `biomeAt(x, z, y)` | `water`, `desert` (weight over 0.5 and under 62 m), `snow`, `alpine` (over 34 m), `oasis`, `steppe`, `forest` or `meadow`. Used by the botanical review and the grass trim |
| `MOUNTAIN_MASSIFS` | The first pass's seven ellipses with new heights: north-east range 135 m, northern highlands 110, snowland peaks 135, frost spine 100, western woodland hills 78, south-west forest hills 70, north-central crag 62 |
| `mountainShape(x, z)` | `mask^0.6 x amp x (0.07 + 0.93 x mountainRelief)`. Rims: north `smooth(z, 770, 965)` and west `smooth(-x, 650, 950)` at 110 m, south `smooth(-z, 830, 975) x 0.55` at 64 m |
| `TOWN_PLATEAUS` | Unchanged: MAP05 47 x 50 m half sizes, lift 0.16, feather 40; MAP38 57.5 x 50, feather 70; MAP37 55 x 47.5, feather 60 |
| `buildMountainProtection(world)` | 0 where nothing may rise, 1 in open land. Feathers: map footprints 30 to 120 m (not MAP01, MAP45), roads half width +22 to +130, river (z < 500) 55 to 160, the MAP23 lake ellipse, the falls 105 to 180, the snow updraft 45 to 120, the sanctum 150 to 250, each vortex 60 to 150, the coast x 700 to 790 |
| `buildLandformProtection(world)` | The tight mask for dunes, drifts and the lagoon: map footprints 10 to 46 m, roads +9 to +42, river 36 to 78, falls 92 to 145, updraft 40 to 95, sanctum 95 to 150, vortices 42 to 92, the world's edge 6 to 50 |
| `installBiomeTerrain(THREE, world)` | The heights pass, steps below. Returns `{ changed, mountainVertices, townVertices, maxRaise, regrounded, towns, deltaAt, dunes, duneVertices, valleys, pools }` and sets `world.landscapeBiome` and `world.biomeFields = { dune, mountain, waterY }` (per grid vertex) |
| `seatTownsOnTerrain(townGrounds)` | Unchanged: hides the towns' ground sheets and drops their walkable role |
| `LANDSCAPE_PALETTE` | Every colour, grouped by the studio it came from |
| `installBiomeSurface(THREE, world, { towns })` | Builds the painter (`world.surfacePainter`), colours the grid vertices and the two masks, restyles the atlas water (`#2f9bd1`, opacity 0.7, roughness 0.1, metalness 0.12, emissive `#06283a`), and adds the lagoon's water. Returns vertex counts per surface |
| `installTerrainFacets(THREE, world)` | The last landscaping step. Builds the facet geometry from the painter, keeps the grid on `world.terrainGrid = { geo, p, side, n, size }`, swaps `world.terrainMesh.geometry`, replaces the material's normal and roughness maps with the grit maps (normal scale 0.3, roughness 0.95, flat shading). Returns `{ triangles, facets, facetKind, kindNames, dispose }`; `facetKind[t]` is the surface kind of triangle `t` |
| `trimGrassToBiomes(THREE, world)` | Unchanged: removes the older scatter grass from snow, sand, water and ground over 40 m |

**`installBiomeTerrain`, in order:**

1. **Desert.** `floor` = the page's heights blurred over 8 cells (67 m). `lowGround` marks water, the
   wash line and flats under 0.4-1.8 m; it is blurred over 6 cells (`nearLow`) and 12 cells
   (`widerLow`). Two dune layouts over the box x 290-812, z -985 to -60: great crescents (seed 4242,
   rows 128 m, columns 118 m, half width 50-116 m, 9-31 m high) and small ones (seed 977, rows 92,
   columns 84, half width 26-48 m, 4.5-10 m). A crest is accepted by desert weight x landform
   protection x the coast fade (x 765-812) x `1 - smooth(widerLow, 0.05, 0.32)`. Per vertex, with
   `k = desert x protection x smooth(page height, 0.15, 0.5) x coast fade (x 775-825)` and
   `dry = 1 - smooth(nearLow, 0.04, 0.42)`:
   `height = lerp(page, max(max(floor, shore) + dune field x dry, shore), k)`, where
   `shore = min(page, 0.8)`. So the page's sine wave is levelled, dunes fade out toward low ground, the
   page's straight bank becomes a slope about 130 m wide where it is not protected, water is never
   raised and no land dips under it. Dune ground stays 98 m under the top of a sky-island box.
2. **Snow drifts** (`snowDrift x snow weight`, where the page is over 3-9 m) and **scrubland swells**
   (5.5 m of noise x steppe weight).
3. **Mountains.** `mountainShape x mountain protection x smooth(page height, 0.6, 3)`, capped 25 m
   under the aerial maps (MAP20, MAP42) and 120 m under the top of each sky-island box. Then
   `carveAndSettle` with that weight.
4. **The lagoon hollow** (`lagoonBasin`): the bowl and beach, then the dry rim.
5. **Town plateaus**, last, so each feather blends into the final ground.
6. The owner's instanced scatter is moved by the same height change (`deltaAt`).

**The painter** (`createSurfacePainter`, on `world.surfacePainter`) keeps per-vertex fields (biome
weights, three noise scales, dirt spots, snow line, water level, town, raised-mountain weight) and
gives `vertex(i, nx, ny, nz, target)`, `face(ia, ib, ic, normal, out)` and `fieldsAt(x, z)` (ground
height, water level and the nearest vertex's fields, for planting; the returned object is reused).
A facet is shaded from the mean of its corners and its own normal:

- meadow: `grassDeep` to `grassMid` by broad noise, `grassLush` on flats, a dry tint;
- woodland floor, scrubland and oasis mixed in by weight;
- dirt spots: noise over 0.675-0.72, only on gentle grassy ground more than 1.2 m over the water;
- sand: tone `0.5 + 0.32 x smooth(dune, 2, 20) + 0.18 x windward - 0.46 x lee x smooth(rise, 0.22, 0.5) x smooth(dune, 0.3, 1.5)`,
  from `sandTrough` through `sandMid` to `sandCrest`. Only dunes get dark slip faces;
- alpine turf over 28-42 m;
- rock where the rise is over 0.6-0.92, or a little over 96-120 m: carved-rock greys with strata bands
  (`sin(y x 0.52)`), sandstone in the dry east, moss low down. Not on dunes. Away from raised
  mountains, ground under 14-26 m needs a rise over 1.1-1.52 (a step over about 9 m), so the page's
  straight low banks keep their biome's colour and only real cliffs (the river gorge, the falls) are
  rock;
- snow in the snowlands and above the snow line, shed by steep faces unless deep; blue in the lee,
  white on flats;
- within 0.7 m of the water: dry sand, wet sand, then the bed, pale in the shallows and deep
  blue-green by 4 m;
- town tones within 22 m of each town.

Each facet then gets its own tone (spread 3.5 % on snow, 5 % under water, 7.5 % on sand, 13 %
elsewhere) and its higher corners catch 3.5 % more light.

**The lagoon's water** (`installOasisLagoons`) is a disc of 9 rings x 30 sectors named
`atlas-oasis-lagoon`, coloured by depth, with its own see-through material. It is a child of
`world.waterMesh`, so it bobs with the atlas water and the game's swim index
(`createWaterSurfaceIndex().addMesh(world.waterMesh)`) finds it.

### 4.4 `landscaping/atlasStudioProps.mjs` (new)

| Export | What it does |
|---|---|
| `ROCK_KINDS` | `crag`, `monolith`, `mossy` (the studio's seeds 11, 37, 73), `sandstone`, `snowy` (Claude's) |
| `buildCarvedRockGeometry(THREE, kind)` | The studio's carved rock: an icosahedron (detail 2), four cleave planes, 11-14 cavities, strata, the base flattened under -0.55; per-facet colour with dent shading and moss on upward faces. 180 triangles |
| `buildBushGeometry(THREE, lod)` | The studio's two shrubs of 95 leaves with berries. Near 792 triangles; far 256 (every third leaf, larger, no berries) |
| `buildWildflowerGeometry(THREE, lod)` | The studio's 26 flowers (marigold, bellflower, sage). Near 1,592 triangles; far 486 (every third flower, blossoms only) |
| `buildGrassTuftGeometry(THREE, { blades = 30, radius = 0.75, bladeHeight = 0.62, bladeWidth = 0.075, seed = 5151 })` | Five tufts of two-segment V-fold blades with the foliage studio's tints and root shading. 180 triangles |
| `PROP_LAYOUT` | Candidate grid 9.5 m; grass grid 4.6 m; sanctum clearing 180 m; vortex clearing 45 m; rocks of scale 1.25 or more stop the player; draw distances: rocks 420 m, bushes 46 / 150 m, flowers 38 / 96 m, grass 62 m |
| `planStudioProps(world, { fields, sanctum, trees, towns, layout })` | Returns `{ rocks, bushes, flowers, grass }`. 42 % of cells are tried. Rocks cluster (`clump` noise) on high ground, scrubland, desert, woodland and snow, not on dunes. Bushes follow woodland and oasis patches. Flowers take the gaps between. Town edges get a planted ring 3-44 m outside the built area. Nothing on map footprints, roads, the sanctum clearing or the vortices, nor against a tree (1.2 m for flowers, 1.6 m for bushes, more for rocks). Each piece stands at the lowest ground under its footprint, sunk by 8 % of its size (rocks), 3 cm (bushes) or 2 cm (flowers, grass) |
| `installAtlasStudioProps(THREE, world, opts)` | Instanced batches per 120 m cell (grass per 60 m cell), none casting shadows or taking rays. A hidden `atlas-rock-proxies` cylinder batch in `world.scatterGroup` makes the larger rocks blockers. `update(position)` draws near pieces within range; over 30 m up the grass is dropped, over 60 m up bushes and flowers use their far version, and rocks stay and are seen from further. `dispose()` frees everything |

### 4.5 `landscaping/atlasLowPolyForest.mjs` (changed)

- `FOREST_SPECIES` gains `palm`: a leaning trunk (the studio's tube) and 11 arching, double-faced
  fronds (7 in the far version), with `PALETTES.palm` and `BARK.palm`. Not the owner's.
- `FOREST_LAYOUT`: `nearDistance` 70 m (was 120), `farDistance` 620 m (was 640). Cell 8.5 m, at most
  9,000 trees, sanctum clearing 180 m, vortex clearing 55 m, slope limit 0.62 as before.
- `forestDensity(x, z, y, slope, fields)` now reads the painter's fields. No trees under 0.6 m over
  the water, on slopes over 0.5 or in the desert. Snowlands: frosted pines in clumps up to about
  150 m. Above the tree line (`snowLine - 8`): a few frosted pines for 26 m. Over 30 m: conifer belts.
  Oasis: 80 % palms, thick within 60 m of the lagoon. Scrubland: lone trees. Woodland: woods with a
  clear edge (`grove` 0.43-0.54) and glades, with maple groves, pine stands on higher ground and oak
  elsewhere. Meadow: copses where `grove` is over 0.6-0.7.
- `planForest` also puts palms in a ring 5-46 m outside the desert town.
- The crown builder no longer calls `toNonIndexed()` on three's icosahedron, which is already
  unshared: that printed a console warning for every crown cluster.

### 4.6 Other files

- `ownerAtlasRuntime.mjs`: imports; `installAtlasStudioProps` after the forest, in a try/catch;
  `installTerrainFacets` last; the scatter trim keeps batches marked `userData.keepPlacement`;
  `updateFocus` and `dispose` call the props; `dispose` also frees the grid; a `/* global console */`
  line for the linter.
- `landscaping/atlasBotanicalReview.mjs`: one line. `surface()` returns nothing for `water`, because
  the lagoon stands above the atlas water plane.
- `storms/atlasStormLogic.mjs`: `SAND_CEILING = 60`. `isSandGround` used `h < 20`, the page's limit
  for its flat sand; a 26 m dune was snow to the storms. This is the storms work's file.

### 4.7 Runtime order (`createOwnerAtlasRuntime`)

1. `buildOwnerAtlasWorld`
2. `installAtlasReliefReview`
3. **`installBiomeTerrain`**
4. Studio overlays and placeholders hidden; road gaps; `installTerritoryTowns`; **`seatTownsOnTerrain`**
5. `installOwnerWaterCrossings`, `installRoadForgeTerrain`
6. The moon sanctum
7. `installAtlasSurfaceReview`, then **`installBiomeSurface`**
8. `installNaturalAtlasGrass`, then **`trimGrassToBiomes`**
9. `installAtlasBotanicalReview`
10. `installAtlasGardenLighting`
11. **`installAtlasLowPolyForest`**
12. **`installAtlasStudioProps`**
13. **`installTerrainFacets`**
14. Classification of solids and floors, the scatter trim, the cell index

### 4.8 Tests and tools

`tests/game3d/worlds/fallenSkyAtlas/biomeLandscape.test.mjs` (rewritten, 11 tests):

1. Biomes at named points; every border wanders more than 40 m and stays within 130 m of the page's
   line; the lagoon's banks are oasis on every side; the lagoon's own water level; the snow line.
2. Storms: a tall dune is sand, not snow.
3. Mountains rise only in the wilderness shapes.
4. Land forms: the noise is deterministic; a dune has its crest height, a long windward rise and a
   short slip face; dunes are laid out only on accepted ground; carving leaves protected cells alone;
   the lagoon bowl and its dry rim.
5. The terrain pass: maps and roads keep their heights; every vertex under the water keeps its
   height and no land is flooded; no wall at the desert's low edge (4,252 grid edges checked); 25 or
   more dunes with 8 or more over 12 m; the lagoon holds water and its banks are dry; flat town
   plateaus.
6. The facet mesh has the grid's own triangles and the same surface; the grit maps are seeded.
7. The five tree kinds build; roots dip below the base.
8. Tree sites: rooted at the lowest ground; none on sand, water or steep rock; palms at the lagoon.
9. The studio props build as faceted, coloured pieces.
10. The runtime: 115,200 facets, the grid kept, the terrain still walkable, the drawn ground equal to
    the sampler, low banks not painted as rock (113 checked) and real cliffs rock (16), towns seated, the
    lagoon found by the swim index, forests and props rooted and off the roads, trunk and rock
    blockers, only nearby batches drawn, rocks kept when flying.
11. The sky islands keep 30 m or more of clear air.

Three of the new checks were tried against the old behaviour and failed as they should: rocks hidden
when flying, the dune wall at the shore (11.5 m where the page had 7.5 m), and rock paint on a 6.7 m
bank.

`tools/fallen-sky-atlas/landscape-review/`: see its README. Changed: `render.html` (top views centre
on `cx`, `cz`; `?renderer=webgpu`), `shoot.py`, `views.json` (21 views), `landscapeStats.mjs`. New:
`pairs.py` (before/after sheets), `views-tiles.json` (24 top-down tiles of the whole map).

## 5. Results

From `node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs` on this branch:

- Build time in Node 6.0-6.4 s (main 5.6-5.8 s). `updateFocus` 0.09-0.13 ms (main 0.05-0.06 ms).
- 31,636 grid vertices changed. Ground from -7.5 to 197.0 m; the largest raise is 137.5 m.
  19,634 mountain vertices, 8,478 cells carved by up to 7.4 m. 1,822 town plateau vertices
  (MAP05 at 2.13 m, MAP38 at 95.77 m, MAP37 at 3.91 m). 5,364 scatter instances regrounded.
- 38 dunes, the tallest 26.6 m, nine over 12 m; 2,063 vertices on a dune. The lagoon has 71 vertices
  under its water.
- Facets (115,200): meadow 15,868; forest 30,535; steppe 10,580; desert 12,321; oasis 3,358; snow
  21,387; rock 8,701; under water 10,506; shore 1,154; town 790.
- Forest: 5,047 trees (pine 1,983, oak 1,993, maple 418, frosted pine 348, palm 305) in 287 cells. No
  root tip above the ground.
- Props: 1,074 rocks (657 solid), 1,275 bushes, 767 flower clusters, 21,494 grass tufts, in 1,069
  batches. The highest base is 2 cm under the ground.
- Botanical trees 294 (369 on main; their placement code is unchanged apart from the lagoon line, and
  fewer of its sites pass on the new ground). Older scatter grass: 8,514 blades kept, 1,338 removed
  from snow, sand and peaks.
- Drawn ground against the height sampler at 600 points: worst gap 0.00004 m, no misses.
- Sky islands, underside against the highest ground under each: Aethelgard 96.3 m clear, Sirocco Solis
  49.0 m, Kazehana Celestia 39.9 m.
- Triangles drawn, no frustum culling (the ground is 115,200 everywhere, as on main):

| Player at | Forest near | Forest far | Props |
|---|---|---|---|
| West woods (-300, -100) | 304,362 | 499,200 | 141,066 |
| Hub (0, -14) | 0 | 477,184 | 13,962 |
| Oasis (720, -100) | 114,414 | 72,200 | 306,696 |
| Dunes (560, -600) | 0 | 225,628 | 16,740 |
| Snowlands (-600, 500) | 28,242 | 303,410 | 66,668 |
| 300 m up (0, 0) | 0 | 1,077,810 | 203,800 |

  Main draws 824,000 near and 788,000 far in the west woods, 594,000 far at the hub and 1,720,000 far
  from 300 m up.

## 6. How to go over it again

From the repository root, with `node_modules/three` installed:

```
node --test tests/game3d/worlds/fallenSkyAtlas/biomeLandscape.test.mjs                       # 11 tests
node --test tests/game3d/worlds/fallenSkyAtlas/*.test.mjs tests/game3d/worlds/fallenSkyAtlas/storms/*.test.mjs \
  tests/atlas*.test.mjs tests/roadForgeBridge.test.mjs tests/game3d/world-atlas/ tests/game3d/story/*.test.mjs
node --test "tests/**/*.test.mjs" "tests/**/*.test.js"                                       # every test file
node tests/game3d/worlds/fallenSkyAtlas/atlasWalkProbe.mjs "$PWD"                            # about 1 minute
node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs                              # section 5
python3 -m http.server 8765 --bind 127.0.0.1 &                                               # pictures: Python,
python3 tools/fallen-sky-atlas/landscape-review/shoot.py \
  tools/fallen-sky-atlas/landscape-review/views.json out/after 1280 800                      #  Playwright, Chrome
python3 tools/fallen-sky-atlas/landscape-review/shoot.py \
  tools/fallen-sky-atlas/landscape-review/views-tiles.json out/tiles 1280 800                # 24 top-down tiles
ATLAS_REVIEW_RENDERER=webgpu python3 tools/fallen-sky-atlas/landscape-review/shoot.py \
  tools/fallen-sky-atlas/landscape-review/views.json out/webgpu 1280 800                     # node materials
```

For a before and after sheet, render `views.json` from a worktree of main into another folder
(serve it on another port and set `ATLAS_REVIEW_URL`), then run `pairs.py`.

The owner's Windows PC has no Python (protocol section 8). There, use the game: `npm run dev`, then
`/gameview`.

To change the look, edit the data:

- `MOUNTAIN_MASSIFS` and `mountainRelief` for the mountains; `carveAndSettle`'s `cut` and `talus` for
  how deeply valleys cut and how steep flanks stay;
- the two `layoutDunes` calls in `installBiomeTerrain` for how many dunes and how large;
- `OASIS_POOLS` to move or resize the lagoon, or to add another;
- `biomeWeights` for the borders (the three warp amplitudes: 78, 22 and 16 m);
- `LANDSCAPE_PALETTE` for every colour;
- `FOREST_LAYOUT` and `forestDensity` for trees; `PROP_LAYOUT` and `planStudioProps` for rocks and plants.

The tests check that maps, roads, water and the sky islands stay protected whatever these values are.

## 7. Hand-back record

```
Project / feature:            Fallen Sky (Game 3D): the owner atlas landscaping redone (owner request
                              2026-12-04, with eight studio files; issue #680). No backlog row or work
                              package ID exists for it.
Branch / head commit / PR:    claude/atlas-relandscape-20261204, rebased onto main 7a2005c7 (built and
                              measured on 0b561e43). Workboard claim OWNER-20261204-ATLAS-RELANDSCAPE.
                              Draft PR from this branch; its number is on the workboard claim.
Completed:                    Section 4: land forms (ridged mountains with carved valleys, 38 crescent
                              dunes, snow drifts, the oasis lagoon), the faceted ground, studio
                              colours, wandering biome borders, the lagoon's water, the forest
                              replanted with palms added, studio rocks, bushes, wildflowers and grass,
                              tests, review tools, two docs.
Approved:                     The request (chat, 2026-12-04) and the push (voice, 2026-12-04 20:42 EST,
                              after the pictures). The result itself is not owner-approved yet.
Left incomplete:              Matching a reference (none received). The Cloudborne island (not
                              placed). Plant sway, footprints, foam and the other studio effects
                              (section 2: not ported). An owner palm.
Next step:                    The owner checks /gameview on a WebGPU device and merges, or asks for
                              changes.
Files changed:                landscaping/atlasTerrainForms.mjs (new), atlasTerrainFacets.mjs (new),
                              atlasStudioProps.mjs (new), atlasBiomeLandscape.mjs (rewritten),
                              atlasLowPolyForest.mjs, atlasBotanicalReview.mjs (1 line),
                              ownerAtlasRuntime.mjs, storms/atlasStormLogic.mjs (1 constant),
                              tests/game3d/worlds/fallenSkyAtlas/biomeLandscape.test.mjs,
                              tools/fallen-sky-atlas/landscape-review/*,
                              docs/game3d/modular-map/LANDSCAPE_REDO_20261204.md (+ before-after.jpg),
                              docs/game3d/modular-map/LANDSCAPE_BIOMES_20261204.md (a note), this file.
Decisions to preserve:        The ground stays world.terrainMesh: same name, role and material, and
                              visible (the camera ignores hits on hidden objects,
                              PlayerCameraSystem.jsx:93). The facets are the grid's own triangles on
                              PlaneGeometry's diagonal; the grid stays on world.terrainGrid for the
                              height sampler. Plain attributes and standard materials only, because
                              the WebGPU renderer ignores onBeforeCompile. No map, road, river, lake,
                              vortex, sanctum, aerial map or sky island is moved or built over. Water
                              is never raised and land never flooded. Everything planted stands at the
                              lowest ground under its footprint. The storms keep the page's straight
                              biome rules; the visible borders wander round them (owner request of
                              2026-12-03 for a continuous desert; issue #680).
Assets required:              None downloaded. All geometry is the owner's procedural studio code,
                              except the palm, the sandstone and snow-capped boulders and the far
                              versions (Claude's; section 2). An owner palm would replace the stand-in.
Unresolved dependencies:      PR #677 and #678 (MAP37 Sirocco terrain) grade the same desert-town
                              rectangle and lift the town 0.12 m: if one lands first, TOWN_PLATEAUS
                              needs lift 0.12 for MAP37. They and PR #673 edit ownerAtlasRuntime.mjs;
                              #677 and #678 edit atlasStormLogic.mjs (other lines). PR #675 edits
                              ownerAtlasRuntime.test.mjs (not touched here).
Tests performed:              Cloud session, Linux, Node v22, three 0.171.0.
                              biomeLandscape.test.mjs: 11 tests, 11 pass.
                              Atlas suite (section 6): 105 tests, 99 pass, 6 fail. Main: 101 tests, 95
                              pass, 6 fail (on 0b561e43, and again on 7a2005c7 after the rebase, with
                              the branch re-run too). The same six, with the same messages on the same
                              lines (RoadForge crown profile; storyDragon.test.mjs; tests/game3d/
                              world-atlas; mounds and oasis in landscapeGeometry; ownerAtlasRuntime
                              line 42; ownerAtlasRuntime line 74). With those two ownerAtlasRuntime
                              assertions relaxed in a scratch copy, the rest of that file passes on
                              both.
                              Every test file, before the rebase: main 0b561e43 3,206 tests, 2,978
                              pass, 224 fail, 3 skipped, 1 todo; this branch 3,210 tests, 2,982 pass,
                              224 fail, 3 skipped, 1 todo; the same failing names. Many failures come from packages that could
                              not be installed in the session.
                              atlasWalkProbe.mjs: the same stop on every route as main.
                              npm run lint: NOT RUN (ESLint not installed; installs blocked). The
                              changed files were parsed with Node's bundled acorn for unused and
                              undefined names only; that is not ESLint.
Live / visual checks:         Headless Chrome, SwiftShader. Classic WebGLRenderer: 21 views before and
                              after, and 24 top-down tiles of the whole map, all looked at. three's
                              WebGPURenderer on its WebGL2 backend (node materials): the top view,
                              the oasis, the dunes and the snow drew correctly; the software GL
                              context was lost on a fourth view in one run. In-game /gameview on a
                              real WebGPU device: NOT RUN.
Remaining problems:           The storms' sand and snow areas keep the page's straight lines, so a
                              storm's edge and the visible border can differ by about 55 m (measured on
                              four borders; the warp itself could reach about 110 m).
                              Where a map, a road or the river protects it, the page's straight sand
                              bank remains (now sand-coloured). Sand and snow have no texture of their
                              own on WebGPU (the ripple map is a WebGL hook). The older scatter still
                              clears 805 m round the sanctum. Build time in Node is up by about 0.5 s.
                              atlasBotanicalReview.mjs and 12 other .mjs files under src use console
                              without a global comment (as on main). Multiplayer and the other games:
                              not affected; the change is confined to the atlas runtime.
Missing information filed:    None in MISSING_INFORMATION.md. Open questions are in the feature doc.
```
