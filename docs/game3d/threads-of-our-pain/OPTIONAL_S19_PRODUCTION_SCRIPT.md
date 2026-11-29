# S19 — A Bed for the Stranger | isolated production-script candidate

**Status:** review-only narrative and gameplay design proposal. Stable ID S19. Not canon lock, built terrain, runtime activation or approval. Source main `c52d877e117df0965f332f36c966c197b1e6fe45`. [Coordination #502](https://github.com/lordemblemblue-cloud/fallen-sky/issues/502). Exclusive write path only. Shared story sources, index, NPC registry, terrain, economy, runtime, save and reward interfaces remain read-only.

## Source and mandatory boundaries
[R40 recovered S19 source](R39-R41_RECOVERED_SOURCE.md), [R61](R61_STABLE_ID_INDEX.md), [R66](R66_QUEST_CONTINUITY_RECONCILIATION.md), [R78](R78_QUEST_OBJECTIVE_AVAILABILITY_D11_D20_S11_S20.md), [R100](R100_D11-D20_S11-S20_OPPORTUNITY_WINDOW_AUDIT.md), [R124 §21](R124_D11_D20_S11_S20_OPTIONAL_CONSTRUCTION_PROMPTS.md), [R111](R111_LAWS_BETWEEN_REALITIES_WRITER_DECISION_PACKET.md). Preserve four equivalent P15 shelter choices, actual accepted allocation, independently earned O18 shelter task and caregiver acknowledgment, both lanes required in either order. No poverty penalty, forced migration, counterpart identity, cross-world currency, invented casualty, compulsory M15 gate or M19 outcome change. Exact actors, availability phases, payment amount, receipt integration and approved sites unresolved. Logical aliases and added dialogue are proposals only.

## S19.01 — An empty room, an occupied doorway (P15)
Warm hearth, worn boards, a traveler holding a small pack by the inn door. The innkeeper is concerned about supplies and workers, not portrayed as cruel. Public notice lists availability, never private names. Player witnesses the situation, speaks to either person or inspects the notice. Move discussion to the quiet counter edge if traveler consents; no forced cinematic.
TRAVELER: “I only need somewhere until morning.”
INNKEEPER: “I have to know the room is covered.”
HERO: “Is there another way to arrange it?”
The traveler may decline help, company or disclosure; no ridicule or penalty. Before M15, use ordinary local hardship or road closure; during war, established displacement only; afterward, current verified road/shelter state. No invented attack or named faction. Decline/pause retains ordinary behavior; no forced debt.

## S19.02 — Make a place, not a debt (P15 choices)
Show actual availability, disclosed cost if applicable, no timed choice. Branches converge on a verified accepted bed, not a generosity button.
A. Direct payment: show current economy cost and available funds, confirm explicitly; verify eligible room and traveler consent. Catalog dialogue only on successful confirmed allocation: INNKEEPER “He has no coin.” HERO “Put it on my account.” TRAVELER “I'll remember this.” If insufficient funds, cancellation or failure, no deduction; show other routes without shame.
B. Community bed: INNKEEPER checks local support ledger. “There may be a place set aside.” HERO “Can we check?” Reserve genuinely available supported bed, confirm traveler accepts. No cost to player; unavailable option returns to alternatives.
C. Prepare spare room: move light crate to marked storage slot and deliver folded linen with simple interaction; staff handles heavy work. Confirm clearance and actual available bed, allocate and obtain traveler acceptance. INNKEEPER “That room hasn't been used in a while.” HERO “We can make it ready.”
D. Verified referral: establish available suitable nearby shelter and consent, record actual allocation acknowledgment from receiving shelter, not directions alone. Optional accompaniment, traveler may decline without losing completion. No hypothetical future bed or duplicating NPC.
If no eligible option currently available, wait safely or return later; never force payment. Free paths must be supported under authored availability; no reward or hidden reputation differences between routes. Actual allocation has stable ID and survives interruption; equivalent safe desk/shelter appointment only if source-authorized and same record, no ghost duplicates.
TRAVELER: “I can work for it when I get my strength back.”
INNKEEPER: “You can rest first.”
HERO: “You don't owe me a story.”
No recruitment, romance or permanent obligation. No forced follow/escort. Player can leave after accepted allocation; room stays reserved according to approved state.

## S19.03 — Room for one more (O18; independently eligible first)
Crowded cots under damp rock and braced timber; caregiver points to a narrow aisle. Residents decide their own places. Use actual approved M18/M19 or earlier shelter, not a new map. No claim of traveler counterpart or historical identity.
CAREGIVER: “We can fit another cot if we keep this aisle clear.”
HERO: “Then let's leave room for them to walk.”
RESIDENT: “I'll take the one near the wall. Someone else can have the warmer spot.”
Choose actual contextual task: help place folded cot at marked safe slot; check both authored aisle clearances; or carry bundle of clean blankets to verified destination. Caregiver validates safe placement and acknowledges actual aid. No combat, countdown, forced currency or heavy physics. Never obstruct sole exit; pause when geometry or actor unavailable. NPC-only rearrangement, a view of shelter or an M19 completion flag is not S19 evidence. Store actual earlier source-eligible receipt if earned, never fabricate one after closure. Independent O18 lane cannot cause forced migration.
CAREGIVER: “Now someone can walk between the beds.”
HERO: “Leave that part clear.”

## S19.04 — The road remembers kindness
After P15 accepted allocation, innkeeper updates anonymous availability notice if authorized. INNKEEPER: “There's a place for them now.” HERO: “That's something.” If traveler has moved on, use source-approved farewell or innkeeper's factual update; no need to find them again. O18 acknowledgment remains independent. Optional revisit is read-only. Full completion and same reward only when both lanes verified, even if original task happened first. No triumphant spectacle or forced return to P15 for reward beyond required evidence. Trust note may support local greeting or existing verified route in M15 if approved; cannot set M15_DONE, change war outcome, rewrite M19 ledger or alter ending. No guaranteed future welfare or survivor identity.

## Questbook, evidence and transaction proposal (logical only)
P lane: witnessed → accepted → need confirmed → chosen route → verified actual allocation → traveler acceptance. O lane: eligible actor/phase → actual cot/clearance/blanket action → safe placement → caregiver acknowledgment. Both valid current-cycle lanes → complete → reward once. One lane retains credit independently; show other as waiting or missed only under verified authored closure. Do not manufacture access after M19. NG+ legitimate fresh cycle; historical records remain historical unless explicit source-authorized persistent entitlement applies. Keep earned gear; no force migration or cross-world gold.
Journal: “Help find a place to rest”; show four choices, disclosed cost, local and original progress separately; no private names on public board. Accessible carry alternative, captions and no timed choice.
Conceptual evidence: stable quest/cycle, world, eligible actors/phase, choice, allocation and destination, actual accepted bed, privacy preference, local receipt, actual O action/safe placement/acknowledgment, reward receipt. Reject mere reservation without acceptance, unverified referral, wrong world/cycle, duplicate receipt, NPC-only aid, M15/M19 flags alone.
Payment/allocation atomicity requirement: confirm eligible amount and sufficient balance on authority, reserve only a real eligible bed, commit debit plus allocation as a single atomic outcome using existing approved transaction mechanism; repeat request returns original result, not new debit. If reserve or debit fails, no partial change; stale inventory/availability refreshes choices. Cancellation before confirm spends nothing. Resolve consent before payment; no new refund policy assumed. No client-only currency mutation or new schema authorized. Reward proposed modest XP and local trust, same for all routes; balance TBD. Use approved idempotent reward and guest permissions. No faction or ending score, no poverty penalty.

## Claude environment handoff (read-only dependency)
Survey existing inn near M15 road and approved O18 shelter. P adjacency ROAD → S19_ENTRY → COUNTER/PRIVACY → STORAGE/LINEN/CRATE_SLOT → BED_SLOT → EXIT; public NOTICE separate. Provisional entry 4×5m, main room 10×12m with 2.5m aisle, counter 1m high and 2m interaction area, privacy alcove 3×4m, storage/spare room each 4×5m; accessible stair-free alternative. Warm wood, hearth emissive, clean folded linen, worn boards, patched plaster, modest room, no excessive live physics.
O adjacency SHELTER_ENTRY → SHELTER_CAREGIVER → COT_SLOT_A/B → CLEAR_AISLE → SHELTER_EXIT. Proposed 3m primary aisle and 1.8m side path where feasible; never move props into exit. Damp rock, braced timber, rough blankets, dim warm light and legible markers. Exact geometry/transforms and actor assignment TBD. Survey NPC routes and camera/interaction clearances, actual occupancy, stable collision before movement and accessible walk routes. Bounded lights, static props, captions, keyboard/controller/touch, low-graphics and reduced motion; return measured WebGPU/fallback desktop/mobile performance and discrepancies. No map constructed or changed.

## Acceptance checklist (planned; not native gameplay tests)
1. Organic entry from notice/traveler/keeper, all four equivalent routes, refusal/return, no timed choice.
2. Zero gold can complete via free paths; insufficient funds/cancel/failed reservation no deduction, concurrent duplicate requests at most one debit and allocation.
3. Real availability, valid accepted bed, verified referral; mere payment click, unavailable shelter or declined bed rejected; escort refusal allowed.
4. Actual O18 cot/clearance/blanket task and caregiver acknowledgment; missing action, NPC-only and generic main flag rejected.
5. Both lane orders and independent persistence; one lane alone no full reward; wrong world/cycle rejected.
6. Reconnect/reload, interrupted route, phase changes with same record, no duplicated traveler or allocation; legitimate closure vs waiting.
7. Before/during/after M15 context; no invented counterpart, attack, casualty, mandatory evidence or change to M19 outcome.
8. Identical proposed reward across choices, one authoritative claim, guest permissions, no cross-world currency or hidden poverty penalty.
9. Muted/low graphics, keyboard/controller/touch, accessible prop interaction and safe NPC/exit routes; physical QA pending.
10. Both endings/NG+ only legitimate access and evidence; no invented historical revisit. Exact actor, phase, terrain and transaction approval before activation.

## Evidence and handoff
Prior S18/S19 source review 17/17 supported after text matcher correction and 14/14 isolated synthetic predicates, #502 comment 7249611752. R40 S19 source and R78/R124 reread for this packet. Across all ten preliminary quests 90 supported source assertions, 85 synthetic checks (not native tests). Owner/hub review, actor/phase approval, terrain survey, economy and quest/reward authority and native QA outstanding. No build/lint/security/device/terrain or actual transaction tests run. No merge/deploy. S20 reserved next, not permission to edit until promotion.
