# Hand-back: the vortex dungeons and the menu raids (2026-12-05)

Record of one piece of work on Fallen Sky's dungeons, written so that another agent can check or repeat it. The page
for the owner is [`docs/game3d/fallen-sky-2/DUNGEONS_AND_RAIDS_20261205.md`](../../game3d/fallen-sky-2/DUNGEONS_AND_RAIDS_20261205.md);
this record adds the method, the commands and the counts.

| | |
|---|---|
| Agent | Claude (Anthropic), in a claude.ai cloud session |
| Model | Claude Opus 5.5, model ID `claude-opus-5-5` |
| Session | https://claude.ai/code/session_01TnNVGgQwDE1tNUS4kcNa77 |
| Branch | `claude/dungeons-20261205`, on main `3ec2a2f` (PR #723). Started on `65dbcd6` and moved onto `2b65e9a` at midday; after a pause (60 commits landed on main: the Mossburn cave, the owner's monsters, deeper water and diving, the ground-probe index, frozen static matrices, the atlas light pool) it was moved onto `3ec2a2f` before the first commit. Two conflicts, both kept from both sides: in `GameWorld3D.jsx` the E key tries the dungeon, then the Mossburn cave, and the swim update keeps main's dive input (the first commit also held the swim off during a scripted rise; the second commit removed that, section 2); in `FALLEN_SKY_RECORD.md` main's Skillbooks row with this work's Arcana row. The checks below were run on `3ec2a2f` |
| Pull request | draft PR #726 (first commit `abd658d`; the second commit moves the sea exit onto main's diving and restores main's swim line, section 5) |
| Workboard claim | `OWNER-20261205-DUNGEONS-RAIDS` on `coordination/fallen-sky-workboard` (claimed at board commit `295687b`, read back before the first commit; REVIEW at `c16b905`) |
| Session tools | Node v22.23.5 (`node --test`), headless Chromium through Python Playwright (software WebGL), esbuild 0.28 and ESLint 10 found on the machine. Package installs are off for this account: three.js 0.171.0 from a vendored copy, linked as `node_modules/three` for the checks only (not committed); `three-mesh-bvh` replaced by three.js' plain raycast for the checks; three's `BufferGeometryUtils.js` (missing from the vendored copy) replaced by a `mergeGeometries` stand-in for the checks |

```
Project / feature:            Fallen Sky, Game 3D. The owner's vortex dungeons (Sand-Fall Cavern, Whirlpool Grotto) placed
                              on the atlas with their ways in and out; the Golden Dragon Sanctum and the Greco-Roman
                              Abyssal Dungeon as boss raids from the Escape menu. Owner request, no backlog ID.
Branch / head commit / PR:    claude/dungeons-20261205 on main 3ec2a2f; draft PR #726 (head in the PR).
Completed:                    see section 2.
Approved:                     the owner's request (2026-12-05 07:14 EST, four pages) and the owner's answer to the one
                              question asked: "Both as menu raids (Recommended)". The exact spots (the sand pit, the cave
                              mouth, the sea exit) are this session's picks, put to the owner as MI-DR-04.
Left incomplete:              no enemies, boss fight or rewards in the raids (the pages have none beyond the sanctum's
                              barrier test and its toasts; MI-FS-W2 and MI-DR-01). No live check in /gameview.
Next step:                    the owner's check in /gameview: the desert pit and the cave mouth, the whirlpool and the
                              swim up from the sea exit, both raids from the menu and Leave raid; the decisions MI-DR-01
                              to MI-DR-04 (owner page, section 5).
Files changed:                section 3.
Decisions to preserve:        section 4.
Assets required:              none. The four pages are the owner's (uploads of 2026-12-05); the stored copies are in
                              docs/game3d/fallen-sky-2/source-previews/.
Unresolved dependencies:      MI-FS-W2 (dungeons and bosses). Open PRs #677 and #678 change the Sirocco terrain; the pit
                              and the cave mouth sample the terrain when they are built.
Tests performed:              section 5.
Live / visual checks:         headless Chromium renders of all four scenes and the atlas pit (section 5). The game itself
                              in /gameview: NOT RUN.
Remaining problems:           section 6.
Missing information filed:    none new in MISSING_INFORMATION.md: the raids' bosses, enemies and rewards are MI-FS-W2;
                              the owner's decisions are MI-DR-01 to MI-DR-04 in the owner page, as earlier pages do.
```

## 1. The owner's request

Typed, Saturday 2026-12-05 07:14 EST, with four pages attached (quoted in full in the owner page): an Egyptian dungeon
and a water dungeon "in their respective areas", the water one reached by getting caught in the sea whirlpool and left
by "a door or a step case" that sends the player "inside the water, away from the vortex", to swim up and get out; the
desert one reached by a sand pit and left by "an opening somewhere close to the dungeon"; and "an actual dungeon, which
is a boss raid ... something you teleport to that can be accessed from the menu"; maps already in the game to be
replaced. The question asked (which page is which, and where the third goes) was answered "Both as menu raids
(Recommended)": the Sand-Fall Cavern under the desert pit, the new grotto under the sea whirlpool, the Golden Dragon
Sanctum and the Greco-Roman dungeon as menu raids.

## 2. What now exists

- **The atlas sand pit** (`worlds/fallenSkyAtlas/vortex/ownerSandPit.mjs`, `atlasDungeonExits.mjs`): at x 716.67,
  z −341.67, a terrain-grid vertex on the flattest open desert near the Golden Dune Vortex, chosen by a scan of the
  atlas (desert biome all round a 24 m ring, relief under 5 m, clear of roads and of the map sites). The terrain facets
  in a 33 m square are collapsed (32 triangles) and a 72 x 72 funnel mesh fills the hole, its border on the same grid
  triangles, so there is no seam; the sea cells under it are cut. Grains, a dark core, the page's suction (twice its
  scale), capture at 1.85 m to `FS2_SAND`, no pull while flying, gliding or jumping. The cave mouth (an outcrop, two
  lotus pillars, a lintel, steps down) stands 34.4 m away; its rocks and pillars are play-world colliders.
