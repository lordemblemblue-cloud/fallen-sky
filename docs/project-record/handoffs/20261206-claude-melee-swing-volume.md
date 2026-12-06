# Hand-back: dagger and sword swings hit everything in front (2026-12-06)

Owner page: [`docs/game3d/MELEE_SWING_VOLUME_20261206.md`](../../game3d/MELEE_SWING_VOLUME_20261206.md).

| | |
|---|---|
| Agent | Claude (Anthropic), claude.ai cloud session linked to the owner's PC |
| Model | Claude Opus 5.5, `claude-opus-5-5` |
| Session | https://claude.ai/code/session_014yTTuPm5TU9Nwjr1YcdNNK |
| Branch | `claude/melee-swing-volume-20261206` on main `c1acb6cd` |
| Workboard claim | `OWNER-20261206-MELEE-SWING-VOLUME` (`claude-melee-swing-volume-20261206`), claimed at board commit `39d493dd` |

```
Project / feature:            Game 3D combat. Dagger and sword swings hit every enemy in a volume in front of the hero.
Branch / head commit / PR:    claude/melee-swing-volume-20261206 on c1acb6cd; draft PR (number in the claim).
Approved:                     the owner's request 2026-12-06 14:07 EST, which names dagger and sword hits: the
                              protected dagger system (AGENTS.md) is changed only in whom a swing hits. The numbers
                              (reach per weapon, graces, the cap of 12) are this session's picks.
Left incomplete:              no live check of either rig in /gameview. ESLint not available.
Next step:                    the owner's live check (Adam and Eve, dagger and sword). Do not auto-merge (protected).
Unresolved dependencies:      none.
```

## Method

- `combat/meleeSwingVolume.mjs` (new): `meleeSwingVolume` (radius = (body 0.35 + weapon + margin 0.9) x height/1.7 +
  arm 0.44 x height; bottom = feet - 0.35, top = feet + height + 0.25), `meleeSwingReaches` (a body's flat circles, or
  its body volumes' spheres, must overlap the height span, be within the radius at their surface and reach past the
  shoulder line), `pickMeleeSwingTargets` (living, visible, not defeated; locked first, nearest next, at most 12).
- `GameWorld3D.jsx` landStrike: `meleeSwing` is set for a non-ranged, non-AoE strike outside duels whose weapon family
  is `dual_blades` or `sword` (`meleeSwingWeapon`); then the target list comes from `pickMeleeSwingTargets` (the hero's
  height from `window.__gw3dPlayerHeight`). The strike loop already handled many targets (AoE). CRLF kept.
- Unchanged: `pickForwardCombatTargets` and its other callers (the Phantom Blade passage pick, the practice dummy's
  juggle check, AoE skills, companions), the contact-frame timing, duels.

## Tests

- `tests/game3d-melee-swing-volume.test.mjs` (new): 5/5.
- `tests/game3d-phantom-blade.test.mjs`, `game3d/story/storyDragon.test.mjs`: 45 pass, 1 fail (31, "after the walk,
  before the feet are glued"), the same failure on main `c1acb6cd`. Dragon hitbox, owner monsters, encounters, maps: pass.
- `node --test tests/*.test.mjs`: main 3521 tests / 224 fail, branch 3526 / 224, the same failures by name.
- NOT RUN: the game, either rig; ESLint.

## Decisions to preserve

- Reach is measured flat to the target's body surface, as the old melee reach was; height is a separate overlap test.
- A target whose body the hero stands inside counts whatever its direction.
