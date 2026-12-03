# SYS03 — Opening quest engine acceptance review
Status: standalone engineering review candidate only. Base main c52d877e117df0965f332f36c966c197b1e6fe45. SYS02 draft #556 handed off for review; SYS04 reserved next. No live mount, shared source changes, new quest IDs, terrain construction, canon approval or reward authorization.

## Source pin and verified limits
| Existing module / contract | Blob |
|---|---|
| openingQuestAdapter.mjs | 410eeb9e2f9c2ef4a48bcb3bcaa57b0419badd4b |
| openingFixtureHost.mjs | 624b839a81743b01ee199d26881420be7cd67891 |
| m01MerchantBridge.mjs | e446cfda42fd72ca5f86965289cdf113a989ed91 |
| m02ClearingBridge.mjs | 3a362a935eadfe8cc6d8952fd1ad3243249fd9fc |
| m03EncounterModel.mjs | a204472f4d1f4e935280d360d312ddd5b8166516 |
| m03QuestBridge.mjs | 155119ac211fcf20ad9a025a5e4a97a018fee980 |
| originalRealityBridge.mjs | 33e4481644f7521decbb073ed4cd102bd44b0aa4 |
| wolfveilBridge.mjs | 2d76f7b5d501e60cdd05a9be57b61c80cd4dd6c2 |
| R135 source-to-fixture receipts | 618f03b9539a680234706a8c097d6b89b5ff37a6 |
| NPC_PHASE53_EVENT_AUTHORITY.md | 63bebb9850d271318ea4e101ffecf209149d3bcc |
Module paths under src/components/game3d/narrative; documents under docs/game3d/threads-of-our-pain. Earlier pinned tests in #512: 129/129 existing scenario bodies in isolated V8 (Phase53 22, M03 39, M04/05 37, M06 31); 32/32 unified host events with real fixture bridges and synthetic exact allowlist, M06 complete, M07 eligible. No new test execution claimed in this document pass. The fixture checkpoint is explicitly restorable:false; reported hpAfter:0 is synthetic, not combat evidence. All production definitions remain disabled.

## Chapter-specific trusted evidence and failure requirements
| Chapter | Proposed acceptance boundary derived from existing sources | Failure or resume behavior |
|---|---|---|
| M01 | Actual merchant warning; E03 fracture occurrence distinct from E04 observed cue; visual/audio/accessible/residual observation; voluntary clearing arrival | Preserve occurrence without crediting observation; no second rupture on reload; missing evidence does not auto-advance |
| M02 | Actual protective warning, one barrier clue, wolf and independent shadow observation, voluntary readiness; safe arena and controls independently verified | Retreat/return without losing genuine evidence; early entry cannot start M03; no forced camera or attacks |
| M03 | Active encounter epoch, verified actor and attack, authoritative damage and terminal outcome, safe defeat checkpoint, aftermath acknowledgement or explicit skip with journal | Ordinary defeat/barrier failure/retreat do not complete; fresh epoch on retry; no stale hit or duplicated entitlement; actual phase arbitration and tuning pending |
| M04 | Safe original-world awakening; practice or voluntary skip then role choice; actual court and hold groups safe, threats resolved and captain withdrawal | Keep prior observations, preserve actor identity and actual civilian outcomes; no fabricated rescue from a local boolean; no starter kit grant from skip |
| M05 | Safe road, river crossing and barrier view, voluntary threshold; authored death and life-force preservation once in one durable outcome | Ordinary death is not authored commit; failed destination preflight remains ready; never duplicate transition or rewrite independent loadouts |
| M06 | Safe preserved-world wake; actual mark observation; path, gate and Lyra directions; open world only when required steps confirmed | Retain original outcome; no compulsory oath/help; no assumed actor alias or auto-M07 accept; service eligibility separate from real service availability |

## Host and persistence contract (proposal)
Explicit trusted scene lane, scope and generation, content/tuning revision, actor/anchor identity, chapter, encounter epoch, semantic occurrence and payload digest. Validate genuine gameplay evidence independently before invoking existing bridge. Commit nested quest + scene journal + receipt together using a verified durable conditional write or recoverable equivalent. Exact retry returns latest state without replay; mismatched payload or stale revision rejects. Never grant XP or gear from a fixture, a caller-provided flag or an arbitrary reported HP number.

The M01 agent (#512 comment 7249922370) demonstrated that a bare synthetic M02 ACCEPT can satisfy the lower-level adapter and M01 read but M02.create rejects JOURNAL_QUEST_MISMATCH. Validate the chapter-specific nested journal chain before activation or restoration; do not globally forbid valid later chapter events in nested M01 history. Restore the last fully verified bundle or report safe recovery. Never silently discard later legitimate progress. Preserve E03/E04 separately across reload, as required by R135 and #493 handoff. Neither a bare quest event nor a renderer cue authorizes a scene transition.

Victory and entitlement intent must be durable once; delivery/recovery is receipt-based under SYS09/10/11. No auto-grant historical completion, no automatic legacy migration, no forced equip. Preserve guest-only entry, validated private scope, staging and terrain ownership. Production checkpoint must include receipt ledger and safe anchor/phase; no unsafe active combat frame. On interrupted load/save, discard stale callbacks and retain last committed state. Bounded journals need durable compaction or attempt separation; do not strand an active player at capacity.

## Production acceptance matrix — all NOT RUN
| Gate | Required evidence |
|---|---|
| O01 | M01 facing-away occurrence, accessible/residual observation, reload between E03 and E04 |
| O02 | M02 alternative clues and readiness, failed arena load, safe retreat and return |
| O03 | Actual M03 combat hit validation, phase/terminal arbitration, ordinary defeat, retreat and fresh epoch |
| O04 | Victory checkpoint, lost response/reload before aftermath, same entitlement and no revived boss |
| O05 | M04 real NPC/cart identities, verified safe groups, optional assistance independent of arrivals |
| O06 | M05 authored transition versus ordinary respawn; atomic outcome, destination retry and one life-force commit |
| O07 | M06 actual wake/mark/Lyra directions, optional actions omitted, no automatic M07 or S04 acceptance |
| O08 | Scope/generation switch, corrupt/foreign bundle, semantic replay, journal limits and safe recovery |
| O09 | Real datastore concurrency, save interruption and inventory entitlement recovery |
| O10 | Exact candidate build/lint/security, mobile/controller/desktop, WebGPU/fallback and surveyed terrain |

## Handoff
R136 T00 approval, actual runtime and terrain ownership, evidence authority, secure reward and durable checkpoint interfaces are unresolved. Coordinate M01–M06 narrative #493, SYS13 #516, legacy #517 and other runtime/terrain/security owners; no shared interfaces transferred. This is review-only documentation: no production acceptance (0/1), no new tests run, no native suite/build/lint/live/Base44 scan. Next reserved SYS04: review M07–M20 graph, actual per-stage authority and finale gates; do not activate unsupported chapters. No merge or deployment authorized.