- **The way back out of each vortex dungeon** (`vortexTravel.mjs` `fs2ReturnLanding`): the cavern's exit lands in front
  of the cave mouth, facing away from it; the grotto's exit lands at x 920, z 118 in the sea (bed −6.08 m, 5.73 m
  deep on main `3ec2a2f`), 49.3 m from the whirlpool's eye, and `GameWorld3D` starts the swim 2.5 m under the water
  with `playerSwimState.startUnder` (new, additive): main's dive then carries on, so Jump swims up (0.8 s), the body
  floats up with no key held (5.6 s), and Swim down still dives. The swim stays allowed throughout (the first version's
  scripted 2.2 s rise held it off and broke the swim contract test in CI). `?fallenSkyMap=fs2` keeps the Fallen Sky 2
  map's own portals (`atlas: false`).
- **The new Whirlpool Grotto** (`waterGrottoData.mjs`, regenerated from the new page) replaces the old one; the cavern
  data gained the page's falling sand. `nativeDungeon.mjs` draws both with standard materials split by the pages'
  material channels, canvas detail textures (`dungeonSurfaces.mjs`), the lights, the chests' lids, the lever and boulder,
  the motes, and answers `interact` with `{ kind, message }` and `nearestUse` for the "Press E" hints.
- **The raids** (`worlds/raids/`): `raidRegions.mjs` (the two region IDs, the menu list, `raidTravelAllowed`,
  `raidReturnLanding`, `isLocalDungeonRegion`), `raidDungeons.mjs` (the factory), `raidSceneKit.mjs` (merge by material
  and cell, the light pool, the invisible collision shell, a brick wall's shell quads), `goldenDragonSanctum.mjs` and
  `abyssalDungeon.mjs` (the pages' code with the game's adapters; each file's header lists every change).
- **Wiring**: `GameView.jsx` (raid travel, the raid origin, local-only mounts for raids, the menu props),
  `PauseMenu.jsx` and `PauseMenuGold.css` (the Raids tile and its list), `GameWorld3D.jsx` (the raid scenes, their look,
  hints and zone notices, exit source, entry yaw, the sand pit's life cycle, the start of the swim under the sea);
  `player/playerSwimState.mjs` (`startUnder`).
- **Tests and tools**: `tests/fallen-sky-raids.test.mjs`, `tests/game3d/worlds/fallenSkyAtlas/atlasSandPit.test.mjs`
  (new); `tools/fallen-sky-dungeons/` (the review harness, its plans, and the two scripts that cut the raid modules).

## 3. Files

New: `src/components/game3d/worlds/raids/{raidRegions,raidDungeons,raidSceneKit,goldenDragonSanctum,abyssalDungeon}.mjs`,
`src/components/game3d/worlds/fallenSkyAtlas/vortex/{ownerSandPit,atlasDungeonExits}.mjs`,
`src/components/game3d/worlds/fallenSky2/dungeonSurfaces.mjs`, the two test files, `tools/fallen-sky-dungeons/`, the owner
page and its pictures (`docs/game3d/fallen-sky-2/dungeons-raids-20261205/`), this record,
`docs/game3d/fallen-sky-2/source-previews/greco-roman-abyssal-dungeon.html`.

Changed: `src/components/game3d/GameWorld3D.jsx`, `src/pages/GameView.jsx`, `src/components/game3d/PauseMenu.jsx` (all
three CRLF, kept), `src/components/game3d/PauseMenuGold.css`, `src/components/game3d/worlds/fallenSky2/{nativeDungeon,
sandCavernData,vortexTravel,waterGrottoData}.mjs`, `tests/fallen-sky-2-vortex.test.mjs`,
`tests/game3d/worlds/fallenSkyAtlas/atlasVortex.test.mjs`, the stored grotto and sanctum pages in `source-previews/`.

Not touched: the owner-protected bow and dagger animation and combo systems, `src/routeTree.gen.ts`, `src/server.js`,
`src/lib/error-capture*.js`, `ownerAtlasRuntime.mjs` and the other agents' claimed paths.

## 4. Decisions to preserve

- Raids are their own regions (`fallen-sky-raid-golden-dragon`, `fallen-sky-raid-abyssal-dungeon`), built on the keyed
  `GameWorld3D` remount like the vortex dungeons and local-only like them. Travel in: only from `fallen-sky-world` with
  source `raid-menu`; out: `raid-menu`, `raid-exit` or `death-respawn`, back to where the player stood (GameView's
  `raidOriginRef`, taken from `window.__localPlayerPos`); not into a raid during a duel or at 0 HP.
- The raid pages' building code is kept verbatim apart from the changes listed in each module's header (the sanctum's
  brick bevel 2 → 1 step and a `let` for lint; the Abyssal page's three recording lines). Treat the modules, not the
  extract scripts, as the source.
- The sanctum's lights are scaled by π (three r128 → r171); the Abyssal page's are not (r160 already used physical
  units) but are shrunk with the rooms (range x 0.2, intensity x 0.2^decay). The vortex dungeons' own lights were looked
  at in renders and left as they are.
- Orbit yaw: 0 faces −Z. Raid entries give `orbitYaw` (π, facing +Z, into each raid); the vortex pages' `yaw` (facing
  (sin yaw, cos yaw)) becomes the orbit's yaw + π.
- Traps never hurt or block (as on the pages); a moving blocker would hold a player it slid onto.
- The Abyssal page's floors are explicit rectangles (its slabs); its `getFloorHeight` is used only on its ramps (it
  gives −40 for part of the catacomb landing that is drawn at −75).

## 5. Tests and checks

All on main `3ec2a2f` plus this work, with the sandbox stand-ins named above.

| Command | Result |
|---|---|
| `node --test tests/fallen-sky-raids.test.mjs` | 6 / 6 pass |
| `node --test tests/game3d/worlds/fallenSkyAtlas/atlasSandPit.test.mjs` | 4 / 4 pass |
| `node --test tests/fallen-sky-2-vortex.test.mjs` | 7 / 7 pass (the native dungeon test updated to the new grotto) |
| `node --test tests/game3d/worlds/fallenSkyAtlas/atlasVortex.test.mjs` | 9 / 9 pass (the way-back test updated to the sea exit; a new test swims out of the sea exit with the swim state) |
| `node --test tests/game3d-swimming.test.mjs`, with esbuild 0.28 linked as `node_modules/esbuild` and a `GLTFLoader` stand-in in the vendored three (checks only) | the swim wiring contract ("the camera keeps above the water line...") passes; it failed on the first commit and in CI. 8 / 11 pass; the other 3 need the owner's GLB clips and the real `GLTFLoader`, and fail the same way at the first commit. `game3d-fish-dive-cave`, `playerScale`: pass |
| `node --test tests/*.test.mjs tests/game3d/*.test.mjs` plus every `tests/game3d/**` subfolder test | branch: 3067 tests, 2803 pass, 249 fail, 15 skipped. Main `3ec2a2f`, same command and stand-ins: 3057 tests, 2793 pass, 249 fail, 15 skipped. The same 249 fail on both (compared by name; most need packages this sandbox lacks); the 10 new tests pass |
| ESLint 10 with the repository's rules emulated (`@eslint/js` recommended, browser and node globals for .js/.jsx) on every new and changed source, test and tool file | no errors in new or changed code; the errors left in `GameWorld3D.jsx` (`dx`/`dy` near line 3960) and `PauseMenu.jsx` (the emulation lacks `react-hooks`) are on main too |

CI on draft PR #726, first commit `abd658d`: lint, the Vite builds and the focused tests pass. Twelve jobs fail; each was
compared by failing test name with draft PR #725 (`claude/block-gear-20261205`, on the same main `3ec2a2f`, started
three minutes earlier) or, for the asset-library job #725 does not run, with #722, #721 and an earlier run: bow-aim,
bow-centre-contract, armor-parity, the Air Walk and Halo jobs, guard-and-build, escape-services (a TypeError in "a stale
async station response..."), original-authority-node22, suigen, security (one high-severity advisory in the
dependency audit) and the atlas job fail with the same tests there. The WebGPU job had one failure of its own: the swim
wiring contract, which matches the swim update's `allowed:` line exactly, and the first commit had added
`!fs2Surfacing &&` to it. The second commit restores main's line (above). This sandbox had not run that test because
the file imports esbuild, which was not importable here.

Headless renders and probes (`tools/fallen-sky-dungeons/`, see its README): pictures of each scene; ground, blocker and
zone probes; walks and breadth-first reach searches with the game's step rules. The vortex dungeons: drop to exit in
both (196 and 103 grid steps). The sanctum: cave to the dragon's exit (296 steps), the vault wall holding at z 4 and
z −6, the vault reached through the opened door. The Abyssal Dungeon: hall to basement with the doors shut; the arena
unreachable until the South Vault Door opens; the vault, the cistern and the arena reachable with the doors open. The
atlas pit: the funnel profile (eye −1.41 m, rim 4.14 m, the desert 4.27 m 2 m beyond), capture from 14 m out in 321
steps of 1/30 s, the landing and 12 m beyond it free in the game's own blocker index. The sea exit (on the ground
mesh): 5.73 m deep; from 2.5 m under, the head is out in 0.70 s with Jump held or 4.8 s floating; standing depth
13.5 m west, dry sand 18 m west (`atlasVortex.test.mjs` drives the swim state over that ground).

