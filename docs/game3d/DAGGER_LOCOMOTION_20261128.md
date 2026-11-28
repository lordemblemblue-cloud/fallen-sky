# Dagger locomotion from the owner's sword-and-shield pack (2026-11-28)

The owner (via the hub) asked for the dagger idle and locomotion from the sword-and-shield pack: "We can use the idle
for shield and sword for daggers. And the locomotion and motion as well."

- **What changes.** With the daggers in hand (`dual_blades`), the controller plays the owner's Mixamo Pro Sword and
  Shield Pack, retargeted onto both fused bodies: its idle (`daggerIdle`), its walk and run in four directions, and
  its turns on the spot.
- **Same machinery as the bow** (branch `claude/bow-locomotion-20261128`, which this branch is built on). The bow-only
  code is now per weapon family (`FAMILY_LOCOMOTION`). It covers:
  - the stride that fits the ground speed (the run at the game's 4 m/s);
  - W+A diagonals;
  - the turn step, played when lock-on turns the body.
- **The grip.** Both of the game's dagger grips are already reverse grips (`weaponGripMath.js`), so the grip is
  unchanged.
- **Attacks.** The dagger swings still play over these gaits.
- **Sources.** All from `C:\Users\marcu\Downloads\Pro Sword and Shield Pack` (Mixamo, games use allowed; the FBX stay
  out of the repo).

  | Clip | Source file |
  | --- | --- |
  | `Dagger_Idle` | `idle` |
  | `Dagger_Walk` / `_Back` / `_Left` / `_Right` | `walk` / `walk (2)` / `strafe (2)` / `strafe` |
  | `Dagger_Run` / `_Back` / `_Left` / `_Right` | `run` / `run (2)` / `strafe (3)` / `strafe (4)` |
  | `Dagger_Turn_Left` / `_Right` | `turn (2)` / `turn` |

## Evidence

- **New test.** `node --test tests/game3d-dagger-locomotion-pack.test.mjs` passes 9 of 9 on both bodies:
  - the clips bind, stay in place, loop, and record their source;
  - every gait starts on the left touchdown, and the turns keep the hips facing ahead;
  - foot slide at 4 m/s: forward and back 0.00 m/s, left 0.35 / 0.83, right 0.75 / 0.97 (Adam / Eve);
  - the real controller: the idle, the run and the walk, the four directions, the W+A blend, the turn step, and a swing
    over the run that returns to the idle;
  - the reverse-grip blades, using the line measured live for `game3d-dagger-clip-pack`, against the head, torso,
    thighs, shins and the other forearm at every 1/30 s of every clip and over the turning legs. Closest: Adam's left
    blade 1.0 cm into the left thigh in a turn step, inside the existing 1.5 cm limit; everything else clear.
- **Other tests.**
  - `game3d-bow-locomotion-pack` still passes 18 of 18.
  - `game3d-dodge-flight-moments` passes 17 of 17, with the dagger names added to its exact clip list.

## Not done yet

- **Live check.** Not done: the usage limit was reached before it. The comparison of the related suites against a
  clean main was still running at commit time.
- **The Phantom Blade attack segments.** Not started. The proposal is in the hub notes
  (`animation-studio/PHANTOM_BLADE_CLIP_PROPOSAL_20261128.md`), and is waiting for the Phantom Blade session's answer.
