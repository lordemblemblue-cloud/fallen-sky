# Fallen Sky native asset runtime

This package is the non-conflicting asset integration layer for the A01–A70 intake. It uses the application's Three.js dependency through dependency injection. The standalone HTML viewers are source references only; the game runtime does not embed them, load their CDN scripts, or render them in iframes.

## Current implementation

- The crosswalk catalog contains IDs A01–A70 and preserves each crosswalk target as a **proposal**, not a canonically approved remap.
- A01–A56 and A58–A70 have source-backed native Three.js adapters. A57 has a native prompt-derived cave wall/ceiling adapter with adjustable dimensions, passage clearance, overhang, ceiling rise, mineral layers, pigment, seed, variation, serialization, reset, and save-as-variant support.
- The local intake search did not locate A57's HTML viewer, although the supplied individual-prompt ZIP contains its design specification. Catalog provenance keeps that distinction explicit: 69 HTML sources found, 70 runtime adapters, and A57 marked prompt-derived rather than source-backed. A66 is present as a separate file.
- A57 has separate render and simplified collision geometry, protected derived sockets, deterministic variation, and a material-only pigment update that does not rebuild collision. It has no baked ground. The package still does not activate these modules in a story map or replace Temporary Platform Mode.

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


## Development editor entry

The development route `/fallen-sky-modular-world-editor` mounts the A01–A70 editor beside a live Three.js viewport using the scene runtime in this package. It supports module placement, selection, transforms, exposed geometry/material controls, duplicate/remove/reset, undo/redo, local draft save/reload and JSON export. Drag in the viewport to orbit and use the wheel to zoom; the grid spacing reflects the proposed 4 m module scale.

This is an isolated authoring sandbox. It does not register a MAP01–MAP45 package, provide a player spawn/controller or navigation validation, or change normal story entry or Temporary Platform Mode. Sculpt-brush terrain editing, spatial material painting and live traversal validation remain open work.
