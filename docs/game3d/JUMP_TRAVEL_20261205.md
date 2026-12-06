# The jump carries the held direction (2026-12-05)

The owner's request, in the Animation Studio session:

> "When somebody jumps, they just jump straight [...] and that's kind of wrong. If somebody is holding W while they
> jump, then they should jump towards that direction as well. That way they can continue moving."

## What was wrong

The jump's own poses (take-off, airborne loop, fall pose, landing) keep the controller busy, and a busy controller
tells the world not to move the body by its keys (`isMovementOverridden`). So a jump out of a run stopped dead on the
ground plane, went straight up 3.24 m, came straight down, played the standing landing (0.22 s), and only then did the
run carry on.

## What it does now

All the values are in `src/components/game3d/player/jumpHover.mjs` (`JUMP_TRAVEL`, `stepJumpTravel`).

- **Take-off.** A jump taken while a direction is held leaves with the speed and heading the keys give on the ground:
  walk 4 m/s, run 9 m/s (times the run multiplier, the weapon's and the HUD's speed bonuses). A running jump covers
  about 10.8 m in its 1.2 s. The top (3.24 m) and the time in the air (1.2 s) are unchanged.
- **In the air.** The keys steer the travel over about 0.2 s (an exponential ease, frame-rate independent): A or D turns
  the jump, S brakes it and turns it back, and a key pressed during a standing jump gets it going. With no key held the take-off's
  momentum carries on and fades over about 1.5 s, so the jump never stops dead in the air (about half of it is left at
  landing; a running jump let go at the top lands about 9.9 m out). The body turns toward the keys as on the ground,
  unless it is keeping its facing (a weapon in hand, combat, lock-on, aiming).
- **Landing.** With a direction still held when the feet come down, the jump lands into the walk or run straight away
  (the gait's own blend, 0.16 s), with no standing landing. With no key held it plays the standing landing, as before.
- **A standing jump** with no key held goes straight up and lands standing, exactly as before.

## What it does not change

- **The bow's hops** (`launchBowHop`) and **the combat jumps** out of a swing (`flushCombatJump`, the launchers) carry
  no travel: they keep their own movement (AGENTS.md, owner-protected bow and dagger systems). A hop taken in a
  running jump's air stops the jump's travel there.
- **Air shots, air combos and the hover** keep the world's own key movement while they play, as before; the jump's
  travel follows the keys meanwhile (it does not move the body), so it takes over again without a jolt.
- **Dodges, the blink, the Halo air jump and air walk, a dash, the bow combo's hop in flight, the tornado's and a boss's
  locks, mounts, swimming and gliding** own the body's travel: the jump's travel waits while they do.
- The jump's clips (the studio's `Jump_Start`, `Jump_Loop`, `Fall_Loop`, `Jump_Land`), its height, gravity, ceiling,
  reach rule and hover are unchanged. Every move goes through the world's own mover (`moveWorldActor`): walls, rails,
  ground edges, and in the jump's air the reach rule (`jumpMoveBlocked`), so a long jump never lands on a roof or ledge
  the game keeps out of reach.

## Wiring

- `GameWorld3D.jsx`, after the key movement: `playerAnim.setJumpTravelWish(x, z, { paused })` every frame with the keys'
  ground velocity (m/s, world x/z), `paused` while anything else owns the body's travel; in the jump's air the body
  turns toward the keys.
- `LunaDashboardPlayerController.jsx`: `requestJump` takes the travel from the keys; `updateMotion` steps it and moves
  the body by it through `moveWithCollision`, only while the world is not moving the body itself
  (`movementOverridden()`, the same rule the world asks); the landing runs on while a direction is held;
  `getJumpTravel()` reads it.

## Tests

- `tests/game3d-jump-travel.test.mjs` (needs nothing installed): the numbers and the wiring.
- `tests/game3d-jump-travel-live.test.mjs`: the real controller on both fused bodies with the studio's clips: a running
  jump (distance, top, time, poses, landing into the run), a standing jump (unchanged), letting go at the top, steering
  a standing jump, a bow hop out of a running jump (stationary), the hover (the keys move the body; the travel picks up
  after it), and a paused travel.

## Not changed yet: the poses for a running jump

The jump still uses the studio's standing-jump poses (both feet together at the take-off, a tucked airborne loop),
now while the body travels. A running jump's own take-off (from one leg, the body leaning into the run) and a striding
airborne pose would be new studio clips (`Jump_Start_Run`, `Jump_Loop_Run`) authored in Blender and chosen when the
jump leaves with a travel. That is the next step if the owner wants it.
