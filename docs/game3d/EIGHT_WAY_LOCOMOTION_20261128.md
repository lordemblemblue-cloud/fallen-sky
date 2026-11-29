# Eight-direction locomotion with the body facing forward (2026-11-28)

The owner's priority fix, relayed by the hub: "The character must maintain its forward-facing orientation during combat
while independently moving in any of the eight directions." "Pressing S must NOT cause the character to turn sideways or
rotate 180 degrees and walk forward."

## The cause (main c52d877e)

- **The body turned toward its travel.** `src/components/game3d/GameWorld3D.jsx` line 4256 turned the body toward the
  movement vector on every move, unless locked on, aiming or drawing the bow:
  `if (!combatAxes && !otsAim.current.aiming && !heldBow.active) { ... model.quaternion.slerp(targetQ, delta * 12) }`.
  With a sword or the daggers drawn, S turned the body 180 degrees and walked it forward.
- **With the bow equipped, two facings fought.** Line 4431 calls `applyOTSAimFacing` (`player/otsAim.mjs`), which turns
  the body to the camera whenever a bow is equipped (14/s), while line 4256 turned it toward the travel (12/s). Moving
  sideways or back, the body settled between the two: sideways.
- **The legs had only one direction.** Lines 4216-4221 took the direction from the keys by priority (S, then A, then D)
  and used it only while locked on or drawing the bow; otherwise the legs always played the forward gait. The diagonal's
  angle (`moveAngle`, line 4436) was sent only then too.
- **No backward or strafe gaits** existed for empty hands, the swords or the fan.

## What changed

1. **One facing rule** (`player/strafeLocomotion.mjs` `holdsFacing`). The body keeps its facing with a weapon in hand,
   the bow equipped, in combat (`isInCombat`), locked on, or aiming.
   - Exploration (empty hands, out of combat, not locked on) still turns the body toward its travel. The hub left this
     rule to me; it is one line to change.
   - Riding, swimming, gliding, air moves and a skill's approach to its target turn toward the travel as before.
2. **The facing, one owner a frame.**
   - The bow, or a held aim: the camera's facing (`applyOTSAimFacing`, unchanged), even when locked on. An archer never
     turns to the lock-on target: the reticle decides where the arrow goes. Before, the lock-on turned the body toward
     the target and the aim turned it back, so it settled halfway.
   - Locked on otherwise: the target (unchanged).
   - Any other weapon, or in combat: the camera's forward (new, `faceYaw`, at the same 14/s). It waits while a blink
     dodge, Phantom Blade's passage or a move that holds the body owns the facing.
   - A bow put away (melted into the hand) still holds the facing, as the bow's camera facing still acts on it.
   - The draw, the release and the shot's recovery never change the rule, so the legs do not flip to forward at the
     release.
3. **Movement** stays camera-relative, and the vector is normalised before it moves the hero: a diagonal is no faster.
4. **The legs.** Every frame, the travel's angle from where the body actually faces (`travelAngle`) picks the nearest
   of four directional gaits. The choice holds 10 degrees past the diagonal, so a key pair on the 45-degree line does not
   flicker. The controller blends the next direction round by the angle: W+A is half the forward walk, half the left
   strafe. S walks backward; A and D strafe.
5. **The blink dodge** asks the same rule whether the keys turned the body, so a double tap still goes by the body, as
   the owner chose.
6. **The gaits while the body keeps its facing:**
   - the bow: its own (longbow pack, unchanged);
   - the daggers: their own (sword-and-shield pack, from `claude/dagger-locomotion-20261128`, merged here);
   - the swords (sword, energy sword, odachi): the sword-and-shield pack's walks, runs and turns, whose right hand carries
     a one-hand sword. The sword keeps its own idle;
   - empty hands in combat, and the fan: a new combat-ready set from the owner's Mixamo Pro Magic Pack (walk and run
     four ways, turns on the spot; its hands are empty). Clips `Ready_*`, states `ready*`.
   - Why not the magic pack for the swords: its raised casting hand put the game's sword blades 5-10 cm into the head.
