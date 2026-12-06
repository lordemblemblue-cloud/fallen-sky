# Fish, deeper water, diving, Mossburn cave, optimization (2026-12-05)

Owner request (verbatim in the PR): integrate the owner's four fish into the water; the water 1.5× as deep;
dive with Ctrl (a rebindable key); sprint while swimming, with a faster stroke; add the owner's new dungeon;
optimize the world, focused on lag. Owner's answers: a cave mouth on the map; the Spirit Shadow Lycanthrope
as the cave boss; for optimization, cut far detail and keep near detail where possible, with speed first.

## Water and swimming

| What | Where |
|---|---|
| Water 1.5× as deep (the deepest point goes from 7.16 m to 10.74 m). Only ground under the water line moves; the shore stays. | `worlds/fallenSkyAtlas/landscaping/atlasWaterDepth.mjs` |
| Diving: hold **Swim down** (left Ctrl by default; rebindable in Pause → Keybinds, and right Ctrl or any free key works) to dive, hold Jump to rise. With neither held the body drifts slowly up. The hero never goes into the bed. | `player/playerSwimState.mjs`, `player/Game3DKeybinds.mjs`, `PauseMenu.jsx` |
| Under water the camera goes down with the hero, and the scene's own fog is tinted and thickened (no material recompiles). | `player/underwaterView.mjs` |
| Sprint swimming: Shift while moving swims at 3.4 m/s instead of 2. The stroke animation speeds up with it (cadence cap 2.2). | `GameWorld3D.jsx`, `player/fusedLocomotionSync.js` |

**Ctrl+W:** a web page cannot block it, and it closes the browser tab. While the player is diving with Ctrl held,
the game asks before leaving the page. Ctrl+S, Ctrl+D and Ctrl+A (save, bookmark, select all) are held back
while swimming. If players hit this often, rebinding Swim down to another key avoids it altogether.

## Fish

The owner's page (`docs/game3d/monsters/source/low_poly_fish_studio.html.txt`) is imported as written by
`tools/owner-monsters/import-owner-monsters.mjs` (job `fish`, output `fish/owner/ownerFish.mjs`).
`fish/fishSchools.mjs` plans 37 schools on the atlas:

| Species | Count | Where |
|---|---|---|
| Koi | 52 | fresh water |
| Angelfish | 38 | sea |
| Lionfish | 22 | sea |
| Tuna | 22 | deep sea |

Each species needs a minimum water depth. Schools are built only within 110 m of the player, animate only
within 45 m, and scatter when the player comes close. They cost about 0.3 ms a frame.

## Mossburn cave

- The owner's page (`mossburn_cave_dungeon.html.txt`) is imported as written (job `cave`, output
  `worlds/caves/owner/ownerMossburnCave.mjs`).
- **Entrance:** a cave mouth on the atlas at (-120, -194), between the Old Watchtower and the Silent Waterfall
  (open, flat, dry ground 43 m off the road). The arch opens toward the start. Walk into the arch to enter.
- **Inside:** only the cave is drawn; the atlas map is hidden, as in a dragon fight. The cave is built on first
  entry (about 0.6 s; its rock textures are generated pixel by pixel) and kept for later visits.
- **Draw calls:** its static rock and props are merged per material, from 448 meshes to 144.
- **Traps** (log, spike grate, battering gate, pendulum scythes) hit for about 7% of max HP and push the hero.
  E works the page's levers, trap plates and hidden rocks.
- **Boss:** the Spirit Shadow Lycanthrope waits in the boss sanctum. An unbeaten boss resets for the next visit;
  a beaten one stays beaten.
