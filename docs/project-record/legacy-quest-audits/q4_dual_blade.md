# Dual Blade — legacy quest reconciliation dossier

Status: **DRAFT / owner disposition pending**. Documentation only. Task `q4_dual_blade`; next reserved `q5_silent_wind`; session chatgpt-legacy-reconciliation-20261129-0236Z. Source baseline `c52d877e117df0965f332f36c966c197b1e6fe45`. [Issue #517](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517). No gameplay, NPC, terrain, shared index, reward, save or canon changes.

## 1. Existing configuration and discrepancy

| Field | Existing source |
|---|---|
| ID | q4_dual_blade |
| NPC | archer_noor — Noor the Wanderer |
| Access | Level 1, no explicit prerequisite |
| Objective | Generic kill, count 7 |
| Spawn | Seven normal enemies |
| Quest reward | 130 XP and 2 stat points; no explicit item, skill or class unlock |
| Repeatability | No repeatable flag |
| Inbound dependency | No other definition in questData.jsx explicitly references q4; other callers not exhaustively certified |

[questData.jsx L12–18 and L54–64](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/questData.jsx#L12-L64). Existing description asks the player to defeat seven foes without falling, while the objective carries neither a death constraint nor a weapon constraint. No evidence in the inspected generic matcher/reducer of a death-reset contract; inspected GameWorld3D search found kill calls and no direct named abandonQuest/resetQuest/player_died match. This is not exhaustive proof of all death handlers or live behavior. Phase 43 actor mapping does not establish a canonical identity for Noor.

## 2. Disposition recommendation

Retain and rewrite as **optional, role-neutral combat endurance training**. Preserve ID, historical access and rewards, remove unsupported no-fall promise from the proposed dialogue. Retain Dual Blade as historical title unless owner approves a display-only rename (e.g. Rhythm Under Pressure). A new hard survival condition, if desired, must be an independently approved challenge rule, not retroactive interpretation of old progress. No forced two-weapon loadout, skill grant or class gate. Distinguish q4 from q1 foundational training, q2 road protection, q3 elite observation, and forthcoming q6 Relentless endurance audit: q4 emphasizes pacing and managing successive threats, q6's unique purpose remains undecided. No mandatory new campaign gate or M/S/D alias.

Draft briefing (unapproved):
> You know how to strike. Now learn when to stop, when to move and when to make room for the next attack. Face seven opponents at your own pace. If you need to retreat, do so. Return when you're ready.

Draft return:
> You found your rhythm. Remember that feeling. A fighter who can control the pace has more choices than one who only knows how to swing.

Proposed encounter: approved safe staging location, controlled opposition and clear telegraphs; encounter pacing and group size require combat/terrain review. Allow role-appropriate approach and retreat; no actual wave count, timer, mandatory survival streak, arena geography or enemy type beyond historical normal spawn configuration is approved. Use existing combat and animation owners, not a second combat loop. The historical seven generic kills remain the documented legacy behavior, not a guarantee of future encounter staging. Archive presentation fallback if suitable scene/actor unavailable; preserve accepted and completed records.

## 3. Progress, save and reward safeguards

Historical kill matcher accepts any tier, not just spawned normal enemies, and does not enforce weapon tags, encounter identity or death events. The proposed activity must use authorized encounter provenance and duplicate-safe credit; do not change all generic kill quests or revoke existing credits. Death/retreat preserve legitimate historical progress. For any new optional survival variant, distinguish attempt-local counters from persistent legacy history; explicit consent, safe reset boundaries, and no retroactive loss of completed status or rewards. No such variant approved here.

Keep old accepted/completed IDs, counts, valid scalar and objective progress and earned equipment, skills, XP and points. Existing 130 XP/2 points is historical configuration, not approval to issue new rewards. Quest completion is not proof of payout; no automatic regrant if old receipt absent. Require authorized unique recoverable receipt, exact character scope and validated encounter before new payout. SYS11 owns shared migration; no duplicate patch, unscoped import, invented completion or new ID alias. See [#517 phase 3](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249784823), [phase 4](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249804625).

## 4. Isolated executable characterization

11/11 assertions PASS using actual fetched questData, objective matcher and reducer, module imports/exports adapted, unrelated AXE catalog empty. Source blobs 4234b00adbdb0f4c5bbef168b9c157f82137d5cd, 568108f81167e3c10ba88a7fc7f801058907497a, de22bbc571422cecea16ddee318420a3851cc0ca. Read-only useQuestStore blob cb73789322f3321de557bb42c1a9f60d007ff52c. Cases:
- Normal, elite, champion kill each credits q4 (3).
- Bow-tagged and shield-tagged kills each credit (2; tags are synthetic matcher inputs, not evidence of actual weapon kill routing).
- Synthetic player_died does not reset six credits (1; reducer only).
- Seventh kill reaches cap; eighth no-op (2).
- Malformed string count rejected (1).
- Same event independently matches q6 Relentless (1).
- Unrelated targetId counts without target restriction (1).

11 new plus 46 earlier isolated checks = 57 cumulative, not independent production gates. Characterization includes undesirable behaviors and is not a test of a proposed repair. No native suite, full store, death/respawn integration, encounter, reward, browser/device or live tests performed for q4.

## 5. Acceptance and handoff

Owner approves disposition, display title, role-neutral rule and explicit decision on any future survival variant. NPC and terrain owners approve safe location and avoid overlap with authored S/M/D quests. Test authorized encounter only, all valid combat roles, seven credits, eighth no-op, malformed/duplicate/foreign event rejection, safe retreat and death handling, interrupted load/retry and no duplicate spawn/payout. Verify old incomplete/completed saves and q1/q2/q3/q6 behavior remain intact, no mandatory quest prerequisite, no old map or Three Roads restoration. Require native full regression, physical gameplay, save and receipt recovery before activation.

Elite Hunt PR #579 passed GitHub Models, contracts and Vite build; handed off to owner/hub for disposition review, not canon approval. Next reserved: The Silent Wind. Its existing definition requires two elite kills, not a stealth condition; audit separately. This dossier modifies one documentation file only. No merge or deployment.
