# Hand-back: the dodge travels clearly, cuts a combo at any moment, and blends in (Claude, 2026-12-07)

## Project / feature
Fallen Sky Game 3D, player dodge. This is the dodge, combo and montage part of the owner's request of 2026-12-07
16:33 EST. The rest of that request is PR #760 (claim OWNER-20261207-WORLD-FIXES).
- Board claim: OWNER-20261207-DODGE-MONTAGE.
- Owner page: `docs/game3d/DODGE_MONTAGE_20261207.md`.

**Protected scope (AGENTS.md):** this touches dodge-cancellation of the bow and dagger combos.
- The owner asked for this change explicitly ("you should be able to dodge out that combo").
- It must not be merged without the owner's approval.
- The combo clips, hits, cancel points, chain windows and timings are not touched, and neither are the dodge clips or
  `packDodgeTiming.mjs`.

## Why the dodge "went nowhere" and couldn't leave a combo
- **Distance.** The travel was each pack clip's measured reach: 2.35–3.54 m in about 0.6 s (4–6 m/s, walking pace).
- **Combo lock.** A dodge waited for a strike's cancel point:
  - `dodgeCancel` cut a swing only once `swing.time >= comboCancelAt(currentState)`;
  - the combat state machine ranked dodge (7) below attack (8) and combo (9).

## Completed
- **`player/dodgeMontage.mjs`** (new, pure). `DODGE_MONTAGE`:
  - travel: ground 5–6.2 m, air 4.5–5.5 m, the measured reach ×1.6, share 0.9, at most 0.68 s;
  - blend: 0.09 s, or 0.13 s out of a swing;
  - cuts: attack, combo, casting; `cutsSwingAnyTime`.
  - Functions: `dodgeTravelDistance`, `dodgeDashSeconds`, `dodgeMayCut`, `dodgeBlendIn`.
- **`CorePlayerStateMachine.canStart`.** A dodge may start over a locked attack, combo or cast. The priorities are
  unchanged, so hit_react and dead still win.
- **`LunaDashboardPlayerController.jsx`:**
  - `dodgeCancel` cuts a swing at any moment (`DODGE_MONTAGE.cutsSwingAnyTime ||` the old check).
  - `startSpecialMove` crossfades with `dodgeBlendIn({fromSwing})` and `ease:true` (was 0.045 s).
  - With a distance, a steady dodge moves `distance / dodgeDashSeconds(duration)` over the clip's first 90%. Before,
    the clip's "finished" event (mixer before `updateMotion`) cut the last frame of travel.
- **`GameWorld3D.jsx` `startDirectionalDodge`:**
  - distance = `dodgeTravelDistance(plan distance | data.dodgeDistance, { airborne })`;
  - the trail uses the same distance.
  - The double-tap path (`dodgeTaps.keyDown` → `startDirectionalDodge`) is unchanged and now works mid-combo.

## Tests
- `tests/game3d-dodge-montage-20261207.test.mjs`: 11/11.
- These existing tests are rewritten to the owner's new rule (a dodge or blink during a strike is granted; a strike cut
  before its hit lands nothing):
  - `game3d-air-dodge` (hover, cut, queued follow-up, controller source);
  - `game3d-blink-dodge` (refused-where, Phantom Blade hook);
  - `game3d-weapon-montage` (dodge cuts a swing);
  - `game3d-phantom-blade` (no attack under way).
- The 19 files matching dodge|blink|combo|montage|phantom: 212 tests, 13 failures on the branch, the same 13 on main.
- `game3d-jump-travel` passes 12/12.
- Lint: the new and changed files are clean. GameWorld3D.jsx has 22 findings, the same as main.

## Not done / open
- Not played live.
- Spells: whether a dodge cuts a spell's own cast animation is unchanged. The state machine allows it, but the
  controller's busy check decides, and that was not part of this request.
- Pre-existing failures on main are unchanged: the air-dodge controller-source test (`requestBlink`'s two lines), the
  GameWorld3D legs-pass and Phantom Blade wiring tests, and others.
