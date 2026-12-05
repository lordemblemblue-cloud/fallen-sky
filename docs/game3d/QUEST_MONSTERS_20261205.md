# Dragon quest hitbox and arena, drop review, monsters and mini-bosses (2026-12-05)

Owner request, Sat 2026-12-05 14:13 EST:
- Dragon quest:
  - It is hard to lock on to the dragon, and hits miss even when aimed at it.
  - Check the bow and dagger hitboxes: no latency, and the whole body is the hitbox.
  - In the quest, unload the entire map so only the altar is loaded, with a shade around the altar area.
  - Do the same for every quest that fights this dragon.
- Review the equipment and enchantment system: enough pieces of common and rare, and a good drop system with a % chance.
- Add monsters to the map from the owner's pages, at most about 5 in a group (maybe for quests).
- Add mini-bosses for the dungeons.

Owner's answers:
- Do it all here.
- Mini-bosses: "Build them ready to drop in".
- Mini-bosses: the Abyssal Leviathan Wyrm, the Spirit Shadow Lycanthrope and a BestiaryForge pick. No name was given for the pick, so the Crystalline Ice Golem was chosen, as a giant. See MI-QM-03.

## 1. Dragon hitbox, lock-on and delay

**Cause.** The story dragon's hit body was one small invisible box at the spine node nearest the player. The bow refreshed its bounds only every 750 ms. Arrows at the head, wings or tail flew through, and a moving dragon was hit late.

**Fix (`combat/bodyHitVolumes.mjs`).** A large target offers `getBodyVolumes()`, a set of world spheres in its pose at the moment of the check.
- The story dragon covers 26 spine nodes, the head and snout, both wings (bones and membrane) and four legs, about 190 spheres.
- They are rebuilt when the dragon moves, and never older than 8 ms.

| Attack | Now |
|---|---|
| Bow shots (`BowCameraAim.selectCameraBowTarget`) | The reticle ray meets any body part; a head part is a headshot |
| Locked bow abilities | Aimed at the nearest part |
| Melee, daggers, skills (`FreeAimCombatTargets.pickForwardCombatTargets`) | Land when any part in reach is in front of the hero |
| Magic reach (`magicAim.aimReach`) | Measured to the nearest part |
| Middle-click lock-on (`middleClickHandler`) | Locks when the click passes within 1.2 m of any part |

The protected bow and dagger animation, timing and combos (AGENTS.md) are untouched. Only the target side changed, at the owner's request.

## 2. During a dragon fight, only the arena loads

`story/threads/dragonArenaIsolation.mjs`, wired in `threadsStoryRuntime.mjs`:
- **Trigger:** a story dragon is fighting and the player is within 46 m of its arena.
- **Hidden:** the whole atlas map: terrain, roads, towns, forests, sky lands and water.
- **Drawn instead:**
  - the arena's own ground and roads (a slice of the atlas terrain);
  - the altar, i.e. the Moon Sanctum when the arena is at it;
  - a dark shade: a wall at 46 m that fades upward, and dark ground to the horizon.
- **Back:** 64 m out from the arena, or when the fight ends, the map comes back as it was.
- **Covers all story dragons:** M03 (the Fractured Beast at the Moon Sanctum), the Sand Dragon, the White Dragon and the Ink Dragon. The last two have no sky-island sites yet.
- **Monsters:** the monster groups also leave while the arena is isolated.
- **Collision:** the player walks on the atlas's own collision throughout.

## 3. Equipment, enchant and drop review

