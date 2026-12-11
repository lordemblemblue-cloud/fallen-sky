# SYS04 — Middle and late campaign acceptance review
Status: isolated engineering dossier, not implementation or production authorization. Base main c52d877e117df0965f332f36c966c197b1e6fe45. SYS03 #570 handed off for owner review; SYS05 reserved next. Only this document is in scope. Do not modify shared runtime, manifest, canon or terrain.

## Source and canon boundaries
Read Phase54–60 and Phase63–67 M07–M18 intake manifests under docs/game3d/threads-of-our-pain. All have enabled:false and shippingBlocked:true. M19–M20 graph comes from tests/fixtures/fallenSkyPhase75Finale.json, blob 806a483a1a646161b9ce55b80947adb182c04489, status PINNED_UNMERGED_FINALE_GRAPH_ONLY. Treat it as a frozen graph, not approved runtime. M19 productionConfirmEnabled:false. SYS02 #556 establishes that the existing dispatcher supports only 14 opening fixture IDs, not M07–M20.

CAN01 Option A was explicitly approved by owner, as recorded in #508 comment 7249982599 and draft #535 (commit 0d1e1bf1443a840050d7762e8af228ae0ce5ff8d). Living O18 scenes experienced after M05 locally precede the contiguous M04–M05 evacuation and genuine death; experienced order remains nonlinear. Do not interpret later experienced order as physical resurrection or silently rewrite local dates. CAN02 life-force causality and CAN03 overlap remain separately unresolved in the current handoff #512 comment 7250010346. No approval inferred for actors, access, endings, mechanics or deployment.

## New dependency enumeration (executed in isolated V8)
Fetched actual pinned manifests and finale fixture. For each chapter (and each M20 branch separately), map local stage IDs to bit positions, resolve every edge against local stages or the single verified previous chapter completion, start with mask 0 and recursively enumerate all enabled next milestones. Memoize counts by mask, terminal mask all stages. Count a dead end if a reachable non-full mask has no path to full. Count premature terminal if final-stage bit is present while other required stages remain. This is a data-only exhaustive chapter-local analysis, not actual player traversal; external predecessor assumed valid. No cross-reality, combat, consent or transaction evidence inferred from a graph.

| Chapter | Milestones | Valid orders | Reachable states | Dead ends | Premature terminal |
|---|---:|---:|---:|---:|---:|
| M07 | 8 | 1 | 9 | 0 | 0 |
| M08 | 7 | 1 | 8 | 0 | 0 |
| M09 | 6 | 1 | 7 | 0 | 0 |
| M10 | 9 | 1 | 10 | 0 | 0 |
| M11 | 8 | 2 | 10 | 0 | 0 |
| M12 | 10 | 4 | 13 | 0 | 0 |
| M13 | 9 | 2 | 11 | 0 | 0 |
| M14 | 13 | 120 | 39 | 0 | 0 |
| M15 | 16 | 6 | 21 | 0 | 0 |
| M16 | 12 | 6 | 17 | 0 | 0 |
| M17 | 16 | 36 | 25 | 0 | 0 |
| M18 | 17 | 36 | 26 | 0 | 0 |
| M19 | 19 | 1 | 20 | 0 | 0 |
| M20 SACRIFICE_RESTORATION | 10 | 6 | 15 | 0 | 0 |
| M20 REFUSAL_FUSION | 7 | 1 | 8 | 0 | 0 |

Total M07–M19=150 distinct milestones; 239 reachable states summed across chapter-local graphs, counting initial/terminal separately for each graph. Zero dead ends or premature terminals. M07 terminal alias HISTORIAN_DEBRIEF, M08 ROUTE_ACCEPTED; map to verified predecessor completion explicitly, not fabricated generic events. Prior #512 comment 7249786568 records Phase75 450/450 checks, including 356 omissions and zero optional quest requirement, separate evidence not rerun in this pass.

