# Owner fixes, 2026-12-07: map direction, map teleports, sky lands and their bosses, even XP, more monsters, quieter steps, detailed spells

Your request (16:33 EST), in parts: "The map, it doesn't show the correct direction you're traveling in. You also need to
have teleport points ... from your map ... we can just unlock all of them. I noticed that some features on the floating
islands aren't working properly ... some of the floating islands are supposed to have bosses ... the experience given
out by the monsters aren't actually even out correctly. And we need to have more monsters on the map ... when you're
walking or running, it's a little too loud ... at least 30% ... the spells ... poly count ... at least 3 times the
detail."

The dodge, double-tap dodge and dodging out of combos are in a separate change: they touch the protected bow and dagger
combo systems, so they get their own review.

Hand-back record: [`docs/project-record/handoffs/20261207-claude-owner-fixes.md`](../project-record/handoffs/20261207-claude-owner-fixes.md).
Tests: `tests/game3d-owner-fixes-20261207.test.mjs`.

![The world map with the teleport list and a selected point](owner-fixes-20261207/world-map-teleport.png)

## 1. The map shows the way you are heading

The arrow on the minimap and on the world map was turned by the camera's angle, and drawn the wrong way round: it
pointed behind you. Both arrows now follow your character's own facing, the way you walk or run.

Checked in a browser: walking east, both arrows point east.

## 2. Teleporting from the map

Open the map (M), then either:

- click a ⟡ teleport point on the map, then **Teleport here**, or
- pick a name from the **Teleport** list on the left.

The map closes and you stand at that point.

- **The points:** the same as the respawn points. That is the Wolfveil Town gate, every named place, and the
  wayshrines between them: 74 in all.
- **Unlocking:** every point is unlocked for now, as you asked. Each point has an unlock flag, so they can be earned
  later.
- **The list:** places come first, then the wayshrines. Wayshrines that share a name show where they are from the town
  (for example "Snowfields Wayshrine · 1030 m NW").
- **From a sky land:** the list works up there too, and takes you down.
- **Landing:** you land with the respawn's own safety test, so you never arrive inside a wall or a monster.

You can't teleport in these cases; the map tells you why:

- while you're down;
- inside the Mossburn cave;
- on a coaster;
- while mounted (dismount first);
- more than once in 3 seconds.

## 3. The floating islands

I ran every island feature against the real island builds.

- **Fixed: Aethelgard's waystones didn't work.** E at a waystone said "The sundial is still — attune a Chrono-Relic
  first" instead of travelling.
- **Fixed: Cloudborne's waystones didn't work either.** Cloudborne floats 470 m above Aethelgard's sundial, and the
  sundial was answering for Cloudborne's waystones.

Now a land's waystones and its flow of time answer only when you stand on that land, and a waystone comes before the
time prompt. Every island's waystones now chain through all of its districts:

| Island | Districts reached |
|---|---|
| Aethelgard | 7 |
| Kazehana | 5 |
| Sirocco | 4 |
| Cloudborne | 8 |

Checked and working, with nothing to change:

- both coasters on Kazehana and on Sirocco: boarding, the ride, getting off, and no re-boarding by accident;
- the seven Chrono-Relics, which can all be reached on foot;
- the six Sky-Relics.

If something else on the islands misbehaves for you, tell me what and where and I'll look at it.

## 4. Bosses on the floating islands

These are the bosses you picked on 2026-12-05. Each fights in the boss arena your own island pages built:

| Island | Boss | Arena | Level |
|---|---|---|---|
| Aethelgard | **The Dread Captain** (a giant): cleave, radial shockwave, spectral charge; below half, Legion volleys and a phantom ring | Sovereign's Crucible | 28 |
| Sirocco | **The Sand Basilisk** (a giant): bite, tail sweep, sand spit; below half, burrowing charges and a quicksand storm | Solar Ziggurat Crater | 32 |
| Kazehana | **The Crystalline Ice Golem**: glacial slam, frost breath, ice spikes; below half, avalanche charges and a shatter ring | Sovereign's Halo Crucible | 36 |
| Cloudborne | **Aetherion, Sky Ruin Sentinel**: three phases, from slams, beams and falling stars to a blade halo, sky breakers, fanned beams and a cataclysm | Northern Citadel Arena | 40 |

