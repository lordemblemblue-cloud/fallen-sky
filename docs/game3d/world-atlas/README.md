# Fallen Sky world atlas: package contract and Play integration (MAP01)

The repository owner authorized integration of the A01–A70 world draft into normal Play on 1 Dec 2026. This branch connects the streamed atlas runtime to `GameView.jsx` and `GameWorld3D.jsx`, with the temporary platform retained as a rollback option. The outer atlas geography and coordinates remain proposals pending survey and story review; this is not a claim that every region is canonical or fully authored.

## Who owns what

| Path | Scope | What it is |
|---|---|---|
| `src/components/game3d/worldAtlas/` | Shared atlas system | The contract, registry, streamer, atlas frame and data, biome atlas slots, material library, player scale, dev lab |
| `src/routes/fallen-sky-map-lab.jsx` | Authoring | The development-only map lab route |
| `public/game3d/world-atlas/`, `tools/world-atlas/` | Shared atlas assets | The baked biome atlas PNGs and their bake script |
| `tests/game3d/world-atlas/`, `docs/game3d/world-atlas/` | Atlas checks and docs | Contract tests and these docs |
| `src/components/game3d/worldMaps/MAPxx/` | that MAPxx session | One package: `meta.mjs`, `build.mjs`, `anchors.json`, its own modules |
| `tests/game3d/world-maps/MAPxx/`, `docs/game3d/world-maps/MAPxx/`, `public/game3d/world-maps/MAPxx/` | that MAPxx session | Its tests, build pack and assets |

A map session adds files only under its own `MAPxx` folders. Shared atlas changes require repository-owner authorization and coordination with any current file changes. Packages are found by `import.meta.glob` (`worldAtlas/mapPackages.glob.js`), so there is no registry line to edit; a broken package is reported and left out without stopping the others.

## A package

```
src/components/game3d/worldMaps/MAP02/
  meta.mjs       export default defineMapMeta({ id: 'MAP02', title, bookPage: 8, questIds: ['M01','D02','S01','S07'],
                   realities: ['preserved'], space: 'surface', localDatum: 'road datum at the south entrance',
                   extentMeters: { x: 60, z: 150 }, status: 'BLOCKOUT', sources: ['prompt book p.8', 'R87A', ...] })
  build.mjs      export default async function build(ctx) { ... return instance; }
  anchors.json   [ { the 19 book p.4 fields per row }, ... ]
```

`build(ctx)` gets `{ THREE, materials, quality, reality, id, meta, placement }` and returns an instance (`mapPackageContract.mjs`, `validatePackageInstance`):

- `root` (drawn) and `collisionRoot` (never drawn) as **separate trees**; `ground` (walkable meshes, no gaps), `colliders` (walls, independent of the render meshes), `navmesh` (`{ regions: [{ id, polygon, y }], links }` or `null`);
- `stats()` and `dispose()` (free what you made, `ctx.materials.release(kind)` what you acquired); optional `update(viewer)` and `setQuality(tier)` (Low first; Mid/High never change ground or colliders, R87B).

Build in the package's **local frame**: local zero at its entrance/road datum, metres, Y up, +Z north, +X east. The atlas places the package (`placement = { origin, yawDeg }`); never write world coordinates into a package.

Frame note: the game already uses +X east with +Z north (`WolfveilLayout.js`, `castMotion.mjs`). In three.js's right-handed space that is a mirror of a real compass (a top-down camera with north up shows east on the left; a player facing north has east on their left). Plans in these docs are drawn as maps, east to the right. Changing this is cheap now and expensive later: it is listed for the owner in the MAP01 report.

## Realities and streaming (`worldStreaming.mjs`)

Realities: `preserved` (age 15), `original` (age 18), `restored` (ending A), `fused` (ending B), `unplaced` (MAP20: never placed or travelled to). Each loaded package is one entry per reality: *loading → ready (built, not drawn) → active (drawn and collidable)*.

- Only the **active reality** is drawn; the other reality's entries are disposed. The one exception is a bounded overlap (`enterOverlap`), allowed only where the atlas and the package meta both say so (MAP08's M10 scene in the book).
- Packages build 300 m before their footprint and are drawn from 200 m (no tiny radius: houses and floors do not pop in); they are disposed beyond 420 m. The atlas may override these per package.
- The package under the player (`floorPackageId`) is never released.
- A **transfer** (a story migration between realities, an interior entrance, a test teleport) builds every destination package first; `commit()` switches only when all are ready and `isSafe()` holds, moves the player, and only then disposes the old reality. A failed build changes nothing. Transfers are started by story events, never by a player-selectable portal (R122: correspondence is not portal access).
- Shared assets are reference counted (`refCache.mjs`, `materialLibrary.mjs`).