Merging: the sanctum's 18,571 meshes become 156 (4.57 million triangles before the bevel change, 3.15 million after);
the Abyssal page's 558 become 184 (21,728 triangles). Light pools: 45 and 20 page lights, 10 drawn.

## 6. Remaining problems and risks

- Not seen in the game: WebGPU rendering of the merged meshes, the real character in the raids, the camera against the
  shells, the swim up from the sea exit, the zone notices and hints in the HUD, the menu tile. Next check: `/gameview`.
- The sanctum is 3.15 million triangles (about 300 MB of vertex data, as the page's own); frustum culling by 40 m cells
  keeps what is drawn to the rooms in view. A low-end device may need fewer.
- The sanctum page shows flat core panels in front of the bricks on its east-facing corridor walls (the page's own
  look), noted for the owner.
- The Abyssal page's zone names leave the catacomb staircase as "Grand Ruined Hall" (the page's own function).
- Raids are single-player until MI-DR-02 is answered; nothing is granted by their chests or relics.
- Main's newer systems, read against this work: the ground-probe index (`performance/gridRaycast.mjs`) rebuilds when
  the terrain's positions change, which the pit's terrain cut and its dispose do (`needsUpdate`); the pit is created
  after the atlas freezes its static matrices, so its moving parts are not frozen; the Mossburn cave's mouth is at
  x −120, z −194, far from the pit; the sea exit now uses main's diving itself (above). Open draft PRs #722 and #724
  (trees, monster groups) also edit `GameWorld3D.jsx`.
