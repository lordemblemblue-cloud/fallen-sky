# Bow attacks in every direction, and the bow's combinations (2026-11-28)

This is the owner's priority fix, sections 3 and 4: the omnidirectional bow attack system and the bow's attack
combinations. The work is split between two branches; the seam was settled through the hub on 2026-11-28.

| Part | Owner | Branch |
|---|---|---|
| The body's facing and the legs' direction: `GameWorld3D.jsx` lines 4221, 4256 and 4436, and a new facing step beside 4428–4431; the gaits, the diagonal blend, turning on the spot | the animation studio (sections 1 and 2: eight-way locomotion, body facing forward) | `claude/eight-way-locomotion-20261128` |
| The bow's attack states, the shot montage over the legs, the arrow's release, the manifestation sequence's hooks | this branch | `claude/bow-directional-combos-20261128` |

## What existed, and what the player could reach

| Bow attack | Where | Reachable from input in the live game? |
|---|---|---|
| Tap: quick shot (`bowQuick`) | owner 2026-11-19; `weaponComboClips.js` `BOW_SHOTS`, pack clips for both bodies | **Yes**: a left-click tap |
| Hold: draw (`bowDraw`), then hold at full draw (`bowHold`), then release (`bowRelease`) | owner 2026-11-19; charge 50 % at 0.7 s, 100 % at 1.2 s (`ArcheryChargeRules.mjs`) | **Yes**: hold the left button (or the right button to aim) |
| Three-shot combo `bowCombo1–3` (quick shot, sidestep-lean shot, overdrawn power shot) | made 2026-11-16 | **No, and it stays so.** Since the owner's 2026-11-19 "one shot per arrow", `LunaDashboardPlayerController.jsx` `requestAttack` (line 1010) sends every bow press to one shot. Only other players' avatars play it. The owner did not choose it (below). |
| The spiritual manifestation sequence | camera, 700 ms window, dodge cancellation and timing table merged (`BowCinematicRules.mjs`) | The sequence runs and drives the camera; **its manifestations wait for the earlier spec** (MI-FS-BOW-01) |
| Bow skills (multi-shot and others) | skill strikes; each arrow plays `bowQuick` | Yes, from the skill keys |

**The owner's answer, 2026-11-28:** asked which bow combinations they meant (`bowCombo1–3`, the manifestation
sequence, or something else), the owner answered "Manifestation sequence". So the bow's combinations are the
spiritual manifestation sequence, and `bowCombo1–3` is not revived. Its content is the missing earlier
"spiritual manifestation archery specification". The hub has asked the owner to paste it again.

## Root causes (file and line on main `c52d877e`)

### 1. Moving with a bow: two rules fought over the body, and the legs were told "forward"

This is fixed by the studio's branch, because the lines are its own. `GameWorld3D.jsx` 4428–4431 turns the body
toward the camera whenever a bow is in hand ("even when RMB is not held"). Three other lines still treated a bow
that is not being drawn as free movement:

| Line | What it did with a bow in hand and the bow not drawn |
|---|---|
| 4221 | `animationDirection = combatLocked \|\| bowDrawAiming ? moveDirection : 'forward'`: the legs were always told `forward` |
| 4256 | the body was turned toward the travel direction at 12/s, against the camera turn at 14/s |
| 4436 | no `moveAngle`, so the diagonal blend had nothing to work with |

A held draw switched all three to the right behaviour, but the mouse-up ends the draw. So every shot's release and
recovery fell back mid-shot. A lock-on did the same to an aimed bow: `updateLockOnRotation` turned the body toward
the target while the reticle (the camera) owns where a bow's arrow goes.

Measured live on Adam (WebGPU, main `c52d877e`, A held to strafe left):

| | Body vs camera | Travel | Legs (controller state / direction) |
|---|---|---|---|
| Moving, bow not drawn | 43–44° off | −95° | `bowWalk` / forward |
| Drawing (button held) | 5–6° | −95° | `bowDraw` / left: correct |
| After the release (the shot and its recovery) | 37–44° off | −95° | `bowQuick` → `bowWalk` / forward |
| Backpedalling (S), bow not drawn | 81–83° off | 175° | `bowWalk` / forward |

