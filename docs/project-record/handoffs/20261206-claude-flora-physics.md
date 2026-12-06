# Hand-back: studio vegetation wind, touch and per-plant near/far (Claude, 2026-12-06)

## Project / feature
Fallen Sky atlas vegetation. Owner, 2026-12-06 14:08 EST: the studio trees, plants and landscaping "have physics with
them that were built into the actual code. They don't actually work ... they are affected by [the player's] touch. They
move as well from the wind ... if you're far from them, it seems like a lesser version. As you get closer to them, it
kind of turns into a more higher end version. Make sure that feature works as well." Owner's picks: the trees in the
game now (low-poly tree studio forests, Stage 10 botanical review), not #721/#722; "touch" = the player's touch.
Board claim: OWNER-20261206-FLORA-PHYSICS. Owner page: `docs/game3d/FLORA_MOTION_20261206.md`.

## Completed
- `landscaping/floraMotion.mjs` (new): one wind (`render/liveWind.mjs`) and 8 touch contacts for all atlas plants.
  `createFloraMotion(THREE)` → `apply(material, profile)`, `touch(feet)`, `update(dt)`. Each material gets both a
  GLSL patch (classic WebGLRenderer; chains an earlier `onBeforeCompile` and its program key) and a TSL `positionNode`
  (WebGPURenderer; one graph per variant, per-material values through `materialValue`). Profiles: tree, treeCrown,
  bush (per-vertex flex from the bush page's `swayMeta`, attribute `aFlora`), bushStiff (agave), flower, grass.
  The motion is a rigid bend about each plant's root (no stretching), from the bush page's numbers. Touch is a
  spring-damper per contact (stiffness 44, damping 10.5, target ×0.06/s once let go). `floraOffset` is the CPU
  mirror of the shader, exported for tests.
- `landscaping/floraDetail.mjs` (new): near/far per plant inside the existing cells (same draw calls, same ranges
  plus a dead band). Every batch keeps a fixed instance count of at least 2; slots not in use hold a zero matrix.
- Wired in: `atlasLowPolyForest.mjs` (all parts, per-tree detail), `atlasBotanicalReview.mjs` (trees per tree; the
  flowers get a new far version, decimated to about 34%, `FLOWER_LOD` 45/140 m), `atlasStudioProps.mjs` (the
  wildflowers and grass share one material; wildflowers per cluster), `layout/atlasBushes.mjs` (`bushSwayAttribute`;
  hero and game batches at fixed counts), `ownerAtlasRuntime.mjs` (creates `world.floraMotion`, sends the feet from
  `updateNearField` and steps the motion in the terrain's `onBeforeRender`, disposes it).
- **three r171 WebGPU findings.** These matter to anyone writing instanced TSL. The fix here is local to the files
  above.
  1. `RenderObject.getMaterialCacheKey` adds `object.uuid` only when `count > 1`. Instanced meshes with count ≤ 1 and
     equal material settings share one built shader, and with it their instance matrices: a lone plant was drawn at
     another's place.
  2. `InstanceNode` sizes its matrix buffer by the count at first build. Instances added later read out of range and
     vanish: the atlas hero bushes drew 1–2 of 8 on WebGPU.
  3. **A material's `positionNode` runs BEFORE the instance matrix.** InstanceNode's assignment to `positionLocal`
     lands later in the vertex stack, so inside a positionNode `positionLocal` is the raw geometry position, and
     whatever the node returns is then instanced. `lib/webgpuNodeKit.js` says the opposite (its header and
     `offsetBeforeInstancing()`, which returns `positionLocal + instanceMatrix * offset`). `floraMotion` therefore
     computes world positions as model × instance × local and maps its world offset back through both matrices.
     The test checks this order in the generated WGSL. **Not fixed here:** every caller of `offsetBeforeInstancing`
     (forestBiomeNodes, forestOwnerElmAssets, Wolfveil meadow, nature, grass blades, ground cover, landscape models,
     square passes, ambient birds) applies its offset through the instance matrix twice on WebGPU (rotated twice,
     scaled by s²). Any of these that reads `modelWorldMatrix * positionLocal` as a world position reads a
     pre-instance position. That is owned elsewhere and needs its own claim.

## Evidence
- `tests/game3d-flora-motion-20261206.test.mjs`: 12/12. It covers the spring, the rigid bend, the push direction and
  reach, the GLSL patch and key, the WGSL build of both variants with the instancing order, per-plant switching with
  the dead band and fixed counts, `bushSwayAttribute`, and the built atlas (every vegetation material moves, near
  version beside plants, far from 300 m, counts never change, the feet reach the motion).
- `layoutCorrection.test.mjs` (OWNER-20261205-ATLAS-LAYOUT-CORRECTION, REVIEW): one assertion now counts placed hero
  bushes (non-zero scale) instead of the batch count, which is now fixed at 8. 13/13.
- The 19 test files that touch the changed modules: 135 tests, 131 pass, 4 fail. The same 4 fail on base c1acb6c: the
  fish-dive-cave natural-zone test, landscapeGeometry's mounds/oasis test, and ownerAtlasRuntime's built-as-written
  and solid-pieces tests.
- Headless Chromium (SwiftShader), a garden of the real plants on WebGPURenderer (forceWebGL) and on WebGLRenderer.
  Each is compared with the same plants deformed on the CPU by `floraOffset`: grass, flowers, trees and bushes match
  within 0–23 px on both. Touch changes 29k px while walking and is back to 0 px difference 3 s after leaving. The
  remaining ~2k px between renderers is bush-leaf shading, present without motion. The tree line switches versions
  identically on both.
- Built atlas (node): standing 1.5 m from each plant gives the near version, with 0 failures out of 1,139 forest trees,
  294 botanical trees, 512 botanical flowers and 364 wildflower clusters. One update takes about 0.46 ms.
- ESLint, with the repository's rules (run here from a local copy of the config), clean on the changed files; `atlasBotanicalReview.mjs` got `/* global console */` for
  its existing `console.warn`.
- NOT played live in the game.

## Next step
Owner: walk through a meadow and a wood on the atlas (WebGPU) and watch the bushes part and the tops sway. A separate
claim could fix `offsetBeforeInstancing` and its callers (finding 3). #721/#722 can reuse `floraMotion.apply` and
`installFloraDetail` for the Biome Trees.

## Files changed
New: `landscaping/floraMotion.mjs`, `landscaping/floraDetail.mjs`, `tests/game3d-flora-motion-20261206.test.mjs`,
`docs/game3d/FLORA_MOTION_20261206.md` and `docs/game3d/flora-motion-20261206/` (4 images), this hand-back.
Changed: `landscaping/atlasLowPolyForest.mjs`, `landscaping/atlasBotanicalReview.mjs`, `landscaping/atlasStudioProps.mjs`,
`layout/atlasBushes.mjs`, `ownerAtlasRuntime.mjs`, `tests/game3d/worlds/fallenSkyAtlas/layoutCorrection.test.mjs`.
Read only: `lib/webgpuNodeKit.js`, `lib/webgpuThreeFixes.js`, `render/liveWind*.mjs`, `layout/ownerBushStudio.mjs`.
