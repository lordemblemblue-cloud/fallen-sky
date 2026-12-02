# Fallen Sky native asset runtime

This package is the non-conflicting asset integration layer for the A01–A70 intake. It uses the application's Three.js dependency through dependency injection. The standalone HTML viewers are source references only; the game runtime does not embed them, load their CDN scripts, or render them in iframes.

## Current implementation

- The crosswalk catalog contains IDs A01–A70 and preserves each crosswalk target as a **proposal**, not a canonically approved remap.
- A01–A56 and A58–A70 have source-backed native Three.js adapters. A57 has a native prompt-derived cave wall/ceiling adapter with adjustable dimensions, passage clearance, overhang, ceiling rise, mineral layers, pigment, seed, variation, serialization, reset, and save-as-variant support.
- The local intake search did not locate A57's HTML viewer, although the supplied individual-prompt ZIP contains its design specification. Catalog provenance keeps that distinction explicit: 69 HTML sources found, 70 runtime adapters, and A57 marked prompt-derived rather than source-backed. A66 is present as a separate file.
- A57 has separate render and simplified collision geometry, protected derived sockets, deterministic variation, and a material-only pigment update that does not rebuild collision. It has no baked ground. `playWorld.mjs` now builds a streamed playable draft manifest from the atlas sampler and uses module walkable surfaces and blockers in normal Play.
- The authoring editor supports localized smooth raise/lower strokes on tagged walkable terrain surfaces. Edits are serialized with the module, preview as the stroke is drawn, and commit as one undoable action. Water and environment props are excluded.
- A reversible local editor preset assembles the MAP02 forest road and MAP03 lunar clearing from the source-backed modules. Source dimensions are preserved where stated; its coordinates and layout remain proposals pending survey. It does not add characters, quest triggers, checkpoints, navigation data or production entry.
- The authoring editor now includes an 8 km × 8 km streamed atlas proposal. It composes 15,625 terrain cells at the existing 64 m runtime chunk size, then adds a forest opening, river route, West Root cave branch, town/city silhouettes, northern snow ridge, eastern marsh/coast, southern desert and western ashlands. Only MAP02/MAP03 dimensions are source-measured; the rest of the layout, elevation and landmark coordinates are explicitly proposed.
- The `/fallen-sky-map-lab` route remains a development authoring preview. Separately, the Play-world runtime has a centered spawn, collision and chunk streaming. Mobs and bosses remain disabled; quest activation, dialogue, NPCs and rewards are not part of this map integration. Outer geography is still proposed pending survey.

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

The shared map entry and GameView paths remain untouched while their active ownership handoff is unresolved. The next integration step is to connect the isolated atlas to the game-world loader, then validate a separate playable development entry before moving normal story gameplay away from Temporary Platform Mode.


## Development editor entry

The development-only route `/fallen-sky-modular-world-editor` mounts the A01–A70 editor beside a live Three.js viewport using the scene runtime in this package. It supports module placement, selection, transforms, exposed geometry/material controls, duplicate/remove/reset, undo/redo, compressed local draft save/reload and JSON export. Its terrain brush is an authoring control only: select a module, enable the brush, choose raise/lower, then drag on a walkable terrain surface. Production builds do not expose the authoring controls to players. Drag outside a sculpt stroke to orbit and use the wheel to zoom; the world view uses a 250 m planning grid and streamed 64 m terrain cells.

This editor remains an isolated authoring sandbox and does not provide the production player controller. Play uses the separate streamed manifest described above. Spatial material painting and a live browser traversal review remain open work.