7. **The gait** follows main's run-intent rule (owner, ec7a67c5) for every family: the walk by default, the run on Shift.
8. **Smoothness fixes found on the way:**
   - The diagonal's neighbour fades out before another fades in. It used to swap clips at full weight: a 27 cm one-frame
     jump of the foot going from W+A to S+D.
   - A gait into the opposite direction crossfades over 0.24 s (other changes 0.16 s); the diagonal eases over 0.25 s
     per whole weight (was 0.12 s).
   - The clip builder: Blender's FBX takes start at frame 1, and sampling from frame 0 repeated the first pose, so every
     dagger and ready clip held all its bones still for one key each cycle. `gltfSource` now samples from the first key;
     the dagger and ready clips are rebuilt.
   - Overlays after the mixer (the diagonal, the turn step, the montage legs, the bow's arm, the lean) are undone before
     the next mixer update (`locomotionUnderlay.restore`). three.js does not rewrite a bone whose clip value has not
     changed, so a held key let the next overlay compound on the last one (a 17 cm one-frame jump).

## Evidence

- **`tests/game3d-eight-way-locomotion.test.mjs`**, on both bodies with the real controller, driven as the world drives
  it (camera-relative keys, the body facing the camera's forward). It covers:
  - the rule;
  - the eight key combinations' angles and speeds;
  - the hold past the diagonal;
  - the frame-rate-independent facing;
  - GameWorld3D's wiring;
  - the ready clips;
  - all eight directions walking and running for empty hands in combat, the sword, the bow and the daggers;
  - rapid changes;
  - the bow drawn, held and loosed while moving;
  - a dagger cut while walking backward;
  - exploration;
  - the turn step;
  - the game's own swords against the body in the swords' gaits.
- **Other tests:** the bow and dagger locomotion tests, blink dodge, dodge flight moments.
- **The full suite against main c52d877e, by failing test name.**
  - Main fails 120 tests in 67 files (the old map's, the caves', the blacksmith's and others).
  - The branch fails exactly the same 120. Its 2 new files pass.
- **ESLint** on every changed file: no errors. GameWorld3D keeps main's 35 warnings.
- **Live, in the game.** The probe held the keys and measured the body's yaw, its travel and the controller's states.
  - Adam, dev server, final code: daggers, sword, bow and empty hands in combat, the eight directions walking and
    running.
    - All 64 right: each direction's own gait, the diagonals half and half, and the body never turning.
    - Travel is at the key's angle, at one speed on diagonals.
  - Adam, production build in `vite preview`: the sword, all 16 right. With the sword put away, exploration still turns
    the body.
  - Adam, dev server, the bow and a lock-on (a stand-in target placed in the page, 40 degrees right of the camera):
    - the body stayed on the camera, not the target; the sword in the same lock turned to the target, showing the lock
      held;
    - swinging the camera 65 degrees off the target, the body followed the camera;
    - drawing and loosing while moving A, S and W+D, the body never left the camera, and the legs kept their direction
      through the draw, the release and the recovery;
    - with the bow put away (Space), S, A and W+D kept the facing on the combat-ready gaits.
  - Eve, dev server, before the swords' gaits and the smoothness fixes:
    - the same checks for the daggers, the sword, the bow and empty hands in combat, plus the bow drawn, held and loosed
      in all eight directions: all right;
    - camera swings while moving: the body follows the camera; the legs keep their direction;
    - turning on the spot steps the legs;
    - a new key pair every 150 ms: the body never turned and never stopped;
    - lock-on, with a stand-in target placed in the page (the staging platform has no enemies): the body faces the
      target, and S walks straight back from it.

## Limits

- **Foot slide at the game's speeds.** The game walks at 4 m/s and runs at 9 m/s. At the fastest natural cadence the
  pack walks cover 1.3-1.6 m/s and the runs 3.9-4.8 m/s. With the walk by default (main's rule), the feet slide about
  2.4-2.9 m/s walking with a weapon, and 5-6 m/s running. The owner chooses between:
  - a slower weapon-ready walk;
  - the run at 4 m/s;
  - accepting the slide.
- **The sword-and-shield strafes** (daggers and swords) turn the shoulders up to 70-77 degrees from their forward stance:
  the shield shoulder leads. The magic and longbow sets stay within 17-43 degrees.
- **The odachi** (1.45 m) grazes Eve's head by 1.9 cm in one frame of the right strafe's start (combat grip). The owner's
  Great Sword pack is its proper source (next in the owner's order).
- **The magic pack's forward stance** turns the chest 45-58 degrees to the right (the casting hand forward); the other
  directions keep close to it.
- **Base44 Preview and Live** are not receiving GitHub main (the sync is stuck, per the hub), so they could not be tested.

## Undo

Revert the commits on `claude/eight-way-locomotion-20261128`. The facing rule is one module and one call site in
GameWorld3D. The clips are the `Ready_*` GLBs and their manifest entries.
