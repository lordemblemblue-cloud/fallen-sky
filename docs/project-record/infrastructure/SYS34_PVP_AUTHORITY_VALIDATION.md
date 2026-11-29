# SYS34 — PvP, player-killing and faction authority validation

**Standalone review proposal. No runtime implementation or approval.**

Pinned main: `c52d877e117df0965f332f36c966c197b1e6fe45`. Agent: `chatgpt-infrastructure-sys33-42-20261129-0235Z`. This single documentation path is the active claim; the prior SYS33 dossier is frozen in [draft PR #534](https://github.com/lordemblemblue-cloud/fallen-sky/pull/534). No shared runtime paths, new endpoint, schema, workflow, config, permissions, player data, deployment or other game changes. The production world PvP reference explicitly reports `productionReady: false`; retain that guard.

## Authority boundaries

The cosmetic guest relay in merged #335 is separate from authoritative gameplay. A socket presence ID, display name, pose packet or guest save recovery code is not authorization to damage another player, grant rewards, vote, issue faction announcements or modify memberships. Keep public guest entry; do not fabricate account identity or weaken server access rules.

Existing documents: [world PvP policy](../../game3d/WORLD_PVP_PK_AND_ANNOUNCEMENTS_20261120.md), [faction governance handoff](../../game3d/FACTION_GOVERNANCE_HANDOFF_20261120.md). Legacy Wolfveil safe-area geometry is evidence for the reference tests only, not approval to reinstate the old map.

## Source evidence

| Pinned file | Git blob SHA |
| --- | --- |
| server/game3d/worldPvpAuthority.mjs | c3dc5ce3d5046fbef3c8946c766faf744bc024ab |
| src/components/game3d/pvp/WorldPvpRules.mjs | f6a963f406258ffcae778b0bddec27e91e243394 |
| src/components/game3d/wolfveil/streaming/WolfveilFiveAreaPlan.mjs | 6719d8fe5a0a90ea31e00e36349030605af6ee10 |
| src/components/game3d/notifications/WorldAnnouncementModel.mjs | 918016245e95ca0ac8a1a8e11c4a9b64275664b4 |

Read-only in-memory JavaScript evaluation of pinned source, with static imports/exports wrapped and actual dependency exports injected. The trusted actor and receipt resolvers are fixtures. This is not the native node:test suite, production datastore, a live endpoint, physical client or evidence of exploitable production bugs.

Prior evidence [issue #298](https://github.com/lordemblemblue-cloud/fallen-sky/issues/298#issuecomment-7249806997): 7/7 expected safety/readiness assertions, plus three diagnostic observations (missing alive accepted, consent retained on instance switch, captured eligibility survives delayed receipt verification). [Prior strict lookup candidate](https://github.com/lordemblemblue-cloud/fallen-sky/issues/298#issuecomment-7249827377): 13/13 expected outcomes vs original 5/13; requiring full combat state at lookup could unnecessarily block preference/status during loading.

## Refined candidate: separate identity from combat readiness

Do not change the existing trusted identity/instance lookup guard. Introduce a distinct combat-state guard. A verified actor with a valid instance but no loaded position may inspect status and store a preference; the effective mode remains protected. Missing identity or instance still denies all operations. This does not authorize a preference to carry across instances: scope/expiry policy remains to be approved.

Proposed local-only code (not applied):

```js
const validCombatActor = actor =>
  typeof actor?.alive === 'boolean' &&
  validIdentity(actor.region) &&
  Number.isFinite(actor.position?.x) &&
  Number.isFinite(actor.position?.z) &&
  (actor.privateArea === undefined ||
    typeof actor.privateArea === 'boolean');
const actorZone = actor => validCombatActor(actor)
  ? resolveWorldPvpZone(actor)
  : Object.freeze({
      id: 'unverified-combat-state', kind: 'safe',
      label: 'Protected · PvE'
    });
```

Use actorZone in getStatus and setFlag, including effectivePvp. In assessAttack and commitElimination, after the existing trusted identity guard, reject if either actor fails validCombatActor with `unverified_combat_state`, before eligibility or receipt verification. Preserve mutual consent, existing safe-zone, same-instance, dead-actor and receipt checks. No change to event-time consent or receipt persistence yet. The private-area optional field is retained for compatibility, not a substitute for a production resolver's verified protected-area classification. Validate finite numeric coordinates and zone membership on server-derived data, not browser input.

### Current differential results

| Case | Existing | Refined |
| --- | --- | --- |
| Pre-spawn preference allowed; effective PvP false | pass | pass |
| Pre-spawn status protected | pass | pass |
| Missing alive denies attack with combat-state error | fail | pass |
| Null coordinate denies attack with combat-state error | fail | pass |
| Nonboolean private-area value denies attack | fail | pass |
| Missing region returns combat-state error | fail (already safe-zone denial) | pass |
| Nonfinite coordinate returns combat-state error | fail (already safe-zone denial) | pass |
| Missing instance denies identity | pass | pass |
| Untrusted identity denies status | pass | pass |
| Valid opted-in actors can attack | pass | pass |
| Dead actor cannot be attacked | pass | pass |
| Private home protected | pass | pass |
| Unknown future region protected | pass | pass |
| Malformed actor denied before verifier is called | fail | pass |
| Valid combat receipt accepted, streak increment once | pass | pass |

**Current pass: 9/15 existing, 15/15 refined.** Four of the six mismatches included an allowed attack/receipt in the reference model; two were already denied but used a different reason. The draft preserves loading preferences for verified actors. The old 13-case strict lookup test and this 15-case refined test are different criteria, not directly comparable totals. The refined candidate is an in-memory string replacement, not a committed production patch.

## Persistent receipt authority and replay

New diagnostic using original reference authority: construct two independent authority objects, give both the same verified fixture actors, opt both in, and deliver the same fatal receipt ID concurrently to both. Both accepted (2/2). Construct a third authority to simulate loss of in-memory state; it accepted the same receipt again (1/1). A single authority's prior concurrent duplicate test awarded once. This confirms the documented process-local deduplication boundary, not a live exploit or an actual server restart test.

Proposed transaction contract for implementation review:

1. Verify authenticated or separately approved server-owned gameplay session; resolve both actors, authoritative instance, zone, position, combat state and policy version. Never derive trusted attributes from a guest pose.
2. Resolve hit and lethal result on the server. Mint an immutable receipt tied to an event ID, instance, attacker, victim, event timestamp, rules version and consent snapshot; reject mismatches. Decide whether post-event consent changes invalidate already adjudicated receipts. Do not grant credit from a client-reported kill.
3. In one datastore transaction, conditionally insert a unique receipt key within the approved namespace, update the PK ledger and streak, and insert an outbox event. If the key exists, return a duplicate/idempotent result without another increment, reward or event. A transient failure must not mark a receipt consumed without its corresponding mutation. Choose the exact database/unique index and isolation level with backend owner, not a browser cache.
4. Publish outbox entries after commit; consumers deduplicate stable event IDs. Retry delivery without rerunning the kill transaction. Keep local notices distinct from globally verified announcements.
5. On restart or replica failover, use the same durable store; do not accept process-local receipts as proof of persistence.

Acceptance cases: same-event retries on one process, two replicas racing, restart after commit, abort before commit, timeout after commit, outbox delivery retry, mismatched actor/instance, invalid receipt, revoked session and safe-area events. Each valid unique event increments exactly once; all invalid events increment zero times. Simulate transactions with a real approved datastore before claiming durability.

## Faction governance contract (not implemented)

Keep governance read-only/disabled until a server permission model is approved and wired. Verify actor membership and role against authoritative records, never user-supplied role or faction. Server derives eligible voters, nomination windows, vote uniqueness and leadership transition; do not invent election thresholds or terms. Leadership-only actions require current role and policy version. Global announcements must verify the sender's permission and use constrained server-approved event content. Faction bonuses must use authoritative objective events and unique transaction receipts, not client counters.

Required negative cases: cosmetic guest attempting governance; member of different faction; ordinary member attempting leader action; duplicate ballot; invalid/closed election; former leader after role change; forged or replayed objective; unauthorized recipient; server/storage outage. Positive cases require an approved membership/voting model first. UI must reflect disabled or pending status instead of pretending an operation succeeded.

## Outstanding decisions and release gates

| Decision / validation | State |
| --- | --- |
| Trusted gameplay actor identity and private-area source | owner/backend approval pending |
| Instance-scoped preference and opt-in expiration | policy pending |
| Event-time versus commit-time consent | policy pending; do not silently change |
| Approved replacement-world protected zones | terrain/world handoff pending |
| Atomic durable receipt and outbox store | architecture and datastore pending |
| Faction eligibility, permissions and elections | policy and backend pending |
| Source file ownership and actual implementation | blocked |
| Native repository suite, integration, lint/build, devices | NOT RUN this pass |
| Public server, security scan, publish authorization | NOT RUN / not granted |

Exact current deliverable: this documentation file. No claim of production acceptance. After owner review, obtain separate verified scope before modifying authority modules or tests. SYS35 is the intended next item, not reserved, because the legacy WebGPU migration agent's exact scope has not been verified.
