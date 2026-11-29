# First Blood — legacy quest reconciliation dossier

Status: **DRAFT / owner disposition pending**. Documentation only; not a change to canon, terrain, game logic, reward issuance, or saves.
Session: chatgpt-legacy-reconciliation-20261129-0236Z; workboard task `q1_first_blood`, next reserved `q2_clearing_path`. Source baseline: `c52d877e117df0965f332f36c966c197b1e6fe45`. Issue [#517](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517). Scope: this file alone; no shared index update without its owner's clearance.

## 1. Current definition and dependencies

| Field | Source fact |
|---|---|
| ID | q1_first_blood |
| Actor | archer_lyra, Lyra the Seeker; mapping to new campaign Lyra unapproved |
| Access | Level 1; no explicit prerequisite in definition |
| Objective | kill, count 3; generic enemy kill, no target or encounter ID |
| Spawn | 3 normal enemies; legacy world placement not authorized |
| Reward | 50 XP, 1 stat point; no explicit item, ability, class or faction grant |
| Repeatability | No repeatable flag; current store rejects repeat acceptance after completion |
| Dependent | q11_echoes_below requires this ID; do not orphan or fabricate prerequisite |

Sources: [questData.jsx L12–31](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/questData.jsx#L12-L31), [L138–149](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/questData.jsx#L138-L149). [Phase 43 audit](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/docs/game3d/threads-of-our-pain/NPC_PHASE43_RUNTIME_AUDIT.md), [project record](../FALLEN_SKY_RECORD.md) FS-S-D9, [backlog](../BACKLOG.md) FS-S15, R61/R129 preserve new stable IDs.

## 2. Disposition recommendation

Convert to **optional, role-neutral combat training**. Keep legacy ID, original historical record, and legitimate progression. Do not assign a new M/S/D identifier, make it mandatory, equate it with the opening campaign, or restore former north/arena geography. Training actor, accessible location, encounter presentation, reward policy and availability require explicit owner approval and appropriate NPC/terrain/reward handoffs. If those cannot be supported, archive the presentation while retaining definition/history and a recovery path for accepted partial saves. Neither option authorizes deletion. Retain current 50 XP/1 point as historical configuration, not a promise of new payouts.

Draft dialogue, not canon:
> Strength alone won't keep you alive. Learn to read your opponent, recognize an opening and defend yourself when your footing fails. Complete three encounters, then return to me.

No new world event, goddess lore, or mandatory class choice. If training is realized, preserve role neutrality and allow safe exit; no old map restore, no forced kill requirement for story access. Actual approved encounter evidence only; do not use generic nearby kills as proof of new training-specific objectives. Do not silently change existing q1 semantics for historical runs.

## 3. Save and reward migration contracts (proposals, not implementations)

- Preserve completed IDs, counts, accepted partial state and earned XP, points, items, abilities, levels, and equipped selections. Never retroactively revoke legitimate progression.
- Existing scoped state wins. Never import the unscoped wwm_quest_state_v1 into another owner/slot or infer provenance from first access. Unknown origin: retain raw data securely and defer import to authorized recovery, not deletion. Only mark a migration complete after checked durable write, and test interrupted writes and retries.
- Convert valid old scalar progress to first objective only if canonical objective absent; clamp to approved objective range; canonical zero wins. Do not infer other objectives or automatically complete, grant, or alias a story quest.
- Existing completed q1 should satisfy its historical q11 prerequisite, not a new campaign milestone. Existing incomplete q1 should not obtain q11 access.
- New reward issuance needs an authorized recoverable unique receipt; old completion with unknown reward status is reconciliation-needed, not automatic regrant. Existing code completes first then calls grantQuestReward and awardXP; rested bonus can change actual XP. No proof of transactional reward delivery.
- New training encounter events should be authorized and uniquely identified, with replay protection. Generic legacy event reducer is presentation logic; no trusted authority inferred. Coordinate with SYS11/quest engine and rewards owners; do not patch their shared code here.

Evidence: [useQuestStore.jsx](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/useQuestStore.jsx), [characterStorage.jsx](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/characterStorage.jsx), [GameWorld3D.jsx L6552–6609](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/GameWorld3D.jsx#L6552-L6609), [AXEQuestEventProgress.js](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/axe/quests/AXEQuestEventProgress.js).

## 4. Test evidence and remaining gates

Historical isolated checks recorded in #517:
- [Phase 2: 9/9 characterization checks](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249618160), reducer and matcher; includes repeat event and generic kill behavior.
- [Phase 3: 12/12 assertions](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249784823), actual source adapted into in-memory harness; four undesirable behaviors reproduced: cross-character inheritance, cross-user inheritance, persistence of inherited record on unrelated mutation, old scalar 2/3 becoming 1/3 after kill. No actual player data.
- [Phase 4: 16/16 assertions](https://github.com/lordemblemblue-cloud/fallen-sky/issues/517#issuecomment-7249804625), in-memory candidate, one baseline and fifteen candidate scenarios; q1 2/3→3/3, q2 4/5→5/5, canonical objective precedence, invalid scalar rejected, no auto-complete. Candidate not merge-ready; malformed completion validation, above-threshold no-op normalization, full objective kinds, repeatable/abandon/reaccept, provenance and receipt recovery remain unverified.
- Independent cross-agent reproduction and handoff: [SYS11 #512](https://github.com/lordemblemblue-cloud/fallen-sky/issues/512#issuecomment-7249786568), [coordination response](https://github.com/lordemblemblue-cloud/fallen-sky/issues/512#issuecomment-7249806025).

37 cumulative isolated assertions reported across sessions; not 37 independent production acceptance gates. Native repository suite, lint, browser/device, save import/transaction integration and live gameplay NOT RUN. No correction committed to runtime.

Required production acceptance: owner approves disposition, NPC identity and terrain; independently verify approved encounters and event routing, existing complete and partial save migration (two users/two slots, no provenance/no write/failed write/retry), replay-safe reward receipts and no duplicate payouts, no q11 orphan, no M/S/D alias, no old map or Three Roads restoration, no default platform spawns, native targeted/full regression and browser/device checks. No production readiness claim.

## 5. Coordination and handoff

Workboard CAS claim and reservation verified before branch creation; story automation latest recorded run completed, its repository write scope is story docs, not this audit directory. All 14 open PR file lists and targeted branches inspected. Existing active/reserved paths disjoint at claim time. Global ledger remains unreconciled; this is only a narrow documentation claim. Shared paths untouched.

Owner decision: pending (optional training recommended; archive presentation fallback). Implementation evidence: none; this dossier is a review artifact only. Keep review ownership explicit; next intended/reserved documentation task q2_clearing_path. No merge, deployment, paid generation, or save modification.
