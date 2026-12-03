# Clearing the Path — legacy quest reconciliation dossier

Status: **DRAFT / owner disposition pending**. Documentation only. Task `q2_clearing_path`; reserved next `q3_elite_hunt`; session chatgpt-legacy-reconciliation-20261129-0236Z. Source baseline `c52d877e117df0965f332f36c966c197b1e6fe45`. [Issue #517](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517). No change to shared index, gameplay, terrain, NPCs, player saves, or canon.

## 1. Existing configuration

| Property | Verified source |
|---|---|
| Identifier | q2_clearing_path |
| NPC | archer_vex — Vex the Hunter |
| Unlock | Level 1; no explicit quest prerequisite |
| Objective | Generic kill, count 5 |
| Spawn | Five normal enemies |
| Reward | 80 XP, 1 point; no explicit item, class or ability |
| Repeatability | No repeatable flag; store rejects acceptance if already completed |
| Dependencies | No other definition in questData.jsx explicitly references this ID; other callers not exhaustively certified |

[questData.jsx L12–18, L32–42](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/questData.jsx#L12-L42). Old dialogue promises access to an inner sanctum after clearing southern fields and claims spirits multiply at dusk. Neither destination unlock nor dusk timer is represented in this quest definition. Do not present those as implemented or approved new-world facts.

## 2. Recommendation and narrative distinction

**Retain and rewrite as optional road protection**, rather than another generic training lesson or a compulsory story quest. First Blood teaches foundational combat; this task has a practical community purpose. Keep legacy ID, independent access and completion history. No mapping to a new S/M/D ID, no forced First Blood prerequisite, no invented travel restriction or new region unlock. Avoid duplicating the authored robbery/rescue and escort adventures; any shared road or NPC must be coordinated with the side-quest, main campaign and terrain owners. The legacy Vex is not automatically a new campaign character.

Draft opening dialogue (unapproved):
> The roads are becoming dangerous. Travelers have stopped passing through, and those who remain cannot defend themselves. Clear the threats ahead so they can return home safely.

Draft return:
> You've given people a chance to travel again. Stay alert, though. A safe road today doesn't mean a safe road tomorrow.

These lines are proposals. Do not imply an actual road-opening state change, simulated traveler population or permanent clearance unless an authorized runtime contract supports it. Keep five encounters as the historical target; new encounters must be designated by approved scene/actor and accessible with any legitimate combat role. No compulsory stealth, timer or dusk spawn. If appropriate scene integration cannot be approved, archive presentation while retaining the historical record and an approved recovery path for incomplete saves.

## 3. State, progression and authority

Proposed state flow: available → accepted → five valid authorized encounter credits → ready for return → completed/receipt recorded. Optional decline leaves state unchanged. Retreat/death preserves legitimate earned partial progress unless a separately approved training rule applies; no invented death penalty. Do not spawn on temporary platform or restore retired world geometry. Completion is not automatic upon fifth credit, and no main story advancement is inferred.

Current legacy kill reporter accepts a generic enemy tier and advances all matching active definitions. First Blood and Clearing the Path can both progress from one event; this is documented historical behavior, not evidence of an exploit. New road protection needs scoped evidence to avoid accidental cross-credit, duplicated enemies or unrelated campaign objectives. Preserve legitimate historic credits and never impose a new target retrospectively without a reviewed migration plan.

Existing q2 is nonrepeatable and independently accepted. Preserve old completedIds, completionCounts, acceptedIds, legacy scalar and canonical objective progress. Current unscoped v1 fallback defects belong to the designated SYS11/quest-engine owner. Preserve earned XP, points, equipment and abilities; don't import unrelated slots or regrant historic completed rewards. 80 XP/1 point is a historical reward definition, not approved new issuance. Use authorized unique/recoverable receipt before new payouts; keep completion distinct from item ownership. No reward or progression writes in this dossier.

## 4. Test evidence and acceptance

Prior shared characterization: [First Blood phase 3](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249784823) confirmed both generic quests simultaneously advance; [phase 4](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249804625) confirmed an isolated scalar migration candidate changes q2 4/5 to 5/5. These are previous harness results, not new native tests or an implemented correction.

Required q2-specific acceptance:
- Fresh level-1 legacy definition is independent of q1; completed q2 blocks repeat claim.
- Credits from authorized road encounter only for the proposed activity; unrelated kill, duplicate event and other character's event do not advance new scope.
- Partial legacy scalar 0–5 and canonical objective values survive authorized import and reload; malformed values handled safely; no completion or reward synthesized.
- At four valid credits, return denied; at five, valid return completes once and receipt payout is recoverable. No fabricated access unlock or mandatory story prerequisite.
- Failure/retreat and interrupted write have safe retry, preserve legitimate progress and do not duplicate reward. Two users/two slots remain isolated.
- No obsolete map, inner sanctum unlock, dusk mechanic or retired Three Roads content restored. No interference with authored S/M/D quests or terrain ownership. Test accessibility and actual safe road route only after approved scene exists.
- Native targeted/full regression, lint, browser/device, reward recovery and live play NOT RUN for q2. No production acceptance.

## 5. Handoff

Owner decision pending: optional road protection rewrite recommended, archival fallback. Coordinate CAN20, quest runtime, SYS11/save, reward, NPC and terrain owners before implementation. [First Blood draft PR #521](https://github.com/lordemblemblue-cloud/fallen-sky/pull/521) handed off to owner/hub for review; no merge or disposition approval. This separate draft changes one document only; no shared code or index. Next reserved: Elite Hunt. Progress counts documentation packages, not completed gameplay. No merge/deploy.