## Chapter evidence and checkpoint acceptance (proposed; runtime NOT RUN)
| Chapter | Verified evidence required before advancing |
|---|---|
| M07 | Actual ancient mark, authored fresh mark, safe return and historian debrief; separate observation from authoring; no automatic time-travel credit. |
| M08 | Actual archive entry, damaged record inspection, comparison and original notice, return and accepted route; respect disclosure/privacy options. |
| M09 | Actual ritual observation and seal contact, safe overlap and older witness; no inference of identity, causality or authorization from a marker. |
| M10 | Verified interception, child safety, three defense stages, child exit, older retreat and closed seam; no auto-victory on timeout or ordinary death. |
| M11 | Independent vent restoration and medicine delivery before corridor safety; actual family return and rest. |
| M12 | Both emblem/register observations, safe migration, older melody and emblem, verified return; do not merge family identities from resemblance. |
| M13 | Fixed evidence, safe migration, actual escort and roof readiness, names and return/report; preserve privacy and optional independence. |
| M14 | Verified reports and witness record, three distinct camps and original-road outcome, council readiness and report; honor independent paths, no faction alignment inferred. |
| M15 | Actual incident decision, all three required civilian outcomes, shelters in their respective realities, safe passage and return/report. |
| M16 | Witness, family contact, shelter survey, safe consultation, actual original refuge and return; local protection outcome before completion. |
| M17 | Three actual observations per reality, safe exit and return, verified paired evidence, Goddess reveal and record policy; no optional discovery dependency. |
| M18 | Separate evacuation/seal/mark accounts, options explained, actual original shelter and three views, safe survey and report, return and deliberation. |
| M19 | Actual convergence stopped, safe review, explicit confirmed branch transaction and verified safe destination; no M20 auto-accept or reward grant. |
| M20 | Immutable committed branch; branch-specific awakening and evidence sequence, safe rest/coda as applicable. Credits do not reset campaign. Postgame eligibility is not automatic acceptance. |

## Engine integration constraints
1. Use a chapter-specific DAG with explicit verified predecessor receipts, independent milestone sets, and durable semantic identity. Do not replace graph with a single monotonic stage index: M14 alone permits 120 legal milestone orders. Parallel objective receipt commits must converge without lost updates.
2. Bind evidence to principal/private guest scope, character, campaign/cycle, current reality, scene and actor/anchor/epoch; validate actual world observations. Reject unknown IDs, disabled definitions, arbitrary caller completion flags and foreign/stale requests; no implicit legacy dispatch. Preserve scope and content revision across migration.
3. Migration and save recovery are separate from a milestone label. Verify source and destination readiness, maintain last verified safe bundle, persist prior genuine observations without inventing later ones. Local chronology follows CAN01, experienced order remains nonlinear. Never revive a deceased actor to make a missing quest step available.
4. Preserve independent optional content and decisions; do not require any of 105 optional IDs for main progression. Do not activate unapproved opportunities or backfill historical completion.
5. M19 choice preview is reversible, explicit confirmation is immutable once durably committed. Persist a branch receipt and campaign version using verified CAS/transaction or recoverable equivalent; reconcile lost responses without choosing another branch. M20 must read the committed branch, reject wrong ending evidence, never auto-switch or synthesize branch receipt. SYS13 #538 owns ending transaction review, not transferred here. Actual actor fate/ending/world implementation remains gated.
6. Keep UI read-only with respect to completion and rewards. Publish confirmed projection only; failed writes retain last committed state; ledger and entitlement delivery remain SYS09/10/11 concerns. No assumed XP, item, power, service or NG+ unlock.

## Pending production checks
Actual parallel-objective concurrency, replay/semantic dedup, foreign and stale scope, actor/consent validation, chronology/migration, checkpoint recovery and safe destination, branch immutability, end-to-end both endings with zero optional content, combat/gear/XP viability, device/browser/renderer and Base44 provider guarantees: NOT RUN. Full checkout, native suite, build/lint/security scan and live gameplay NOT RUN. Prior SQLite references do not establish Base44 atomicity.

## Handoff
Owner review requested for this isolated document. Production SYS04 acceptance remains 0/1. Next reserved SYS05 optional quest acceptance review: use stable IDs and R61/R66/Phase70–72 contracts, distinguish optional reward/availability policies from actual runtime, no changes to side quest agents' drafts. No merge/deployment authorized.
