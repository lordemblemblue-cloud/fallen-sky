# Fallen Sky maps for every place, and the ogre camps of five (2026-12-05)

## What the owner asked (2026-12-05, 21:03–21:17 EST)

> "It seems like the map isn't updated. There should be a map layout for each particular dungeon. Also, a map layout
> for the Fallen Sky Open Explore area, and even a map layout for when you go in the sky and you land on the Skyland
> territory ... make sure that we have the proper monsters that are supposed to be spawned there ... The map that had
> the goblins on it. I want you to bring those back so that way they can spawn. I say groups of 5 should be enough.
> Different levels, etc."

The "goblins" are the crazed ogre camps (`monsters/atlasOgreCamps.mjs`, owner's answer 21:10). At 21:17: "if you can
reduce their poly count as well".

Before this change, every Fallen Sky place fell back to another map: the full map (M) said "Wolfveil Valley" and drew
nothing of the atlas; the round minimap was an empty grid; the compass strip pointed at the old Wolfveil quest givers.

## What the player sees now

![The ten map layouts](maps-ogres-20261205/map-layouts.webp)

| Place | Map | Where it comes from |
|---|---|---|
| Fallen Sky open world (the atlas) | terrain, snow, desert, forests, river, lake, sea, roads, towns | the atlas runtime as the game builds it |
| Aethelgard, Kazehana Celestia, Sirocco Solis, Cloudborne (the four sky lands) | each land's floors, bridges and districts | each land as the game hangs it over the map |
| Sand-Fall Cavern, Whirlpool Grotto | the floor that can be walked from the entrance and the way out, with the zones | each dungeon's own floor and zone code |
| Mossburn Cave | the loop of passages, the chambers and the boss sanctum | the cave page's own floor and zone code |
| Golden Dragon Sanctum, Abyssal Dungeon (raids) | the rooms and passages, the eleven / thirteen zones | each raid's own floor and zone code |

- **The map follows the player.** On the ground it is the atlas; up a wind vortex on a sky land it is that land; in the
  Mossburn cave it is the cave (both by height and by the place's own floors); in a vortex dungeon or a raid it is that
  dungeon or raid. The minimap (top left) and the full map (M) both change by themselves.
- **The full map (M)** shows the place from above, the zone names, where you come in and go out, and the name of where
  you stand. On the atlas: the towns, the four wind vortices with the sky land each leads to, the sand pit, the sea
  whirlpool and the Mossburn cave mouth (the ways into the dungeons), where the dungeons let you out, and the Sand Dragon's
  arena. The forty-odd named places of the atlas come in from 140 % zoom.
- **Monsters on the map.** Every monster group and ogre camp of the atlas is a ring with its level in it; clicking one
  says how many, which kinds and the level range. Every living monster near the player is a red dot (a boss or mini-boss
  a larger one), on every map: the atlas, the sky lands, the cave, the dungeons and the raids. The dots come from the
  game's own enemy list, so the bosses and mobs that `OWNER-20261205-BOSSES-SKY-MOBS` (another session, working now)
  puts in the dungeons, raids and sky lands appear on these maps without another change.
- **The compass strip** points at the vortices and the dungeon entrances on the atlas (no longer at Wolfveil's people).

| The atlas | A sky land |
|---|---|
| ![Atlas](maps-ogres-20261205/world-map-atlas.webp) | ![Kazehana Celestia](maps-ogres-20261205/world-map-skyland-snow.webp) |
| **The Mossburn cave** | **The Golden Dragon Sanctum** |
| ![Mossburn Cave](maps-ogres-20261205/world-map-cave.webp) | ![Golden Dragon Sanctum](maps-ogres-20261205/world-map-raid-gold.webp) |

(Screenshots of the map dialog in headless Chrome with test monsters; the round minimap is drawn over the corner.)

## The ogre camps ("goblins")

- **Why they could not be seen:** the camps were spawned on the atlas, but the game hides and pacifies every old-style
  enemy while the `=` toggle is off, and it is off everywhere but Wolfveil and the lunar cave. The ogres came from
  the first map's horde, so they were hidden with the old stand-in creatures. They are now marked as the owner's
  monsters, like the BestiaryForge and Phantom Legion groups: always drawn, with health bars, and they fight.
- **Groups of five**, each a chief and four ogres. Before: five to seven.
- **Different levels:** no two ogres of a camp share a level. The chief is two levels over the camp and an elite (more
  HP and XP); the others are one over, the camp's level, one under and two under. The camp's level grows with the
  distance from the start (8 near Wolfveil Town, past 30 at the edges), as for the other monster groups.
- **More camps:** 16 camps, 80 ogres (were 10 camps, 60 ogres), on the green country, apart from each other, from the
  monster groups, the towns, the start, the dragon arena and the cave mouth.
- Names on their health bars: "Crazed Ogre Chief · Ogre Camp 7", "Crazed Ogre · Ogre Camp 7".
- **Lower poly count:** the horde's mesh is simplified once when it loads, to 40 % of its triangles (never below 2,500),
  before any ogre is cloned; every clone shares it. Every vertex that is left is one of the file's own, with its skin
  weights, so the six animations play as before; seams, borders and material edges are kept. Wolfveil's own horde is
  not touched.

## Not changed

- Wolfveil, the Lunar Cave and the Moonfall maps are as they were.
- No monster is added to a dungeon, raid or sky land here: that is `OWNER-20261205-BOSSES-SKY-MOBS`.
- The owner-protected bow and dagger systems.

## Re-making the pictures

When a place changes, re-run `node scripts/render-fallen-sky-maps.mjs` (about a minute; `--only atlas,skyland-snow` for
some). It builds each place in Node as the game does and writes `public/game3d/maps/fallen-sky-*-v1.webp` and
`src/components/game3d/hud/fallenSkyMapManifest.mjs`. Hand-back: [`20261205-claude-maps-ogres.md`](../project-record/handoffs/20261205-claude-maps-ogres.md).

## For the owner

- **MI-MAP-01:** should the atlas map show the monster groups before the player has been near them (now: always)?
- **MI-MAP-02:** the forty-odd named places of the atlas show from 140 % zoom; towns always. Different?
