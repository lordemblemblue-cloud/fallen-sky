# Regional atlas monster progression — 2026-12-08

Project / feature: Fallen Sky, atlas mob level and spawn distribution.
Branch: chatgpt/atlas-regional-level200-20261208.
Approved: owner requested distinct geographic level bands through level 200 and authorized additional spawn locations.
Completed on branch: five fixed, non-overlapping difficulty regions (central 3–29; south 30–69; east 70–110; north 111–150; west 151–200). The particular boundaries and directions are implementation choices subject to owner review. Default planner yields 88 regular groups and 20 five-ogre camps, up from 64 and 16. Ogre members stay within their camp's region and use fixed regional attack stats instead of the legacy Wolfveil level-60 attack restriction. Existing XP scaling and skill bonus cap retained. Existing exclusion checks and active enemy budgets unchanged. No terrain or story changes.
Files: src/components/game3d/monsters/ownerMonsterRoster.mjs, atlasOgreCamps.mjs; src/components/game3d/GameWorld3D.jsx (one attack-derivation condition); tests/game3d/atlasMobLevel50.test.mjs.
Evidence: four focused test groups evaluated with an in-memory JavaScript harness using retrieved branch modules and actual biome and isolated-zone functions; 7,238 assertions passed. The default planned regular group distribution is central 12, south 28, east 17, north 20, west 11. Ogre camps: central 0, south 8, east 2, north 5, west 5. Six regular groups level 55–65. Five regular groups level 95–105. Highest planned mob group level 200.
Left incomplete: full Node/CI, production build, live ground-placement validation, frame pacing, actual multiplayer/loot and combat balance checks. No map UI region labels added. No deployment or merge requested in this handoff; submit draft for review. Planned locations may be rejected by the runtime ground safety checks.
Next step: run full regression and browser checks, verify real encounters and rewards at level 57, 80–110 and 200, review boundaries and map labels with owner.
Assets required: none; uses existing mobs.