- **Leaving:** step on the rune ring at the back of the mouth chamber (the page's return loop leads back there)
  to come out in front of the arch. Dying or teleporting out also restores the map.
- **Engine:** the cave is the atlas's natural-zone adapter, so the game's own ground, wall, checkpoint and camera
  hooks serve it. File: `worlds/caves/mossburnCave.mjs`.

## Optimization (measured on the built atlas at its start)

| | Before | After |
|---|---|---|
| Objects drawn or frustum-tested per frame | 10,282 | 3,277 |
| Map-site meshes | 8,910 | 2,557 (merged per material) |
| Triangles | 5.5 M | 2.8 M |
| Draws in the camera's view | 734 | 464 |
| A ground probe (feet, glide, jump, every walking monster) | ~5.3 ms (terrain alone ~4.1 ms) | 0.03–0.2 ms |

- **Ground probes were the biggest lag source.** three tests every one of the terrain's 115,200 triangles on each
  ray, and the game casts many rays each frame. `worlds/fallenSkyAtlas/performance/gridRaycast.mjs` buckets
  the triangles on a grid once, and a ray tests only the cells it crosses. It gives identical hits (checked on
  700 random rays) and rebuilds if the geometry changes. It is installed on the terrain and on every large road
  or town floor.
- **Map sites merged** (`performance/atlasDrawBudget.mjs`): static meshes are merged per material.
  - Kept separate: whatever the page's animate() moves, see-through materials, and custom-shader (wind) materials.
  - Collision is unchanged: the collision index keeps the original objects, detached, with their world matrices
    as built.
- **Far detail cut:**
  - Map sites whose nearest edge is more than 650 m away are not drawn (two towns 700–900 m out were about
    5,900 meshes).
  - Far tree models stop at 760 m. They used to be drawn across the whole 2 km map.
  - Full tree models (25k triangles a tree) now switch to the far model at 105 m instead of 135 m.
- Unchanged: shadows already run under the existing adaptive graphics budget (manual updates, sized map).

### Second pass (owner 15:35: "continue with the optimization")

The owner's 15:23 video showed 12 fps: an 83 ms frame, of which 18.8 ms was CPU rendering and 15.5 ms GPU.

- **Static matrices** (`worlds/fallenSkyAtlas/performance/staticMatrixFreeze.mjs`).
  - three recomposed every object's matrix and world matrix on every frame, about 11,000 objects that never move.
  - These are now frozen. The map's own movers stay live: rotators, seals, clouds, vortices, the water and the Moon Sanctum.
  - On the atlas, the scene and the map's holder group are frozen too. A parent that recomposes forces its whole subtree.
  - A watchdog checks 320 frozen objects a frame and unfreezes for good anything that other code moves.
  - Matrix update: 1.9 ms → 0.65 ms a frame (in Node; a browser's gain is larger).
- **Character animation** (`performance/mixerThrottle.mjs`).
  - Before, every enemy's and quest giver's animation ran every frame, hidden or far away. Outside Wolfveil the quest givers are not even drawn.
  - Now: hidden characters wait. Characters within 45 m animate every frame, within 100 m every second frame, and beyond that every fourth frame, with the skipped time added so the pace is unchanged.
  - Bosses and dying enemies always animate every frame.
- Shadows already redraw only on request.

### Third pass (owner 16:02: "double down ... textures ... particular things in the map")

- **Map lights** (`worlds/fallenSkyAtlas/performance/atlasLightPool.mjs`).
  - The map had 27 point lights (20 at map sites, 3 at the Moon Sanctum, 4 garden lanterns). three evaluates every point light for every lit pixel.
  - The lanterns were switched by hiding them. That changes the light count, which recompiles every lit shader: a hitch while walking past them.
  - Now a fixed pool of 8 lights copies the 8 lit map lights nearest the camera, each frame. The original lights leave the scene graph, but their owners still drive them.
  - 8 lights per pixel instead of 27, and the light count never changes.
- **Sky-island glass** (`skylands/skylandBake.mjs`, `plainGlass`).
  - Kazehana's and Sirocco's glass (transmission) made three draw the whole scene a second time every frame while it was in view.
  - It is now plain see-through, at opacity 1 − 0.55 × the glass strength. All four sky islands have 0 glass materials left.
- **Textures** (`performance/textureCap.mjs`).
  - The map's own 91 textures are small: about 44 MB, none over 512 px.
  - The large ones are inside models: 2048 × 2048, about 21 MB each on the graphics card.
  - Story characters and mounts are capped at 1024 at load: a quarter of the memory and a faster first upload.
  - The player's character, gear and weapons are untouched. Weapons load through the player-weapon runtime, next to the protected bow and dagger code.
- **Checked and left alone:**
  - the map's per-frame motion (world.animate 0.01 ms, near-field updates 0.2 ms);
  - 622 invisible collision helpers (the renderer already skips them; hiding them could change code that skips invisible objects);
  - the 16 large see-through vortex ribbons (meant to be seen);
  - the render resolution (a player setting).

## Biome trees (owner 16:56: "replace all the trees on the map with these")

The owner's Biome Trees Studio (`docs/game3d/monsters/source/biome_trees_studio.html.txt`) is imported as written (importer job `trees`, output `worlds/fallenSkyAtlas/trees/owner/ownerBiomeTrees.mjs`). It has nine trees: three dead desert trees, three forest trees and three winter trees, each with LOD0 (≤ 1,000 triangles), LOD1 (≤ 344) and LOD2 (≤ 156).

`worlds/fallenSkyAtlas/trees/atlasBiomeTrees.mjs` puts one at each of the map's 6,019 tree places: the low-poly forest's 5,701, the botanical review's 294 and the 24 at map sites.
- **Kind:** chosen by the biome under each place. Desert and steppe get the dead trees, snow ground the winter trees, and everywhere else (green alpine slopes included) the forest trees. The forest's version (oak, birch, maple…) is set by place.
- **Size:** each old tree's size is kept relative to its kind.
- **Distances:** the page's own bands and hysteresis. LOD0 to 40 m, LOD1 to 155 m, LOD2 to 305 m, not drawn beyond.
- **Drawing:** instanced batches, at most 62 draw calls for every tree on the map. About 35,000–160,000 tree triangles are drawn at once; the old trees drew 1.3 million at the start. Sorting the levels costs 0.4–0.7 ms each 5 m the player moves.
- **Unchanged:** the old tree models are hidden and their trunk colliders stay. The page's wind sway runs on the WebGL renderer.
- **Tests:** `tests/game3d-biome-trees.test.mjs` (5).

## Tests

- New: `tests/game3d-fish-dive-cave.test.mjs` (12 tests), `tests/game3d-performance-20261205.test.mjs` (13 tests).
- Updated:
  - `game3d-player-keybinds` (17 bindings).
  - `game3d-swimming`: sprint and dive replace the old one-pace rule. It also now allows the existing wind-flight
    condition, which was already failing.
  - `layoutCorrection`: counts merged parts.
  - `biomeLandscape`: an underwater drop is not a cliff.
- Already failing before this work, and unchanged:
  - the dagger, bow, eight-way, weapon-montage and dodge-flight locomotion packs;
  - `ownerAtlasRuntime` (2 tests), `landscapeGeometry` (1) and `atlasRoadForgeTerrain` (1);
  - the duelist isolation tests and the clone vortex and skillbook tests.