**Proof that the rule works.** This branch's first commit `6a70aaea` applied the rule to those four lines (bow in
hand on foot: keep the camera facing, legs take the travel, drawn or not). It was then withdrawn in favour of the
studio's version. Live on both bodies, on the dev server and on a production build:
- the body stayed on the camera line (a steady −5.4°, which is the follow camera's shoulder offset);
- the legs played `bowWalkLeft`, `bowWalkBack` and `bowWalkRight` with the move angle for diagonals, including with
  the camera turning;
- a tap, or a draw and release, while strafing or backpedalling kept those legs through the shot, with no flip.

The studio's rule must give the same results. The three bow conditions were passed to it through the hub:
1. A bow counts as "out" even when it has been put away (dismissed) while still equipped. `applyOTSAimFacing` turns
   the body whenever `otsAim.current.bowEquipped` is true.
2. With a bow, the body faces the camera, never the lock-on target.
3. Strafe mode holds through the draw, the release and the recovery, with `moveAngle` set.

### 2. A tap's arrow left before the string hand opened (fixed here)

The basic bow strike resolved at the mouse-up, firing its projectile then. A tap plays `bowQuick`, which draws first:
its string hand opens 0.2 s into the clip. So the arrow flew up to about 0.17 s before the release, while the nocked
arrow was still on the string. The owner's studio spec asks that "the arrow launches when the hand releases".

### 3. Why the owner may not see changes at all

Base44 (Preview and Live) does not currently receive GitHub main: its sync is stuck, as recorded on 2026-11-28. Work
that is in main can therefore be missing from what the owner plays there. Every check here was done on a local build.

## What this branch changes

- **`combat/ArcheryChargeRules.mjs`.**
  - `BOW_ARROW_ON_RELEASE_FRAME` (true) and `bowReleaseContactIndex()`: a basic arrow leaves on its shot clip's
    release frame (the controller's `hit` cue).
  - It reuses the melee swing's existing contact queue (`pendingMeleeContacts` in `GameWorld3D.jsx`), so there is no
    second combat system.
  - The aim and charge are still the ones at the mouse-up. A shot cut short before its release (a dodge, a hit)
    looses nothing, like a melee swing.
  - Skills and duels keep their own timing.
  - The 700 ms window now starts at the real release too.
  - To undo, set `BOW_ARROW_ON_RELEASE_FRAME` to false.
- **Manifestation integration points** (`combat/BowCinematicRules.mjs`, `player/bowCinematicCamera.mjs`). None of
  them invents content.
  - `BOW_MANIFESTATION_SPEC`: one empty slot (null) for each missing piece: `form`, `placements`, `aerial`,
    `finisher` and `displaces`.
    - The table's `sequence.standardLength` and `sequence.displacementMeters` are null too.
    - `bowManifestationGaps()` lists all seven; `window.__fallenSkyBowCinematic.describe().manifestationGaps` shows
      them live.
  - `bowCinematic.onSequenceEvent(listener)` is the hook a manifestation presenter will subscribe to. Every moment of
    the sequence (begin, advance, dissolve, return, commit, complete, finisher, end) reaches it; it returns its
    remover, and a broken listener never breaks the attack.
  - Already in main: `setManifestation(position)` (where the active manifestation stands, once validated),
    `dodgeOrigin()` (where a dodge from it starts) and the dodge cancellation on the next update.
- **`tests/game3d-bow-directional.test.mjs` (6 tests).** It covers:
  - the release matching and the world's wiring;
  - the manifestation hooks;
  - the real controller: a tap's release cue about 0.17 s after the press, a full draw's on the first frame, and the
    strafe kept under a shot that never stops the player.
- **`tests/game3d-weapon-feel.test.mjs`** pins the contact push, now with the `bow` field.

## Live check of this branch (dev server, WebGPU)

- **Setup.**
  - Own Vite server; the browser pane was hidden, so the game ran on a MessageChannel frame pump at about 57 fps;
    audio was muted.
  - Local character BowCineAdam with the bow summoned.
- **Results.**
  - Two taps: their arrows left 203 ms and 186 ms after the mouse-up, on the shot's release frame. Before this
    branch they left at the mouse-up.
  - A subscribed presenter received `begin`, `advance`, `dissolve`, `return`, `end`.
  - `describe()` listed the seven missing details.
  - No page errors.
- **Arrow timing on both bodies.** The same release code was measured with `6a70aaea` (dev server and production
  build):
  - a tap: 180–197 ms (Eve), 185–197 ms (Adam);
  - a partial draw held 0.8 s: 68–75 ms.

## Tests and lint

- **Full suite.** `node --test --test-reporter=tap tests/ server/game3d/tests/`, compared by failing-test name:

| | Tests | Fail |
|---|---|---|
| Clean main `c52d877e` | 5185 | 210 |
| This branch | 5191 (the 6 new tests) | the same 210 |

- **ESLint** (default formatter) on the changed files: 0 errors. The 35 warnings are main's own, in `GameWorld3D.jsx`.

## The owner's §6 checks: what is playable

| Check | On this branch alone | Once the studio's eight-way branch is in as well |
|---|---|---|
| Standing still: tap, charge, release | Works, arrow on the release frame | The same |
| Moving forward: tap, charge, release | Works: upper-body shot over the walking legs, no stop | The same |
| Moving backward, strafing left or right, diagonals | Shots fire without stopping, but the legs and facing are main's (the fight above) | The body faces the camera, the legs travel eight ways, the shot plays over them: the result `6a70aaea` measured |
| Rapid direction changes | As main | The legs follow the travel. The shot never flips them, because the controller keeps the direction it is told under a shot (tested). |
| Camera rotation while moving and shooting | The aim follows the camera; the body as main | The body follows the camera within a few degrees (measured with `6a70aaea`) |
| Lock-on | As main: the body is pulled toward the target | Needs the studio's facing step to keep an archer on the camera (condition 2). Not checked live: the test platform has no enemies. |
| Combinations (the manifestation sequence) | The sequence, its 700 ms window, dodge cancellation, camera and hooks run; manifestations wait for the spec | The same |

## Open, in the owner's request format

The gaps are recorded as MI-FS-BOW-01 in `docs/game3d/BOW_CINEMATIC_20261128.md`, now updated with the owner's
answer. The seven missing details are listed by `bowManifestationGaps()`.
