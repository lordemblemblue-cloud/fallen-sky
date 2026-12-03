# SYS22 — Bow combat acceptance and correction specification

**Review-only candidate; no runtime release.** Baseline main `c52d877e117df0965f332f36c966c197b1e6fe45`.
Claim: `chatgpt-combat-progression-20261129-0235Z`. SYS21 documentation handed back in [#558](https://github.com/lordemblemblue-cloud/fallen-sky/pull/558); SYS23 reserved for isolated movement review only. Coordination [#514](https://github.com/lordemblemblue-cloud/fallen-sky/issues/514), [#73](https://github.com/lordemblemblue-cloud/fallen-sky/pull/73), [ART13/14 #513](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513), [SYS34 #552](https://github.com/lordemblemblue-cloud/fallen-sky/pull/552). No shared runtime, clip, mesh, test, reward, balance or authority file writes.

## 1. Preserve the existing charge contract

| Held time | Existing charge progress | PvE body impact factor |
|---|---:|---:|
| 0 ms | 0% | 1.0 |
| 700 ms | 50% | 1.5 |
| 1,200 ms | 100% | 2.0 |
| Beyond 1,200 ms | 100% | 2.0 |

`ArcheryChargeRules.mjs` uses two linear segments and clamps progress to 100%. Head eligibility requires physical ray intersection with upper 22% of the cached body volume; head factor 2, maximum combined PvE factor 4 **after** canonical hit/defence/crit resolution. Zero resolved damage remains zero. The PvP path leaves resolved damage unchanged; client aim and headshot values do not authorize damage. Do not conflate this with the separate melee `HoldChargeRules.mjs` passive/max-mastery gate or apply the two charge rules to the same arrow. Keep the existing base attack cadence and resource rules; the owner's earlier 0.4 s delay requirement must be measured in the actual current runtime rather than assumed from this helper.

## 2. Current source mapping

| Baseline component | Observed behavior | Remaining evidence |
|---|---|---|
| GameWorld3D.jsx L3236–3241 | LMB starts charge once, draws cosmetic weapon | Owned weapon instance at press/release; repeat events |
| L2232–2236, L3305–3324 | Menu/entry mouse-up cancels charge; living, unmounted, ranged release queues one charge record | Cancel coverage on blur, death, disconnect, role and instance swap; no late strikes |
| L5133–5146 | Pending skill strike does not consume basic shot; basic processing clears pending charge | Cooldown/resource rejection, stale queued input, cast identity and concurrent input |
| L5250–5264, L5313–5352 | PvE reticle selects bow target, shares aim result with rogue bridge, explicit miss feedback; visual shot fired from chosen aim | Actual boss/rogue/ordinary enemy parity and one contact per release |
| BowCameraAim.mjs | Centre ray, nearest candidate, camera and muzzle obstruction; narrow centre grace; locked ability separate | True mesh/actor bounds and line-of-sight tests; no live engine checks |
| BowMovementRules.mjs | Death/other busy restrictions separated from bow; 0.12s release footwork blend; aiming locomotion while drawn | Walking, sprinting, diagonals, gamepad/mobile, both body rigs |
| PvP path L5215–5235 | Visual arrow and duelAttack request; server resolves damage | SYS34 authority/receipt tests; never widen PvP range to PvE range |

Current PvE helper constant BOW_PVE_RANGE=40m (not the earlier 12m description). Preserve current approved behavior; no range or damage adjustment here. Narrow reticle edge grace can award a non-head body hit, never a fabricated headshot. Explicitly locked ranged abilities may aim at the locked enemy with clear muzzle path; basic arrows remain reticle shots. The aim helper caches body bounds for up to 750ms to limit geometry traversal. Actual animated hitbox precision and frame pacing require physical verification.

Pinned blobs: GameWorld3D `8fc96f4b8eb2721662d8e05f5cfa65316ece0c36`; ArcheryChargeRules `33c51c11d478f344e20d1d29af75fb7a38b320c2`; BowCameraAim `024fb29d8c5c306f55e694206e87a6c8222a06e7`; BowMovementRules `459199f71e718e1ae1a6fbac1f5a6b45c9862766`; HoldChargeRules `29237dab65aedf788a8776ba4eca2dc9f221fb0f`.

## 3. Proposed correction contract (not implemented)

- Model draw intent as idle → drawing → released/pending → consumed or cancelled. One physical input release yields at most one basic shot. A release must not become a melee strike or inherit the identity of a different weapon after a swap. Validate owned/equipped instance and role at intent start and at authoritative resolution, using existing identity APIs. Current visible mouse-up gate checks role, not instance; verify all cancellation callers before declaring a runtime defect.
- Cancellation covers death, mount, invalid equipment, menu, character change, input blur, disconnect and any existing legitimate movement restriction. Clear pending charge, attack intent and visual draw only as appropriate to the matching shot; do not discard independently queued legitimate abilities. No automatic retarget or surprise fire after resume.
- Keep charge UI and animation independent of locomotion: stable aim, movement in eight directions, separate footwork underlay, release/recoil blend and no root displacement from the attack clip. SYS23 owns input/yaw review; ART13/14 and AN-01 own clip/rig review. Do not fabricate missing mocap, change playback speed to conceal foot sliding or alter camera control without the respective handoff.
- Preserve camera-centre basic shot selection, physical body hit and head eligibility, camera/muzzle obstruction, nearest valid target, and explicit ability lock exception. No hidden-target damage, broad melee cone fallback, homing by presentation or accidental extra hit on a rogue/boss. Use one resolved result for tracer, hit/miss marker, combat feedback and downstream event.
- Maintain server-owned PvP resolution. Reject duplicate, stale and invalid intent at the authority boundary using established authenticated session/weapon/cast/receipt contracts; visual or client-supplied headshot/charge never grants a kill, reward or guaranteed critical. Coordinate SYS34 and reward workstream. Do not change server protocol or enable gates from this document.

## 4. Acceptance and negative-test matrix

| ID | Scenario | Expected observable result | Current evidence |
|---|---|---|---|
| C22-01 | Quick click, 700 ms, 1,200 ms, prolonged hold | 1/1.5/2/2 charge multiplier on eligible landed PvE body hit | Isolated helper probe passed |
| C22-02 | Physical head ray, torso, edge grace, miss, zero damage | Head bonus only for physical head intersection; no phantom damage | Helper probe passed; scene NOT RUN |
| C22-03 | Camera wall, muzzle wall, range boundary, nearer hostile | Only valid unobstructed target; same impact point in tracer | Source inspected; engine NOT RUN |
| C22-04 | Manual lock far from centre, ordinary basic arrow vs ability | No broad basic auto-aim; ability exception requires valid lock and path | Source inspected; engine NOT RUN |
| C22-05 | Hold while W/A/S/D, diagonals, sprint and camera orbit | Movement remains usable; no false stun, snap or foot slide | Separate vector probe; runtime NOT RUN |
| C22-06 | Mouse repeat/up, gamepad/mobile release, rapid clicks | At most one accepted basic shot per release; valid cadence | NOT RUN |
| C22-07 | Swap same-role weapon or melee, die, mount, pause, blur, relog while drawing or queued | Stale charge invalidated; no late/incorrect strike | Source candidate; NOT RUN |
| C22-08 | Simultaneous ability/basic shot, cooldown, resource denial | Correct ownership of pending inputs; no extra damage or consumed wrong charge | Source inspected; NOT RUN |
| C22-09 | Ordinary enemy, boss, rogue, hidden/dead target | Single valid outcome, actual MISS when no target, no duplicate event/reward | Source inspected; NOT RUN |
| C22-10 | PvP two-client, repeated/delayed intent, reconnect, invalid range | Authority rejects invalid/duplicate intent; no client charge/headshot trust | NOT RUN; SYS34 |
| C22-11 | Empty/unowned Range slot, consumed bow, persistence failure | No accidental equip, summon or reward | Source only; SYS24/SYS29 |
| C22-12 | Both canonical body rigs, live/preview, GPU and mobile | Natural draw/release/tracer, stable HUD and camera, no T-pose; measured performance | NOT RUN; ART14 dependency |

Run exact same-main and candidate tests, including `tests/game3d-bow-centre-mouse-aim.test.mjs`, `tests/game3d-bow-feedback-contract.test.mjs`, `tests/game3d-clone-bow-movement-during-charge.test.mjs` and the applicable weapon inventory, melee and duel suites. Two older bow-movement regex assertions did not match current source in pass 3 (air dash/blink restrictions and active melee montage movement); verify behavior before changing assertions. Add deterministic synthetic tests for cancellation, one-shot consumption, competing input and target lifecycle. Run real Three.js fixtures for geometry and occlusion, then authenticated two-client and physical device checks. A successful isolated arithmetic probe is not combat acceptance.

## 5. Evidence and handoff

Prior read-only pass: 10/10 custom Node charge/impact/head-zone checks against exact hash-verified ArcheryChargeRules source (quick/partial/full/overlong, invalid duration, monotonicity, zero damage, PvP unchanged). 11/11 earlier targeted source observations across weapon/aim/ownership; 96/96 separate camera-relative movement basis cases. Not a full suite, build, lint, provider run, security scan or live GPU/browser/device test. No new runtime tests in this documentation increment.

Production ownership remains blocked by #73 and legacy scope; ART14/AN-01 retains animation assets. Re-fetch main and branches, obtain precise handoff, make a new guarded source claim, implement smallest reproduced defect and verify all relevant gates. Do not merge this draft or activate runtime changes without review. Next reserved SYS23 is a documentation-only input/facing acceptance packet, not ART13 clip work. Preserve all approved values, ownership and reward history.
