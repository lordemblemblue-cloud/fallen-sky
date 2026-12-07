# Hand-back: map direction, map teleports, sky land fixes and bosses, even kill XP, more groups, quieter steps, spell detail (Claude, 2026-12-07)

## Project / feature
Fallen Sky Game 3D, owner atlas. The owner's request, 2026-12-07 16:33 EST, minus the dodge/combo/montage parts, which
are separate (claim OWNER-20261207-DODGE-MONTAGE, protected scope). Board claim: OWNER-20261207-WORLD-FIXES. Owner
page: `docs/game3d/OWNER_FIXES_20261207.md`.

## Completed
- **Map arrows** (`hud/mapHeading.mjs`, new).
  - The world publishes `heading` (the body's facing: atan2 of its local +z) in `setPlayerPosition`.
  - `mapArrowDegrees` uses it, falling back to the camera's forward (yaw + π). Both maps are +z up.
  - The old `rotate(yaw)` drew the arrow along the camera's back.
  - Used in `FallenSkyMinimap.jsx` and `AXEWorldMapOverlay.jsx`.
- **Map teleports** (`death/mapTeleport.mjs`, new).
  - The points are `ATLAS_RESPAWN_POINTS` (74), all unlocked (`MAP_TELEPORT_RULES.unlockAll`; the per-point flag is
    kept). The list puts the town first, then places, then wayshrines; duplicates get their distance and direction
    from the town.
  - `mapTeleportRefusal`: ready, atlas, known point, unlocked, alive, not in the cave, not on a coaster, not mounted,
    3 s cooldown.
  - `requestMapTeleport` sends a window event and waits for the answer.
  - In GameWorld3D, `onMapTeleport` looks the id up in the registry (never a position from the page) and lands with
    `atlasRespawnLanding`. It resets click-to-move, keys, swim, glide and air walk, then publishes the new position.
  - The map overlay gets ⟡ markers on the atlas, a "Teleports" filter, "Teleport here" in the details panel, and a
    Teleport list (atlas and sky lands).
- **Sky land features** (`skylands/skylandFeatures.mjs`).
  - `find()` skips a land unless `standingOn` it (the floor within 8 m); a waystone is checked before Aethelgard's time
    prompt.
  - This fixes Aethelgard's waystones (blocked by "The sundial is still") and Cloudborne's (hijacked by Aethelgard's
    sundial 470 m below, whose check ignored height).
  - Audited against the real island builds:
    - coasters: no re-board loop;
    - relics: 7/7 reachable;
    - sky relics: 6/6 reachable;
    - waystones now chain 7, 5, 4 and 8 districts.
- **Sky land bosses.**
  - `encounters/skylandBossRoster.mjs` (pure, page coordinates):
    - Dread Captain (captain, giant 2.1×, L28, Aethelgard Sovereign's Crucible);
    - Ice Golem (golem 1.35×, L36, Kazehana Halo Crucible);
    - Sand Basilisk (SAND_BASILISK's moves, 2.3×, L32, Sirocco crater);
    - Aetherion (three phases, L40, Cloudborne Northern Citadel Arena).
  - The arena centres are the flattest 26 m circle near each arena's middle.
  - `encounters/skylandBosses.mjs`:
    - a boss is brought in on its land within 170 m (and 70 m of height) and released beyond 260 m;
    - `createDungeonBossEncounter` with the land's own `sample` as the floor and `isRuntimeFootprintBlocked`;
    - `xpTier: 'gateBoss'`; respawn after 600 s;
    - Cloudborne's `cloudborne-sentinel` mesh is hidden while Aetherion is out or beaten.
  - `monsters/aetherionSentinel.mjs` (new): an actor in the owner-monster actor shape, from the page's design. Its core
    is the hitbox; the orbit sits outside it; modes are hover, slam, beam and storm.
  - `ownerMiniBosses.mjs`: `OWNER_SKY_BOSSES` (captain, aetherion); `def.makeActor` for a custom model.
  - GameWorld3D creates the bosses lazily on the first frame (after every hook exists), updates them after the
    sky-feature update, and disposes them.
- **Kill XP** (`killExperience.mjs`, new, pure, curve injected).
  - Base = ceil(xpForLevel(monster level) / 10), times the tier in kills: normal 1, champion 2, elite 3, miniBoss 8,
    caveBoss 15, gateBoss 25, worldBoss 60.
  - Level gap: +10% per level above, capped at +50%; 3 levels' grace below, then −15% per level, down to 10%.
  - `xpReward === 0` still gives 0.
  - Used in `defeatEnemyByPlayer`, the execution bonus, `companionAbilityHandler.jsx` and `legacyTargetedAbilities.jsx`.
- **More groups.** `OWNER_MONSTER_PLACEMENT` spacing 150 → 105 and maxGroups 34 → 64 (64 planned, 380 monsters);
  `OWNER_MONSTER_RUNTIME.maxActive` 28 → 40. Group ids 01–34 are unchanged, since the greedy pick order is the same.
  Ogre camps: 16.
- **Footsteps.** `NATURE_STEP_GAIN` 1.8 → 1.08 and `NATURE_WADE_GAIN` 0.6 (−40%).
- **Spells** (`skills/magic/vfx/`): `SPELL_DETAIL` = { geometry 3, lightning 3, texture 2, particles 3 }.
  - **Shapes:**
    - curve segments ×3: rings, spheres, cylinders and cones of 8+ sides, tori, tubes, plus heightSegments;
    - platonic shapes one more detail level;
    - silhouette cones and cylinders 18-sided; brush and judgment planes segmented.
    - The blades' 4 sides are kept, because they are their profile.
  - **Builders:**
    - `refineLightning`: coarse jags kept, k−1 points between with 0.22× jitter;
    - the crescent has 120 segments;
    - `Ribbon` draws a Catmull-Rom curve with `subdivide` drawn points per span (lightning ribbons use 1);
    - `ParticleField` emits 2 finer companions per particle (capacity ×3).
  - **Textures:** canvas textures are drawn at 2× (`g.scale`), and the sigil, portal, smoke, brush, swirl and column
    textures get extra fine detail.
  - **Measured over 76 spells:** median 5.0× the triangles; the lowest is 2.92× (Familiar, which is mostly particles);
    the peak is 48.6k (Paralyze).

## Evidence
- `tests/game3d-owner-fixes-20261207.test.mjs`: 8/8. It covers:
  - the arrow against the camera basis;
  - the teleport rules and the event round trip;
  - waystone chains on the real lands;
  - all four bosses on the real lands: wake, own moves, phases, death, respawn and release;
  - kills per level at levels 1–150; the tiers; the gap; the wolf equal to the ogre;
  - the group count and spacing; the step gains; the spell detail (particles, ribbons, lightning, segments, textures).
- Updated for the owner's new numbers: `game3d-owner-monsters` (64 groups, 105 m, own-group filtering when two come in)
  and `game3d-executions` (the XP line).
- **Related suites** (32 files that read the changed code): the only failures not on main were those 3 assertions,
  now updated. The other 26 failures are on main too (c6d365d).
- **Chromium:**
  - the world map and minimap built with esbuild: 74 teleport rows, 74 markers;
  - both arrows at 90° for an eastward heading;
  - "Teleport here" sent `atlas-start` and closed the map;
  - no console errors.
- **ESLint** (emulated repo rules): clean on new and changed files, except two older unused-variable warnings in the
  ability handlers; GameWorld3D 22 before and after.
- **NOT played live** in the full game.

## Next step
Owner, in /gameview:
- Open the map and teleport to a few points.
- Fly up to each sky land: use its waystones, then walk into its boss arena.
- Watch the XP bar on a few kills, and cast a few spells.
- Then answer the open dodge PR.

## Files
New:
- `hud/mapHeading.mjs`, `death/mapTeleport.mjs`, `killExperience.mjs`
- `encounters/skylandBossRoster.mjs`, `encounters/skylandBosses.mjs`, `monsters/aetherionSentinel.mjs`
- `tests/game3d-owner-fixes-20261207.test.mjs`
- docs: `docs/game3d/OWNER_FIXES_20261207.md`, `docs/game3d/owner-fixes-20261207/world-map-teleport.png`, and this
  file

Changed:
- `GameWorld3D.jsx` (shared)
- `hud/FallenSkyMinimap.jsx`, `hud/AXEWorldMapOverlay.jsx` (+ .css)
- `skylands/skylandFeatures.mjs`
- `monsters/ownerMiniBosses.mjs`, `ownerMonsterRoster.mjs`, `ownerMonsterRuntime.mjs`
- `companionAbilityHandler.jsx`, `legacyTargetedAbilities.jsx`
- `audio/natureSoundscape.mjs`
- `skills/magic/vfx/spellVfxKit.mjs`, `spellVfxRecipes.mjs`, `spellVfxForged.mjs`
- `tests/game3d-owner-monsters.test.mjs`, `tests/game3d-executions.test.mjs`
- `docs/project-record/FALLEN_SKY_RECORD.md`
