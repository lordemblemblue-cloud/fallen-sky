# Bow attacks in every direction, and the bow's combinations (2026-11-28)

This is the owner's priority fix, sections 3 and 4: the omnidirectional bow attack system and the bow's attack
combinations. Sections 1 and 2, eight-way locomotion that keeps the body facing forward, belong to the animation
studio. This branch changes only the bow's attack side and the one seam it shares with the legs.

## What existed, and what the player could reach

| Bow attack | Where | Reachable from input in the live game? |
|---|---|---|
| Tap: quick shot (`bowQuick`) | owner 2026-11-19; `weaponComboClips.js` `BOW_SHOTS`, pack clips for both bodies | **Yes**: a left-click tap |
| Hold: draw (`bowDraw`), then hold at full draw (`bowHold`), then release (`bowRelease`) | owner 2026-11-19; charge 50 % at 0.7 s, 100 % at 1.2 s (`ArcheryChargeRules.mjs`) | **Yes**: hold the left button (or the right button to aim) |
| Three-shot combo `bowCombo1–3` (quick shot, sidestep-lean shot, overdrawn power shot) | made 2026-11-16 (`claude/weapon-combo-animations`) | **No, by design.** Since the owner's 2026-11-19 request ("draw while held, the shot on release, one shot per arrow"), `LunaDashboardPlayerController.jsx` `requestAttack` (line 1010 on main `c52d877e`) sends every bow press to one shot. Only other players' avatars still play this combo. |
| Basic-attack sequence and its 700 ms continuation window | owner 2026-11-28; `BowCinematicRules.mjs` (merged) | **Yes**, but it only drives the camera. Its spiritual manifestations wait for the earlier spec (MI-FS-BOW-01). |
| Bow skills (multi-shot and others) | skill strikes; each arrow plays `bowQuick` | Yes, from the skill keys |

No other bow combination exists in the repository, in any of its branches or in the session notes. The owner's
"previously designed bow attack combinations" are therefore either `bowCombo1–3`, the manifestation sequence, or a
design that never reached the repository. The owner is asked which one (Q1 below). None is invented here.

## Root causes (file and line on main `c52d877e`)

### 1. Moving with a bow: two rules fought over the body, and the legs were told "forward"

