# Fallen Sky native asset runtime

This package is the non-conflicting asset integration layer for the A01–A70 intake. It uses the application's Three.js dependency through dependency injection. The standalone HTML viewers are source references only; the game runtime does not embed them, load their CDN scripts, or render them in iframes.

## Current implementation

- The crosswalk catalog contains IDs A01–A70 and preserves each crosswalk target as a **proposal**, not a canonically approved remap.
- A01–A56 and A58–A70 have native Three.js adapters for all 69 source-present modules, including terrain, mountain routes, water, bridges, town props, caves, paired-world markers, biome scatter, and atlas cell sockets. A57 remains blocked because its source file is missing.
- A57 is recorded as unavailable because its referenced source file was not present in the supplied intake. A66 is present as a separate file.
- Each available intake source now has a separate native adapter; the package still does not activate these modules in a story map or replace Temporary Platform Mode.

## Module contract

`createFallenSkyTerrainModule(THREE, uploadId, state)` returns a handle with:

- `root`, `renderRoot`, and a separate `colliderRoot`;
- `update(patch)` for deterministic rebuilds and transforms;
- `serialize()` and `restore(snapshot)`;
- `getBounds()`, `getAnchors()`, and `getCollider()`;
- `dispose()` for geometry and material cleanup.

Pass the same `THREE` namespace already used by the game. Collision proxies have their own meshes and are not mixed into render geometry. Edge sockets keep the uploaded module's edge types for later atlas matching.

## Verification

Run the focused tests from the repository root:

```powershell
node --test tests/game3d/worlds/fallenSkyAssets/terrainModules.test.mjs
```

The map entry and MAP01 atlas are intentionally not changed in this package while their active ownership handoff is unresolved. The next integration step is to connect these individual modules to the world-map builder, then validate a separate playable development entry before moving normal story gameplay away from Temporary Platform Mode.
