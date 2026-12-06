# Hand-back: the dungeon and raid bosses and the way out by the entrance (2026-12-05)

Record of one piece of work on Fallen Sky's dungeons, written so that another agent can check or repeat it. The page for
the owner is [`docs/game3d/ENCOUNTERS_20261205.md`](../../game3d/ENCOUNTERS_20261205.md).

| | |
|---|---|
| Agent | Claude (Anthropic), in a claude.ai cloud session |
| Model | Claude Opus 5.5, model ID `claude-opus-5-5` |
| Session | https://claude.ai/code/session_014yTTuQ6De82D84N9yjdGC4 |
| Taken over from | `claude-bosses-sky-mobs-20261205` (session `session_01TnNVGgVUa94jA5XWEoLsMq`), which claimed `OWNER-20261205-BOSSES-SKY-MOBS` at board commit `9e3c1bc` (21:04 EST) and stopped before pushing a branch. The owner asked this session to pick it up (21:07 EST) |
| Branch | `claude/dungeon-bosses-20261205`, on main `eb15ac5` (PR #742) |
| Pull request | draft, see the board |
| Workboard | `OWNER-20261205-BOSSES-SKY-MOBS`, taken over and narrowed (below) |
| Session tools | Node v22.23.5 (`node --test`), esbuild 0.28, ESLint 10.1 (the repository's rules emulated from ESLint's built-in `recommended` metadata: `@eslint/js` and `globals` are not on the machine), Python Playwright with headless Chromium (SwiftShader WebGL). Package installs are off: three.js r171 fetched as a sparse checkout of `mrdoob/three.js` tag `r171` (`build/`, `examples/jsm/utils/`), linked as `node_modules/three` for the checks only; `three-mesh-bvh` replaced by `tools/fallen-sky-dungeons/bvh-shim.mjs`; `esbuild` linked from the machine. None committed |

```
Project / feature:            Fallen Sky, Game 3D. Bosses with their own attack patterns in the two vortex dungeons and the
                              two menu raids; the way out of each by its entrance. Owner request 2026-12-05 21:07 EST
                              ("Each boss should have their own attack patterns as well. They should be able to attack
                              you, so make sure that works, and make sure that you're able to exit the dungeon as well. The
                              same way you came in, it should be the same way you'll be able to leave"), with the owner's
                              answers of 21:00-21:20 EST recorded in the taken-over claim.
Branch / head commit / PR:    claude/dungeon-bosses-20261205 on main eb15ac5; draft PR (head in the PR).
Completed:                    section 2.
Approved:                     the owner's request and answers above. Placements (each arena's centre, the bosses' homes,
                              each entrance light) are this session's, read from the dungeons' geometry (section 4).
Left incomplete:              from the claim's wider scope: the sky land bosses (Aetherion's three phases, Ice Golem on
                              Kazehana, Sand Basilisk on Sirocco, Dread Captain on Aethelgard) and themed mobs in the
                              dungeons. No live check in /gameview.
Next step:                    the owner's check in /gameview (section 6); the decisions in the owner page, section 4.
Files changed:                section 3.
Decisions to preserve:        section 4.
Assets required:              none (the owner's monsters and dragon already in the repository).
Unresolved dependencies:      none.
Tests performed:              section 5.
Live / visual checks:         headless Chromium renders of the four fights and three entrance lights (owner page).
                              /gameview: NOT RUN.
Remaining problems:           section 6.
Missing information filed:    none new.
```

## 1. What was wrong

- **No boss fights.** The vortex dungeons and raids had no enemies (MI-DR-01).
- **Monsters that never attacked.** GameWorld3D's enemy AI returns before any strike when `npcsVisible` is false
  (`if (!npcsVisible || !enemy.group.visible)`), and `npcsVisibleRef` starts true only in Wolfveil and the lunar cave. The
  owner's monsters (`ownerMonster`) are always drawn, so on the atlas, and the Mossburn cave's Lycanthrope, stood and took
  hits unless `=` was pressed; their HP bars were hidden the same way.
- **The Abyssal Dungeon had no exit** but the Escape menu (`canExit: () => false`).

## 2. What now exists

- `encounters/bossAttackPatterns.mjs` (pure): shapes (`circle`, `ring`, `cone`, `line`) and `shapeContains` (padded by
  the player's 0.35 m), `planAttack` (a roster move placed in the world: aimed at the player, fanned, staggered drops,
  repeat hits, a dash or a leap), `createBossBrain` (dormant → engaged when the player is in the arena → rest/chase/attack
  → returning home and whole again when the player leaves for `leashSeconds` or falls; phases by HP with an opener; never
  the same move twice running when another fits; held inside `arena.bossRadius`), `bossStrikeDamage` (a share of max HP
  × the level-gap multiplier × the boss's damage scale).
- `encounters/dungeonBossRoster.mjs` (pure): the four bosses, their arenas, moves and phases; the four entrance exits;
  `mossburnGuardianDef` (the Mossburn Lycanthrope on the same moves).
- `encounters/dungeonBossEncounter.mjs`: `createDungeonBossEncounter` — for the Basilisk, Wyrm and Lycanthrope an entry of
  the game's enemy list from `spawnOwnerMiniBoss` at the boss's scale, HP and name, marked `isBoss`, `dungeonBoss`,
  `encounterDriven`; walking with the dungeon's `groundAt`/`blocked`; the floor warnings (`createBossTelegraphs`); the
  owner's attack animation per move (`actor.setMode`); its death left to the game's kill and fade, then out of the list.
  For the golden dragon, `createStoryDragonEncounter` (palette `sand`), started when the player walks into the dome or uses
  the sanctum's challenge stone; the sanctum seal `awakened` / `restored`.
- `encounters/dungeonEntranceExit.mjs`: the pillar of light at the arrival; `canExit` once armed (the player has walked
  `arm` metres away), `near` for E.
- `monsters/ownerMiniBosses.mjs`: `OWNER_GIANT_BOSSES.basilisk` (boss-only; `OWNER_MINI_BOSSES` is unchanged), and the
  options `scale`, `hpScale`, `name`, `title`; the handle returns its `actor`. `monsters/ownerMonsterActors.mjs`: the actor
  exposes `setMode`. Both additive.
- `GameWorld3D.jsx` (CRLF kept): the entrance light and `leaveDungeon()` beside `fs2Dungeon`; the player hooks
  `dungeonBossPlayer` / `dungeonBossHitsPlayer` (a blink dodge passes, unhurt while executing, shields first, logged as
  taken, hit reaction, sound); the boss after `setBosses([])`; `update` beside `ownerMonsters`; the exit check
  (`fs2Dungeon.canExit(actor)||dungeonEntrance?.canExit(actor)`), the hints, E (boss use, then the light, then the
  dungeon's uses), the dispose; the AI loop's `encounterDriven` skip after the death handling; `ownerMonster` exempt from
  the `npcsVisible` gate in the AI and the HP bars; the Mossburn hook on `mossburnGuardianDef`.

## 3. Files

New: `src/components/game3d/encounters/{bossAttackPatterns,dungeonBossRoster,dungeonBossEncounter,dungeonEntranceExit}.mjs`,
`tests/game3d-encounters-20261205.test.mjs`, `docs/game3d/ENCOUNTERS_20261205.md` and its pictures
(`docs/game3d/encounters-20261205/`), this record.

Changed: `src/components/game3d/GameWorld3D.jsx`, `src/components/game3d/monsters/ownerMiniBosses.mjs`,
`src/components/game3d/monsters/ownerMonsterActors.mjs`, `tests/game3d-fish-dive-cave.test.mjs` (its Mossburn wiring
assertion follows the new hook), `docs/project-record/FALLEN_SKY_RECORD.md`.

Not touched: the owner-protected bow and dagger systems, the dungeon and raid modules (`worlds/raids/*`,
`worlds/fallenSky2/*` read only; the sanctum's `app.setSealState` is called), `storyDragonEncounter.mjs`,
`ownerSumieDragon.mjs` (an importer checks it against the owner's page, so no new palette), `src/routeTree.gen.ts`,
`src/server.js`, `src/lib/error-capture*.js`.

## 4. Decisions to preserve

- Arenas and homes, from probes of `groundAt`/`blocked` and the drawn floor: Pantheon court (0, −44) r 19, floor 1.35,
  home (0, −33), a monument at its centre; Carved Rotunda (0, −104) r 18, floor 1.65 (1.77 near the centre), home
  (0, −113) facing the ceremonial portal; Abyssal arena (99.5, 179) r 47, floor −8, home (99.5, 190) facing −Z; the
  sanctum dome (0, 175) r 46, z ≥ 121, floor 0.
- `floorLift` / exit `lift`: the drawn floor stands above the walkable height by 0.22–0.26 m in the Pantheon court,
  0.6 m on the sand under the sand-fall, 0.02 m in the rotunda, 0.07–0.08 m in the raids (raycasts of the dungeons'
  meshes). Warnings and lights are drawn that much higher, or they are hidden under the floor.
- Entrance lights: sand (0, 56) r 2.4 under the sand-fall; water (0, 148) r 3.2 on the pool's surface; sanctum
  (2.4, −37.4) r 1.3, 2.9 m behind the arrival (its back wall is at z −39); Abyssal (0, −84) r 2.2. They lead out by the
  dungeon's own exit route (`leaveDungeon`, the same `game3dPortalTravel` source), never back into the pit or whirlpool.
- The dragon keeps the story dragon's level rule (meets the player halfway); the others are fixed at the owner's tiers.
- Openers fire as soon as the player is within their `maxDist`, even closer than their `minDist`.
- Beaten for the visit only (a new visit is a new scene); see the owner page.

## 5. Tests and checks

All on main `eb15ac5` plus this work, with the stand-ins above.

| Command | Result |
|---|---|
| `node --test tests/game3d-encounters-20261205.test.mjs` | 19 / 19 pass (shapes; telegraph meshes match the shapes; planning; each boss's own moves; the brain; each pattern boss in its real dungeon: on its floor, ≥4 hits on a standing player in 30 s, its own moves only, the game's kill, out of the list, no return; the level gap; no hits outside the arena; the dragon wakes, hits, falls, the seal; the challenge stone; each of the four entrance lights walked away from and back into on the dungeon's own floor; the wiring) |
| `tests/game3d-owner-monsters`, `game3d/story/storyDragon`, `fallen-sky-raids`, `fallen-sky-2-vortex`, `atlasVortex`, `atlasSandPit`, `game3d-dragon-hitbox-arena`, `game3d-action-camera` | 9/9, 14/14, 6/6, 7/7, 9/9, 4/4, 10/10, 8/8 |
| `tests/game3d-fish-dive-cave.test.mjs` | 11 / 12; the one failure ("monsters and fish: 3 !== 2") fails the same on main `eb15ac5` |
| every test file that reads `GameWorld3D.jsx`, `ownerMiniBosses` or `ownerMonsterActors` (124 files), main vs branch | the same failures by name on both (sandbox: missing packages and assets); the new file passes |
| ESLint (emulated, above) on every new and changed file | no findings; `GameWorld3D.jsx` has the same 22 messages as on main |

Headless renders (`/home/claude/scratch`, not committed: a page bundling the game's modules with
`tools/fallen-sky-dungeons/build.mjs`): each fight until a move's warning is part-filled; the pictures are in the owner
page. They showed the warnings hidden under the drawn floors (fixed with `floorLift`), the Basilisk's head and the
Lycanthrope's body over the player (smaller scales, longer reach, the pounce lands 2.4 m short) and the sand-fall light
washed out (`renderOrder`, brighter).

## 6. Remaining problems and risks

- Not seen in the game: WebGPU drawing of the warnings (`MeshBasicMaterial`, polygon offset), the real hero's hit
  reactions, HP bars, notices and E hints in the HUD, and the trip out through each light.
- The owner's atlas monster groups now attack (section 1): intended by their runtime's header, but a change in play.
- The pattern bosses walk without the dungeons' wall-sliding of the player (`tryMove` slides on one axis) and are held
  in their arena circle; the Wyrm's water swords fly through walls as in the owner's page.
- The Mossburn guardian has no wall check (`blocked: () => false`), as before; its arena circle keeps it in the sanctum.