`GameWorld3D.jsx` 4428–4431 turns the body toward the camera whenever a bow is in hand ("even when RMB is not
held"). Three other lines still treated a bow that is not being drawn as free movement:

| Line | What it did with a bow in hand and the bow not drawn |
|---|---|
| 4221 | `animationDirection = combatLocked \|\| bowDrawAiming ? moveDirection : 'forward'`: the legs were always told `forward` |
| 4256 | the body was turned toward the travel direction at 12/s, against the camera turn at 14/s |
| 4436 | no `moveAngle`, so the studio's diagonal blend had nothing to work with |

A held draw (`bowDrawAiming`) switched all three to the right behaviour, but the mouse-up ends the draw. So every
shot's release and recovery fell back mid-shot.

Measured live on Adam (WebGPU, main `c52d877e`, A held to strafe left):

| | Body vs camera | Travel | Legs (controller state / direction) |
|---|---|---|---|
| Moving, bow not drawn | 43–44° off | −95° | `bowWalk` / forward |
| Drawing (button held) | 5–6° | −95° | `bowDraw` / left: correct |
| After the release (the shot and its recovery) | 37–44° off | −95° | `bowQuick` → `bowWalk` / forward |
| Backpedalling (S), bow not drawn | 81–83° off | 175° | `bowWalk` / forward |

A lock-on did the same to an aimed bow. `updateLockOnRotation` turned the body toward the target while the reticle
(the camera) owns where a bow's arrow goes.

### 2. A tap's arrow left before the string hand opened

The basic bow strike resolved at the mouse-up, firing its projectile then. A tap plays `bowQuick`, which draws first:
its string hand opens 0.2 s into the clip. So the arrow flew up to about 0.17 s before the release, while the nocked
arrow was still on the string. The owner's studio spec asks that "the arrow launches when the hand releases".

### 3. Why the owner may not see changes at all

Base44 (Preview and Live) does not currently receive GitHub main: its sync is stuck, as recorded on 2026-11-28. Work
that is in main can therefore be missing from what the owner plays there. Every check below was done on a local
build of this branch.

## What changed

- **`player/BowMovementRules.mjs` `bowKeepsCameraFacing()`.** One rule: on foot with a bow in hand (not riding,
  swimming or gliding), the body keeps the camera's facing and the legs take the travel direction, drawn or not.
  - `GameWorld3D.jsx` uses it at the four places above: the leg direction, the turn toward travel, the lock-on turn
    and the move angle.
  - Nothing in the controller's gait code (`gaitState`, `blendDiagonal`, `turnOnTheSpot`) is touched: the legs are
    the studio's.
- **`combat/ArcheryChargeRules.mjs`.**
  - `BOW_ARROW_ON_RELEASE_FRAME` (true) and `bowReleaseContactIndex()`: a basic arrow now leaves on its shot clip's
    release frame (the controller's `hit` cue).
  - It reuses the melee swing's existing contact queue (`pendingMeleeContacts`), so there is no second combat system.
  - The aim and charge are still the ones at the mouse-up. A shot cut short before its release (a dodge, a hit)
    looses nothing, like a melee swing.
  - Skills and duels keep their own timing.
  - The 700 ms window (`bowCinematic.release`) now starts at the real release too.
- **Tests.**
  - `tests/game3d-bow-directional.test.mjs` (6) covers the rule, the release matching, the world's wiring, and the
    real controller: a tap's release cue about 0.17 s after the press, a full draw's on the first frame, and the
    strafe kept under a shot.
  - Three older source-pattern tests were updated for the intended change:
    - `game3d-weapon-feel` (the contact queue);
    - `game3d-dodge-flight-moments` (the turn toward travel);
    - `game3d-clone-bow-movement-during-charge` (the leg rule; its two `no-regex-spaces` lint errors from main were
      fixed too).
- **Undo.** Set `BOW_ARROW_ON_RELEASE_FRAME` to false, or make `bowKeepsCameraFacing` return false.

## Live check of this branch (dev server, WebGPU, both bodies)

- **Setup.**
  - Own Vite server; the browser pane was hidden, so the game ran on a MessageChannel frame pump at about 57 fps;
    audio was muted.
  - Local characters BowCineAdam (`fused-male-v1`) and BowCineEve (`fused-female-v1`), with the bow equipped.
  - Synthetic keys and mouse input; the camera turned during the diagonal.
- **Results.** Identical on both bodies. The body sits at a steady −5.4° against the camera's view, which is the
  follow camera's shoulder offset: the body is on the orbit line.

| Movement, bow in hand | Body vs camera | Legs under it |
|---|---|---|
| Strafe left | −5.4° | `bowWalkLeft` / left |
| Tap while strafing | −5.4° | `bowQuick` / left → `bowWalkLeft` / left |
| Draw, then release, while strafing | −5.4° | `bowDraw` / left → `bowQuick` / left → `bowWalkLeft` / left |
| Backpedal, and a tap while backpedalling | −5.4° | `bowWalkBack` / backward, `bowQuick` / backward |
| Diagonal W+D, with the camera turning | −7° to −10.5° (following the camera) | `bowWalkRight` / right, move angle 45° for the diagonal blend |
| Quick change to W+A, and a tap | −5.4° | `bowWalkLeft` / left, `bowQuick` / left |

| Arrow after the mouse-up | Adam | Eve |
|---|---|---|
| Tap (60 ms press), four times | 187–197 ms | 180–196 ms |
| Draw held 0.8 s (a partial draw) | 68 ms | 75 ms |

Before this branch the arrow left at the mouse-up whatever the animation was doing.

**Production build.**
- `vite build` (2.3 s, no errors) then `vite preview` on the same origin, WebGPU, the same two characters.
- Strafe left, a tap while strafing, a draw and release while strafing, backpedal, and a tap while backpedalling.
- Results:
  - The body was at −5.4° against the camera throughout, on both bodies.
  - Arrows left 188–191 ms (Eve) and 185 ms (Adam) after a tap's mouse-up, and 71–72 ms after the partial draw.
  - The camera's sequence ran `active` then `returning`.
  - No page errors.
- The production build has no debug handle on the controller, so the legs' state names were read on the dev server
  only.

**Not covered live:**
- **Lock-on.** The 24 m test platform has no enemies to lock on to. The lock-on line is covered by the source test
  only.
- **Gamepad and touch input.** They reach the same attack path, but were not driven.

**Unchanged from main:** while swimming or gliding with a bow in hand, the body is still pulled between the travel
and the camera. The bow cannot attack there, and the rule leaves those states to their own systems.

## Tests and lint

- **Full suite.** `node --test --test-reporter=tap tests/ server/game3d/tests/`, compared by failing-test name:

| | Tests | Fail |
|---|---|---|
| Clean main `c52d877e` | 5185 | 210 |
| This branch | 5191 (the 6 new tests) | the same 210 |

- **ESLint** (default formatter) on the changed files: 0 errors. The 35 warnings are main's own, in `GameWorld3D.jsx`.

## Combinations: the owner's answer is needed

**Q1.** Which bow combinations do you mean?
- **(a)** Bring back `bowCombo1–3` on repeated left clicks: quick shot, then a fast shot with a sidestep lean, then
  an overdrawn power shot. This would replace "one shot per arrow" (your 2026-11-19 request) for basic clicks.
- **(b)** The spiritual manifestation sequence, which needs the earlier spec you are asked to paste (MI-FS-BOW-01).
- **(c)** Something else: please paste it or say which conversation it is in.

Until then the playable bow set is the tap, the charged hold and release, and the bow skills. Each has its input,
its clip on both bodies, its release frame, its projectile, the existing hit and damage, its recovery, and its
hand-back to directional legs while moving.

## Seam with the animation studio

The proposal was sent to the hub on 2026-11-28 and awaits confirmation:
- the studio owns the legs, the gaits, the eight-way blending and turning on the spot;
- this branch owns the bow's attack states and the upper body over the legs;
- the shared rule is `bowKeepsCameraFacing()`.

If the studio's eight-way branch (`claude/eight-way-locomotion-20261128`) takes over the four `GameWorld3D` lines,
this branch's copy of them is dropped in favour of the studio's.
