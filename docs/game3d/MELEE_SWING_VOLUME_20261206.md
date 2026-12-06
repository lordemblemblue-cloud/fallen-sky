# Dagger and sword swings hit everything in front (2026-12-06)

## What the owner asked (2026-12-06, 14:07 EST)

> "I noticed that when you're trying to fight with a dagger or a sword, the player doesn't always hit the target in
> front of them. So I want a radius that will be in front of the player by at least their arm length, anything in front
> of them, which is the height of the player, and the bottom of the player's foot. That will be the radius of which when
> they swing, they hit everything in that particular radius. The radius is big because it makes it a lot easier for
> players to land their attacks."

## Why a swing missed

A swing used to hit **one** enemy: the nearest within **2 m** of the hero's centre, inside a 150° fan. An enemy a little
past 2 m, or a little to the side, was not hit, and with several in front only the nearest took the swing.

## What a swing does now

![The swing's area from above and from the side](melee-swing-volume-20261206/swing-volume.png)

| | Dagger | Sword | Long blade (katana, odachi) |
|---|---|---|---|
| Reach from the hero's centre to the enemy's body | 2.45 m | 3.05 m | 3.30 m |
| How it adds up | body 0.35 + arm 0.75 + blade 0.45 + forgiving 0.9 | body + arm + blade 1.05 + forgiving | body + arm + blade 1.3 + forgiving |

- **Every enemy in the area is hit by one swing**, up to 12, the locked-on one first, then the nearest. Each still rolls
  its own hit, dodge, crit and damage, as every strike does.
- **In front:** the whole front half, side to side. An enemy behind the hero is not hit.
- **Feet to head:** from the soles of the feet (0.35 m below them, for slopes and steps) to the top of the head (0.25 m
  over it). An enemy on a ledge over the hero's head, or under a bridge the hero stands on, is not hit. In the air, the
  area goes up with the hero.
- **Arm's length follows the hero:** 0.44 of the hero's height, so a taller character reaches further.
- Big bodies (the dragons, the mini-bosses) count by any part of the body: a leg in reach is a hit, a head far over
  the hero is not.

## Not changed

- **When** a swing lands (its contact frame), the moves, the combos and the clips.
- The Phantom Blade's choreography, timing and the choice of whom it dashes through: the dagger system is protected
  (AGENTS.md). This change is the owner's request for dagger and sword hits, and it only widens who the swing hits.
- Bows, magic, AoE skills (their own radius), empty hands, duels (their own rules), companions.

## Check in the game

Press a dagger and a sword combo into a group of enemies: everyone in front within the reach takes the hit, one behind
does not, one on a ledge above does not. The code is `src/components/game3d/combat/meleeSwingVolume.mjs`; the numbers
are at its top (`MELEE_SWING_VOLUME`). Hand-back: [`20261206-claude-melee-swing-volume.md`](../project-record/handoffs/20261206-claude-melee-swing-volume.md).
