# Fallen Sky atlas: the landscaping redone (2026-12-04, second pass)

Branch `claude/atlas-relandscape-20261204`. Built and measured on main `0b561e43`, then rebased onto
main `7a2005c7` (PR #698, battle music: no atlas files) before the push. Not merged; the owner merges.
This pass replaces the biome landscaping of the same morning (PR #696,
[LANDSCAPE_BIOMES_20261204.md](LANDSCAPE_BIOMES_20261204.md)).

Owner, 2026-12-04: "pick up from the github and redo the landscaping for fallen sky map", then, with
eight studio files attached: "you can use these to help you re landscape the current map there in
fallen sky".

Three questions were left unanswered, so these assumptions were made and told to the owner in the chat:

- **What to redo:** the whole map still looks bad, so this is a full re-landscape, not a spot fix.
- **Reference:** no video or picture arrived. The work follows the owner's written requests:
  - 2026-12-04: a snow land, a desert land, a forest land and a mountain area; the gated towns evenly
    on the ground; trees rooted and never floating; use the low-poly tree studio.
  - 2026-12-03, issue #680: a continuous Egypt-style desert with high crescent dunes; the green band
    between the two sandy regions as a tropical oasis with water; clustered small woods; rocks,
    flowers and town-edge planting; the connecting town road untouched. The first pass never built
    this.
- **GitHub:** nothing is pushed until the owner has seen the pictures and says so. The owner said to
  push on 2026-12-04 (voice, 20:42 EST), after the before and after pictures were in the chat.

![before and after](landscape-redo-20261204/before-after.jpg)

Left: main today, which is the first pass. Right: this redo. Both are headless renders of the atlas
runtime under a plain sun and sky (classic WebGL), not the game's own sky, fog and lights.

## What was wrong with the first pass (renders and probes of main `0b561e43`)

- The ground kept the atlas page's shared-vertex colours on 8.3 m cells, so every colour blurred into
  the next and nothing read as low-poly beside the owner's studios.
- The mountains were smooth lumps with ring-shaped colour bands.
- The desert was the page's single sine wave under a striped texture. There were no dunes.
- The green band between the two sandy regions had no water and no palms.
- The water was a flat teal sheet.
- The ground round the hub was bare: the older scatter is cleared within 805 m of the sanctum, and the
  first pass added trees only.
- Every biome ended on a ruled line, because the page's biomes are rectangles.

## What this redo does

**The ground is drawn the way the owner's studios draw theirs.** `landscaping/atlasTerrainFacets.mjs`
turns the terrain grid into unshared triangles: one flat normal and one colour per facet, with a fine
grit map on top. The rolling-mound, sand/snow and environment-asset studios all do this. Nothing
moves: the facets are the grid's own triangles on the same diagonal, so the ground you see is exactly
the ground you walk on (worst difference measured: 0.00004 m). The mesh is still `world.terrainMesh`,
with the same name, role and material.

**Land forms** (`landscaping/atlasTerrainForms.mjs`, applied by `installBiomeTerrain`):

- **Mountains:** ridged relief inside the same seven massifs and the north, west and south rims.
  Valleys are then carved by drainage (8,478 cells cut, up to 7.4 m) and over-steep steps settle like
  scree. The highest ground is 197 m.
- **Desert:** the page's sine wave is levelled to a broad sand floor, and 38 crescent dunes stand on
  it, laid out whole along the sand studio's wind. Nine are over 12 m and the tallest is 26.6 m. Each
  has a long windward slope and a steep slip face. Dunes fade out toward water and low ground, so none
  ends in a wall at the shore.
- **Oasis:** the green band now has a lagoon at (742, -72), in a graded hollow with a beach and a dry
  rim, with its own water level. It is 58 m or more from every map footprint and road. The game's swim
  check finds it, because it hangs from the atlas water plane.
- **Snowlands:** wind-drifted banks after the snow studio. Northern scrubland: low sand swells.
- **Towns:** the three gated towns keep their flat plateaus, and their square ground sheets stay
  retired, so the terrain is the town's ground.

**Colours** come from the studios' own palettes: rolling-mound greens and tan dirt spots; sand trough,
flat and crest tones with shaded slip faces; snow shadow, mid and crest; carved-rock greys with lighter
strata; lagoon shore and bed colours that darken with depth. The atlas water is the lagoon viewer's
clear blue, see-through enough for the bed to shade it.

**No ruled edges.** Each biome border now wanders either side of the page's straight line: by up to
about 55 m on the lines measured, where the first pass moved them 3-29 m. The storms keep the page's
straight rule, so a storm's edge and the visible sand or snow can differ by that much. Where the page
left a straight bank in protected ground (round its sand block and its map plateaus), the bank keeps
its biome's colour. It is not painted as rock, which read as a dark ruled band.

**Forests** (`landscaping/atlasLowPolyForest.mjs`): 5,047 trees in place of the first pass's 8,187,
placed as issue #680 asks. Woods have clear edges and open glades; pine stands grow on high and
northern ground; maples form accent groves; conifer belts climb the mountain flanks to the tree line;
frosted pines stand in clumps in the snowlands. Palms ring the lagoon and the desert town (305).

**Rocks, bushes, wildflowers and grass** (`landscaping/atlasStudioProps.mjs`): the environment-assets
studio's crag, monolith and mossy boulders (1,074, of which 657 stop the player), its forest bush
(1,275) and its wildflower cluster (767), plus 21,494 grass tufts built from the foliage studio's
blade. Rocks gather in irregular clusters. Bushes and flowers gather at woodland edges, in glades and
round the towns. Every piece stands at the lowest ground under its footprint, sunk a little, so
nothing floats. Only what is near the player is drawn.

## What came from each of the owner's eight files

| File | Read | Used |
|---|---|---|
| Rolling-mound terrain viewer | Noise, ground maps, terrain palette, shape, facets and colour, prop scatter (lines 396-570, 1321-1760, 1927-2021); the rest by outline | The faceted ground, the grit maps, the meadow greens and dirt spots |
| Sand and snow physics studio | Texture generator, slab base, sand and snow surfaces through their colours (lines 261-1239) | Dune and drift profiles, the wind direction, sand and snow palettes |
| Environment assets studio | Textures, carved rocks, bush and wildflowers (lines 216-1094) | The three boulders, the bush and the wildflower cluster, facet for facet |
| Foliage and low-poly trees studio | The grass cluster system (lines 556-965); the rest by outline | The grass blade and its four tints. The trees were ported by the first pass |
| Water vortex lagoon viewer | Whole file | The lagoon basin, its water facets and its shore and bed colours. The vortex itself was already in main |
| Sand, smoke and storm viewer | Whole file | Nothing new: already in main as the atlas storms |
| Botanical wood structure viewer | Function outline only | Nothing new: already in main. One line stops its trees standing in the lagoon |
| Aethelgard ruins | Not opened beyond its size and structure | Nothing new: already in main as a sky island |

**Not the owner's, and flagged in the code:** the oasis palm (built with the studio's trunk tube and
shading, because neither kit has a palm), a sandstone and a snow-capped boulder (the studio's crag
and mossy shapes in other tones), and the lighter far versions of the trees and plants.

