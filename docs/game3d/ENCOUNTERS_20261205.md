# The dungeon and raid bosses, and the way out by the entrance (2026-12-05)

Your request: "Each boss should have their own attack patterns as well. They should be able to attack you, so make sure
that works, and make sure that you're able to exit the dungeon as well. The same way you came in, it should be the same
way you'll be able to leave." Your picks from earlier the same evening: the Sand Basilisk as a giant in the Sand-Fall
Cavern, the Leviathan Wyrm in the Whirlpool Grotto, the golden story dragon in the Golden Dragon Sanctum, the
Lycanthrope in the Abyssal Dungeon; dungeons at level 20, raids at level 30; boss loot; no respawn.

Code: `src/components/game3d/encounters/`. Tests: `tests/game3d-encounters-20261205.test.mjs`. Hand-back record:
[`docs/project-record/handoffs/20261205-claude-bosses-sky-mobs.md`](../project-record/handoffs/20261205-claude-bosses-sky-mobs.md).

## 1. Why the bosses could not attack before

The game's ordinary enemy AI only strikes while the `=` toggle is showing the old stand-in creatures, and that toggle is
off everywhere except Wolfveil and the lunar cave. So a monster placed in a dungeon (or on the atlas) stood still and
took hits. Your monsters are always drawn, so they now always fight, and show their HP bar, whether or not `=` is on.
The four dungeon bosses, and the Mossburn cave's Lycanthrope, no longer use that AI at all: each has its own fight.

## 2. The bosses and their moves

Every move is painted on the floor in red before it lands and fills up as the moment comes; if you are still inside
the shape when it fills, you are hit (a share of your max HP, more if you are below the boss's level, less if above).
Step out of it, or blink-dodge through it, and nothing happens. Below half HP each boss announces a second phase, opens
it with a new move, moves faster and rests less between moves.

| Boss | Where | Level | Moves | Below half HP |
|---|---|---|---|---|
| Sirocco Sand Basilisk (a giant, about 8 m long) | Sand-Fall Cavern, the Sun-Disc Pantheon court | 20 | Crested Bite (a cone in front), Tail Sweep (a circle round it), Sand Spit (three pools dropped one after another where you stand) | Burrowing Charge (a 17 m strip it charges along), Quicksand Storm (five pools) |
| Abyssal Leviathan Wyrm | Whirlpool Grotto, the Carved Rotunda | 20 | Water-Sword Barrage (three strips fanned at you), Tempest Ring (a ring with a safe eye: stand close), Tidal Crash (a big circle on you) | Maelstrom (the eye first, then the outer wave: step out, then back in) |
| The Sovereign Golden Dragon (the story dragon, golden palette) | Golden Dragon Sanctum, the dome | 30 (meets you halfway, as the story dragons do) | the owner's dragon moves: talon swipe, wing buffet, bite | stage 2 adds Fly & Ground Blast and the crossing dashes; stage 3 the charge |
| Spirit Shadow Lycanthrope | Abyssal Dungeon, the boss arena | 30 | Rending Claws (two swipes in a cone), Shadow Whip (a 12 m strip), Shadow Pounce (it leaps onto a marked circle), Shadow Sweep (a circle round it) | Blood-Moon Howl (a wide circle round it) |

Each wakes when you walk into its arena and lets go if you leave it for a few seconds or fall: it walks home and is
whole again. Killing one is the game's ordinary kill as a boss: XP (30 for the dungeon bosses, 50 for the raids), 250
gold, the boss loot roll, the boss victory sound. It does not come back during that visit. The golden dragon wakes when
you walk into the dome or press E at the "Challenge the Golden Dragon" stone; the seal glows when it wakes and turns
green when it falls.

| | |
|---|---|
| ![Tail Sweep](encounters-20261205/sand-tail-sweep.jpg) | ![Crested Bite](encounters-20261205/sand-bite.jpg) |
| The Basilisk's Tail Sweep filling round it | its Crested Bite, a cone aimed at you |
| ![Water-Sword Barrage](encounters-20261205/water-barrage.jpg) | ![Tempest Ring](encounters-20261205/water-tempest.jpg) |
| the Wyrm's Water-Sword Barrage | its Tempest Ring: the eye is safe |
| ![Shadow Pounce](encounters-20261205/abyssal-pounce.jpg) | ![Shadow Whip](encounters-20261205/abyssal-whip.jpg) |
| the Lycanthrope in the air over its Shadow Pounce | its Shadow Whip |
| ![Golden dragon](encounters-20261205/golden-dragon.jpg) | |
| the golden dragon over the sanctum seal | |

(Pictures: the game's own modules rendered headless with three.js WebGL; the blue capsule stands in for the player.)

## 3. The way out by the entrance

Where you arrive in each dungeon there is now a pillar of light. Walk back into it, or press E beside it ("Press E —
Leave the dungeon the way you came in"), and you leave exactly as the dungeon's own exit takes you: out of a raid to
where you stood when you opened it from the menu; out of the Sand-Fall Cavern to the cave mouth by the sand pit; out of
the Whirlpool Grotto into the sea by the whirlpool. It only answers to walking into it once you have walked a few
metres away from it, so arriving never sends you straight back. The dungeons' other exits are unchanged (the cavern's
and the grotto's sunlit exits, the sanctum's post-battle exit on the dais, Escape → Leave raid). The Abyssal Dungeon
had no exit of its own before (only the menu); now it has this one.

| | | |
|---|---|---|
| ![Sand-fall](encounters-20261205/sand-exit.jpg) | ![Sanctum](encounters-20261205/golden-exit.jpg) | ![Abyssal](encounters-20261205/abyssal-exit.jpg) |
| under the sand-fall you drop through | the sanctum's cave entrance | the Grand Ruined Hall |

## 4. For you to decide

- **Defeated for good, or every visit?** A beaten boss stays beaten for that visit; leaving and coming back brings it
  back (as raids usually reset). Say if it should stay beaten for the character instead.
- **Sky land bosses and dungeon mobs.** Your other answers from this evening (Aetherion's three-phase fight, the Ice
  Golem on Kazehana, the Sand Basilisk on Sirocco, the Dread Captain on Aethelgard, themed mobs in the dungeons) are
  not in this change.
- **Your atlas monsters now fight back** (section 1). If some groups should stay passive, say which.

## 5. Not checked

The game itself in a browser (`/gameview`): the real character against the warnings, the HP bars, the hit reactions,
the "Press E" hints and the trip out through each light. Next check: walk into each arena, take a few hits, kill the
boss, and leave by the light where you came in.
