# Hand-back: Fallen Sky maps for every place, ogre camps of five (2026-12-05)

The page for the owner is [`docs/game3d/MAPS_AND_OGRES_20261205.md`](../../game3d/MAPS_AND_OGRES_20261205.md); this record
adds the method, the commands and the counts.

| | |
|---|---|
| Agent | Claude (Anthropic), in a claude.ai cloud session linked to the owner's PC |
| Model | Claude Opus 5.5, model ID `claude-opus-5-5` |
| Session | https://claude.ai/code/session_014yTTuPm5TU9Nwjr1YcdNNK |
| Branch | `claude/maps-ogres-20261205`, started on main `eb15ac5`, moved onto `1999864` (after #745 dungeon bosses, #747 jump travel; no conflict) |
| Workboard claim | `OWNER-20261205-MAPS-OGRES` (`claude-maps-ogres-20261205`) on `coordination/fallen-sky-workboard`, claimed at board commit `b4e88f6c`, read back before the first edit |
| Session tools | Node v22.23.5, esbuild and Playwright with Chrome found on the machine, sharp (a dev dependency of the repository; linked for the render). Package installs are off: three.js 0.171 and three-mesh-bvh were copied from the owner's local checkout (`node_modules`, not committed). ESLint not available |

```
Project / feature:            Fallen Sky, Game 3D. In-game map (minimap and full map) for the atlas, the four sky
                              lands, the Sand-Fall Cavern, the Whirlpool Grotto, the Mossburn cave and the two raids;
                              live monster dots; the crazed ogre camps as groups of five with mixed levels; lower ogre
                              poly count. Owner request, no backlog ID.
Branch / head commit / PR:    claude/maps-ogres-20261205 on main eb15ac5; draft PR (number in the workboard claim).
Approved:                     the owner's requests 2026-12-05 21:03, 21:10 (the goblins are atlasOgreCamps.mjs) and
                              21:17 (reduce their poly count). The map's look and marker rules are this session's
                              picks (MI-MAP-01, MI-MAP-02 on the owner page).
Left incomplete:              no live check in /gameview (WebGPU, the real ogre FBX). ESLint not run.
Next step:                    the owner's check in /gameview: M and the minimap on the atlas, up a vortex, in the cave,
                              in both vortex dungeons and both raids; ogre camps of five with mixed levels.
Unresolved dependencies:      none. OWNER-20261205-BOSSES-SKY-MOBS (claude-bosses-sky-mobs-20261205) adds bosses and
                              mobs to the dungeons, raids and sky lands; they reach these maps through GameWorld3D's
                              enemy list, no file of its encounters/ folder is read or edited here.
```

## 1. How the map is chosen

`hud/fallenSkyMapLayouts.mjs` `fallenSkyMapFor(region, {x, y, z})`:
- a vortex dungeon or raid region: its own map (the manifest's `region` field, which the render script reads from
  `vortexTravel.mjs` and `raidRegions.mjs`);
- the Fallen Sky world region: the Mossburn cave or a sky land when the point is inside its bounds, its height is
  between its floor low −12 m and floor high +45 m, and its zone grid has a floor in that cell or a neighbour; otherwise
  the atlas. The player's height reaches the HUD through `hud/fallenSkyLiveMapStore.mjs` (the position store has no y).

## 2. The pictures

`scripts/render-fallen-sky-maps.mjs` builds each place in Node with the game's own modules (a canvas stub that keeps the
average colour painted on each canvas, so textured pages keep their tint) and rasterises triangles top down:
- atlas: `createOwnerAtlasRuntime`; every non-instanced visible mesh within 28 m of the terrain, highest surface; the
  instanced trees and bushes as crowns; 2 m a pixel;
- dungeons, raids, the cave, the sky lands: the place's floor sampler (`groundAt` / `sample` / the cave's
  `getPlayerGroundY` inside its field), flood-filled from the entrance, the way out and the districts with a step and
  slope limit; surfaces within −1.2 m … +2.0 m of that floor; rock where there is no reachable floor;
