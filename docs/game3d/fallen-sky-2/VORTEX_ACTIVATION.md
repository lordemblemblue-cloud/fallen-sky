# Fallen Sky 2 — vortex travel and default activation

Owner directive: replace a piece of the actual desert with the supplied sinkhole, pull the player in, and load the supplied sand cavern. Integrate the ocean whirlpool and its corresponding grotto. Both destinations stay unloaded until capture; Golden Dragon remains unplaced.

## Changes staged after PR #645 merged
- Default Play leaves the empty staging floor behind (PR #644 is merged); its existing floor is preserved for rollback.
- Sand pit at (716.667, -316.667): terrain index cut, source-derived 2x-scaled spiral funnel and original golden-dune palette, dark throat, instanced spiraling grains, source-derived suction. Seam height is sampled from the original coarse triangles. No water surface or swimming index inside the sand pit.
- Water vortex at (915, 165): coarse ocean cells replaced by fine recessed water with open throat, source-derived visual funnel and inward current.
- Native dungeon source data, original mesh batches, height functions, walkable steps and collider registers, existing player controller and keyed scene remount. No iframe, demo avatar, or dungeon allocation on overworld startup. Entry drop from the source ceiling; return outside the capture radius. Sand exit at (37,-53.5), ground 17.75m. Water exit at (52.5,-67.5), ground -3.65m, Shift to dive near the source dive pool; E operates source counterweight.
- Prevent repeat travel and accidental capture of aerial actors. Death inside these dungeons returns to Fallen Sky 2, not legacy Wolfveil. New dungeons are local-only pending server map/progression approval; no client loot grants. Golden Dragon has no route or trigger.
- Atlas-only classic WebGL compatibility fence because the supplied GLSL and onBeforeCompile grass/sky materials are not yet validated WebGPU node twins. Other scenes keep existing renderer selection. Preserve high-performance adapter intent; remove fence after native WebGPU shader parity.
- Return positions, source scaling, water current strength, provisional dive control and temporary renderer fence are engineering choices, not final level-design approvals.

## Executed evidence
- Both source geometry data builds executed; all batch vertex positions finite; sand 127 registered colliders / 9 walkable surfaces; water 78 / 17.
- 10 isolated current/routing assertions passed.
- Actual Three.js r171 CPU scene construction: all three sky factories created and sampled; both native dungeon factories built, verified entry and exit heights, disposal, water lever. 21 dungeon assertions passed.
- Atlas CPU scene smoke: nine assertions passed; sand surface -1.266408634 m, rim +5.715110233 m, real ray hit -1.266408682 m; sand has no water index, ocean and return surface -0.35 m; no dungeon root initially; disposal removed scene root.
- These CPU smoke checks used a stub canvas context and stub BVH with real Three.js default raycast; no browser, GPU, BVH acceleration, or React gameplay playthrough verified. GitHub regression test uses actual dependencies: node --test tests/fallen-sky-2-vortex.test.mjs.
- Full npm build/lint and live gameplay NOT RUN in this environment (GitHub clone and npm/CDN network DNS unavailable). Do not treat CPU scene construction as visual acceptance. Check CI, reconcile shared #640 if it is still active, then verify real character spawn, sand approach/capture/exit, water swimming/capture/dive/exit, fallback graphics, return/re-entry, death/recovery, and no old map before merge/publish.
