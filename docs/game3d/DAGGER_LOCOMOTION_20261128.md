# Dagger locomotion from the owner's sword-and-shield pack (2026-11-28)

The owner (via the hub) asked for the dagger idle and locomotion from the sword-and-shield pack: "We can use the idle
for shield and sword for daggers. And the locomotion and motion as well."

- **What changes.** With the daggers in hand (`dual_blades`), the controller plays the owner's Mixamo Pro Sword and
  Shield Pack, retargeted onto both fused bodies: its idle (`daggerIdle`), its walk and run in four directions, and
  its turns on the spot.
- **Same machinery as the bow** (branch `claude/bow-locomotion-20261128`, which this branch is built on). The bow-only
  code is now per weapon family (`FAMILY_LOCOMOTION`). It covers:
  - the gait by run intent, as main now does for the bow (owner 2026-11-28, main ec7a67c5): the walk by default, the
    run only while the player runs;
  - W+A diagonals;
  - the turn step, played when lock-on turns the body.
- **The grip.** Both of the game's dagger grips are already reverse grips (`weaponGripMath.js`), so the grip is
  unchanged.
- **The left arm is opened 13°.** In the pack's idle and run, the left reverse-grip blade grazed the left thigh. With
  the game's own curved daggers this was 2.0 cm into Adam's thigh in the idle, and 1.7 cm into Eve's in the run.
  - The builder now opens the left upper arm 13° out from the body in every dagger clip (`openArm`), and records it
    on each clip (`armOpenedDegrees`).
  - It is a small change: the arm is held a little away from the leg.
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
  - the game's own curved blades against the head, torso, thighs, shins and the other forearm, at every 1/30 s of
    every clip and over the turning legs. Every blade point must stay outside the body.
    - The blades are `tests/fixtures/dagger-blade-points-20261128.json`, sampled live in each hand bone's space.
    - A straight blade line had missed the curve, and passed a graze the game showed.
    - Closest: Adam's left blade 0.7 cm clear of his left thigh in the idle; Eve's right blade 2.5 cm clear in the
      right run.
- **Other tests.**
  - The 34 related suites match a clean main (6b0a0e4a) apart from the new bow and dagger files.
  - `game3d-bow-locomotion-pack` still passes 18 of 18.
  - `game3d-dodge-flight-moments` passes 17 of 17, with the dagger names added to its exact clip list.

## Live, both bodies

Run on this branch's dev server with `/gameview?renderer=webgl`, holding the Whisper Dagger (`wp_dagger`).

- **Loading.** Every dagger state loaded from the pack, and standing plays `daggerIdle`.
- **Running.** W plays `daggerRun`: Eve at 1.27 times its pace and 3.96 m/s, Adam at 1.20 times and 4.02 m/s. The
  feet keep pace with the ground.
- **Swinging.** A left click while running plays `daggerLight1` over the running legs (`getGait` `daggerRun`, weight
  1). Then the run, and the idle when stopped.
- **The blades.** The game's own dagger meshes against the body in every dagger clip, with the game frozen:
  - Before the opening, Adam's left blade was 2.0 cm into his left thigh in the idle.
  - After it, Adam is everywhere clear, closest 0.7 cm.
  - Eve was checked before the opening: 0.7 cm into her thigh at the run's back swing, at the live check's coarser
    sampling. The Node test, at 1/30 s, shows her 2.5 cm clear after the opening.
- **Frames.** Eve running and standing with reverse-grip daggers are in the Animation Studio at
  `AnimationAssets/Testing/bow-locomotion/live_eve_dagger_run_idle_20261128.jpg`.

## Not done yet
- **The Phantom Blade attack segments.** Not started. The proposal is in the hub notes
  (`animation-studio/PHANTOM_BLADE_CLIP_PROPOSAL_20261128.md`), and is waiting for the Phantom Blade session's answer.
