# ART01 — P15 protagonist asset intake and acceptance dossier

**Status: REVIEW ONLY / NOT PRODUCTION APPROVED.** Owner-assigned ART01–ART12 queue. Claim: `chatgpt-art-asset-intake-20261129-docs`. Pinned main: `c52d877e117df0965f332f36c966c197b1e6fe45`. [Evidence and coordination issue #515](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515). Next reserved documentation item: ART02, `docs/project-record/handoffs/art02-p18-asset-intake.md`; reservation is not permission to start that file before review/handoff. This document neither assigns nor replaces a model, approves canon, modifies rigs, generates clips, spends credits or enables a scene.

## 1. Identity, rights and source preservation

The P15 role is the younger protagonist in the preserved reality. Preserve the approved original character appearance, identity continuity with P18, age-appropriate practical maintained clothing, and the non-spoiler staging in R134/M01. Do not infer identity from file names, actor gender, prior AXE avatars or a similar appearance. Existing user character blueprint specifies LOW/MID only; no high-poly requirement. Proposed body-height target 1.55–1.65 m and body-only 2–6k low/8–18k mid triangles are planning values, not approved scale or a measured budget. Hair, garments, attached gear, shadows, textures and draw calls must be measured separately; use metres, +Y up, agreed forward axis (+Z proposed), origin between feet and a consistent bind pose. Do not alter a source to meet an unapproved target.

Required owner/character-team return before mutation:
- exact original GLB/FBX/source file and SHA-256, source asset/version identifier, creator/tool and license/commercial rights evidence (not presumed from upload);
- explicit P15 mapping, approved face and silhouette reference, calibrated body height, clothing/gear separation and accepted source retention location;
- exact current/next physical art, texture, rig, animation and terrain scopes from Claude/Gemini/animation owners; report source paths, branch/PR, conflicting interfaces and handoff; no path ownership is transferred by this dossier;
- immutable original, distinct derived low/mid exports, source project, textures, manifests, QA evidence and review signatures. Record any approved asset substitutions separately; no paid generation without approval.

## 2. Actual candidate evidence, not an identity mapping

The following uploaded GLBs were inspected read-only in earlier passes. All remain candidates/legacy assets, not confirmed P15/P18 sources.

| File | SHA-256 | Bytes | Triangles | Joints | Clips |
|---|---|---:|---:|---:|---:|
| Female_Fused_v2.glb | 869afcb71bd4d1ea39916cb5c9b2ddd659336e801a00588789ad1c8daefe55a1 | 5463668 | 28905 | 93 | 14 |
| Genisho_FUSED_Animated.glb | 8ae30587bacc252639d078f586fdca480c714d796d50c6a160f2be19fd9c3ea8 | 22263352 | 25752 | 66 | 16 |
| Genisho_Curly_FUSED_Animated.glb | 2b7b90cacf42d9ed6bb01d67f2c59d1dfddea788b5c35530f3d63f1202d99905 | 27489520 | 23239 | 66 | 16 |
| Artemis_FUSED_Animated.glb | b393ec0bcfcabf61a95fb0ac3fbe9db7b592ec73e5bda8107f740479f85d0f59 | 22386900 | 29709 | 65 | 11 |

Binary checks: all four GLB headers/declared lengths valid; no external image/buffer URI; 145,124 vertex records tested, zero out-of-range joint indices or weight-sum errors >0.001, max four influences. This is a narrow audit, not complete glTF validation. Three larger models embed two 8192 JPEGs with only one atlas referenced by the inspected texture/material; verify unused resources before optimizing. Female V2 uses three 2048 JPEGs and a 4×4 cap texture. Experimental neck-repair metadata on three Tripo candidates; watertight topology, facial deformation and source rights not established.

Rig checks: both Genisho variants have identical local skeletal transforms; six pair comparisons, no shared-name parent hierarchy mismatch. Right-hand local rotation delta Artemis/Genisho 157.484°, Artemis/Female V2 133.050°, Female V2/Genisho 24.718°. Female V2 common +90° bind product offset; do not blindly correct inverse binds. 57 embedded clips sampled at 30/60 Hz (8,315/16,550 frames; 604,029/1,202,362 joint transforms), all finite and nonsingular. Six independent CPU pose-array pair checks passed at each rate, not actual engine clone/disposal proof.

CPU skin checks: five poses per clip, 285 clip poses, 495 primitive poses, 10,853,710 vertex-pose evaluations all finite; two near-zero rest triangles, zero newly near-zero triangle events at sampled poses. Exploratory extreme edge ratio threshold <0.1 or >5 (not acceptance criteria) flags 176 primitive poses. Highest recorded ratios: Artemis climb.001 at 1.75s 17.0453×, Genisho and Curly front_kick_01 at 1.25s 14.8538×, Female V2 Chidori_Ultimate at 2.10s 5.5020×. Each hotspot has hip/upper-leg influences. In maximum-stretch sampled primitives, 214,470 coincident-vertex pairs had zero weight mismatches or gaps; do not weld indiscriminately. Test normal/tangent/texture seams and rendered deformation separately. Eight hand landmark sets and mirrored palm bases valid; actual weapon contacts untested.

Detailed evidence: [binary](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249575503), [rig](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249617071), [pose sampling](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249788272), [skinning](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249820339), [topology and palms](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249865735). Original binaries unchanged.

## 3. Opening scene cue coverage and exclusions

Read-only R134 role/cue contract and [M01 review request #515](https://github.com/lordemblemblue-cloud/fallen-sky/issues/515#issuecomment-7249922645). The following are literal embedded animation names found by parsing the four GLBs. Names alone do not prove motion semantics, directional coverage, retargeting, loop continuity or compatibility. No clip is approved by this table.

| Cue family | Female V2 | Artemis | Genisho / Curly |
|---|---|---|---|
| Neutral idle | Idle, Stand | idle.001 | idle |
| Walk | Walk | walk.001 | no explicitly named walk |
| Run | Run | run.001 | run |
| Concern/reaction | no explicit afraid clip | afraid.001 | afraid |
| Bow role | Bow_Draw, Bow_Sheathe | no explicit bow draw | bow (ambiguous; do not infer draw) |
| Melee role | no explicit slash | no explicit slash | slash |
| Opening dedicated pack adjustment, eye shield, cart strap hold/cancel, turn/stop, look | no exact named clips for any candidate | same | same |

ART13/ART14 own physical clip work separately; do not rename, duplicate or synthesize clips to fill this matrix. Provide clip IDs, source hashes, expected root/locomotion behavior, event marker or state-machine semantics, approved additive masks, loop/cancel compatibility and visual captures. Pack adjustment and eye shield are idle-only/additive, no locomotion freeze or forced camera; stop/cancel on movement. Cart strap help is optional: hold, release, interruption, release grip and resume movement without teleport. Animal/bird responses belong to their actor owners, do not play on P15. Reactions should read as concern or retreat with real movement, not force an unapproved combat lock. Role-equipment combat and aftermath use approved gameplay ability semantics, never introduce a reveal of older counterpart before M04. Woman in Light stays non-spoiler; caption and mute/reduced-motion paths preserve essential cue meaning. Do not infer a new narrative event or actor identity.

## 4. Equipment and two-actor integration contract (proposal, no shared interface write)

Current `public/game3d/weapons/manifest.json` blob ac097ab34409ee2f00cd6a758eccb74e76025dc6: six weapons, four calibrated rigs; fused-female-v1 and fused-male-v1 use explicit rig ID and independent units-per-metre; legacy signatures use their own bones. `playerWeaponRuntime.js` blob 90c17d5f43fe23be6f596d359a1aca918619c0c2 uses explicit manifest match or bind-derived fallback. Female V2 root extras declares fused-female-v1, actual loader transfer unverified. Others lack explicit root rig ID and legacy signatures; never spoof identifiers. `weaponGripMath.js` c37c2ac13a1138fb30895371708458da04ddaf4b supplied mirrored palm math in prior audits. Reuse actual runtime after authorization; verify both hands, fist, bow draw hand/string/nock, sheath and all sockets against calibrated scale and orientation.

Proposed logical socket labels from user blueprint (not a runtime schema change): weapon_right/left, back_weapon, bow_grip, quiver_back, headgear, chest_armor, hip_left/right, hand_vfx_l/r, footstep_l/r, gaze_target. Derive named attachments from verified bone transforms; maintain across low/mid. Do not modify existing armor manifest/rigs. Distinguish visual equipment from owned gear per R138, preserve inventory and save authority. Test armor deformation/penetration across actual gait, attacks, climb and crouch; avoid hide-body workaround without review.

R129 M10 requires two physical actors: P15 and P18 distinct actor IDs, independent skeleton/bone state, mixers, mutable materials and collision transforms. Read-only geometry/textures may be shared with explicit resource lifetime handling; disposing one cannot corrupt the other. Pose/gear mutation, LOD switch, death/retreat, camera crossing and unload/reload must remain independent; do not conflate physical presence with inventory/reward/quest ownership. P18 identity continuity is a future ART02 review, not a second copy assigned here.

## 5. Acceptance sequence and evidence checklist

| Gate | Required evidence | State |
|---|---|---|
| G0 identity/rights | owner-approved source hash, reference, rights, scope handoff | BLOCKED |
| G1 source QA | full glTF validator, source/import logs, neutral posed visual, topology/UV/normal/texture audit | PARTIAL: historical narrow diagnostics only |
| G2 rig and gait | approved bind axes, units, skeletal map, clip hashes, walk/run/turn/stop/interruption actual playback | PARTIAL: offline candidate diagnostics only |
| G3 cue acceptance | idle additive/cancel, cart strap optional hold/release, role combat, non-spoiler captions, mute/reduced motion | NOT RUN |
| G4 grip/armor | actual loader rig ID, fitted sword/dagger/bow, both hands and bow string/nock, socket and clothing contact captures | NOT RUN |
| G5 quality tiers | immutable source, approved low/mid silhouette comparison, body/hair/gear triangles, draw calls, texture budget, matching rig/sockets | NOT RUN |
| G6 M10 physical dual actor | independent real skeleton/mixer/material state, collision, disposal and actor handoff across LOD/load transitions | NOT RUN |
| G7 device | WebGPU and supported fallback, Windows/Edge plus mobile input/renderer, measured frame-time/memory/download and lifecycle | NOT RUN |
| G8 acceptance | exact output hashes, signed owner and relevant art/animation/runtime review, tracked blockers cleared | BLOCKED |

Capture model ID/hash, branch/head, renderer/version, device/GPU, settings, scene ID, input and clip timestamps for each result. Compare screenshots or video at fixed camera/scale, profile cold/warm load and frame-time distributions, record failures rather than hiding them with fallback. Set numeric production performance thresholds with owner/runtime team before declaring device acceptance. Never mark a cue or model production-ready from CPU sampling or names alone. Failed prerequisites stop physical production; review-only dossier can proceed without production approval.

## 6. Ownership and handoff

ART01 claim is for this exact new file only. ART02 reserved exact new review file only. Story automation peek succeeded, last recorded run completed, no named ART01/02 or these handoff documents in saved scope; no schedule/prompt change. 54 open PR filename lists checked at intake with no exact path or directory-prefix conflicts, including ART13 #536 and M01 #532; both proposed paths absent at pinned main, targeted branch search no relevant ownership. Scope notices #493/#513/#515, current/reserved board checked, claim verified. Global workboard remains unreconciled; no physical art/rig/clip, runtime, shared registry/index, asset or terrain scope is transferred.

This standalone draft is ready for owner/character/animation review, not physical model acceptance. Return exact G0 evidence and approved ownership boundary first. On approval or explicit dossier handoff, promote ART02 using a fresh board CAS; do not start reserved file prematurely. Source assets, shared documents and existing runtime remain unchanged. No paid credits, model generation, merge or deployment authorized or performed.