- **How a fight goes:**
  - Every move is warned on the floor before it lands, as in the dungeon bosses.
  - A boss wakes when you walk into its arena, and goes back to full health if you leave mid-fight.
  - Once beaten, it stands again after 10 minutes.
- **Aetherion:** your page had it only as a hovering decoration, so I built it as a fighting model from the page's own
  design: an obsidian shell round a burning core, with gold blades and obsidian pillars circling it. The shell opens
  for a beam, the blades draw in for a slam, and the pillars fly out for a storm. The page's decoration steps aside
  while it's out.
- **Checked:** on the real islands, each boss woke, hit with its own moves, changed phase, died and came back.

## 5. Even experience

Before, monster XP was all over the place. At level 20, where every level needs 160 XP:

| Kill | XP before |
|---|---|
| A wolf from a monster group | 1 (an elite 5, whatever the wolf's level) |
| A crazed ogre | 77 |
| A quest monster | 15–70 |
| A mini-boss | 12 |
| A dungeon boss | 30 |

Now every kill follows one rule:

- **Base:** a monster pays a tenth of what its own level needs, so a level takes about 10 kills of same-level monsters
  at any level. The first levels take 5–10.
- **By tier, counted in kills:**

  | Tier | Worth |
  |---|---|
  | champion | 2 kills |
  | elite | 3 |
  | mini-boss | 8 |
  | dungeon boss | 15 |
  | sky land boss | 25 |
  | world boss | 60 |

- **By level gap:** a stronger monster pays +10% per level above you, up to +50%. Within 3 levels below you, no change;
  further below, −15% per level, down to 10%.

This covers weapon kills, spells, executions, companion abilities and the older targeted abilities.

## 6. More monsters

| | Before | Now |
|---|---|---|
| Monster groups | 34 | 64 (380 monsters) |
| Space between groups | 150 m | 105 m |
| Monsters out at once | 28 | 40 |
| Nearest group, on average | 121 m | 85 m |

Every biome has groups, and the 16 ogre camps still fit.

## 7. Quieter steps

Walking and running are 40% quieter, and wading is too. That is a little more than the 30% you asked for, so it is
clearly noticeable.

## 8. Spells with three times the detail

| What | Before | Now |
|---|---|---|
| Rings, spheres, columns, tori, tubes | their segments | 3× the segments |
| Crystals and spirit beasts | their faces | one subdivision finer (4× the faces) |
| Lightning | its jags | the same big jags, with fine forks between them |
| Slash arcs | their segments | 3× as smooth |
| Brush strokes | flat | finely segmented |
| Trails | straight segments | smooth curves |
| Afterimages | six-sided | rounded |
| Each particle | one | sheds two finer companion sparks |
| Textures | their resolution | twice the resolution, with extra fine detail |

The texture detail: a ring of 48 runes, filigree and dots on every ground sigil; hair-line rings and gold ticks on the
portal; and finer grain in the smoke, brush and swirl textures.

Across all 76 spells, detail is about 3× or more, 5× on average:

| Spell | Before (triangles) | Now |
|---|---|---|
| Flames | 1,020 | 3,060 |
| Sparks | 912 | 2,736 |
| Frost Nova | 1,174 | 9,278 |
| Judgment Cut | 624 | 13,536 |

The busiest spell peaks at about 49,000 triangles, fine for a short effect.

## Not checked

The whole game in a browser with these changes. The world map was checked in Chromium: the arrows, the list, and the
teleport request closing the map. The islands, bosses, XP and spells were checked by simulation and tests.
