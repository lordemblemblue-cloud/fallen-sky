# Owner request — isolated town and Lunar Sanctum loading pilot

## Scope
All three constructed gated towns MAP05/37/38, named settlement landmarks MAP14/31/44, and MAP03. Other ruins, camps, cities in alternate story states and floating islands are not activated by this pilot. Proposed 60 m arena radius, 5 m exit hysteresis, 16 m minimum terrain margin; existing dragon combat leash stays 40 m. Existing spawn coordinates, character, goddess, fragment, quest, damage and rewards remain canonical.

## Integration (requires GameWorld3D owner reconciliation)
The preview adapter is implemented in isolatedZones/zonePreview.mjs. Do not edit the active shared atlas runtime (#673/#677) or protected animation code. In GameWorld3D.jsx, add:
```js
import {attachAtlasIsolation} from './worlds/fallenSkyAtlas/isolatedZones/zonePreview.mjs';
```
At the current runtime factory around line 992, use a separate opt-in query flag for the pilot, default off:
```js
const atlasIsolationEnabled=ownerAtlasMap&&new URLSearchParams(globalThis.location?.search||'').get('isolatedZones')==='1';
const fallenSkyRuntime=!fallenSkyWorldRoot?null:ownerAtlasMap
  ?(atlasIsolationEnabled
    ?attachAtlasIsolation(THREE,createOwnerAtlasRuntime(THREE,fallenSkyWorldRoot))
    :createOwnerAtlasRuntime(THREE,fallenSkyWorldRoot))
  :createFallenSky2Runtime(THREE,fallenSkyWorldRoot,{initialFocus:FALLEN_SKY_PLAY_START});
```
In syncFallenSkyStream, for the pilot call updateFocus on every position change including same-cell boundary crossing (and teleport). Keep the existing non-pilot behavior:
```js
if(nextKey===fallenSkyStreamChunkKey&&!atlasIsolationEnabled)return false;
const changed=fallenSkyRuntime.updateFocus(position);
if(nextKey===fallenSkyStreamChunkKey&&!changed)return false;
fallenSkyStreamChunkKey=nextKey;
```
Leave matrix and groundMeshes/blocker rebuilding below intact. Keep initial character selection and story progress. Reconcile current MAP03 site after #673 and desert placement after #677. Coordinate with active #632 GameWorld3D owner; no edits made in this draft to that shared file.

## Important limitations
This preview detaches inactive landmark/terrain/scatter groups and mounts compact local terrain and road geometry; it does not fully evict source GPU resources or all game-wide NPCs and effects. It retains cached source assets for return. A translucent mist proxy is not a true optical blur. The water layer and global sky remain; global story actor update and environmental systems need zone-aware suspend/resume. No async transition overlay or GPU prewarm/eviction yet. Regional town scatter is currently omitted from local preview; preserve authored landscaping and add local-only foliage when partitioning instanced meshes. Geometry slice assumes world-axis atlas terrain/roads. Transition preparation is recoverable; partial activation exceptions require additional transactional scene rollback before production.

## Acceptance
Test every boundary both directions, same 64 m cell, spawn inside MAP05, checkpoints/teleport/death, mounted and gliding approaches, camera, actual floor/raycast and collider parity. For MAP03 run M01-M03 through victory, goddess barrier, fragment, dragon leash/retreat/retry, no duplicated reward. Verify hidden outside NPCs, weather, water, loading veil, render draw count, GPU and CPU memory before/inside/after, repeated transitions without leaks. Native Node, lint, build, browser, device and gameplay not yet verified. Do not merge or enable by default until these are confirmed.