**Not ported:** the studios' wind and touch sway, snow footprints, foam animation and stone sparks,
and the 9,600 separate grass blades with their wind shader. Those are WebGL shader hooks that the
game's WebGPU renderer ignores, and they do not carry across a 2 km map. The plants stand still.

## What did not move

No map, landmark, quest, road, bridge, vortex, sanctum, sky island or story site moved. Water was not
filled and no land was flooded. The owner-protected bow and dagger systems and `GameWorld3D.jsx` are
untouched. One constant changed outside the landscaping folder: the storms' `SAND_CEILING` (sand is
sand up to 60 m, was 20 m), so a tall dune hosts sandstorms, not snowstorms.

## Evidence

Cloud session, Linux, Node v22, three 0.171.0.

- `node --test tests/game3d/worlds/fallenSkyAtlas/biomeLandscape.test.mjs`: 11 tests, 11 pass.
- The atlas suite (the command is in the hand-back record): 105 tests, 99 pass, 6 fail. The same six
  fail on unmodified main, with the same messages on the same lines. Run before the rebase and again
  after it, against main `7a2005c7`: the same result.
- Every test file in the repository, before the rebase: main `0b561e43` 3,206 tests, 2,978 pass,
  224 fail; this branch 3,210 tests, 2,982 pass, 224 fail, with the same failing names. Many of those
  failures come from packages that could not be installed in the session.
- Road walk probe: the same stop on every route as main.
- Roots: no forest root tip above the ground (5,047 trees); every rock, bush, flower cluster and grass
  tuft has its base at or below the ground.
- Sky islands keep 96.3 m, 49.0 m and 39.9 m of clear air.
- Triangles drawn, with no frustum culling. In the densest woodland the forest is 0.30 M near and
  0.50 M far, plus 0.14 M of props; main draws 0.82 M and 0.79 M there. From 300 m up it is 1.08 M
  far plus 0.20 M of props; main draws 1.72 M.
- Renderer: the new ground, water, trees and props draw correctly with three's WebGPURenderer on its
  WebGL2 backend in headless Chrome. The sand ripple texture only shows on classic WebGL.
- **NOT RUN:** the game itself (`/gameview`) on a real WebGPU device. The session had no dev server
  and no full `node_modules`.
- **NOT RUN:** `npm run lint`. ESLint is not installed in the session and package installs were
  blocked.

Full record (every function and value, how to re-run):
[docs/project-record/handoffs/20261204-claude-atlas-relandscape.md](../../project-record/handoffs/20261204-claude-atlas-relandscape.md).
Review tools: `tools/fallen-sky-atlas/landscape-review/`.

## Open points for the owner

1. **Look at it in the game.** The pictures are not the game's renderer. Sand and snow have no
   texture of their own on WebGPU, only facets and colour.
2. **The palm** is a stand-in. Send a palm from your kits and it replaces this one.
3. **PR #677 and #678** (MAP37 Sirocco terrain) flatten the same desert-town rectangle and lift the
   town by 0.12 m. Whichever lands second keeps one grading; if #677 lands first, `TOWN_PLATEAUS`
   needs `lift: 0.12` for MAP37 or the town floats 15 cm. They and #673 also edit
   `ownerAtlasRuntime.mjs` and `atlasStormLogic.mjs`.
4. **The half-mile sanctum clearing** (805 m) still empties the older scatter round the hub. The new
   planting keeps 180 m clear, as the first pass did. Which radius do you want?
5. **Still not received:** the reference video and the moon-piece description. The Cloudborne island
   is still not placed.
