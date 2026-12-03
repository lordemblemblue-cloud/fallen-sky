# SYS23 — Directional locomotion, input and facing acceptance

**Review-only candidate; no runtime release.** Baseline main `c52d877e117df0965f332f36c966c197b1e6fe45`.
Claim: `chatgpt-combat-progression-20261129-0235Z`. SYS22 [#569](https://github.com/lordemblemblue-cloud/fallen-sky/pull/569) handed back for owner review. SYS24 reserved documentation only. Coordination [#514](https://github.com/lordemblemblue-cloud/fallen-sky/issues/514), [#73](https://github.com/lordemblemblue-cloud/fallen-sky/pull/73), [ART13 #536](https://github.com/lordemblemblue-cloud/fallen-sky/pull/536), [ART13/14 issue #513](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513). No shared runtime, assets, tests, collision, input settings, balance or authority file writes.

## 1. Separate travel, facing and presentation

The present camera-relative movement basis is correct in isolated checks; do not invert W/A/S/D or copy a separate camera convention. A single grounded movement policy must choose facing before choosing directional animation. Proposed ordinary grounded on-foot behavior: camera-facing strafing and backward movement, as requested; explicit lock and accepted aiming states retain their appropriate facing. Free-travel facing changes are a gameplay behavior change requiring owner review, not a clip import. Preserve existing click-to-move, selected-ability approach, mounted, swimming, gliding, blink, dash, roll, air travel, knockback and death exceptions. Never let a visual root animation advance collision or override an authoritative displacement.

| Input | Camera-relative travel | Equal-axis gait intent |
|---|---|---|
| W | Forward | Forward |
| W+A | Forward-left | Forward + left |
| W+D | Forward-right | Forward + right |
| A | Left | Left |
| D | Right | Right |
| S | Backward | Backward |
| S+A | Backward-left | Backward + left |
| S+D | Backward-right | Backward + right |
| W+S / A+D | Opposed axis cancels | Remaining axis or idle |

Normalize diagonals to the same accepted speed. At nonzero yaw, travel remains relative to the camera; the animation angle is relative to the actual chosen body facing, not a raw key label. Opposed keys do not create ghost strafing or turns. Use existing four-way gaits and adjacent phase-aware blend; no invented diagonal asset requirement. If a clip is absent, use an explicit compatible fallback and report the missing asset.

## 2. Evidence and defect candidates

| Source | Current observation | Required action |
|---|---|---|
| GameWorld3D.jsx L4145–4149 | Common camera yaw forward/right basis | Preserve |
| L4203–4239 | Shift run, swimming/gliding exception, existing movement gates, normalize diagonals | Preserve; test blocked movement and speed |
| L4216–4222 | Raw S>A>D>W priority; unlocked/undrawn gait always forward | Derive gait from accepted travel relative to chosen facing |
| L4252–4256 | Unlocked, un-aimed travel writes root rotation toward movement | Coordinate one facing owner, avoid competing writes |
| L4430–4438 | updateLockOnRotation then applyOTSAimFacing; angle emitted only when locked/drawing | Verify explicit lock and bow-equipped undrawn state; resolve arbitration before gait |
| otsAim.mjs L113–120 | Equipped bow alone can rotate toward camera even when not drawing | Potential competing yaw writer; prove runtime reproduction |
| controller L1281–1302 | Adjacent gait blending already uses signed angle/stride phase | Reuse existing blender; ART13 owns clip compatibility and turn-wrap review |
| world L4444 | sprintHeld:false; Shift is existing run input | Do not introduce a new sprint tier, key or speed |

Pinned source blobs: GameWorld3D `8fc96f4b8eb2721662d8e05f5cfa65316ece0c36`; Game3DGame2Camera `08bc7deb5cdc97c4818c746901d96a6d1bf7f36d`; Game3DMovementInput `bd08c4a53470a1b6959a67e4e88fa721c060a0ef`; otsAim `710ab68cb2de9805b760b737533c5740b1040acb`; controller `e8ed24c207c3bb82956d9ad9f45a7bf694a26bc6`. Source observations are not proof of a live camera snap.

## 3. Proposed implementation order (not implemented)

1. Reproduce ordinary W/A/S/D and bow-equipped undrawn yaw with a deterministic frame trace capturing camera yaw, chosen facing, accepted travel, raw axes, movement mode, gait name and blend angle. Keep diagnostics private/local and temporary; no new production telemetry or player data collection.
2. Define one facing decision per grounded update: exclusive traversal/forced motion retains its existing owner; valid explicit lock retains target-facing; accepted aim/bow presentation uses camera-facing where compatible; ordinary camera-relative on-foot movement uses proposed camera-facing policy. Resolve lock-versus-aim precedence with SYS21/22 and owner before changing code. Do not modify remote avatar rotation or camera orbit by implication.
3. Derive direction from actual planar travel relative to selected facing after arbitration. Distinguish intended motion from collision-resolved displacement so a wall does not falsely report traversal; preserve existing blocked movement/idle presentation policy until tested. Equal-axis diagonal uses adjacent cardinal gait blending. Cancel opposing input before selection. No additional normalization or speed multiplier in the animation layer.
4. Preserve Shift run, walk, crouch, weapon move multipliers, existing resources and movement gates. Record measured distance over equal time for each cardinal and diagonal on an approved flat fixture. Compare 30/60/120 Hz and variable frame steps; document actual tolerances from current tests/approved design rather than inventing speed values.
5. Preserve bow charge/contact timing and movement permission; separate upper montage and lower gait. Preserve collision, water, glider and dodge ownership. ART13/14 owns clip/rig acceptance (including turn wrap); avoid modifying clip durations, root motion, manifests or shared animation library under SYS23.
6. Add focused behavioral regression before correction. First production change should address a reproduced yaw arbitration or gait-selection defect, not rewrite the entire player controller. Get exact file and test ownership release before any implementation.

## 4. Acceptance matrix

| ID | Scenario | Required evidence / expected result |
|---|---|---|
| C23-01 | W/A/S/D and four diagonals, eight camera yaw angles | Correct camera-relative projection and equal diagonal speed |
| C23-02 | W+S, A+D, all four, opposing plus remaining key | Cancel opposed axes; idle or correct remaining travel |
| C23-03 | Ordinary backward/strafe, empty role, sword, dagger, shield | Approved facing and directional gait, no 180-degree turn to replace backpedal |
| C23-04 | Bow equipped undrawn, drawn, release, rapid aim toggle | One facing owner; no sudden rotation, shot timing intact |
| C23-05 | Explicit target lock, strafe, target dies/despawns, unlock | No unwanted retarget or camera snap; valid travel continues |
| C23-06 | Shift run with all eight directions; crouch; frame-rate variations | Existing speed/resource policy, normalized travel, stable blend |
| C23-07 | Movement into wall, gate, slope, approved ledge | Collision/traversal respected; no clip-derived displacement |
| C23-08 | Mounted/flight, swim, glide, jump/fall/land | Existing special-mode authority; no grounded gait override |
| C23-09 | Roll, blink, dash, CC, death, menu, character switch | Existing legitimate movement locks and cancellation; no sticky input |
| C23-10 | Click-to-move and selected-ability approach | Explicit approach only; WASD cancellation and collision retained |
| C23-11 | Mouse, keyboard rebinding, controller, mobile joystick; focus lost | No inverted/missing/stuck axis; consistent camera-relative intent |
| C23-12 | Adam/Eve canonical rigs, armor, walk/run/aim, transitions | Correct phase/foot contact; ART13/14 signoff, no T-pose |
| C23-13 | Two clients, reconnect, remote pose and world position | No duplicate or false authoritative movement; remote visual parity |
| C23-14 | Live/preview, WebGL/WebGPU, low-end/mobile | Record frame pacing and input responsiveness; no visual regression |

## 5. Test ledger and release gate

Prior pass 3: 96/96 isolated camera-relative vector checks (12 input combinations × eight yaw angles), exact copied source functions verified before execution; normalization modeled from world, not full engine. 13/13 static source observations matched. Existing `tests/game3d-clone-bow-movement-during-charge.test.mjs` source assertions independently evaluated: 16 matched, two mismatched older regex patterns (air dash/blink canMove restrictions and melee montage override). These are not full-suite results; do not remove existing legitimate restrictions merely to satisfy regex. `tests/game3d-bow-locomotion-pack.test.mjs` requires Three/esbuild/assets and was NOT RUN. ART13 #536 records binary structural checks, not proof of physical foot contact or runtime alignment; consume it read-only. No new runtime tests in this documentation increment.

After explicit source handoff, run existing movement/camera/input, bow locomotion, melee, dodge/air/swim/glide, mount, and keybind suites on exact current main and candidate. Add focused frame-trace tests, approved collision fixture tests, actual controller/rig tests and physical device QA. Record the exact commands, head SHA, baseline and candidate failures, screenshots/video and measured distance/frame data. Full repository build/lint/security, provider, two-client and live checks remain NOT RUN in this workstream. Do not mark implemented/accepted or merge on documentation evidence.

**Handoff:** SYS23 documentation only; production blocked by #73/legacy shared paths, pending ART13/14 coordination. Next reserved SYS24 documentation only; character model/rig ownership ART01/02, item and reward history remain untouched. No merge, deployment, balance or flag changes.
