# SYS21 — Weapon combat acceptance and correction specification

**Status:** review-only candidate. Production implementation NOT authorized by this document.  
**Baseline:** main `c52d877e117df0965f332f36c966c197b1e6fe45`  
**Owner queue:** SYS21 → SYS22. Workboard claim `chatgpt-combat-progression-20261129-0235Z`.  
**Evidence / coordination:** [#514](https://github.com/lordemblemblue-cloud/fallen-sky/issues/514), [#73](https://github.com/lordemblemblue-cloud/fallen-sky/pull/73), [ART13/14 #513](https://github.com/lordemblemblue-cloud/fallen-sky/issues/513).

## 1. Scope and prerequisites

Preserve Damage/Range/Defense separation, owned instance identity, approved loadout and interface, existing progression and server combat authority. No numerical balance change, new rewards, flag enablement, model import, merge or deployment. This document is the only write path in this claim. SYS22 is reserved for its own review packet, not runtime work. The workboard remains globally unreconciled; PR #73 touches GameWorld3D, controller and inventory. The animation studio owns clip assets; ART13/14 proposes a split but has not released runtime ownership. The WebGPU security workstream and SYS34 authority review remain distinct. Do not edit any shared source before an explicit path/interface handoff and fresh CAS claim.

## 2. Baseline: avoid duplicating fixes already on main

| Concern | Actual source evidence | Disposition |
|---|---|---|
| Normal attack | GameWorld3D.jsx L3215–3268: left-click melee does not select a target or write lock state; ALT+click selects without attack. Middle-click toggles explicit lock. | Already wired; confirm behavior rather than rewrite. |
| Target lifecycle | GameWorld3D.jsx L3806–3814 calls shouldReleaseWorldTarget and clears pending approach plus overlay. Pure helper rejects missing, dead, dying, defeated, hidden or zero-HP PvE actor; exempts player locks. | Preserve; prove transitions in scene and network. |
| Weapon ownership | AXEEquipmentInventoryStore.js catalog V5 and AXEWeaponRoleSlots.js: empty role cannot draw default bow; existing selected weapon must be owned/equipped. | Preserve. SYS24 must separately reconcile duplicate natural roles and starter sword policy. |
| Attack events | GameWorld3D.jsx L5215–5264: duelAttack event carries target, role, source and cast/hit metadata; PvP resolution is server-owned. | Never trust local VFX or damage request as hit/reward receipt. |
| Animation branches | Bow locomotion branch is contained in main (previous comparison 0 ahead); dagger branch had two unmerged commits; older charge branch diverged. | Recheck exact heads/diffs before any port; no broad cherry-pick. |

Sources pinned to baseline: GameWorld3D blob `8fc96f4b8eb2721662d8e05f5cfa65316ece0c36`; lifecycle blob `4a762b19a15655d535848585bbaf36ad3ae37c34`; controller blob `e8ed24c207c3bb82956d9ad9f45a7bf694a26bc6`. Re-fetch and remap line numbers on new main.

## 3. Repair contract (candidate, not implemented)

1. Separate **intent** (ordinary attack, explicit target selection, ability request), **presentation** (weapon draw, reticle, animation, audio) and **authority** (validated contact/strike, damage and reward). An ordinary attack must never create a manual lock. A valid existing explicit lock may persist. Disable hit-driven automatic selection; keep existing opt-in behavior separate from default. Do not remove deliberate manual selection.
2. Revalidate target identity and liveness each update and before contact. Clear pending approach and invalid selection exactly once, without resetting camera orbit or acquiring a replacement target. Preserve valid player lock under its separate duel lifecycle, including disconnect/death handling by the authority owner. No camera teleport on dead actor.
3. Resolve sword/dagger contacts from the approved narrow forward swing area, with existing attack timing/range/cooldown and direction-specific montage. Reject behind/out-of-range or occluded contacts as required by the authoritative rules. Do not invent a new angle, extend to 180°, borrow bow range or change damage. Multiple genuinely overlapping contacts may only be resolved as authorized by the existing cleave policy.
4. Snapshot owned active weapon instance, attack/cast identity, sequence/contact index and relevant target at the authoritative strike boundary. On switch, cancel, death, modal interruption or stale remote animation, reject any duplicate or unauthorized contact. A visual montage may finish cosmetically without awarding another strike. Do not treat a local sequence number as a server credential.
5. Preserve directional locomotion, cancellation and camera behavior; coordinate SYS23/ART13–14 before changing facing owner or clips. Separate actual combat defects from foot-slide or missing clips. Do not alter playback speeds to hide defects.
6. Bow draw/release, physical projectile/headshot behavior and charge timing are SYS22. Defence/guard ability and equipment identity are retained; no guard bypass or new balancing. Cross-workstream contracts must be written down before shared-file edits.

## 4. Regression and acceptance matrix

| ID | Scenario | Required result | Evidence now |
|---|---|---|---|
| C21-01 | Sword and dagger attack with no manual lock | Correct hit/miss, no selection/camera snap | Source observations only |
| C21-02 | ALT-select; middle-click same target | Explicit selection without strike; toggle clears | Source observations only |
| C21-03 | Living/dead/dying/defeated/hidden/despawn PvE actor | Living retained; invalid clears next update, no stale approach | Pure helper tests passed; scene NOT RUN |
| C21-04 | Rogue aliveRef and player lock | Invalid rogue clears; player remains under duel lifecycle | Pure helper tests passed; duel NOT RUN |
| C21-05 | Sword/dagger front/side/rear boundary, obstacle, multiple enemies | Narrow approved contact; no rear/blocked unintended hit, no borrowed bow range | NOT RUN |
| C21-06 | Weapon swap, cancel, roll, death, service menu while attacking | No late unauthorized contact; no duplicate rewards; no equip corruption | NOT RUN |
| C21-07 | Moving attack, W/A/S/D and diagonals, sprint, camera orbit | Smooth direction and pose; no unwanted yaw snap; preserve restrictions | SYS23 separate vector probes; runtime NOT RUN |
| C21-08 | Two clients, repeated/delayed/reordered strike packets and reconnect | Server-authoritative accepted contact once; visual replay not damage/reward replay | NOT RUN; coordinate SYS34 |
| C21-09 | Empty Damage/Range/Defense role, unowned, consumed weapon, failed save | No forged ownership, no unintended equip, no successful false save | Source evidence only; integration NOT RUN |
| C21-10 | Both canonical body rigs, all supported control layouts, live and preview | Correct visible contact montage, no T-pose, stable HUD and camera | NOT RUN; rig/asset dependency |

Run the existing lifecycle, melee free-aim/155, remote weapon combos, weapon montage, bow aim and three-role inventory suites on the exact candidate and same main. Add behavioral assertions for the failing cases, not weaker regex substitutions. Explicitly record baseline and candidate failures. Use deterministic synthetic fixtures for negative authority tests; do not target live player accounts. Do not treat historical full-suite counts as current results.

## 5. Evidence ledger (initial audit)

- Actual isolated Node execution: `tests/game3d-locked-target-lifecycle.test.mjs`, exact reconstructed test blob `03268c072f6e2d9ed4b48b689930183842f228fd` and helper blob above verified before run: **6/6 passed**. Node 22.16.0.
- Eleven targeted source assertions on main: **11/11 matched**. This is not browser execution or complete repository tests.
- SYS22 separate custom charge probe: 10/10; SYS23 movement basis probe: 96/96; not SYS21 end-to-end acceptance. Old remote-combo/montage failures recorded historically are not freshly reproduced.
- Full repository checkout, build, lint, provider/security scan, real network, GPU and device gameplay: **NOT RUN**. GitHub connector reads succeeded; authenticated clone was unavailable in earlier local attempt. No main changes made by this packet.

## 6. Implementation release and rollback

Obtain explicit release for each source/test/asset path from #73 and relevant legacy owners; coordinate ART13/14, SYS23, SYS24, SYS34, WebGPU. Refresh main, open PR file lists, actual branch heads and workboard. Claim precise write paths with new SHA guard, verify saved claim, then create a separate code branch. First smallest increment is a behavioral regression for a reproduced defect, followed by its fix; do not rewrite already working manual lock code. Keep proposed source changes separate from this documentation PR. Require passing focused tests, full applicable regression/build/security gates, two-client authority and physical input/device acceptance; require owner/reviewer acceptance. Revert only the candidate's changes if regression appears; do not rollback legitimate equipment, XP or reward records.

**Handoff:** SYS21 review only; production blocked. Next reserved SYS22 review only. No shared index or game code edit, no balance/flag change, no merge/deploy.
