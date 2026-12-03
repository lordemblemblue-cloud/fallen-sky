# Fallen Sky 2 — replacement overworld handoff

## Project, branch and ownership
Fallen Sky; owner-approved replacement of the current overworld, not a map-selection option. Branch `chatgpt/fallen-sky-2-native-intake`, draft PR #645. Previous gameplay mount commit fe8a639c3e698e4aff6524be4d0adbe131f7f5ea; subsequent test commit f16b0185b2c3f86eda84d1a5e320712439b6f37e. No edits to main or the other agents' branches.

## Completed on candidate
- Imported the supplied 2000m square atlas and original source geometry for Aethelgard, Kazehana and Sirocco, grass, trees and environment assets into native Three.js factories.
- GameWorld3D mounts the replacement instead of the old atlas constructor in normal-world mode, shares the existing renderer and animation loop, samples spawn terrain and supports floating-world ground height.
- Road, terrain and sand-pit BVH raycast candidates, provisional structural colliders, sky-region streaming and disposal.
- Three original dungeon preview documents retained separately; no dungeon is loaded on overworld startup. Lazy destination lifecycle and test file committed.
- Preserve the supplied asset designs and existing terrain source geometry. The original uploaded files remain the source of truth.

## Placement and loading
Aethelgard at grass vortex (-145,195); Kazehana at snowy vortex (-514,705); Sirocco at desert vortex (645,-265). Sky streaming load/unload distances of 500m/650m are provisional performance choices, not owner-specified. Sand capture candidate (716.6666666667,-316.6666666667), water capture candidate (915,165). Golden Dragon entrance remains unplaced and disabled. A fourth floating environment was not supplied.

## Files
- src/components/game3d/GameWorld3D.jsx (shared path; candidate only)
- src/components/game3d/worlds/fallenSky2/ (atlasRuntime, aethel, cryo, sirocco, foliage, environment, dungeonLifecycle and lifecycle tests)
- docs/game3d/fallen-sky-2/source-previews/ (three dormant source references; not public runtime routes)
- This handoff.

## Remaining work / dependencies
1. Coordinate #640 and #644. Do not overwrite another agent's pending edits. After unload merges, reconcile the branch and explicitly restore normal world mode (FALLEN_SKY_PLATFORM_MODE=false) in the activation changes. Do not leave the empty staging platform as the final world.
2. Build and lint with repository dependencies; verify actual Three.js API compatibility and WebGPU shader node twins. Source ShaderMaterials must not silently disappear. No new renderer/canvas.
3. Validate collision and all road slopes, walkable surfaces, foliage exclusion, streaming boundaries, grounded spawn, flight/landing on sky islands, swimming and death/respawn. Structural collision is a provisional heuristic. Atlas geometry itself is not fully chunk-streamed.
4. Implement actual native sand/water scene factories and game-owned capture/return callbacks; source docs and a lazy lifecycle are not live dungeons. Ensure transitions are transactional, preserve player state and dispose inactive scene resources. Do not invent rewards or enable the dragon entrance.
5. Check performance, screenshot evidence, and confirm old geometry and physics are absent. Verify staging-to-replacement change without requiring a player to choose a map. Only then mark ready and follow approved merge procedure.

## Evidence
Six native module bodies syntax-checked using JavaScript Function after removing static imports/export declarations; revised atlas body also parsed. Ten mock lifecycle assertions passed. Committed node:test suite is provided for reproducible runs (`node --test src/components/game3d/worlds/fallenSky2/dungeonLifecycle.test.mjs`), not yet run in repository environment. Full npm build/lint, browser/GPU, production deployment and live playthrough NOT RUN. Local repository/CDN DNS access unavailable. No production activation claimed.
