# ART13 — Locomotion production acceptance and repair specification

**Status: review-only proposal; not implementation-ready or accepted.** Agent session `chatgpt-fs-animation-presentation-20261129-0235Z`. Baseline `c52d877e117df0965f332f36c966c197b1e6fe45`. Source evidence is pinned to that main revision unless explicitly identified as a separate branch. Coordination issue [#513](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513). This document is the sole exclusive write path. ART14 acceptance document reserved, not started. No source or binary changes.

## 1. Scope and ownership

ART13 covers locomotion, jumps and falls, plus presentation acceptance of existing bow gait, idle, stop and turns. Preserve gameplay-authoritative world displacement, collision, input, camera, combat timing, stamina and resource rules. Existing AN-01 local studio owns its archer source files; dagger branch and PR #73 touch shared runtime. SYS23 owns proposed world input/facing correction only after explicit release, not implied here. Terrain agent owns approved ledge fixture. No changes to shared index, player controller, manifests, clips, test source, map or live service. Do not restore superseded terrain. Obtain exact current/next path and clip ownership before implementation; no spending or merge/publish authorization.

Read [jump batch report](LOCOMOTION_BATCH1_JUMPS_20261128.md), [bow locomotion report](BOW_LOCOMOTION_20261128.md), [controller](../../src/components/game3d/player/LunaDashboardPlayerController.jsx), [library](../../src/components/game3d/player/playerAnimationLibrary.jsx), [underlay](../../src/components/game3d/player/locomotionUnderlay.js), [cadence sync](../../src/components/game3d/player/fusedLocomotionSync.js), [manifest](../../public/models/animations/mocap/manifest.json). Consult [audit](../project-record/ANIMATION_AUDIT_20261128.md) and [roadmap](../project-record/ANIMATION_ROADMAP_20261128.md). Branch evidence: jump and bow branches ancestors of main at inspection; dagger diverged 2 ahead/61 behind; studio archer v1 diverged 1 ahead/323 behind. Do not merge either branch as part of this document.

## 2. Evidence and acceptance gates

| Scope | Custom binary checks | Status |
|---|---:|---|
| Jump_Start, Jump_Loop, Jump_Land, Fall_Loop for both bodies | 8/8 | structural pass |
| Four-way bow walk and run for both bodies | 16/16 | structural pass |
| Four aim walks, bow idle, stop and two turns for both bodies | 16/16 | structural pass |
| Studio archer v1 (separate branch, ART14 context) | 20/20; 20/20 joins | structural pass only |
| Physical rig bind, in-world ledge fall, all directional runtime tests | NOT RUN in this session | blocked |
| Visual clothing/armor and mobile/WebGPU | NOT RUN | blocked |

60 unique assets checked by custom binary reader through GitHub across prior turns, not full Three/Node tests. Checks include GLB header/length, one animation, finite float values, increasing time keys, and duration. Main clips name expected animation; studio archer clips use generic Animation and manifest identity. Archer marker bounds checked; no studio SHA256 recomputation. Archer normalized quaternion joins max 0.0000034151 degrees and nonrotation endpoint components equal; no missing channels. No claim of velocity, rig binding, foot contact, legal clearance, live test or actual fix. Reports: [jump](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513#issuecomment-7249565125), [archer](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513#issuecomment-7249600628), [gaits](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513#issuecomment-7249779755), [turns](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513#issuecomment-7249806941).

## 3. Jump/fall state contract

| Asset / slot | Duration | Loop | Acceptance |
|---|---:|---|---|
| Jump_Start / jumpStart | 0.233333 s | no | fits 0.24 s state window; take-off only on accepted jump |
| Jump_Loop / jumpLoop | 0.600000 s | yes | airborne continuity and controller movement |
| Fall_Loop / fallLoop | 0.800000 s | yes | genuine ledge fall and transition when falling; no double vertical displacement |
| Jump_Land / jumpLand | 0.216667 s | no | fits 0.22 s window; contact once and recover |

Existing source and metadata preserve in-place motion; physical displacement throughout cycle not established. Prior studio report records 4/4 pack tests and 40/40 related tests, both bodies jump on temporary platform in WebGL, but Fall_Loop not seen live because platform lacks an edge. Jump_Start rapid-joint flags remain. Custom inspection loop closure previously measured Jump_Loop Adam 0.113°, Eve 0.037°; Fall_Loop Adam 0.080°, Eve 0.042°, below existing test's 0.5° threshold. Do not change window, add landRun/landIdle or force motion by clip. Terrain owner to supply isolated reversible safe ledge fixture (no production geometry). Use a stable landing surface and adequate fall duration for at least one loop, with recovery route and no damage/reward testing unless authorized. No fixture coordinates asserted.

## 4. Direction and movement

Preserve camera-relative input basis, normalize diagonals, cancel opposed inputs, lock-facing when explicitly locked, preserve separate mounted/air/swim/glide/dodge/click-to-move behavior. Current free travel intentionally selects forward gait and turns toward travel; SYS23 isolated correct input vectors but competing yaw writers/conditional directional gait. [SYS23 evidence](https://github.com/lordemblemblue-cloud/fallen-sky/issues/514#issuecomment-7249613605). No code fix here. Proposed single world yaw owner and signed travel angle relative to facing; avoid upper-body montage changing authoritative travel. Existing controller already blends adjacent gaits at normalized stride phase, legs only under montage. Verify each:

| Input | Primary/neighbor intent at equal axes |
|---|---|
| W | forward |
| WA | forward + left |
| WD | forward + right |
| A | left |
| D | right |
| S | backward |
| SA | backward + left |
| SD | backward + right |
| A+D or W+S | cancel corresponding axis |

No new diagonal clips needed for this proposed selection fix, but phase alignment must be verified physically; unavailable weapon-specific directional clips must use a declared safe fallback rather than fabricate state. All four directions of bow walk/run have proper metadata and closed rotational loops; four aim walks and bow idle also close. Aim walk cycles forward/back/left/right 1.2/1.483333/1.216667/1.316667 s, bow idle 5.1 s, stop 0.916667 s, turn left/right 1.266667/1.116667 s. Both bodies match durations. Source pack declared owner Mixamo Longbow source and use-in-game license; independent entitlement/release provenance still to verify. Do not include raw proprietary source files.

## 5. Turn-wrap defect candidate and correction decision

Turn clips declare loop:false. Controller currently repeats time modulo clip duration (L1274); underlay normalizes phase modulo 1 (L143) and includes hips in legsOnly, with spine compensation. Four measured local hip end/start quaternion angle discontinuities:

| Body | Left | Right |
|---|---:|---:|
| Adam | 12.484269° | 12.578837° |
| Eve | 6.062034° | 6.094226° |

Measured thigh/shin/foot/toe endpoint rotation differences <=0.127°. Net horizontal hip displacement zero at endpoints for all 16 pass-five assets. Hip angle is total 3D rotation, NOT a yaw measurement. This suggests potential wrap snap, not a confirmed visible defect. Preserve source turn yaw removal and world yaw authority.

Preferred implementation candidate A: produce separate repeat-safe pelvis endpoints in original turn-step assets, retain planted contacts and phase, review all bones and any arm compensation. Candidate B: authorized runtime terminal-to-next-step crossfade for nonloop clip, rather than hard modulo; requires controller/underlay owner and test updates. Choose only one after live reproduction and studio/SYS23 signoff; do not simultaneously change both to conceal root cause. Proposed endpoint criterion <0.5° for a cyclic hip channel (borrowed from jump loop criterion; not existing turn approval), with no regression to leg endpoints. For crossfade, evaluate actual frame-to-frame deltas and no visible discontinuity rather than demanding equal source endpoints. Preserve existing turn thresholds 0.9 rad/s or 0.6 rad accumulated, 0.15 s still hold, 0.22 s settle, 0.6–2.2 rate cap unless authorized. Run-stop is a one-shot, deliberately different endpoints (max 67.96°), never turn it into a loop. Existing 0.6 s busy cap and immediate move/aim/block/dodge/roll/jump/attack yield paths must stay responsive.

## 6. Cadence and foot plant

Controller cap 0.75–1.45; prior bow report at 4 m/s documents Adam forward/back/left/right slide 0/.61/.46/0 m/s and Eve .06/.87/.76/.21. At 9 m/s slide ranges 4.77–5.87 m/s; report also notes glide at 12 m/s. These are previous studio measurements, not fresh tests. Existing longbow run is a jog; directional selection alone cannot solve high-speed glide. Use longer-stride original motions designed against existing speed tiers, not speed or cadence changes without owner decision. Roadmap targets planted displacement <3 mm and run slip <0.05 m/s; measure actual world-space foot contact at ground speed, not only root endpoint or metadata. If infeasible at current speed/rig proportions, report the gap and seek an explicit presentation tradeoff. Do not silently slow players. Preserve passive speed modifiers; test speed transitions and phase.

## 7. Production acceptance matrix (all proposed, not executed)

Run Adam/Eve each, WebGL and WebGPU if available, desktop and touch, applicable weapon combinations and lock states. Record exact commit, renderer, browser/GPU, input device, FPS/frame time, actual state/clip, phase, world displacement and contact trace. Retain original captures or logs outside runtime assets as approved. Negative tests must preserve gameplay gates.

| ID | Scenario | Required result |
|---|---|---|
| L01 | Idle, start, stop, restart, Shift run | matching gait; immediate input yield; no stop lock |
| L02 | All 8 directions, opposing inputs, camera at 8 headings | correct normalized travel and signed blend; no wrong facing |
| L03 | Undrawn bow, aim, draw, hold, release, quick-shot | legs follow travel; chest aim maintained; no duplicate projectile |
| L04 | Lock/unlock and camera-pan transitions | one yaw writer; no forced turn while backpedaling |
| L05 | Jump from flat ground, stationary and moving | start -> loop -> land; no root double motion |
| L06 | Walk off isolated ledge without jumping | actual Fall_Loop selected; land/recover once |
| L07 | Jump beyond ledge, fall at apex | correct fall path; no frozen airborne pose |
| L08 | Land with held input, jump/retry/dodge | existing cancel and recovery boundaries |
| L09 | Turn in place >=3 cycles left/right; slow/fast and reverse | no pelvis wrap snap, no foot teleport |
| L10 | Turn then move/aim/stop mid-step | smooth legs, appropriate hold/settle, input never trapped |
| L11 | Four direction speed tiers and passive modifiers | measure contact displacement and slip; report misses against roadmap |
| L12 | Bow with actual clothing/armor/braids and all applicable grips | no visible penetration; keep draw/combat grip and aim |
| L13 | Mount, swim, glide, dodge, roll, click-to-move | existing specialized motion and collision unchanged |
| L14 | Missing/corrupt or wrong-rig clip | safe fallback; no crash/T-pose; log rejected clip |
| L15 | Device/renderer parity and frame-time comparison | no new stalls, verified active renderer and clip parity |
| L16 | Unfocused tab/paused and resume during turn or fall | correct timing recovery; no stuck state or teleport |

Existing tests to run after isolated checkout with dependencies: `node --test tests/game3d-locomotion-jump-pack.test.mjs tests/game3d-bow-locomotion-pack.test.mjs` and current relevant weapon/controller suites; inspect actual filenames before executing. Add new turn wrap/ledge integration regressions only with path ownership. Full lint/build/CI and physical renderer tests not performed here.

## 8. Handoff, approval and next package

Studio: report current/reserved clip IDs, source rights, original motion capture path, branch/head and both rigs; select turn correction after evidence and review. GEM-X setup and commercially valid Cascadeur use remain unconfirmed; Blender original keyframing fallback if approved. No paid capture or generation. SYS23: verify proposed facing/angle correction against matrix; keep gameplay authority. Terrain: isolated test fixture approval. Asset owner: approved bow/armor combination; no identity or mesh substitution. Owner: approve presentation tradeoff only if target slip cannot be reached; no gameplay balance changes implied. Review this proposal before implementation. Record actual pass/fail, failed cases and exact evidence, never mark ART13 VERIFIED until acceptance criteria and owner approval are met.

Next reserved document `docs/game3d/ART14_ARCHER_ACCEPTANCE.md` only after ART13 documentation review handoff. ART14 implementation still belongs to studio AN-01 pending release; two documented Eve nock/lower penetration flags require physical correction, and current gameplay marker contract must be preserved. No new voice, music, combat or map production claim.

**Delivery gate:** documentation-only draft complete; no runtime execution, assets changed, production acceptance, merge, deployment or credit spend. Global workboard status remains unreconciled.
