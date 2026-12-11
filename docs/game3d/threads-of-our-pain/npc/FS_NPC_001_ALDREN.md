# FS_NPC_001 — Aldren, the merchant

**Status:** proposed character dossier; disabled registry candidate; not canon-approved, actor-bound, implemented or accepted.  
**Scope:** one character dossier, no quest rewrites, shared index or registry edits, runtime, assets or economy changes.  
**Source baseline:** main c52d877e117df0965f332f36c966c197b1e6fe45. Coordination issue [#505](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505); current board claim FS_NPC_001, next reserved FS_NPC_002. Related scope acknowledgments [M01](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505#issuecomment-7249763008), [S01](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505#issuecomment-7249756162), [S30](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505#issuecomment-7249762741). Legacy narrative automation excludes dedicated NPC 001–010 dossiers. No global workboard reconciliation asserted.

## 1. Source boundary and identity

[Registry](../NPC_PHASE42_REGISTRY.json): Aldren, merchant, preserved reality; proposed Wolfveil market/trade road; M01 association; S01 and S30 coordination; trade accessories proposed; disabled. Association is not physical presence or quest authority. [M01](../M01.md) features a roadside merchant and cart strap; [S01](../R45-R47_RECOVERED_SOURCE.md) features a robbed merchant, old mine sketch and safe property-return routes; [S30](../D23_S30.md) has distinct trader roles and real caravan arrivals. The registry does not establish whether these roles share one actor. MI-FS-S5 and R83 require approved mappings and independently established local lifetimes. Preserve R61 stable IDs, R62 optional independence, R66 evidence ownership and R67–R68 chronology boundaries. No new quest IDs or named relatives. No connection between Aldren and the original-world crate volunteer, refugee guide, hostile goddess or antagonist is established.

## 2. Character portrait — proposed for owner review

Aldren makes his living by being reliable. He has learned to notice what small breakdowns cost other people: a damaged wheel may mean someone misses a delivery, a family waits for supplies, or a trader loses a customer. He speaks plainly, enjoys a modest joke, and takes pride in doing ordinary work correctly. He is not a saint or an oracle. He dislikes risk, sometimes delays decisions too long, and can become defensive when generosity threatens his ability to keep trading. His belief is that promises should be small enough to keep.

**Background:** proposed years of travel, repairing his own cart, learning routes by landmarks and building relationships through repeat deliveries. No birthplace, exact age, ancestry, family status, faction or named past tragedy determined. **Motivation:** reliable deliveries, fair agreements, safe travel. **Fear:** losing his livelihood and leaving people stranded when he cannot afford a mistake. **Ambition:** dependable trade between communities, with shared routes even when political relations worsen. **Flaw:** overvalues certainty; may focus on cargo before asking how others are coping. **Strength:** practical observation, negotiation, remembering agreements. **Habit:** counts straps and wheels before departing, checks ledger totals twice when anxious, stands aside to let people pass. **Private goal:** save enough to maintain a reliable cart and keep regular commitments; no player-funded business quest proposed.

Personality should change through observed consequences rather than a morality meter. In calm periods, he discusses ordinary repairs and deliveries; after actual robbery recovery, he is more careful with documents; after a completed mixed caravan, he becomes willing to propose traveling together again. If the player never assists him, he continues working and makes local arrangements without inventing player participation. Refusing a quest is not cruelty and does not make him hostile.

## 3. Relationships and independent interactions

| Relationship candidate | Everyday activity | Friction and repair | Limits |
|---|---|---|---|
| Wheelwright (role, identity pending) | Cart inspection and axle maintenance | Aldren wants to load early; wheelwright refuses unsafe work | No replacement named actor, no extra quest |
| Gate warden (role, mapping pending) | Checks safe passage and route notices | Merchant wants predictable inspections; warden prioritizes safety | Do not bind to Garran without approval |
| Other traders (roles) | Share travel information, negotiate space and supplies | Disagree over timing or how to handle damaged wagons | S30 writer retains dialogue/choice authority; no assumed identity |
| Local customers (roles) | Delivery and stock conversation | Late or unavailable goods; offers truthful update | No fabricated purchases or inventory mutation |
| Kael | No approved relationship | Possible future recognition only after S02 writer and owner approve | No claim that Kael is an S01 bandit |
| Protagonist | Ordinary traveler, potential helper | Respect actual help or recovery, never guilt on refusal | No numeric trust, price discount or forced friendship |

**Ambient exchange proposals** (not canonical quest lines):
- Dawn, wheelwright present: Aldren, checking a pin: “Can you look at that before I load?” Wheelwright: “Unload first. I'm not working under a full cart.” Aldren sets the crate down rather than arguing.
- At a safe market: customer asks about a late delivery. Aldren: “It's not here yet. I'd rather tell you that than sell you a promise.” He marks a private ledger note, not a player objective.
- With an approved warden and an actual route report: “Which road is clear enough for a loaded cart?” The response comes from the route system or authored role, never invented information.
- On return after a real completed caravan: “Next time, we should leave together from the start.” Only if the actual receipt and identity mapping permit it.

Conversations can happen without the protagonist. Keep role presence, distance, safe navigation and dialogue availability explicit. When a conversation partner is absent, Aldren continues an idle task. No fabricated partner, voice or outcome.

## 4. Schedule and placement proposal

Local day segment comes from the approved world clock, not real-world time. The following time ranges and symbolic anchors are proposed, not registered transforms. Time may be revised by the host.

| Segment | Intent | Symbolic anchor | Occupation / pose |
|---|---|---|---|
| 06–08 dawn | CHECK_CART | CART | Inspect wheel and straps, speak with wheelwright |
| 08–11 morning | TRADE | STALL | Stock display, greet customers, count goods |
| 11–14 midday | TRAVEL | ROAD | Follow approved safe route, no secret entrance |
| 14–17 afternoon | REPAIR | REPAIR | Check axle, unload and sort supplies |
| 17–20 evening | LEDGER | STALL | Close stall, ledger and preparations |
| 20–06 night | REST | REST | Leave public service, approved rest site |
| Any active scene | SCENE_HOLD | M01_HOLD / S01_HOLD / S30_HOLD | Authored quest scene owns staging |
| Danger / unsafe or unknown route | SHELTER | SHELTER | Safe retreat or host-controlled hold |

M01 existing anchor M01_MERCHANT is unsurveyed in the Phase46 manifest; ask terrain owner to return cart pull-off, clear walking bypass, interaction reach, animal clearance and safe sightlines. S01 uses the actual safe shoulder or village return anchor from source; S30 uses approved hold/yard only if actor mapping permits. All additional symbolic anchors need terrain-owner transforms, navmesh, route ownership, collision clearance, camera clearance, LOD and fallback. No restoration of old Wolfveil geometry. No duplicate actors when areas reload; host owns a unique actor lease. No teleporting visible NPCs, visible deletion or instant schedule catch-up through blocked routes. If safe route fails, defer spawn or request host-controlled safe hold/retirement. Neither an unavailable actor nor a missing anchor proves death.

## 5. Dialogue and narrative progression

All additional barks below are proposal-only and depend on actual receipts; primary scripts retain their wording and choices. Voice direction: grounded, conversational, dry warmth; hesitant after danger, quieter rather than theatrical. Accent, exact age and casting pending. Use captions, optional dialogue playback, accessible input and no forced camera.

| Bark candidate | Proposed line | Eligibility / delivery |
|---|---|---|
| DAWN_CART | “If the axle holds, we'll be home before dark.” | Ordinary safe preparation, once per visit proposed |
| TRADE_IDLE | “A good wheel costs less than a broken axle.” | Safe routine, no authored scene |
| ROAD_UNSAFE | “I'll wait until the road's clear. A late delivery is still a delivery.” | Actual danger/route status; deliver only in safe host-approved dialogue |
| M01_HELP | “That strap held. Thanks for the hand.” | Actual completed help, not proximity warning or selected-but-cancelled option |
| S01_COMBAT | “Thank you. Give me a moment to count what's left.” | Verified combat route and returned property, not merely enemy defeat |
| S01_NEGOTIATION | “I'm glad nobody had to bleed over a drawing.” | Verified peaceful resolution and property return |
| S01_RECOVERY | “You found it? I thought the ditch had swallowed it.” | Actual recovery and return |
| S30_ARRIVALS | “Next time, we should leave together from the start.” | Verified completed S30, actual distinct arrivals equal expected group |
| LEDGER_IDLE | “Tomorrow's load can wait until tomorrow.” | Evening, no active scene |

Personal narrative beats: (1) ordinary trade and small favors, (2) real disruption changes practical habits, (3) opportunity for mutual aid through existing optional quests, (4) conditional cooperation or continued independent work. No separate quest ID, new compulsory task, branching global politics, or forced friendship. If S01 is skipped or S02 completed first, use the source's recovery and optional retrospective lead, never reset cave state. S01 map loan is journal context, not a second reward. S30 decline leaves a safe authored alternative, not fabricated death; partial arrivals are not success. D23 remains independently owned. No new accessories or price adjustments are granted by this dossier.

**Dialogue selection:** authored quest dialogue supersedes ambient lines. Proposed ambient cooldown 30 seconds, once per visit per eligible bark; actual playback receipts and visit definition require host approval. Do not consume a line on mere selection, mute failure or aborted playback; accessible text delivery may count only according to approved presentation contract. Do not replay future knowledge. Suppress ambient dialogue during unsafe holds, sleep or other active authored scenes; danger line above belongs to safe shelter conversation after clearance, not automatic bark in a hazardous transition.


### Cross-scene merchant identity reconciliation (review pass)

[M06 — A Life Forgotten](../M06.md) includes a separate optional apple-cart encounter on the return path. The primary script explicitly permits continuity with the M01 merchant **only where identity, geography and actor availability have been confirmed**. M06 is not a registry association for Aldren; do not extend his assignment or assume that this role is Aldren. The optional M06 basket assistance is a different action from the M01 cart strap; the source proposes M06_MERCHANT_HELP, but this dossier does not define or persist that flag. M06 opens free exploration through Lyra without any merchant assistance. Keep the merchant's normal departure and safe checkpoint behavior; no forced encounter, repeated scene or progression gate.

[S02 — The Thief's Treasure](../S02.md), R48, establishes the West Root camp and independent tracks/entrance route even without S01's map. Its optional return of merchant property while S01 is active must create the existing S01 receipt, not a second S02 grant. The camp speaker is an unnamed bandit; Kael's registry entry is only a proposed outlaw role. Never identify him as an S01 robber, M06 merchant acquaintance, or the camp speaker without a separate mapping decision. S02's latch, offering custody or protection, S03-first retrospective, original-world supply cache and D03 annex remain owned by their existing scripts; Aldren has no authority over these outcomes or hidden knowledge.

| Review scenario | Required actor presentation result |
|---|---|
| M01 merchant helped; M06 merchant unmapped | M06 role remains independent; do not greet as old acquaintance. |
| Both merchant roles explicitly mapped; M01 help verified | Optional M06 recognition only if actually available, never force dialogue. |
| M01 warning only; M06 basket help complete | No M01 gratitude. M06 receipt belongs to M06, not the Phase47 journal. |
| M06 skipped, S01/S02 encountered independently | Existing quests remain accessible through their own prerequisites; no forced merchant visit. |
| S01 active, actual property returned via S02 | Use the existing S01 receipt and eligible bark only after approved merchant binding; no extra grant. |
| S02 completed before S01, or S03 restored first | Preserve S02/S03 progress and optional retrospective; no reset or duplicate receipt. |
| S02 bandit speaks, Kael mapping unknown | Generic authored role only; no identity, guilt, relationship or personal reward invented. |

Sources read from pinned main: M06 blob 56253433f4ae11b378857198478b49628213d6ad; S02 blob 58d6746c5a949c53097833a928b6441e6cd257e5; registry blob 3e9772a2bb9938fcaa890eb7c81bc1aa769de516. These are **documentary acceptance scenarios**, not executed gameplay tests. Owner/hub must decide if M06's merchant can reuse Aldren; S02/Kael remains an independent reserved dossier. The original-world supply cache quartermaster is not Aldren.

## 6. Actor, visual, animation and voice handoff

Proposed low-poly traveler silhouette: patched practical coat in muted earth colors, work boots, utilitarian belt, ledger and pouch, no faction emblem. No exact face, age, height, hair, color palette, model or asset ID approved. Asset owner to provide model/rig, clips, materials, collision envelope, attachment points and LOD budgets. No paid generation. Animation candidates: idle weight shifts, strap tie, crate inspection, ledger count, walk, stop/turn, guarded retreat, shelter settle, conversational gestures. Existing shared clips only after rig and license review; no default T-pose. Verify foot contact, hand-to-prop contact, cart clearances, blend, interrupt and accessibility. Props are presentation-only and cannot grant items. Voice owner to review original authored lines and proposed additions before recording; no invented voice asset IDs. Return actual clip/asset references, audio duration and caption timing, animation fallback and measured desktop/mobile renderer results.

## 7. Integration contract — proposed only

Existing [Phase47 bridge](../NPC_PHASE47_MERCHANT_HANDOFF.md) stays isolated and authoritative only for its own modeled M01 facts, not NPC identities or verified server outcomes. Read-only presentation consumer must accept approved actor mapping, phase/reality/lifetime, unique lease, actual authorized quest projections, day segment, navigation readiness, danger and delivered-dialogue history. It returns candidate pose, anchor intent, shop availability and eligible bark. It must not mutate quest state, rewards, inventory, save, reputation, migration or prices. The host validates actual evidence and applies state/visual transitions.

Decision order:
1. Disabled, unbound, unverified phase/lifetime/lease or wrong reality: defer spawn or request safe retirement. Ending A: no living preserved Aldren. Fusion B: separate explicit actor approval; coda and unknown lifetimes remain gated. No actor duplication in original reality.
2. Validate input enums and clock. Danger takes priority over quest hold; shelter or host safe hold. Authored quest engine controls pause and recovery. No fabricated arrival.
3. Active eligible quest scene overrides daily activity. Otherwise unsafe/unknown route shelters; normal safe route follows schedule.
4. Check surveyed unique anchors and navmesh; absent safe anchor means defer or host-controlled hold, not teleportation.
5. Select a shop *candidate* only during safe trade; actual service/economy remains independently authorized. Select bark only from actual verified receipts and approved delivery history.
6. For S30, compare unique, nonempty sets of expected and actual arrival IDs, not counts; reject duplicates or mismatched IDs. For S01, require actual returned property and matching route receipt. For M01, require real completed strap help.
7. On reload, host reconciles unique actor lease, local phase and approved durable facts; resume appropriate safe schedule. No fabricated relationship or new write path.

The executable hardened synthetic resolver is preserved verbatim in [issue #505 fifth pass](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505#issuecomment-7249795586). It is not mounted or a trusted receipt API. Proposed cooldown/arrival/clock schemas require coordination with systems owner; do not silently create a second quest engine.

## 8. Evidence, remaining tests, dependencies

| Evidence | Result | Limits |
|---|---|---|
| Existing M01 isolated bridge source cases | 29/29, 42 assertions | Extracted test function run in isolated JS, not native CI |
| Additional M01 isolation checks | 13/13 | Read-only actual fetched source, ephemeral |
| Initial schedule resolver proposal | 44/44 | Synthetic inputs, not production |
| Hardened resolver proposal | 44/44 | Synthetic inputs, overlaps prior regression cases |
| Actor asset, live navigation, actual receipt integration, full native suite | NOT RUN | Requires approved runtime package and device evidence |

130 scenario executions, including overlapping cases. Sources: [test evidence](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505#issuecomment-7249611204), [first resolver](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505#issuecomment-7249633662), [hardened resolver](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505#issuecomment-7249795586). Current main source bridge e446cfda42fd72ca5f86965289cdf113a989ed91; adapter 410eeb9e2f9c2ef4a48bcb3bcaa57b0419badd4b; registry 3e9772a2bb9938fcaa890eb7c81bc1aa769de516. Full checkout previously unavailable; no native CI/lint/build claimed.

Acceptance planned: identity mapping per scene; one actor per lease across streaming; six time segments, missing/unsafe route, danger interrupts quest safely, partner absent, interaction cancel/retry, M01 help and skip, all S01 routes/decline/S02-first, S30 decline/partial/distinct arrival permutations, no grant or cross-reality knowledge, save/reload and no duplicate dialogue, ending A and B unknown lifetime, captions/touch/controller, real model/animation and WebGPU/fallback performance. Verify no production activation without owner approval. The opening platform remains unchanged. No numerical trust or economy reward proposed beyond existing registry candidate.

## 9. Decisions and handoff

Owner/hub: approve or reject role-to-actor mapping separately for M01/S01/S30, personal background and visual direction, lifetime/access (including fusion), interaction/voice/tuning and runtime scope. Terrain owner returns anchors and safe navmesh; asset/presentation owner returns rig, clips, voice and performance; quest owners return actual receipt contracts read-only; systems owner approves host integration. Shared index entry deferred until coordinated. Dossier review is not implementation acceptance.

Current FS_NPC_001 remains in review/integration pending after this draft. FS_NPC_002 Kael is reserved, not started; S02/M06 source and proposed Fangs of Redemption reward require separate approval. Do not promote until explicit handoff/ownership transition. 0/10 NPCs fully implemented and accepted.
