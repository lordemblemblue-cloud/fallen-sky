# Phantom Blade dagger segments (2026-11-28)

These clips are for the owner's spec "Fallen Sky — Phantom Blade: Advanced Basic Dagger Combat". The Phantom Blade
session owns the dagger combat logic and timing windows, and it wires these clips. This branch adds them only.

- **What was agreed.** The names, lengths and hit times were agreed with that session through the hub (hub notes:
  `animation-studio/PHANTOM_BLADE_CLIP_PROPOSAL_20261128.md` and the session's answers).
- **The four rear-attack segments.** They wait for the owner's answer: does the hero turn to the enemy, or strike
  backward?

## What is here

Eight segments in the weapon clip pack (`public/models/animations/weapons/`, Eve's in `female/`), for both fused
bodies, listed in `manifest.json` with the agreed timing. All times are in seconds.

| State | Move | Length | windUp | hit (hits) | sweep | cancel |
| --- | --- | --- | --- | --- | --- | --- |
| `pbCutLeftToRight` | horizontal, left to right: a right backhand, the shoulders unwinding right, the left heel lifting | 0.20 | 0.04 | 0.10 | 0.05–0.15 | 0.16 |
| `pbCutRightToLeft` | horizontal, right to left: a right forehand with a short lunge, the right foot pivoting on its ball | 0.20 | 0.04 | 0.10 | 0.05–0.15 | 0.16 |
| `pbCutRising` | upward diagonal: the left dagger from low right to high left, the knees dipping then driving up | 0.20 | 0.05 | 0.11 | 0.06–0.15 | 0.16 |
| `pbCutFalling` | downward diagonal: the right dagger from by the ear to low left, the weight dropping | 0.20 | 0.05 | 0.11 | 0.06–0.15 | 0.16 |
| `pbCrossStrike` | both fists from wide at the sides into an X in front of the chest, a half step in | 0.2167 | 0.06 | 0.12 | 0.07–0.16 | 0.17 |
| `pbThrustsAlternating` | right, then left, driving forward, the shoulders trading | 0.2167 | 0.03 | 0.07 (0.07, 0.16) | 0.04–0.19 | 0.18 |
| `pbAerialSlash` | in the air: a turn to the left and a tuck, both fists up behind the head, then both blades down together | 0.30 | 0.10 | 0.20 | 0.14–0.24 | 0.26 |
| `pbSpin` | a full turn to the left on the balls of the feet, both blades out, ending where it began | 0.40 | 0.06 | 0.15 (0.15, 0.29) | 0.08–0.34 | 0.36 |

- **The two 0.22 s segments** are 13 frames at 60 fps (0.2167 s).
- **`hits`** lists every contact; `hit` is the one that deals the strike, as the Phantom Blade session asked.
- **Common to all eight.**
  - Every segment starts and ends on the game's dagger guard (`idleDaggers`), so they chain in any order.
  - They are in place (the game moves the body).
  - The aerial has no vertical travel; the game lifts the body. The spin turns the body the full circle itself.
- **Until the Phantom Blade session adds the `pb*` states** to its combo and authorable lists, the game does not load
  these clips, and nothing in the game changes.
  - `tests/game3d-weapon-clip-pack.test.mjs` counts the eight as awaiting wiring meanwhile.
  - Once added, they load and are checked there like every other clip.

## How they were made

- **Keyed by hand** in Blender 5.2.3, headless, in the Animation Studio (package `phantom-blade`, built on the dagger
  package). Every frame was solved with inverse kinematics on a copy of the weapon studio.
- **The grip.** The wrists keep the turn from their forearms that the game's dagger guard has (the reverse grip), and
  the fingers keep its grip.
- **What the studio added.** Feet that pivot on their balls and lift their heels. Steps and the tuck in the air. A body
  frame that turns for the spin. A reach that eases toward its limit instead of stopping hard, which avoids a one-frame
  elbow snap when a target comes back into reach.
- **Sources.** No other game's animation and no footage. The owner's sword-and-shield and great-sword slashes swing a
  forward-grip sword and were not used for the arms. No Cascadeur.

## Evidence

- **Studio QA, both bodies: all checks pass.** It covers:
  - blades and fists against the whole body's skin at every frame;
  - joint limits;
  - no bone flips;
  - the starts and ends on the guard (within 0.15°);
  - the feet (planted balls, or free for the spin and the aerial).
  - The per-frame step limit is 52° here, against 22–26° for the slower combo. The owner's segments are 0.16–0.30 s,
    so an extended arm returns to the guard in 3 frames, about 30–50° per frame. A flipping joint steps 90° or more.
- **New test.** `node --test tests/game3d-phantom-blade-clip-pack.test.mjs` passes 5 of 5. It checks:
  - the agreed timing for both bodies, and no rear clips yet;
  - every clip binds;
  - every segment starts and ends within 0.5° of the guard;
  - the spin turns about 360°, and the aerial stays at its height;
  - at each hit the striking fist is 7–28 cm from its guard;
  - the game's own curved blades are clear of the head, torso, thighs, shins and the other forearm at every frame.
    These are the blade points sampled live into `tests/fixtures/dagger-blade-points-20261128.json`. Closest: Eve's
    right blade 1.2 cm from her left forearm in the forehand.
- **The weapon tests.** `game3d-weapon-clip-pack` (5 pass, 1 fail), `game3d-dagger-clip-pack`, `game3d-bow-clip-pack`,
  `game3d-weapon-combos` and `game3d-weapon-montage` (16 pass, 1 fail). The two failures are the same ones main
  (788ba18a) has.
- **Live, Eve, on this branch's dev server.**
  - All eight clips load from the pack, and every track binds to the player.
  - Played on her own skeleton, with the game frozen, the game's dagger meshes stay clear of the body at every frame.
    Closest: the right blade 1.4 cm from the left forearm.
  - Frames are in the Animation Studio at `AnimationAssets/Testing/phantom-blade/`.

## Limits

- **The look is a first pass.** The owner should watch them in the game once wired. They are keyed, not captured.
- **The rear attacks** wait for the owner.
- **Bare bodies only.**

## Undo

Remove the eight `pb*` entries from the manifest, the GLBs, and the awaiting list in the weapon clip pack test.
