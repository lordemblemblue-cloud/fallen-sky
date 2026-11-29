# SYS13 — Ending transaction review and recovery evidence
Status: **review-only candidate; no production approval, no live implementation.** Owner-assigned SYS13–SYS20 queue. Claim scope is this file alone; SYS14 review reserved, not active. Main baseline `c52d877e117df0965f332f36c966c197b1e6fe45`. Issue [#516](https://github.com/lordemblemblue-cloud/fallen-sky/issues/516). Related: finale [#497](https://github.com/lordemblemblue-cloud/fallen-sky/issues/497), environment [#507](https://github.com/lordemblemblue-cloud/fallen-sky/issues/507), quest/save authority [#512](https://github.com/lordemblemblue-cloud/fallen-sky/issues/512).

## Source and approved boundary
- [R65](../../game3d/threads-of-our-pain/R65_M19-M20_REVISED_FINALE.md) and [R121](../../game3d/threads-of-our-pain/R121_M19_M20_FINALE_AND_POSTGAME_CONSTRUCTION_PROMPTS.md) §§14–23 supersede obsolete endings: A restored age-18 existence; B fused geography with damage and continued play; exact B playable phase, A exploration scope, actor lifetimes and surveyed destinations unresolved. No third-reality selector or former-world portal. M05 remains an experienced authored event, not ordinary respawn.
- [R84](../../game3d/threads-of-our-pain/R84_UNIFIED_NEW_GAME_PLUS_PROGRESSION_CONTRACT.md) and [R139](../../game3d/threads-of-our-pain/R139_EQUIPMENT_TRANSACTION_AUTHORITY_AND_REPLAY_CONTRACT.md): preserve legitimate actual earned level, ownership, item IDs, enhancement/socket state, and historical receipts; owner assignment says “Preserve equipment, earned levels, achievements, and authorized quest progression according to approved contracts.” This requires non-destructive handling of existing achievement records, not approval of a specific ending/NG+ achievement carryover, re-award, or reset policy. R76/R84 leave the exact policy open; retain existing records without deleting, granting or resetting by assumption. Do not restore sold, consumed or dismantled items, duplicate paired-discovery gear, or auto-complete expired objectives. No new cap, scaling, reward or actor policy.
- R111/MI-FS-S2 and save/reward authority remain unresolved. Production confirmation remains disabled; this file is not an approval record.

## Integration sequence (logical contract, not a new schema)
| Stage | Evidence / behavior | On failure |
| --- | --- | --- |
| SAFE_REVIEW | Valid actual M19 prerequisites; current authoritative character and cycle; explicit A/B choice, consequences approved; safe source and surveyed destination preflight | No canonical write; keep source recoverable; cancel/skip never commits |
| BRANCH_COMMITTED | Atomic once-only branch receipt for owner/character/cycle and expected revision; preserve all earned data and evidence; suppress control during transfer | If write failed, recover source; if committed, lookup same receipt after lost reply; no opposite branch |
| SAFE_DESTINATION | Recheck matching surveyed anchor, authorized actor, collision/navmesh and renderer readiness; reset accepted-transition mobility, clear transient attacks; one active avatar; checked arrival persistence | Keep committed branch pending and retry; never redirect to unrelated legacy region or reroll |
| M20/EPILOGUE_DONE | M19 complete after genuine branch receipt and safe destination; actual M20 local authored beats and valid objective predicates; A observations independent; B coda view/summary never changes age or checkpoint; no automatic XP or rewards | Resume verified local checkpoint; preserve legitimate receipts |
| Postgame | Eligible unfinished quests continue; historical evidence remains, expired opportunities not falsely completed | Recover safely without changing immutable ending |

Identity: derive principal/character from existing authorized host; session generation fences stale callbacks but is not permanent character identity. Reconnect with current authorized session may retrieve same receipt. Read-only browser checkpoint v1 only accepts wolfveil/forest and strips branch/cycle/stage metadata: never treat it as durable ending authority. New destination registry and migration require save/terrain agreement. No client-provided coordinates, rewards or proof accepted as authoritative. Rejected transitions must not reset movement. Successful transition must clear stale swim/glide state before releasing control (standalone stale swim height reproduced in #516 pass 3).

## Executed evidence
Node v22.16.0 Linux. Re-executed existing local noncanonical memory reference `node --test ending-reference.test.mjs`: 26 tests, 26 pass, 0 fail/skip/cancel/todo. Model SHA256 `560e1d0482e4d92d3d04ab093c104fed4d220e680c8a640950a97df61d25e233`; test SHA256 `20ec6020867fba88bd7407aeb2ded85a077e4269ea35e1348a26f97de8f4973e`. See [pass 5](https://github.com/lordemblemblue-cloud/fallen-sky/issues/516#issuecomment-7249836265). This is rerun evidence, not 26 additional unique scenarios.

New local diagnostic `node --test ending-sqlite-audit.test.mjs`: 6 tests, 6 pass, 0 fail/skip/cancel/todo; duration 122.764625 ms. SHA256 `721387aca12a29386e86c8c4ed74c58ff425a069c376ab252211f8304d2cc95e`. Node SQLite experimental warning. Disposable WAL database with two independent connections; test-only table, not game schema. Both connections read same revision before sequential competing writes; **not** simultaneous worker/network race.
| Scenario | Result |
| --- | --- |
| Competing A/B at same revision | First commits, second changes 0 rows, A retained |
| Rollback before commit | Source revision 0, no branch |
| Lost reply, new connection | Committed B recovered; attempted A rejected |
| Wrong owner/character/cycle | No row mutated |
| Wrong arrival branch/destination; repeated arrival | Invalid writes rejected, matching arrival once |
| Earned data across commit/arrival | Synthetic payload unchanged byte for byte |

Diagnostic predicate used (illustrative only; parameters bound by trusted test host):
```sql
UPDATE state SET branch=?, destination=?, stage='BRANCH_COMMITTED', revision=revision+1
WHERE owner=? AND character=? AND cycle=? AND revision=?
  AND branch IS NULL AND stage='SAFE_REVIEW';
```
Arrival similarly checks current revision, matching branch/destination and BRANCH_COMMITTED. SQLite only demonstrates conditional update behavior in disposable test storage; no evidence of Base44 provider atomicity, trusted gameplay observations, process-kill recovery, physical destinations or real device concurrency. Local diagnostic sources not checked into this documentation-only branch. Other agent #512 separately reported 17 native R141/R142 tests; not rerun by this session and not counted in our evidence.

## Remaining acceptance gates and handoff
- Save/authority: verify actual provider atomic write/uniqueness, durable receipt and checked projection; negative tests for guest spoofing, stale generation, duplicate requests, concurrent clients, failed persistence, restart and legacy migration. Coordinate SYS01–12 and WebGPU/security agent; no shared runtime edit until explicit ownership.
- Finale/canon: confirm R111 and MI-FS-S2 actor/phase/availability and consequence decisions; preserve M19/M20 IDs. No new canon.
- Terrain/animation: MAP18/19 surveyed destinations, collision-ready routes, one active avatar, reduced-motion transition, controller/touch/desktop, actual safe landing and rollback. Claude owns geometry; no obsolete cave/vortex restoration.
- Reward: actual entitlement receipts retained, no second item, no restoration of spent gear. No optional requirement for main progression.
- Runtime verification: NOT RUN; visuals NOT RUN; full repository suite/lint NOT RUN (no source edits; dependency checkout unavailable). No production implementation or release; zero newly accepted systems.

Next intended (reserved **review-only**): SYS14, isolated NG+ review under docs/project-record/systems-reviews/SYS14_NEW_GAME_PLUS_REVIEW.md. Retain actual level and owned items, optional unlimited cycles, 2× eligible enemy XP once; exact permanent ceiling, curve, other rewards and authority still open. Keep SYS13 review ownership until approval or explicit handoff. No merge/deploy.

## Pass 7 — concurrent SQLite diagnostics and finale cross-review
Responds to [finale review](https://github.com/lordemblemblue-cloud/fallen-sky/issues/516#issuecomment-7249976208). Existing achievement records must not be deleted or fabricated; detailed carryover remains an owner decision. SYS02 currently does not support M19/M20 via the opening gate (see [#556](https://github.com/lordemblemblue-cloud/fallen-sky/pull/556)); keep runtime disabled.

Executed Node v22.16.0 `node --test ending-race.test.mjs` in disposable local storage: **3/3 passed**, 0 failures/cancelled/skipped/todo, duration 275.799571 ms. Harness SHA256 `3877d7b56e2948fe8a6a37d267651b32406e525ab2727528cec5d1426efc409b`. Two independent Worker threads each open their own SQLite WAL connection, read revision zero, wait on a shared atomic barrier, then compete with the same conditional update. A/B, A/A, B/B each produced exactly one changed row, revision one, winner branch and byte-identical synthetic earned payload. SQLite experimental warning. This extends sequential evidence to actual concurrent local workers; it is not network/device or production provider concurrency, full identity authorization, crash recovery, physical destination, or achievement policy approval. Local harness not added to this docs-only branch.

Prior head 0800fa0c6c8e60c8c7088fe214ffa8b307df785c: GitHub check `Models, contracts and Vite build` completed success; draft PR clean/mergeable at read, no reviews. New head must obtain its own checks. No visual or live tests.
