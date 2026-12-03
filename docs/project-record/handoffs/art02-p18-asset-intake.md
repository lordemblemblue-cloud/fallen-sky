# ART02 — O18 protagonist asset intake and physical-overlap acceptance

**REVIEW ONLY / NOT PRODUCTION APPROVED.** Session `chatgpt-art-asset-intake-20261129-docs`; pinned main `c52d877e117df0965f332f36c966c197b1e6fe45`; coordination [#515](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515). ART01 was handed back for review in [draft #566](https://github.com/lordemblemblue-cloud/fallen-sky/pull/566#issuecomment-7250036678), not accepted. ART02 owns only this new document. ART03 next reserved: `docs/project-record/handoffs/art03-moon-goddess-asset-intake.md`; no work on it before review handoff and renewed checks. No physical assets, shared interfaces, story decisions, runtime or terrain transferred.

## 1. Character identity and continuity

O18 denotes the older playable protagonist in the original devastated reality (also referred to as P18 in the asset queue). P15 denotes the younger playable protagonist in the preserved reality. Both are genuine lived physical selves; neither is a recording, reflection, ghost or illusion. The M05 physical death remains fixed; the local chronology of O18 relative to M05 and the causal mechanism are not decided here. CAN02 and CAN03 belong to the mythology team. [CAN02 draft #575](https://github.com/lordemblemblue-cloud/fallen-sky/pull/575) is a proposal, not approved canon; do not use its proposed model of life force to change art or encounter state.

Preserve the exact original owner-approved character identity. O18 must read as the same person three years older through approved facial landmarks, expression habits, proportions and silhouette continuity, not a different character selected from legacy avatars. Age progression should be plausible and age-appropriate, not exaggerated into an unrelated adult face. Proposed visual contrast: maintained practical clothing and calmer posture in P15 versus wear, repaired practical garments, dust and guarded movement in O18, with damage, scars or costume history only if approved. World lighting may differ; do not bake a red tint into the skin or globally recolor P15. The older hero's protective competence is conveyed by movement and performance, not unexplained armor, mandatory weapons or invented powers. No specific hair, gender presentation, garment, scars, source or name is newly approved by this dossier.

Intake return:
- Exact approved O18 source GLB/FBX and editable source project, hash/version, creator and license/commercial-use evidence; exact P15 counterpart source/hash and approved paired references (front/side/back and neutral expression).
- Approved age comparison, facial feature correspondence, silhouette, body height, rest pose, axis, footwear, clothing and permitted visual wear. Proposed O18 height range 1.68–1.78 m is a planning value from the character blueprint, not an approved height.
- Existing character/art/animation owner and current/next physical scope, exact branches/PRs and explicit handoff; no model substitution or paid generation inferred from generic continuation.
- Preserve originals immutable; derive separately named LOW/MID variants only. No mandatory high-poly sculpt or bake. Proposed body-only budget 2–6k LOW and 8–18k MID triangles; profile hair, clothing, armor, equipment, materials, texture memory and draw calls separately. Budget is not final acceptance.

## 2. What candidate evidence does and does not establish

Read [ART01 #566](https://github.com/lordemblemblue-cloud/fallen-sky/pull/566) and actual prior binary evidence [#515 pass 2](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249575503), [pass 3](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249617071), [pass 4](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249788272), [pass 5](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249820339) and [pass 6](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249865735). The four inspected GLBs are unmapped legacy candidates; no P15/O18 model assigned. No new binary tests executed for this dossier.

| Candidate | Useful evidence | Unresolved |
|---|---|---|
| Female_Fused_v2 | 93 joints, 14 clips, 28,905 triangles, 5.46 MB; declared fused-female-v1 root extras; 20/280 sampled primitive-pose extreme-edge warnings | Actual loader ID propagation, consistent +90° bind-space convention, visual fit, identity and rights |
| Genisho_FUSED_Animated | 66 joints, 16 clips, 25,752 triangles; exact local skeletal match with curly variant | 56/80 primitive-pose warnings, named walk absent, large atlas, no root calibrated rig ID, identity and rights |
| Genisho_Curly_FUSED_Animated | 66 joints, 16 clips, 23,239 triangles; exact local skeletal match with non-curly | 59/80 warnings, same clip/name and atlas limitations, identity and rights |
| Artemis_FUSED_Animated | 65 joints, 11 clips, 29,709 triangles; named idle/walk/run | 41/55 warnings, right-hand rest rotation differs 157.484° from Genisho, large atlas, identity and rights |

Prior four-candidate audit: 57 clips, 8,315/16,550 frames at 30/60 Hz and 1,806,391 total joint transforms finite/nonsingular; 10,853,710 CPU vertex-pose evaluations finite; zero newly near-zero-area triangle events at sampled times; zero mismatches/gaps among 214,470 coincident pairs in four selected primitives/poses. Six pairwise CPU-array isolation checks per rate passed. All eight hands have named landmarks and valid mirrored palm bases. These are offline numerical diagnostics, not proof of actual Three.js skinning, mixer independence, collision, weapon fit, mobile or WebGPU acceptance. Extreme-edge warning thresholds are exploratory and uneven sample counts preclude candidate ranking. Hip and upper-leg hotspot areas are the first visual inspection target; no blind weld or reweight. Three candidate atlases are 8192 JPEG with apparently unused images; verify resource use and compare appearance before approved repacking. No inferred canonical pairing, no claim that two Genisho hair variants represent ages.

## 3. Production geometry, materials, rig and attachments

Preserve source lineage between approved age variants but retain distinct physical actor assets. Use metres, +Y up, calibrated forward direction (+Z proposed), ground midpoint origin; validate actual renderer/controller convention before scaling. For each age independently verify neutral pose, hip height, capsule, hands/feet/head placement, complete skeletal hierarchy, rest/inverse-bind matrices, finite skin weights and index bounds, max four normalized influences where feasible, texture/UV/normal/tangent integrity and exported GLB validation. LOW/MID must preserve facial identity and identical attachment/bone conventions within that age. Cross-age animations require measured retarget and approved pose correction, never assume identical names imply identical bind transforms. Keep garment layers inspectable and avoid hidden-body hacks without review.

Reuse the existing weapon runtime and its rig-specific matching/fallback, not a second inventory or equipment system. Manifest blob ac097ab34409ee2f00cd6a758eccb74e76025dc6, playerWeaponRuntime.js 90c17d5f43fe23be6f596d359a1aca918619c0c2 and weaponGripMath.js c37c2ac13a1138fb30895371708458da04ddaf4b were inspected in prior passes. Verify explicit approved rig ID, real loader transfer, unitsPerMetre, bind-space palm basis, sword/dagger grip and guard, bow left grip/right draw hand/string/nock and sheath. Never spoof fused or legacy rig IDs. O18's equipment remains independently owned; visual gear is not an inventory grant (R138). No forced weapon, mandatory bow or divine shield. If equipment is absent, the established guard posture/ordinary movement alternatives must be evaluated by gameplay owners. Logical proposed sockets from the character blueprint: weapon_right/left, back_weapon, bow_grip, quiver_back, headgear, chest_armor, hip_left/right, hand_vfx_l/r, footstep_l/r, gaze_target. These are review labels, not a new runtime schema. Record bone transforms and measured socket fit for each quality tier.

Material ownership: wear/dust, damage tint, cloak state and other mutable per-actor presentation must be isolated; share immutable textures/geometry only under explicit resource lifetime management. Keep each age's original appearance in neutral light. Compare matched camera, exposure and pose on both tiers; record source/output hashes, triangle and material counts, texture dimensions and memory, export settings and measured load/frame time. No automatic texture downscale or model replacement authorized here.

## 4. M10 physical-overlap performance matrix

Read-only primary M10/Phase57/R116 references are authoritative; the current [M10 production draft #572](https://github.com/lordemblemblue-cloud/fallen-sky/pull/572) provides proposed staging, not final choreography or tuning. R129 requires two real actors. The role-only Unknown Woman remains unnamed; older protagonist protects a stranger, younger notices resemblance, no confirmed identity reveal. No Celestial Sight, new ability, divine victory, optional dependency or forced weapon. Stage actual separate rigs with one active controller, not model swap or duplicate render proxy. Preserve physical collision and verified floor; avoid an authored camera that hides collision faults. No full dual-world render or separate world physics just for this encounter.

| Beat | O18 performance acceptance | P15 / control / safety boundary |
|---|---|---|
| M10_INTERCEPTED | actual step from local threshold into attack path, equipped weapon or existing guard, grounded contact, force reaction and recovery | P15 remains behind O18, safe; mandatory authored rescue once, no reaction prompt/resource cost; no ghost substitute |
| CHILD_SAFE_ARCH | maintain protective posture and look toward threat; no forced loadout | younger physically reaches sheltered arch; both placements/rigs/collision ready before control transfer |
| DEFENSE_1 | existing lateral movement/guard; pressure not boss damage race | older controlled, younger independently staged at protected wait; no accidental target or damage |
| DEFENSE_2 | readable arc reaction, ordinary movement; no mandatory counter | verified next child wait and collision before advancing |
| DEFENSE_3 | recover from seal-side wave; clear retreat readiness | protected breather and safe path; no stacked unreadable attack after pause/hitch |
| CHILD_EXIT_SAFE | staged defender retains pose and distinct state; no teleport | younger controlled and actual safe ledge/ramp exit; no optional movement required |
| OLDER_RETREAT_SAFE | physical withdrawal to original-world safe exit; genuine retreat, no victory pose | younger already independently safe; switch after readiness, reset targets |
| SEAM_CLOSED | no disappearance midstep or occupied collision unload | both current safe placements AND distinct exit receipts; no closure on historical flag alone |
| M10_COMPLETE | grounded recovery and directions toward original mining refuge | M11 eligibility only; no automatic acceptance or invented inventory transfer |

Source draft proposes 3 × 12 active seconds and telegraphs; durations and damage remain gameplay proposals, not asset contract or final balance. Match actual accepted clip timing, readable anticipation and ordinary movement, safe interruption and pause behavior. Accessible skip preserves real authored rescue and recognition once; captions and reduced-motion/mute pathways preserve essential meaning. The goddess remains dangerous and undefeated. Do not bake attack, damage, receipt or control authority into animation event markers; consult SYS and ART13/14/15 owners. Actual local collision paths/anchors, survey, visibility and performance require terrain/runtime clearance. Avoid new identity-reveal shots, matching nameplates, forced camera or spoilers earlier than approved story.

## 5. Paired-actor isolation acceptance tests (planned, NOT RUN)

Use two independently loaded approved actor assets with distinct actor IDs, one active controller, separate skeleton/bone objects, mixers/actions, mutable material/gear state and collision transforms. Test using actual engine loader/renderer and authorized scene fixture, not CPU-only arrays. Capture exact asset hashes, branch/head, GPU/device, renderer, quality, clip/pose and control state for every case. The following are proposed observations, not implemented APIs or receipt schema.

| ID | Test action | Required observable result |
|---|---|---|
| O18-T01 | load both in neutral and simultaneous animated pose | two real rig instances, separate joint state; no missing/incorrect mesh, bind offset or shared skeleton |
| O18-T02 | advance/stop/seek O18 animation independently | P15 pose hash/visible pose unchanged except its own clock/commands; vice versa |
| O18-T03 | equip/change O18 gear, tint or material parameter | P15 mesh/gear/material state unchanged; no inventory grant or shared mutable state |
| O18-T04 | move O18 through approved intercept/contact, P15 staged | grounded step and contact, no unintended collision penetration, P15 protected, only one controlled |
| O18-T05 | swap controls at each authorized safe point | prior movement input and targets cleared, no duplicate controller, other actor remains physical and staged |
| O18-T06 | fail readiness of destination rig, collision or asset | no transfer/receipt, preserve last verified safe source, recover once; no invisible substitute |
| O18-T07 | pause/load/retry between defense beats | no offscreen timer advancement or repeat authored rescue; actual committed narrative state preserved by runtime owner |
| O18-T08 | switch quality on one actor while both present | no identity, bind, grip/socket or pose discontinuity; other actor remains intact |
| O18-T09 | unload/dispose and reload one actor | remaining actor still animates/renders with valid resources; shared immutable resources retained until final owner releases |
| O18-T10 | exercise each existing weapon role plus movement-only | readable guard/retreat and reliable contacts, no forced gear or new ability |
| O18-T11 | validate both safe exits; move one back/mark floor unready | closure blocked until both *current* safe positions and authoritative receipt checks pass; no occupied collision unload |
| O18-T12 | compare WebGPU, supported fallback and mobile | stable actual dual-actor rendering, acceptable measured frame-time/memory/load with approved thresholds; no fake FPS claim |
| O18-T13 | reduced-motion, mute/captions and skip | essential rescue/resemblance/retreat readable without extra identity confirmation or repeated event |
| O18-T14 | after retreat, load original refuge lead and restore checkpoint | correct original actor/phase and independent gear; no premature younger visit or story revelation |

Do not mark any row passed until actual device/engine evidence is available. Thresholds for deformation, clearance, input/control timing and performance require agreement; record exact measured values rather than invented acceptance. Actor, receipt, reward/save and phase authority are separate runtime work.

## 6. Delivery and review gates

| Gate | Evidence required | Current state |
|---|---|---|
| O0 canonical pair | exact original P15/O18 hashes, owner-approved paired identity/height, rights and physical-scope handoff | BLOCKED |
| O1 import/mesh | full validator, actual GLTFLoader neutral pose, seam/weights and texture audit | PARTIAL historical candidate-only evidence |
| O2 rig/animation | approved bind and retarget maps, walk/run/turn/stop, guard/hit/retreat, interruption and cue captures | PARTIAL historical CPU evidence; playback NOT RUN |
| O3 equipment | actual grip/nock/socket/clothing clearance and independent owned gear | NOT RUN |
| O4 tiers | approved LOW/MID exports plus source, stable bones/sockets and measured resource use | NOT RUN |
| O5 dual actors | O18-T01–T11 plus actual collision, camera and lifecycle evidence | NOT RUN |
| O6 device/accessibility | O18-T12–T14 on actual supported devices, performance thresholds approved | NOT RUN |
| O7 acceptance | signed owner/character/animation/runtime review, source/output hashes, unresolved issues cleared | BLOCKED |

Next owner return is O0: identify the approved original pair, rights and exact physical scopes. Do not generate, optimize or replace until authorization; no paid credits. ART01 and ART02 dossiers can be reviewed together without integrating either. ART03 is next reserved documentation only. Preserve canon and endings, primary sources, shared indices/registries, runtime, terrain and animation assets. This is a standalone review handoff; no physical model or new technical tests delivered. No merge/publish authorized.
