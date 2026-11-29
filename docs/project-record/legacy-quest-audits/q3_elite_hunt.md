# Elite Hunt — legacy quest reconciliation dossier

Status: **DRAFT / owner disposition pending**. Documentation only; task `q3_elite_hunt`, next reserved `q4_dual_blade`. Session chatgpt-legacy-reconciliation-20261129-0236Z, source baseline `c52d877e117df0965f332f36c966c197b1e6fe45`. [Issue #517](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517). No runtime, canon, NPC, terrain, shared index or save changes.

## 1. Source audit

| Field | Existing definition |
|---|---|
| ID | q3_elite_hunt |
| NPC | archer_kira — Kira the Scout |
| Level | 1; no explicit prerequisite |
| Objective | kill_tier, elite, count 1 |
| Spawn | One elite |
| Quest reward | 100 XP, 2 stat points; no explicit item, ability or class unlock |
| Repeatability | No repeatable flag |
| Dependencies | No explicit inbound q3 references in questData.jsx besides definition; other callers not exhaustively certified |

[questData.jsx L12–18, L43–53](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/questData.jsx#L12-L53). Phase 43 actor mapping review does not establish Kira as any approved new story actor. No automatic new FS_NPC mapping.

The matcher requires the exact tier elite; champion is not a substitute. The kill reporter sends tier/count, not verified encounter identity. A single elite event may advance q1, q2 and q5 if accepted. Spawner uses level-derived stats, an elite scale of 1.35 and orange ring/tint, random 8–14-unit radius around player, fixed display level 5 and 30 enemy XP separate from quest XP. Generic legacy accept passes no encounter metadata. Asynchronous model-load failure is logged; no recovery guarantee established. Do not infer spawn safety, exact level balance, or server authority. Sources: [questEnemySpawner.jsx](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/questEnemySpawner.jsx), [AXEQuestFramework.js L139–172](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/axe/quests/AXEQuestFramework.js#L139-L172), [GameWorld3D.jsx L6552–6609](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/GameWorld3D.jsx#L6552-L6609).

## 2. Recommended disposition

Retain and rewrite as an **optional elite-creature hunt** testing observation, positioning and defensive reactions. Distinct from First Blood's foundation training and Clearing the Path's community road protection. No required weapon, class, faction, stealth or timer. Do not make it a story prerequisite or identify the target as a named canonical creature without approval. Preserve original ID and independently accessible historical quest. Optional archive presentation fallback if actor/terrain/encounter cannot be supported; preserve history and accepted progress.

Draft dialogue (unapproved):
> Don't judge a creature by its size. Watch how it moves, how it gathers itself before a strike. One of the stronger beasts has been sighted nearby. If you choose to hunt it, learn its rhythm first. Return when you've defeated it.

Return:
> You came back. That's what matters. Strength helps, but knowing when not to strike can save your life.

Proposed scene: scout briefing at an approved safe location; optional observation of readable windup and recovery; one authorized elite encounter; safe retreat, resume and return. No final coordinates, species, new world facts, dusk mechanic or old arena reinstatement. Use visual and audio telegraphs, not ring color alone. Terrain agent verifies route, boundary, grounding and safe exit; combat owner verifies role-neutral difficulty. No overlapping authored S/M/D encounter ownership. No platform-mode activation.

## 3. Progression and migration

Existing 100 XP/2 points are historical quest configuration, 30 enemy XP is separate historical spawner config; actual earned XP may differ from rested bonus or other systems. Do not promise 130 XP or authorize new payouts. Existing completed q3, counts, accepted status, partial progress, legitimate XP, points, items and abilities preserved; no regrant merely because receipt absent. New rewards require approved recoverable unique receipt, source-of-truth encounter evidence, exact character scope. New scene credit should bind approved encounter ID and event identity, with replay handling; generic legacy events retain historical semantics until migration approved. Do not silently make champions qualify, alter other quests, or turn new q3 into canonical completion.

SYS11 migration owner retains shared save responsibility. No unscoped fallback across slots; preserve raw historical data and validated scalar/canonical progress; no invented completion, deletion, identity alias or migration reward. See [#517 phase 3](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249784823) and [phase 4](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249804625).

## 4. Isolated executable characterization

Executed nine assertions using actual fetched questData, matcher and reducer with imports/exports adapted and empty unrelated AXE catalog. Blobs: 4234b00adbdb0f4c5bbef168b9c157f82137d5cd, 568108f81167e3c10ba88a7fc7f801058907497a, de22bbc571422cecea16ddee318420a3851cc0ca.

9/9 PASS: normal rejected; champion rejected; missing tier rejected; elite credits one; completed progress caps; malformed string count rejected; same elite event separately advances q1/q2/q5; unrelated event rejected; unrelated targetId still counts because q3 has no target restriction. Last shared-credit and provenance cases characterize legacy behavior, not approved future design. No full store, scene, receipt, native test runner, build, browser/device or live tests executed for q3. 37 earlier assertions plus 9 new = 46 cumulative isolated checks, not production gates.

## 5. Acceptance gates and handoff

Owner approves disposition, NPC mapping, scene and reward policy. Verify normal/champion/missing tier rejected; only authorized elite encounter credits proposed scope; duplicate, foreign or stale events rejected; no duplicate spawn or payout after reaccept/reload; safe retry on asset-load failure, retreat or death; no arbitrary spawn on temporary platform; all roles can engage and escape; no new main gate, no old map restoration; legacy saves preserved and scoped, q1/q2/q5 not silently changed. Native full regression, receipt recovery, physical route, performance and live checks required before activation.

Clearing the Path PR #539 passed GitHub Models, contracts and Vite build and was handed to owner/hub for disposition review; not canon approval. This dossier is a one-file proposal. Next reserved: Dual Blade (`q4_dual_blade`); preliminary old text says seven foes without falling, source generic kill objective does not encode a death condition. Audit separately; no weapon or death-policy assumption. No merge or deployment.
