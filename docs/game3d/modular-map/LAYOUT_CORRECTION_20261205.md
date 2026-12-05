# Atlas layout correction (owner request, 2026-12-05)

Owner, 2026-12-05 07:03 EST (re-sent 12:00 EST), with 13 screenshots and 7 studio pages:
structures that are "flat ... surfaces, no design interior ... badly poorly placed", "green rocks that are
moving", "houses that are incomplete or floating in the air", "things blocking the road", a road that
"just doesn't look natural", the bamboo area, three upgraded sky lands and a new sky area with its vortex,
"none of the skylands ... close to each other".

The owner's pages are kept as sent in `layout-correction-20261205/sources/`. Their code is copied into the
game, as written, by `tools/fallen-sky-atlas/layout-correction/import-owner-pages.mjs` (re-run it when a
page changes; `--check` tells whether the game's copies are in step, and a test runs it).

## 1. What was wrong, and where it came from

| In the screenshots | Source |
|---|---|
| Flat boxes, slabs, pyramid roofs, three-stone gates, discs; floating or buried at one end; on the roads | The atlas page's stand-in kit at its 45 map sites. Each site is one rigid group set at the height of its centre, so on a slope one end hangs and the other is buried. 525 pieces were drawn at 38 sites. |
| Green rocks that move | The page's bushes: plain 20-sided balls with a wind hook (316). |
| Bamboo | 160 bare 9.5 m sticks at the Bamboo Slope (MAP39). |
| Things on the road | Site pieces lying across roads (Border Town, Neutral Hall, Lunar Vault, Lunar Spring, Mine Refuge, Overlap Sanctuary, Family Homes, Woodland Crypt, Village Mill); two 10 m lane pieces of the site kit that RoadForge turned into roads leading nowhere. |
| Unnatural road | Ruled straight edges, a 30 m bare strip either side, roads ending in a square cut. |

## 2. What was done

- **Stand-ins removed** at the 38 sites that are not the owner's finished designs (412 pieces). Kept: the
  megalith ruins of the Woodland Shrine (MAP24, built stone by stone on the ground) and the page's trees.
  Untouched: the three gated towns and the Lunar Clearing sanctum. The page's data (45 maps, their quests)
  is unchanged, for the quests still to be built there.
- **Homesteads** (the owner's three-biome page, one 18 x 16 m house in forest, desert and winter versions,
  each with its interior): 15 stand where the page had a house, store, clinic, guardhouse or pavilion, in
  the version of their ground (10 forest, 5 desert). Each stands on the flattest fit ground within 40 m of
  the page's position, clear of roads and water, door to the nearest road, on a foundation cut to its own
  ground (no corner in the air), with extra porch treads where the ground falls away. Floors and the
  page's five wall boxes are in the game: you walk in through the door; the walls stop you.
- **Bushes**: every bush on the map is one of the owner's seven bush-studio species, by ground: five
  forest species in thickets, frostberry on snow, agave and sage on dry ground (2,469 in all, the
  page's own 316 replaced one for one among them). The nearest eight are drawn in the page's full version, the rest in its
  game version. No wind hook: nothing swims.
- **Bamboo**: the 160 sticks are clumps of five jointed culms with leaf sprays. *A stand-in made here,
  not the owner's design* (request MI-LC-05).
- **Chapter 1's merchant** stood in the lake under the bridge's east railing; he stands on the deck now,
  with a covered cart against the curb (*stand-in*, MI-LC-05). 2.75 m of deck stays free beside the cart.
- **Roads**: nothing of a cleared site stands on a road (every road is walked end to end in the tests);
  the edges are broken by ground-coloured tongues, dirt aprons and gravel; grass, flowers, pebbles and
  bushes grow up to the edge; a road that stops in open country fades out with loose dirt beyond.
- **Cleared sites** are open land again for the light planting (low-poly trees, bushes, flowers, grass);
  each house keeps a 15.5 m yard clear.

## 3. Sky lands

| Vortex | Was | Now | Hangs at | Size |
|---|---|---|---|---|
| grass (-145, 195) | Aethelgard (1 island) | **Aethelgard 3x**, 7 islands, 10 streams of floating time | centre (200, 200), y 125 | 520 x 600 m |
| snow (-514, 705) | Kazehana (1 district) | **Kazehana Celestia**, 5 districts, viaducts, 2 coasters | centre (-590, 250), y 272, turned | 720 x 760 m |
| sand (645, -265) | Sirocco (1 district) | **Sirocco Solis**, 4 districts, causeways, 2 coasters | centre (690, -650), y 130, turned | 560 x 620 m |
| ocean (915, 165) | (lifted to nothing) | **Cloudborne**, the new 1500 x 1500 island | centre (0, 165), y 592, turned | 1,400 m + cloud bank |

- **Not close, not in each other's way**: the three lower lands are at least 150 m apart in plan, each at
  least 25 m above the ground under it, and no vortex column passes within 100 m of another land's rock.
  Cloudborne is too big to stand apart from anything on a 2 km map (its own arrival platform is 810 m from
  its middle), so it is above all three, with at least 100 m of air between it, rock or cloud, and any
  roof under it.
- **The new vortex**: a vortex at the start is not possible with this island: with its arrival platform
  over the start, half the island would hang outside the map. The owner's other choice is taken ("put it
  somewhere where there's one already there"): the ocean vortex, whose column used to lead nowhere. The
  island's own cloud causeway faces east, so the page's arrival platform is where the column lets you off.
  Cloudborne is over the middle of the map and is in view from the start (picture 10).
- **Flight**: each column lifts the player to above its landing (Cloudborne's at 30 m/s, the others at
  16 m/s); a straight glide lands within a metre of the landing on every land (tested with the game's own
  glide solver).
- **As the pages are, and what differs**: each land is its page's own code. The page's renderer, camera,
  lights, explorer and UI are left out; its world motion (snow and dust drifting, vanes, shards, falling
  water, the solar eye, time streams, relics) runs. What a page drew with its own GLSL is drawn with the
  game's materials, because the game's default renderer (WebGPU) does not run GLSL: Aethelgard's grass
  (the page's colours, without the wind bend), its time-stream ribbons (the page's thread and rune
  pattern, without the flowing animation; the shards still flow along them) and its motes; the whole
  Cloudborne island (the page's own triangles and colours, lit by the game). The pages' tree wind hook is
  off (the WebGPU renderer never ran it). The Cloudborne sentinel and relics are drawn and move, but are
  not yet a fight or collectibles.
- **Cost**: the pages build 1,700 to 2,800 separate meshes each; here static pieces are merged by material
  in 260 m squares and moving pieces drawn in batches: Aethelgard 118 draw calls, Kazehana 170, Sirocco
  113, Cloudborne 6. Cloudborne is always loaded; the others load within 240 m of their column and stay
  loaded while the player is on or near them. Building a land takes 0.3 to 1.4 s on load (a hitch when the
  player nears a column).
- The Fallen Sky 2 map (`?fallenSkyMap=fs2`) keeps its own three islands.

## 4. Pictures

`layout-correction-20261205/pictures/`: 01 the owner's screenshots; 02-03 the 38 sites before and after;
04-05 homesteads at the house sites, outside and inside; 06 bush species; 07 bridge cart, bamboo, road;
08-09 road edges and road ends; 10 the sky lands over the map; 11 Aethelgard; 12 Kazehana, Sirocco,
Cloudborne. Software-GL renders under a plain sun: for layout, not the game's own look.

## 5. Requests for missing information

**MI-LC-01 Winter lodge**
- Project: Fallen Sky. Feature: atlas layout correction, homesteads.
- Completed: the winter version is imported and works; 15 houses stand at the page's house sites.
- Missing: where a winter homestead should stand. No house site of the atlas page lies on snow; the only
  snow settlement is Frostgate Timber Town, a finished design.
- Why: houses are placed only where the page has a dwelling; a new place would be a guess.
- Questions: Should winter lodges stand somewhere (which map, how many)? Or does the snow get none?
- Files: none. Other systems: quests planned on snow maps (MAP18-MAP20, MAP43).
- Can continue without it: yes, everything else.

**MI-LC-02 Siege City (MAP04)**
- Feature: map sites. Completed: its stand-ins (a charred district) are removed; the road gap stays.
- Missing: what the siege city should look like. A homestead is not a burnt city.
- Questions: Is there a design for MAP04 (the MAP04 claim on the workboard planned one)? Until then, leave it open ground?
- Can continue without it: yes.

**MI-LC-03 Designs for the cleared story sites**
- Feature: map sites. Completed: 38 sites cleared; 9 with homesteads; MAP24 keeps its ruins.
- Missing: designs for the other 28 sites (shrines, halls, observatory, forge, vaults, caves, mill, ...).
  The quests on 41 of 45 maps will need places there.
- Questions: Which studio pages go to which sites, and in what order of priority?
- Can continue without it: yes; each site is open land until then.

**MI-LC-04 Golden Dragon Sanctum**
- Feature: sky lands / dungeons. Completed: the page is kept in `sources/` and not placed.
- Missing: where its entrance goes and how it is reached (it is a cave dungeon, not a sky land).
- Questions: Which map holds its cave entrance? Does it replace the earlier unplaced sanctum source?
- Can continue without it: yes.

**MI-LC-05 Merchant's cart and bamboo**
- Feature: map sites. Completed: stand-ins made here (flagged in `layout/atlasStandIns.mjs`).
- Missing: the owner's own designs.
- Questions: Send a cart and a bamboo page, or keep the stand-ins?
- Can continue without it: yes.

**MI-LC-06 The Opening Forest Road lies in the lake**
- Feature: MAP02 / chapter M01. Completed: the merchant stands on the bridge deck; the road start and
  the clearing are unchanged.
- Missing: the atlas page puts the Opening Forest Road (MAP02) in the lake, so the opening chapter is
  played on a bridge, which may not be what the story means by a "forest road".
- Questions: Keep chapter 1 on the bridge, or move MAP02 (and the chapter's places) onto land?
- Can continue without it: yes.
