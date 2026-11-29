# ART14 — Archer animation production and acceptance specification

**Review-only proposal, not an asset release.** Baseline main `c52d877e117df0965f332f36c966c197b1e6fe45`; agent `chatgpt-fs-animation-presentation-20261129-0235Z`. Current exclusive path this document only; ART15 documentation reserved, not begun. ART13 document delivered to owner review in [PR #536](https://github.com/lordemblemblue-cloud/fallen-sky/pull/536); production remains blocked. [Coordination #513](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513).

## 1. Source and ownership

AN-01 studio session local_49f2a304 owns original archer source, branch `claude/archer-anim-package-20261127` (1 ahead/323 behind at inspection). [Studio report](https://github.com/lordemblemblue-cloud/fallen-sky/blob/claude/archer-anim-package-20261127/docs/game3d/ARCHER_ANIM_PACKAGE_20261127.md), [studio manifest](https://github.com/lordemblemblue-cloud/fallen-sky/blob/claude/archer-anim-package-20261127/public/models/animations/archer/manifest.json) blob 36e2285acbd21d55e088ef917ae51bdb257a78c8. Existing production [weapon manifest](../../public/models/animations/weapons/manifest.json) blob 626bb90200212a3c15d2763db16ca2ab409c6e27 and [binder](../../src/components/game3d/weapons/weaponClipPack.mjs) remain read only. Current binder reads only allowed weapon states in weapon pack folder, binds every track to actor, renames by state, copies timing metadata; separate archer pack not loaded. Do not merge/rebase the studio branch in this task.

Original keyframed Blender fallback from studio; RGB mocap GEM-X setup and commercial Cascadeur license not confirmed. Record source/rights/tool versions before any re-capture; use original motion, no proprietary copied animation, no trial output for shipping contrary to terms, no credit spend. Existing licensed owner longbow mobility assets are distinct from this studio combat pack. Preserve both, no replacement by default. Studio owns motion corrections; SYS22 owns bow gameplay acceptance and SYS23 movement/facing; #73 controller overlap persists. No source, runtime, shared index, manifest, test, rig, terrain or audio write. [SYS coordination](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513#issuecomment-7249974718). No final cast/model or item changes.

## 2. Actual binary evidence

Prior custom audit decoded all 20 actual studio GLBs (ten per fused body). 20/20 magic/size, one animation, manifest byte count, finite floats, strictly increasing input keys, duration within one frame and marker bounds passed. Generic internal name Animation is legitimate because existing weapon binder assigns game state name, not filename equality. 162/279 channels per Adam/Eve clip. All 20 authored joins, including return to idle, match track names, zero nonrotation component endpoint delta, normalized quaternion max angular delta 0.0000034151 degrees; 4 loops closed in prior probe. [Raw results](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513#issuecomment-7249600628). These are structural checks only, not GLTFLoader bind, hash recomputation, visual collision, velocity continuity, release timing in gameplay or actual rig fit. Studio QA labels 10/10 Adam and 8/10 Eve; these are existing documented results, not this session's visual tests. No live tests, Blender corrections or new exports.

## 3. Ten source clips: purpose and integration constraints

| Studio source | Seconds | Visual purpose | Gameplay use proposal |
|---|---:|---|---|
| archer_combat_idle | 2.4 loop | breathing, low ready, head tracks aim | idleBow candidate; keep mobility pack bowIdle for travel-ready grip unless approved |
| archer_nock | 0.8 | bring arrow from quiver to string; nock .6333, cancel .8 | compress/overlap visible nocking, no new quiver inventory |
| archer_raise | 0.4 | raise bow into sightline, establish grip | first part of bowDraw |
| archer_draw | 0.5 | draw to face, shoulder and back tension; full .5 | second part of bowDraw |
| archer_full_draw_aim | 0.3 | settle aim and expansion; full 0 | blend into hold, not additional charge gate |
| archer_sustained_aim | 2.0 loop | controlled breathing, steady string hand | bowHold candidate, resample/retime only |
| archer_release | 0.2 | release fingers and draw-hand recoil; hit .0167, cancel .1 | align to authoritative release event |
| archer_follow_through | 0.45 | recoil settles; cancel .15 | blend into existing shot recovery |
| archer_lower | 0.55 | lower bow clear of body | blend out to carry, cannot hold input |
| archer_return_idle | 0.4 | re-establish idle pose | transition out, never lock movement |

Studio sequence is a deliberate cinematic chain, not a required gameplay sequence. Nock+raise+draw total 1.7 s; existing bowDraw visual .45 s, charge full 1.2 s. Full visual source sequence cannot be played verbatim without breaking responsiveness. Use cinematic version only for noninteractive context if story/cinematic owner separately approves. Gameplay uses retimed poses with existing state timing and existing motion authority. No new animation state approval assumed.

## 4. Production timing contract (both rigs, exact manifest)

| State | Duration | Nock | Full | Hit | Cancel |
|---|---:|---:|---:|---:|---:|
| bowDraw | .45 | .16 | .45 | .45 | .45 |
| bowHold (loop) | 1.6 | — | — | 0 | 1.6 |
| bowRelease | .5 | — | — | 0 | .16 |
| bowQuick | .4167 | .07 | .18 | .20 | .22 |

These are existing visual state/marker values; gameplay authority remains where it currently lives. Do not treat draw/hold hit markers as additional projectile events. Preserve existing charge curve/full 1.2 s, damage, projectile speed, reticle, hit/miss/headshot, cooldown, resource, remote/server authority and current cancel gates; SYS22 must reconcile exact runtime source before implementation. Do not re-tune damage or add input locks. Visual release marker .0167 in studio must align to existing authoritative emission, not delay it or cause double emission. Quick shot needs separately composed/retimed visual path retaining .07/.18/.20/.22; slow nock cannot simply be inserted. A movement cancel must only cut approved recovery, not replay release or bypass cooldown. Failed load retains existing baked clip; no silent missing-pose state.

### Proposed assembly, pending studio/SYS22 review

A. Capture/retarget corrected poses for both rigs. Preserve original files and manifest, produce candidate output only after exact path handoff. B. Build bowDraw .45 from source raise/draw and compatible nock pose; use a piecewise monotonic time map keyed to nock .16 and full .45, rather than uniform squeeze that moves markers. C. Match end of draw to first hold pose; idle-to-draw and hold-to-release should avoid sudden wrist/string offsets. Hold cycle 1.6 s can be resampled from 2.0 s without changing full charge; confirm aim remains stable and breath not overcranked. D. Release .5 candidate composes release, follow-through and settle, keying release to time zero and cancel .16; use blending to locomotion rather than stuffing full .55 lower into a locked state. E. Quick shot .4167 authored/composed with existing four marker windows, not reuse of held shot with delayed emission. F. Preserve current combat/carry pack grip transition; check actual runtime arrow/string positions on both bodies, not just source preview quiver. Candidate mapping not accepted until both rigs, actual meshes and timing tests pass.

## 5. Repair the two documented Eve clips

**E14-NOCK** — `female/archer_nock.glb`, frame 11 at source 60 fps (nominal .183 s assuming zero-based frame index; verify studio frame origin), 2.5 cm bow penetration near LeftUpLeg–LeftLeg. Maintain bow grip anchor and right hand nock trajectory, steer bow limb clear of thigh via forearm/wrist/shoulder IK; check neighboring frames and inter-clip joins, do not shift entire rig or teleport weapon. Preserve .6333 source nock marker and .8 source duration; no gameplay nock delay. Re-evaluate continuous collision and all clothing variants.

**E14-LOWER** — `female/archer_lower.glb`, frame 8 (nominal .133 s if zero-based), 2.3 cm penetration Hips–Spine2. Rework elbow path and cant so bow stays outside torso and front leg; retain handle attachment and a stable lower-to-return-idle transition. Do not repair by shrinking bow or moving character root; don't change entire shared grip just to make one clip pass. Preserve .55 source duration; no artificial recovery locks. Both flags remain unresolved until four-view preview and actual in-game gear measurement passes. If corrected clip endpoints change, check adjacent joins and preserve original source revision for rollback. Recompute new export metadata/checksum with studio QA and compare to previous manifest.

No arbitrary new clearance threshold approved; requirement is no measured penetration and no visible clipping across intended body/gear variations. Use actual weapon geometry plus collision envelopes as diagnostic only. Record min clearance, exact body, equipped item, armor/clothes/braids, frame/time and pose, not just screenshots. If a particular bow geometry cannot fit existing grips, escalate to item/rig owner for variant mapping; do not mutate global grip without handoff. Verify both hands, string contact, arrow orientation, wrist limits, shoulders and elbow paths, contact with armor and bow limbs.

## 6. Movement blending, interruption and presentation

Use current locomotion underlay: gait phase synchronized on movement, upper body holds aim/shot, lower-body adjacent gait blending; preserve single yaw authority (SYS23), correct W/WA/WD/A/D/S/SA/SD for both rigs, including undrawn bow. Backpedal should not turn character toward travel under intended camera-relative policy; separate approved lock-on target-facing. Preserve turn in place, run stop cancellation, jump/fall, dodge/roll/swim/mount/glide gates. Never introduce upper-body source root travel or step displacement into authoritative movement. Validate moving draw/hold/release and diagonal changes, not just idle shots. ART13 turn-wrap and high-speed foot slip remain separate outstanding items, not fixed by archer clip substitution.

Proposed presentation cue: subtle nock/cloth sound and string release, directional spatial projectile whoosh, impact feedback on actual authoritative result, no audio or VFX as damage source. ART19/20 own sound/voice assets; no capture or music generation authorized here. Visual arrows and string render from current runtime, not imported duplicate arrows. Use accessible readable feedback and existing reduced-effects settings; no forced camera snap or zoom. Keep UI/reticle behavior intact. Do not introduce fabricated headshot or impact feedback before authoritative hit result.

## 7. Proposed acceptance matrix (not executed)

Run both fused rigs, representative approved bows and clothes/armor/braids, desktop/touch, WebGL/WebGPU when available, capture exact commit and active renderer, device, state, phase, time markers, event counts and frame performance. No scenario counts as passed by a static file or manifest.

| ID | Scenario | Required observation |
|---|---|---|
| A01 | Load all 20 source GLBs on real target rigs | every track binds, no invalid pose, expected duration and checksum |
| A02 | Four-view nock repair | former 2.5 cm penetration absent with exact bow/rig, nock contact preserved |
| A03 | Four-view lower repair | former 2.3 cm penetration absent, no new hip/torso/leg clipping |
| A04 | All 10 joins per rig after repairs | match pose and smooth velocity; no wrist or bow/string snap |
| A05 | Draw from idle and while moving | visual nock .16/full .45, authoritative charge unchanged |
| A06 | Hold and breathe over 3 cycles | steady aim/string, no root travel, no loop snap |
| A07 | Fully charged release | one authoritative shot, visual release aligned, recovery/cancel .16 retained |
| A08 | Quick shot | exact .07/.18/.20/.22 visual markers, one shot, no forced full hold |
| A09 | Early release and repeated press/hold | existing charge curve and cooldown, no duplicate or unintended shot |
| A10 | Cancel before emission by allowed interruption | no shot if canceled before authority; no phantom effect |
| A11 | Cancel/recover after emission | no repeat projectile; movement resumes at allowed gate |
| A12 | All 8 directions during draw/hold/quick/release | correct legs, aim preserved, no wrong facing or lock-on snap |
| A13 | Idle/run-stop/turn-step then draw and shot | no movement delay; valid transitions and grip |
| A14 | Air/dodge/roll/swim/mount/glide/death gates | existing restrictions and fallback intact |
| A15 | Missing/corrupt pack or rig mismatch | keep baked state fallback, no crash/T-pose |
| A16 | Network or remote presentation replay | no local duplicate damage, authoritative event correlation |
| A17 | Equipment swap during applicable state | no stale bow mesh, grip or stuck string |
| A18 | Mobile joystick and aim, desktop mouse | responsive and appropriate direction, cancel behavior preserved |
| A19 | WebGL/WebGPU, pause/resume, slow frame | consistent markers, no duplicate events or stuck hold |
| A20 | Actual hit/miss/headshot, cue accessibility | feedback reflects authoritative result only; no damage from cue |

Run existing studio test `tests/game3d-archer-anim-package.test.mjs` in its isolated branch checkout; inspect current relevant weapon pack/bow montage/movement tests and charge rules with SYS22. Full Node/Three suite, lint/build, live renderer and physical tests not run by this session. Prior studio QA and ART13 CI are not ART14 acceptance. Do not overwrite old source tests to fit a candidate; negotiate intentional timing changes only through owner/SYS22. Record both passing and failing gates with exact head and evidence.

## 8. Release and handoff

Studio: return exact current/next clip ownership and authorized revision, original source/rights, correction exports and QA. Combat agent: sign off marker/state/event authority and regression scope. Asset agent: return approved rigs/gear compatibility; preserve identity. Terrain agent: provide reversible safe fixture for motion tests only. Owner: review candidate mapping and any desired cinematic variant; do not interpret this packet as approval to integrate. Keep separate branch, preserve existing gameplay manifest until approved, stage one controlled integration slice, rollback to baked clips if rejected. No direct main write, no merge/deploy, no credit spend.

Next reserved: `docs/game3d/ART15_COMBAT_REACTION_ACCEPTANCE.md` (documentation only) after ART14 handoff. ART15 will identify existing original melee, defense and reaction assets, preserve authoritative hit/cancel windows and classify missing clips; no implementation or source asset claim. ART14 remains production blocked until corrections and acceptance.

**Delivery gate:** documentation draft complete, awaiting review. No new asset or runtime changes, no full test suite, no production acceptance. Global workboard remains unreconciled.
