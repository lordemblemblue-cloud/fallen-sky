# Bow locomotion from the owner's longbow pack (2026-11-28)

The owner asked (relayed by the hub):

> First, you want to fix the bow, idle, bow, run, bow, locomotion ... you kind of tilt sideways, you know, you run,
> that's the locomotion ... We need to fix the stiffness because the models are really stiff.

Before this change, holding the bow, the player stood in a code-made stance. They walked and ran on the body's own
generic clips with a code-made "carry" pose locking the bow arm to the hips. Nothing leaned into turns.

This piece is the first part of the bow work. The owner's draw, hold and release clips (`claude/bow-fix-20261128`,
in main) are unchanged and keep their timing.

## What changes

- **Bow idle.** With a bow in hand, standing still plays the pack's `standing idle 01` (`bowIdle`).
- **Walk and run, four ways.** Moving with a bow plays the pack's own bow walk or bow run in the direction of
  movement: `bowWalk`, `bowWalkBack`, `bowWalkLeft`, `bowWalkRight`, `bowRun`, `bowRunBack`, `bowRunLeft`,
  `bowRunRight`.
  - The arm swing carries the bow.
  - The four directions are used where the game already uses directional legs: while the bow is drawn and held, and
    while locked on. In free movement the body turns to face its travel and runs forward, as before.
- **The gait follows run intent** (owner 2026-11-28, main ec7a67c5: ordinary movement must not play the former sprint
  take). The controller plays the walk by default and the run only while the player runs; cadence sync still applies.
  - This branch first chose by foot slide: the pack's run at the game's 4 m/s walk, its walk only below about
    1.7 m/s. Main replaced that rule, and the slide table below is kept as a record of the clips' own speeds.
- **Diagonals (W+A and the rest).** While the body keeps its facing (the bow drawn, or locked on), the world now
  sends the travel's angle from that facing (`moveAngle`, through `CoreAnimationController`).
  - The controller plays the gait in the direction the keys name, and blends in the next direction round by the share
    of the 90° between them: W+A is half the left strafe and half the forward run.
  - Both play at the same phase of the stride: every gait loop starts on the left touchdown.
  - On screen the blend covers the whole body (`locomotionUnderlay.blendPose`). Under the draw and hold it covers
    only the legs, and the chest keeps the hold's own aim.
  - If the keys cancel (A and D held with W), the forward run takes over completely.
  - In free movement the body turns to face its travel, so nothing is blended.
- **Run stop.** Letting go of a Shift run or a Ctrl sprint plays the pack's `standing run forward stop`
  (`bowRunStop`). The run stop never holds up the player: a move, draw, shot, dodge, roll or jump takes over at once.
- **Leaning into turns.** While moving, the body leans toward the inside of a turn.
  - The lean is the turn rate × the ground speed × 0.03, at most 12.6°, eased over 0.12 s.
  - It is shared by the hips and spine, and the head turns most of the way back toward level.
  - It does not lean when turning on the spot, swimming or gliding.
  - Live, a W+A turn at the walk speed peaks at about 6°.
