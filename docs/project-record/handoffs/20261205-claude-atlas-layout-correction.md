# Hand-back: atlas layout correction (Claude, 2026-12-05)

## Project / feature
Fallen Sky, the atlas play map: layout correction of the map sites, houses, bushes, bamboo and roads, and
the four sky lands. Owner request of 2026-12-05 07:03 EST (re-sent 12:00 EST). Details and pictures:
`docs/game3d/modular-map/LAYOUT_CORRECTION_20261205.md`.

## Branch / head commit / PR
`claude/atlas-layout-correction-20261205`, base main `2b65e9a`; draft PR #710. Workboard claim
`OWNER-20261205-ATLAS-LAYOUT-CORRECTION`.

## Completed
- Stand-in structures hidden at 38 map sites (412 pieces), before the roads are built.
- 15 owner homesteads (10 forest, 5 desert) at the page's house sites, seated on foundations, with floors and walls.
- Every bush replaced by the owner's seven bush-studio species by ground; the page's ball bushes and bamboo sticks no longer drawn.
- Bamboo clumps (stand-in) at MAP39; merchant moved onto the bridge deck with a cart (stand-in).
- Road edges broken up, planting along roads, open road ends faded.
- Sky lands: Aethelgard 3x, Kazehana Celestia, Sirocco Solis at their vortices; Cloudborne at the ocean vortex; separation rules tested; flights tested.

## Approved
The owner's request of 2026-12-05. Nothing merged; no merge without the owner's word.

## Left incomplete
The six requests in section 5 of the feature doc (MI-LC-01 to MI-LC-06). The Cloudborne sentinel and relics are visual only.

## Next step
Owner: look at the pictures and the draft PR, answer MI-LC-01 to 06, try it in the game (/gameview on the atlas map).

## Files changed
- New: `src/components/game3d/worlds/fallenSkyAtlas/layout/` (site correction, homesteads, bushes, road verges, page scatter, stand-ins; two generated owner modules), `.../skylands/` (sky land assembly, bake; four generated owner modules), `tools/fallen-sky-atlas/layout-correction/` (import tool, review pages, shooter), `tests/game3d/worlds/fallenSkyAtlas/layoutCorrection.test.mjs`, `skylands.test.mjs`, the docs and pictures.
- Shared, edited: `ownerAtlasRuntime.mjs` (calls into the layout modules, near-field update), `vortex/windGlider.mjs` (rewritten: the new sky lands), `landscaping/atlasStudioProps.mjs`, `atlasSurfaceReview.mjs` (protection options), `atlasLowPolyForest.mjs` (one argument), `story/threads/threadsStoryRuntime.mjs` (one coordinate: the merchant), tests `biomeLandscape.test.mjs` and `ownerAtlasRuntime.test.mjs`.
- Not edited: `GameWorld3D.jsx`, the owner-protected bow and dagger systems, `ownerAtlasWorld.mjs`, `fallenSky2/*`.

## Decisions to preserve
- The owner's page code is copied as written by the import tool; never hand-edit the generated `owner*.mjs` files.
- Sky lands are separated in plan where possible and in height where not (Cloudborne over all, 100 m of air); a vortex at the start is not possible with Cloudborne's 810 m arrival offset.
- GLSL materials are replaced with standard ones (WebGPU is the game's default renderer).
- The merchant's position (17.7, -201) is on the bridge deck.

## Assets required
Owner designs for the cart and bamboo (stand-ins now), for the cleared story sites, the siege city, and the Golden Dragon Sanctum's entrance.

## Unresolved dependencies
Open PRs #673, #677, #678 change a few other lines of `ownerAtlasRuntime.mjs`; whichever lands second may need a hand merge.

## Tests performed
- `node --test tests/game3d/worlds/fallenSkyAtlas/*.test.mjs tests/game3d/worlds/fallenSkyAtlas/storms/*.test.mjs tests/atlasWindGlider.test.mjs tests/game3d/story/*.test.mjs`: 134 tests, 131 pass; the 3 failures fail the same way on main `2b65e9a` (desert mounds, the atlas "built as written" test, solid pieces / water-bridge id).
- `import-owner-pages.mjs --check`: all six generated modules in step.
- Stand-in lint (ESLint recommended rules): no new errors in changed files.

## Live / visual checks
Headless renders (software GL, WebGLRenderer) of all 38 sites, houses inside and out, bushes, bamboo, bridge, road edges and ends, the four sky lands and their arrangement. NOT RUN: the game itself in a browser with WebGPU; `npm run lint` and `npm run build` (package installs are off in this workspace). So the work is **not Verified**.

## Remaining problems
- Draw calls in the owner's screenshots come mostly from the three gated towns (2,500-3,000 meshes each); not part of this request.
- A sky land builds in 0.3-1.4 s when the player nears its column (a hitch).
- Steps along the roads are at most 0.52 m (the hub town's gate ramps); the tests hold every road under 1.1 m.

## Missing information filed
MI-LC-01 to MI-LC-06 in `docs/game3d/modular-map/LAYOUT_CORRECTION_20261205.md`, section 5.