**Already in place:**
- Every rarity has all 12 kinds of gear at every level band: 4 weapon families, 6 armor slots, ring and necklace (192 looks).
- Every rarity enchants to 200 %, except the future Mythic (120 %).
- Combine, ascension (every rarity since PR #712) and Ultimate (legendary and heroic).

**Drop chances per kill:**

| Enemy tier | Gear | Armor-pack piece |
|---|---|---|
| Normal | 3.5 % | 1.5 % |
| Elite | 12 % | 6 % |
| Champion | 20 % | 9 % |
| Mini-boss | 32 % | 15 % |
| Boss | 90 % | 35 % |

**Rarity by monster level:**

| Level | Rarities |
|---|---|
| 1–10 | Common |
| 11–44 | Common and Unique |
| 45–55 | Rare joins |
| 56–84 | Rare only |
| 85+ | Elite joins |
| 155 | Legendary joins |

Stronger tiers shift the odds up.

**Fixed:**
- A respawned enemy keeps its id, and the loot dice were seeded by the id only. Each spawn therefore always dropped the same thing, or never dropped. The dice now include which kill it is (`axeKillLootSeed`), and 4000 simulated kills give 3.5 %.
- A defeated story dragon now rolls boss loot.
- The Blacksmith texts still said only Rare and up ascend.

**Not covered by drops (MI-QM-01):** wings (only the legendary Azure Seraph Wings), trinkets, auxiliary gear and costumes.

## 4. The owner's monsters on the atlas map

**Source and import:**
- The models and animations are the owner's pages as written, copied by `tools/owner-monsters/import-owner-monsters.mjs`. The pages are kept in `docs/game3d/monsters/source/`.
- Re-run the importer when a page changes. `--check` fails when the modules are out of date.

**Species:**

| Group | Species |
|---|---|
| Forest | Armored Dire Wolf, Ancient Bone Skeleton, Briarwood Stalker |
| Desert | Dune-Stalker Scorpion, Tomb Guardian Mummy, Sirocco Sand Basilisk |
| Winter | Frostfang Ice Yeti, Glacier Antler Stalker |
| Phantom Legion squad | Dread Captain (leader), Vanguard, Halberdier, Marksman |

**Placement (`monsters/ownerMonsterRoster.mjs`):**
- 18 groups of 2–5 (63 monsters), spread at least 170 m apart over the map and placed by biome.
- Each group has one leader, an elite (the Dread Captain is a champion).
- Level rises with distance from the start (2–40).
- Never in a town, the Moon Sanctum, the start area or the Sand Dragon's arena.
- The same on every client.

**In the game (`monsters/ownerMonsterRuntime.mjs`):**
- Groups are ordinary enemies, so the game's AI, combat, lock-on, XP, gold, loot and kill quests apply.
- Streaming: a group appears within 160 m and goes past 240 m, with at most 24 monsters at once.
- A beaten group comes back after 45 s.
- **Quest hook:** when a whole group is beaten, the window event `ownerMonsterGroupCleared` fires with `{ groupId, name, biome, level, center, species }`.

**Performance:**
- The parts that never move are merged: the wolf goes from 70 pieces to 24 and the yeti from 115 to 30.
- Ordinary monsters cast no shadows.
- The old stand-in creatures, which spawned hidden on the owner's atlas, are no longer spawned there.

## 5. Mini-bosses, ready for the dungeons

`monsters/ownerMiniBosses.mjs`:
- `spawnOwnerMiniBoss({ THREE, scene, enemies, kind, position, level, enemyStatsFor, createCanvas })` returns `{ entry, update(dt, player), dispose() }`.

| Kind | Look | HP × | Suits |
|---|---|---|---|
| `lycanthrope` | Spirit Shadow Lycanthrope × 1.35 | 1.6 | forest and shadow dungeons |
| `wyrm` | Abyssal Leviathan Wyrm × 1.5, its eight water swords fly at the player | 1.8 | water (the Whirlpool Grotto) |
| `golem` | Crystalline Ice Golem × 1.8 | 2.0 | ice and stone halls |

- All three are at the `miniBoss` tier: gear 32 %, armor 15 %, XP 12. They do not respawn.
- Their whole body is the hitbox, and their attack moves play in turn.
- Placing them in the dungeons is for the dungeons' session (OWNER-20261205-DUNGEONS-RAIDS), whose files were not touched.

## 6. Tests

- `tests/game3d-dragon-hitbox-arena.test.mjs`: body volumes; every part reachable by melee, bow and magic; no stale pose; the arena isolation.
- `tests/game3d-drop-review-20261205.test.mjs`: per-kill dice at 3.5 %; 12 kinds per band; the tier order; enchant 200 %; dragon loot.
- `tests/game3d-owner-monsters.test.mjs`: importer up to date; every species builds, animates and falls; groups; runtime; mini-bosses; the game world wiring.
- 98 related test files compared with main: the same 61 failing subtests as on main, and no new failures.

## 7. NOT RUN

- `npm run lint` and `npm run build`: no package installs here. An approximate ESLint on the hand-written files found no new errors.
- The live game: the monsters were drawn in headless Chrome (WebGL) in every mode, but not in the game's WebGPU renderer, and the dragon fight was not played.

## 8. Requests to the owner

- **MI-QM-01:** should wings, trinkets, auxiliary gear and costumes drop from monsters? If so, at which rarities?
- **MI-QM-02:** should a beaten monster group start a quest? `ownerMonsterGroupCleared` is ready for one.
- **MI-QM-03:** the BestiaryForge mini-boss pick was not named; the Crystalline Ice Golem was used. Change it if you want another.
- **MI-QM-04:** are the drop chances right? 3.5 % for gear from an ordinary monster means about one piece per 6 groups of five.