- **Turning on the spot.** With a bow in hand the game turns the body to face the camera, aiming or not
  (`otsAim.mjs`), so turning the camera while standing turns the body where it stands.
  - The legs now step through the pack's `standing turn 90 left/right`. The hips' own turn is taken out of those
    takes (`stripTurnYaw`), because the game turns the body. They play at the rate the body turns, between 0.6 and
    2.2 times the take's own pace (about 71°/s left, 81°/s right).
  - A step starts when the body turns faster than 0.9 rad/s, or has turned 0.6 rad (34°) without one. The legs settle
    back into the stance 0.15 s after the body is still, blending over 0.22 s.
  - Only the legs follow it (`blendPose`, legs only), so the upper body keeps the idle or the drawn and held bow.
  - It does not step while moving (the gait and the lean carry the turn), and only with a bow (the other weapons come
    later in the owner's order).
- **Aim walks.** The pack's four `standing aim walk` clips fill the controller's existing `aimWalk*` slots.
  - Those slots are the fallback the controller uses when a bow's own draw clips are missing.
  - Under the draw and hold, the legs follow the bow walk or run above (`locomotionUnderlay.js`), as they already did
    for the old gaits.
- **The bow held the pack's way.** The pack's clips were made around a bow held in a particular way.
  - With the game's usual carry grip, the fantasy bow ran through the body. On Adam's idle it went about 10 cm into
    the waist, and on the walk and run 11 cm.
  - The weapon runtime now has a third grip, `pack`, used only while one of these clips plays.
  - It is measured per body (below), and the draw and hold still use the combat grip. Changing between the two turns
    the bow about 42° in the hand.
  - The code-made run carry (`bowRunCarry`) stays off these clips, because their own arm carries the bow. It still
    applies over any other run, such as the body's own `Run`.

### Foot slide at the game's speeds

The speed is how fast the feet move against the ground that the clip cannot cover inside the existing cadence limit
(`LOCOMOTION_CADENCE`, 0.75 to 1.45). All figures are in m/s.

| Body, direction | At 4 m/s (walk key), pack run | At 4 m/s, pack walk | At 9 m/s (Shift), pack run |
| --- | --- | --- | --- |
| Adam forward / back / left / right | 0.00 / 0.61 / 0.46 / 0.00 | 2.60 / 2.92 / 2.29 / 2.07 | 4.77 / 5.61 / 5.46 / 4.91 |
| Eve forward / back / left / right | 0.06 / 0.87 / 0.76 / 0.21 | 2.69 / 3.00 / 2.43 / 2.26 | 5.06 / 5.87 / 5.76 / 5.21 |

- **9 m/s and 12 m/s still glide.** No bow clip in the packs runs that fast: the longbow run is a jog of about
  2.7–2.9 m/s.
- **Why the glide is kept.** Matching those speeds would spin the legs 2.4–3.3 times too fast. This is the trade the
  game already makes for every gait (`fusedLocomotionSync.js`). The movement speeds themselves are unchanged.
- **The bow archetype's passive.** It adds about 9 % to the speed, which was measured live at 4.3–4.4 m/s. That moves
  Eve's forward run to about 0.4 m/s of slide.

## Where the clips come from

Every clip comes from the owner's download `C:\Users\marcu\Downloads\Pro Longbow Pack`, the 60 fps copy.

- **The other copies.** `Pro Longbow Pack (1)` is the same take at 30 fps. `(2)` and `Longbow Locomotion Pack` are
  30 fps exports on a smaller character.
- **Licence.** Mixamo (Adobe): use in games is allowed. The FBX files stay out of the repository.
- **How they were made.** They were retargeted onto each fused body from its rest pose by
  `tools/avatar-motion/mobility-clips.mjs` (headless Blender reads the FBX), then made in place.
- **Phase.** Every gait loop starts on the left foot's touchdown, so a change of direction keeps the stride.
- **What each clip records.** Each GLB's extras carry `sourcePack`, `sourceFile`, `licence`, `speed`, `axis` and
  `phaseZero`.

| Clip (both bodies) | Controller state | Source file |
| --- | --- | --- |
| `Bow_Idle` | `bowIdle` | `standing idle 01.fbx` |
| `Bow_Walk`, `_Back`, `_Left`, `_Right` | `bowWalk`, `bowWalkBack`, `bowWalkLeft`, `bowWalkRight` | `standing walk forward/back/left/right.fbx` |
| `Bow_Run`, `_Back`, `_Left`, `_Right` | `bowRun`, `bowRunBack`, `bowRunLeft`, `bowRunRight` | `standing run forward/back/left/right.fbx` |
| `Bow_Run_Stop` | `bowRunStop` | `standing run forward stop.fbx` |
| `Aim_Walk_Forward`, `_Back`, `_Left`, `_Right` | `aimWalkForward`, `aimWalkBackward`, `aimWalkLeft`, `aimWalkRight` | `standing aim walk forward/back/left/right.fbx` |
| `Bow_Turn_Left`, `Bow_Turn_Right` | `bowTurnLeft`, `bowTurnRight` (legs only, while turning on the spot) | `standing turn 90 left/right.fbx` (the hips' turn taken out; `turnDegrees` +89.5 / −90.6 on Adam, +89.9 / −89.8 on Eve) |
| `Sprint` (rebuilt) | `sprint` | `standing run forward.fbx` (as before) |

- **Sprint.** It is rebuilt from the same take, so it shares the run's phase. Its loop now starts on the left
  touchdown.
- **What is not used.** The `tripo_convert_….fbx` in `(2)` was left alone. No clip was touched by Cascadeur. No
  other game's animations were used.

## The pack grip

`tools/game3d-weapons/pack-grips.json` → the `pack` entries of `public/game3d/weapons/manifest.json` (the fantasy
bow, fused male and female). `build-weapons.mjs` carries them into the manifest when it is rebuilt.

1. **Starting rotation.** The bow was posed in the pack's own aim walk and turned until it was a true full draw: its
   limbs upright across the arrow line, with +Z along the arrow.
2. **Turned clear of the body.** From there it was turned about its own axes so that the reflexed fantasy bow clears
   the body, searched over every frame of every pack clip on each body.
   - Twist about the bow: −60°.
   - Roll about the arrow axis: +30° (Adam), +45° (Eve).
   - Cant: +15° (Adam), +30° (Eve).
3. **Fixed point.** The handle stays where the combat grip puts it.

## Evidence

### Tests

Node v26.13.0, run in this worktree.

- **The new test.** `node --test tests/game3d-bow-locomotion-pack.test.mjs` passes 18 of 18 and checks:
  - the slots and the cadence sync;
  - on both bodies: every clip binds, stays in place, loops, records its source, and starts its gait on the left
    touchdown;
  - the stride choice at 4 and 9 m/s (the table above);
  - the real controller on both bodies: the pack idle; the run at 4 m/s and the walk at 1.1 m/s; the four directions;
    the Shift run → run stop → idle; a dodge, a draw and a move each taking over from the run stop at once; no
    code-made carry on the pack run;
  - the lean: a roll about the body's forward axis toward the inside of the turn, upright again after, none on the spot;
  - W+A on both bodies: the left strafe with the forward run blended in at 0.5, the thigh within 1.5° of halfway between
    the two clips at the same phase, on screen and under the held draw (where the bow arm stays the hold's own);
    cancelling keys hand over to the forward run; free movement blends nothing;
  - the turn clips on both bodies: the hips keep facing ahead (under 3° off at every sample) while the feet turn
    round under the body by more than 25°, and end back under it;
  - the real controller turning on the spot on both bodies: a 2 rad/s turn steps the matching side, with the thigh
    the turn clip's own; the legs settle when still; a slow 0.5 rad/s turn waits until it has turned 0.6 rad; no step
    while moving or with empty hands; under the held draw the legs step and the bow arm stays the hold's own;
  - the bow in the pack grip also stays clear over the turning legs (both turns through the whole step, over the
    idle at four times);
  - the fantasy bow in the pack grip, against the convex shapes of the head, torso, thighs and shins, at every 1/15 s
    of all eleven pack clips:
    - Adam: closest the head, 0.8 cm clear (`Bow_Run_Left`); the left thigh 1.9 cm clear.
    - Eve: closest the head, 0.3 cm clear (`Bow_Run_Stop`); the left thigh 0.6 cm clear.
- **Updated tests.**
  - `game3d-dodge-flight-moments` and `game3d-swimming` pinned the pack's exact clip list and the cadence set. Each
    now names the bow clips and the bow gaits.
  - `game3d-weapon-montage` asserted the code-made carry over the mobility pack's sprint. It now asserts that the
    sprint, which is the longbow run, carries the bow itself. The carry over the body's own `Run` is still asserted.
- **The suites around the controller, weapons, bow, dodges, swim, glide and jumps.**
  - 33 files were run on this branch and on a clean checkout of its base (main `6b0a0e4a`).
  - Every result is the same, apart from the new file.
  - The failures that remain are all on the base too: `bow-camera-aim-spirit-bird` 2, `bow-centre-mouse-aim` 1,
    `bow-feedback-contract` 1, `clone-bow-movement-during-charge` 2, `clone-claude-combo-bridge` 1,
    `clone-combo-motion` (does not load), `remote-weapon-combos` 4, `weapon-clip-pack` 1 and `weapon-montage` 1.

### Live, both bodies

This was run on this branch's dev server, `/gameview?renderer=webgl`, on the temporary platform. The players were the
guest Eve and Adam with the Fantasy Bow equipped.

- **Loading.** On both bodies all bow states loaded from the pack. Standing with the bow plays `bowIdle`.
- **Moving.** W plays `bowRun` at a cadence of 1.45, the most the cadence limit allows. Shift+W plays `bowRun`, and
  letting go plays `bowRunStop`, then `bowIdle` 0.6 s later. Ctrl plays `sprint`, with no code-made carry.
- **Drawing while moving.** Holding the left mouse button while moving with A, S, D and W plays `bowHold` over
  `bowRunLeft`, `bowRunBack`, `bowRunRight` and `bowRun`. Letting go plays the shot, then the bow idle or run.
- **The grip.** The pack grip is fully on in the idle and the run. 0.15 s into a draw it is 0.83 combat, and it is
  fully combat through the hold and the shot. It is back to the pack grip once the shot's combat hold ends.
- **Diagonals, Eve, bow drawn.**
  - W+A plays the hold over `bowRunLeft`, with `bowRun` blended in at 0.50.
  - W+D plays `bowRunRight` with `bowRun` at 0.50.
  - S+D plays `bowRunBack` with `bowRunRight` at 0.50.
  - A alone blends nothing.
  - Free W+A, with no draw, plays `bowRun` with nothing blended.
  - Frames from the front-left and the side show a steady full draw over legs that step in a diagonal run.
- **Turning on the spot**, panning the camera with mouse-look on both bodies:
  - Eve, about 90° left in 0.9 s (1.6–1.8 rad/s): `bowTurnLeft` at full weight within 0.15 s, stepping one whole
    turn, then settling. The right pan matches.
  - A slow 0.3 rad/s pan steps once the body has turned 34°.
  - Adam: the same, and under the held draw (`bowHold` over `bowTurnLeft`). Walking while panning, nothing steps.
  - Frames from a camera fixed in the world show the body turning in front of it while the legs step, standing and
    with the bow drawn.
- **The lean.** In a W+A turn the lean peaks at −3.5° on Eve with the first setting. After tuning it peaks at −5.7°
  on Adam, toward the inside of the turn.
- **The game's own bow meshes.** With the game frozen, each pack clip was posed on the player's own mixer and the bow
  was measured against the body's convex shapes, with the runtime's own grip in place.
  - Eve: everything clear, closest the left thigh at 0.2 cm (`bowRunBack`); the head 5.2 cm.
  - Adam: everything clear, closest the head at 2.2 cm (`bowRunLeft`); the left thigh 3.4 cm.
- **Frames.** They come from the game's renderer and are in the Animation Studio at
  `AnimationAssets/Testing/bow-locomotion/`. The pane was hidden, so they were rendered off-screen without tone
  mapping.

## Limits

- **Turning on the spot.** A very fast flick (the body turns at up to 14/s toward the camera) outruns the step: it
  plays at most 2.2 times the take's pace, and the feet slide for the rest. When the body stops mid-step, the legs blend
  back into the stance over 0.22 s.
- **9 and 12 m/s glide.** They glide as described above.
- **Grips are for the fantasy bow only.** Other bows keep their carry grip over these clips, and their clearance is
  not measured.
- **The pack dodge.** `Dodge_Forward`, which was already in the pack, still uses the carry grip.
- **Bare bodies only.** Armour, clothing and Eve's braids were not checked against the bow.
- **The run stop's last third.** The input is free after 0.6 s, and the rest of the run stop fades under what comes
  next.

## Undo

1. Remove the `Bow_*` and `Aim_Walk_*` names from `public/models/animations/mocap/manifest.json`. The controller then
   falls back to the old stance and gaits.
2. Remove the `pack` grips from the weapons manifest.