- zone names sampled from each place's own `zoneName` (the sky lands: nearest district; the Sand-Fall Cavern: the names
  its page gives in its comments).

Run on this branch: 10 maps, 52.8 s; pictures 8–135 KB each (WebP through sharp; PNG if sharp is missing), 452 KB in all.

## 3. Files

- New: `hud/fallenSkyMapLayouts.mjs`, `hud/fallenSkyMapManifest.mjs` (generated), `hud/fallenSkyLiveMapStore.mjs`,
  `hud/FallenSkyMinimap.jsx`, `monsters/lowPolySkinned.mjs`, `scripts/render-fallen-sky-maps.mjs`,
  `public/game3d/maps/fallen-sky-*-v1.webp` (10), `tests/game3d-maps-ogres-20261205.test.mjs`, the owner page and its
  pictures, this record.
- Changed: `hud/AXEWorldMapOverlay.jsx` (a Fallen Sky branch: picture, zone labels, live dots, level badges; the
  projection goes through `projectOnScale`), `hud/worldMapData.js` (`getMapScale`, `projectMapPosition`,
  `getMapMarkers`, `getMapZone` take the player's position for Fallen Sky regions; other regions unchanged),
  `hud/JadeSoulHUD.jsx` (minimap), `hud/HUDCompassStrip.jsx` (markers by position), `monsters/atlasOgreCamps.mjs`,
  `wolfveil/WolfveilZombieHordeRuntime.js` (additive: a record's own `name` and `tier`, a `simplify` option),
  `GameWorld3D.jsx` (CRLF kept: two imports, the live map publish every 250 ms next to Wolfveil's, its clear, the ogre
  horde's `simplify`). Protected bow and dagger sections untouched.

## 4. Decisions to preserve

- The atlas ogres carry `ownerMonster: { species: 'crazedOgre', groupId }` (the horde runtime's new `ownerMonster`
  option). GameWorld3D's three `npcsVisible` gates (draw, AI strike, HP bar) exempt `enemy.ownerMonster`; without it
  the ogres were spawned hidden and passive on the atlas, where `=` is off by default. This is why the owner saw none.
- The ogre chief is camp level +2 and `elite`; the others +1, 0, −1, −2 (never below 1); camps of exactly five.
- The simplifier only folds vertices into neighbours (no new vertex), never a seam, border or material-edge vertex.
- Live dots skip monsters more than 60 m above or below the player (the ground's monsters do not show on a sky land).

## 5. Tests

- `node --test tests/game3d-maps-ogres-20261205.test.mjs tests/game3d-owner-monsters.test.mjs tests/game3d-encounters-20261205.test.mjs`: 38/38.
- `node --test tests/*.test.mjs`: main `1999864` 3078 tests, 221 fail; branch 3088 tests, 221 fail; the same failures
  by name (none new; the missing packages and GLB clips cause them on both). Also on `eb15ac5`: 220 and 220, the same.
- esbuild parses every changed file. A browser harness (esbuild bundle of `AXEWorldMapOverlay` and
  `FallenSkyMinimap`, React 19, headless Chrome) drew the atlas, a sky land, the cave, the grotto and the Golden Dragon
  Sanctum with test monsters; no page error.
- Simplifier: a skinned capped cylinder 5,856 → 1,756 triangles, every output vertex one of the input's, bounds kept;
  a 33,620-triangle body in 0.31 s.
- NOT RUN: the game in `/gameview`, the real ogre FBX through the simplifier, ESLint.

## 6. Remaining problems

- The Whirlpool Grotto's exit staircase is steeper than the flood fill's step, so its top landing shows detached.
- Zone labels can overlap in small places (the cave's hall and treasury) at 100 % zoom.
- The simplifier runs on the main thread when the ogres' file loads (about 0.3 s for 30,000 triangles).