## Materials and the biome atlas (`biomeAtlas.mjs`, `materialLibrary.mjs`)

One shared opaque atlas, 1024 px (512 px for mobile), 8 × 8 slots of 128 px with 8 px mip-safe gutters, baked by `node tools/world-atlas/bakeBiomeAtlas.mjs` (`--check` verifies the committed PNGs). Each of the 64 slots names the book's map prompts that use that surface; colours are MAP01's proposal for the owner's art review. Use `slotUV(id)` / `slotCenterUV(id)` for UVs and `slotLinearColor(id)` for vertex colours.

Acquire materials by kind: `terrain` (vertex colours, flat shading), `atlas`, `atlas-double` (opaque tufts and foliage, no blending), `atlas-metal`, `water`, `water-contaminated`, `emissive-lunar`, `emissive-amber`, `emissive-red`, `collision` (never drawn). All are plain `MeshStandardMaterial`/`MeshBasicMaterial`, which three r171's WebGPURenderer converts itself and the classic WebGL fallback draws as they are. Atlas materials start on an in-memory 8 × 8 palette and swap to the PNG once it loads, so a missing texture never makes a black world.

## Anchor manifest (`anchorManifest.mjs`)

Every row has exactly the book's fields: `mapId, anchorId, existingOrProposed, questIds, reality, position[x,y,z], rotation, boundingBoxMeters, approachWidth, clearanceHeight, colliderId, navmeshRegion, visibilityCondition, prerequisite, checkpointId, exitId, evidenceEvent, sourceRevision, testStatus` (+ optional `variant` and `note`).

- `EXISTING` only for ids the sources already hold (for example `M01_SPAWN` in `NPC_PHASE46_OPENING_REGION.json`, the R122 seam names, the book's own `ATLAS_ORIGIN`, `M04_SHELTER`); anything new is `PROPOSED` for the owner. Never invent a narrative id.
- Positions are in the package's local frame; `reality: 'shared'` only where the story pairs the place across realities. A per-state variant is its own row with its own `variant`.
- `position: null` only while `testStatus` is `UNSURVEYED`.

## The player the maps are measured against (`playerScale.mjs`)

Body 1.73 m, collision radius 0.62 m (0.85 m mounted, mounted height 3.5 m), walk 4 m/s, run 9 m/s (×1.6 at run skill 5), jump top 3.24 m, ledge reach 1.9 m, step-up 1.1 m, dodge 3.5 m, glide ~4.2 m forward per metre of height, swim from 1.45 m of water, camera 3.45 m (max 5.4 m). Survey finding: the game declares a 44° walkable slope but its ground code does not apply it (any slope rising under 1.1 m per frame is climbable, about 78° at full run), so a cliff the player must not climb needs collider walls. `checkRouteSection()` checks widths, headroom, slope and rails.

## The dev map lab

`npm run dev`, then open `/fallen-sky-map-lab` (development builds only; production shows "Not available"). Pick a package (shown alone in its local frame) or the world atlas; walk with WASD/arrows, Shift to run, Space to jump; drag to orbit, wheel to zoom; switch reality with the transfer buttons; teleport to any surveyed anchor; overlay cells, footprints, buffers, anchors and colliders; read the renderer (WebGPU or the fallback), frame time, triangles and draw calls. In the browser console, `__fallenSkyMapLab` exposes `selectPackage`, `setMode`, `transferTo`, `teleport`, `snapshot` and `groundAt` for checks.

## Normal Play integration

The runtime entry is `src/components/game3d/worlds/fallenSkyAssets/playWorld.mjs`. Normal Play selects the `fallen-sky-world` region, builds the A01–A70 atlas-backed manifest and streams 64 m chunks around the player. Terrain is used for ground sampling; environment colliders, world bounds and a measured spawn-floor check constrain movement. The temporary platform remains in code as a rollback route but is not the default.

The opening map is a bounded playable draft, not a finished campaign: mobs and bosses start disabled, and M01 dialogue, NPCs, quest triggers, rewards, and surveyed coordinates are not activated by this integration. The complete 8 km atlas and its distant landmark placements remain proposed geography until surveyed.

## Tests

`node --test tests/game3d/world-atlas/` (the contract), `node --test tests/game3d/worlds/fallenSkyAssets/playWorld.test.mjs tests/game3d/worlds/fallenSkyAssets/terrainModules.test.mjs` (Play world and runtime), and your own `tests/game3d/world-maps/MAPxx/`. The full suite (`node --test --test-reporter=tap tests/ server/game3d/tests/`) is compared with main by failing-test name; ESLint with the default formatter.
