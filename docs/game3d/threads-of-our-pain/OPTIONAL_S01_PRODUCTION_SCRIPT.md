# S01 — Roadside Robbery | isolated production-script candidate

Status: DRAFT / narrative-only. Stable ID S01. No new canon, reward amounts, actor mapping, world access, integration or release approval. Session chatgpt-optional-s01-s15-20261129-0231Z; issue #496. Sources: [R47 recovered source, S01](R45-R47_RECOVERED_SOURCE.md), [SIDE1](SIDE1_20261127_S01_S10_REFINEMENT.md), [R61](R61_STABLE_ID_INDEX.md), [R77](R77_QUEST_OBJECTIVE_AVAILABILITY_D01_D10_S01_S10.md), [R123 §13](R123_D01_D10_S01_S10_OPTIONAL_CONSTRUCTION_PROMPTS.md), [S02](S02.md), [S03](S03.md), [R139A](R139A_REWARD_AUTHORITY_GAP_MAP.md). Primary sources prevail. Dialogue below is a candidate expanded performance script; optional commissioner line remains gated. NPC identities remain role aliases until approved; Phase42 candidate Aldren is not automatically the merchant.

## Experience and opening

Purpose: curiosity and ordinary compassion, not a mandatory tutorial or proof of conspiracy. On the preserved south road, after actual M06 open-world unlock and within a valid authored phase, an overturned wheel, dragged cargo and muffled argument draw attention. No forced camera, autoaccept or ambush merely for entering the road. The cart remains visible from both directions. A caption conveys voices while the player retains control. The merchant stands outside the confrontation pocket; three bandits occupy distinct navigation positions (two searching, one blocking retreat). Ordinary travelers can bypass. Use ambient wind, scattered leaves, wood creak; no prophecy or imperial uniform.

**B1 — Witness.** A bandit shoves an empty sack aside, impatient, keeping his gaze on the papers.
- Bandit: “Where did you put the other sheet?”
- Merchant (holds purse away from body, voice catches): “Take the coin. There's nothing else!”
- A second bandit unfolds a scrap, shakes his head, sets it down. No extra collectible or clue entitlement.
- Journal only after genuine observation: “Three men are searching a stranded merchant's cart.” Witnessing is not acceptance; walk past freely.

**B2 — Choose to help.** From TALK15, merchant looks toward player without moving into the fight. Use existing conversation controls: Intervene / Talk / Leave. On Intervene:
- Hero: “Step away from the cart.”
- Bandit: “This is none of your business.”
- Hero (looks at merchant): “Then let him go.”
Commit engagement only after explicit choice and conversation exit. No attacks during deliberation. Merchant moves to safe anchor if threatened. Resolve using existing approved humanoid behavior; no invented enemy stats or mandatory kill count. Retreat/surrender only if supported by existing encounter resolution. No pursuit beyond the local boundary. After resolution the player must actually secure the property; defeating bandits alone is insufficient.

On Talk:
- Hero: “What are you looking for?”
- Bandit: “A map. He knows where it leads.”
- Merchant: “It's a drawing of an old mine. I don't even know if it's accurate.”
- Hero: “Whatever you're looking for isn't worth hurting him.”
- Candidate conditional line, subject to later investigation compatibility: Bandit: “Then why was someone willing to pay for it?”
- Hero: “You've heard him. Leave his things here.”
The bandits exchange a look; one sets the papers down or drops the map as he leaves, depending on approved variation. No gold payment, random charisma roll, moral score or required fight. Do not establish patron identity. If no approved negotiation branch can execute, defer live integration; do not silently convert Talk to combat. Record negotiation only when departure and recovery conditions actually occurred.

**B3 — The road moves on.** On leaving without accepting, retain witnessed state. Source proposes deterministic local resolution on unload, not an invisible real-time deadline. Re-enter the safe aftermath phase; reposition cart and collider atomically, disable live attackers and expose a stable recovery object or witness lead, not both as separate copies. If never witnessed, the witness can start the adventure without retroactive intervention credit.
- Witness: “They were arguing over paper. One of them dropped something near the cart before they ran.”
- Hero: “Is the merchant all right?”
- Witness: “He's shaken. He went toward the village to get his wheel fixed.”
- Optional prompt: “I'll see if I can find what they left.”
Search the indicated shoulder; the dropped-paper interaction records the actual logical property receipt. Do not use arbitrary coordinates or claim from proximity. If evidence is already in lawful custody from another route, show its actual state and do not spawn another map. If neither witness nor safe merchant anchor exists, retain waiting state rather than fabricate a handoff.

**B4 — Return.** At actual roadside or village return anchor, hero hands back the recovered papers.
- Hero: “Are you hurt?”
- Merchant (checks folded map before counting coins): “No. They wanted the map more than my gold.”
- Hero: “Where does it lead?”
- Merchant: “An old mine west of the roots. I never went inside.”
- Merchant (optional loan after return): “If you want that trouble, take the map.”
Player options: Take a look / Leave it for now. Return commits S01 completion independently of the choice. Loan adds journal reference only; no sale, crafting, duplicate item, forced cave transition or reward. If S02 visited first, acknowledge the existing visit with neutral wording (“Then you know the place”), never reset it. If S03 resolved first, do not claim the offering awaits restoration. The merchant's gratitude is limited to the actual action (combat/negotiation/recovery); no claim of rescue for a late recovery. Show one completion notification only after durable receipt. No subsequent quest autoaccept.

**B5 — Optional original-world echo.** Only at an actual authorized age-eighteen evacuation supply pause, inspect a crate insignia from SAFE_INSPECT18; no new world switch, mandatory migration or chronological gate invented.
- Supply volunteer: “Those crates go to the shelter. Leave the damaged ones here for sorting.”
- Hero (18): “What's that mark?”
- Volunteer: “It's on a few of the boxes. I was told which ones to move, not who made them.”
A broad shape resemblance is not proof of a patron or transported map. A genuine inspection records optional lore, independent of S01 and D03. If opportunity is unknown, mark waiting; if authored closure actually confirmed, mark only this optional lane missed for current cycle. No historical scene replay in an ending.

## Objective and persistence contract (design predicates, not runtime API)

| Stage | Required genuine evidence | Journal / action | Exit / retry |
|---|---|---|---|
| Available | Valid P15 access after M06 | No quest banner until observed or approached | Ordinary bypass |
| Witnessed / witness lead | Actual live observation OR authored witness conversation | Investigate or leave | Persist whichever happened; no retroactive witness |
| Engaged | Explicit choice and committed encounter phase | Resolve the confrontation | Death/disconnect: last committed phase, safe restart; no mixed states |
| Recovery available | Authored aftermath or resolved departure/combat | Recover property | Stable interaction; no reliance on physics prop |
| Property recovered | One logical receipt from genuine source | Return to merchant | Preserve receipt on travel/reload; no second pickup |
| Returned / complete | Actual return at eligible merchant anchor; durable completion receipt | One completion; optional map loan | Reentry shows aftermath; no reset or duplicate payout |
| Optional loan | Actual consent after return | Optional West Root lead | Decline has no penalty |
| Optional insignia | Actual eligible original-world inspection | Lore only | Separate phase gate / missed state |

Suggested design state labels only: AVAILABLE, WITNESSED, WITNESS_LEAD, ENGAGED, RECOVERY_AVAILABLE, PROPERTY_RECOVERED, RETURNED, COMPLETE. Existing runtime owner must reconcile actual schema and transition authority. Record resolution route once committed (combat, negotiation, recovery), preserve receipt and merchant state across reload. Transient enemy poses/animation not durable. No arbitrary timeout or mandatory clock; user may abandon and resume while opportunity is valid. Missing actor/scene, unsafe access, failed streaming and unconfirmed chronology are waiting conditions, not completion or permanent failure. No respawn loop after resolved state.

## NPC and world state

| Role | Live | After departure / completion |
|---|---|---|
| Merchant | Safe shoulder, protective of papers, no combat lane | Roadside or authored village anchor; actual route-specific gratitude; never inferred identity |
| Bandit A/B/C | Searching / blocking / reacting to explicit choice | Disabled after committed departure or encounter outcome; no forced respawn |
| Witness | Only in authored aftermath | Provides lead, not duplicate property; no claim hero intervened |
| Supply volunteer | Only valid original-world opportunity | Ordinary routine, no knowledge of younger hero |

Cart shifts from damaged to safe shoulder in aftermath; clear old collision before enabling new. Preserve ordinary road bypass in every phase. Map remains one logical object; journal reference only after permitted loan. No faction alignment, reputation stat, supernatural accusation or canonical death. No effect on M06/M07 progression, S02 offering, S03 spirit, D03 paired observations or reward. Do not reuse former map geometry.

## Rewards and authority

Retain R47 proposed modest existing early-game supplies/payment and standard quest XP, subject to approved economy catalog and tuning. No quantity, named unique equipment, personal NPC reward, drop rate or new currency invented. Same base reward for all resolution routes. Property return is required; witnessing, combat kills, loan and historical insignia grant no extra S01 reward. Existing authority owner must validate actor, scene, actual encounter or recovery receipt and actual return; idempotent completion and reward receipt with recoverable lost reply. Never trust client-supplied grant amount. Full inventory cannot lose a valid return or generate a second entitlement; exact delivery/pending policy remains R139A gate. Legacy completion only from proven prior receipt. NG+ policy and cycle-versus-lifetime grant behavior remain existing approved contract, no new override.

## Terrain and presentation handoff — read-only proposal for Claude/map owner

Source envelope 36 × 28 m, road 4.5–5.5 m, shoulder ≥2.5 m, clear pocket 10 × 9 m. Cart partially on shoulder, visible separated wheel; safe merchant ≥3 m outside combat pocket subject to surveyed clearance. Source wheel radius ~0.65 m and cart bed ~2.7 × 1.5 m provisional. No final world coordinates. Use root silhouettes and rut material, baked seams, simplified prop collision, bounded light and navigation, no required jump/glide/focus. Preserve two approach directions and accessible caption/inspection; stable paper pickup at usable height. No old geometry restoration.
- P15: SOUTH_ROAD ↔ S01_APPROACH15 ↔ TALK15 / BYPASS15 ↔ COMBAT_POCKET15 or RECOVERY_MAP15 ↔ EXIT15 / VILLAGE_RETURN15. Optional TRACK_LEAD_S02 to existing West Root approach only.
- Anchors: CART15, WHEEL15, MERCHANT_SAFE15, BANDIT_A/B/C, TALK15, COMBAT_POCKET15, BYPASS15, RECOVERY_MAP15, WITNESS15, VILLAGE_RETURN15, EXIT15, TRACK_LEAD_S02.
- O18: ORIGINAL_ROUTE18 ↔ SAFE_INSPECT18 / CRATE18 / INSIGNIA18 ↔ EXIT18. No focus geometry; no obstruction to evacuation.
- Lighting daylight and weather-safe contrast; paper/clothing readable at low settings; caption and non-color cues; no forced zoom, dialogue camera optional, avoid sharp camera trap. Stream collision and safe exit before enabling interaction. Return actual survey, transform, navigation/collision evidence, actor phase eligibility, device measurements and discrepancies. No implementation claimed.

## Acceptance matrix — planned only

| Test | Expected evidence |
|---|---|
| A01 pre-M06 / valid M06 / both approaches | No early trigger; actual observation only; bypass always open |
| A02 leave / return / never witnessed | Authored aftermath; witness route; no fabricated intervention |
| A03 combat / negotiation / recovery | Three genuine paths converge only on property return; no payment or superior grant |
| A04 dialogue interruption | No attack during deliberation; explicit engagement |
| A05 death / disconnect / stream interruption | Last committed phase; safe retry; no enemies plus aftermath mismatch |
| A06 both valid return anchors / missing actor | Actual return once; missing actor waits |
| A07 loan yes/no / full inventory | Same completion; journal-only loan, no forced S02 |
| A08 concurrent pickup / lost reply / repeated return | One property receipt, one completion and entitlement; no duplicate grant |
| A09 S02-first / S03-first / D03 independently | No resets, custody mutation, charm or alignment grant |
| A10 original insignia before/after/unavailable | Independent actual evidence, no patron claim, no mandatory historical participation |
| A11 cart state/collider/navmesh | Walkable bypass, no invisible obstacle or void |
| A12 low graphics / muted audio / keyboard-controller-touch | Accessible clues, readable interaction, safe exits |
| A13 zero optional campaign | No main-story dependency |
| A14 ending or NG+ transition | Approved access/receipt policies only; no fabricated event or regrant |

No executed runtime tests, no device verification, no build or merge. Documentary review target: script, NPC behavior, trigger, branches, objectives, reward preservation, encounter requirements, failure/retry, environmental requirements and world consequences. Approval gates: exact actor mapping, region survey, valid phase predicates (R111), existing humanoid encounter compatibility, reward catalog/authority, runtime implementation, actual test results and owner acceptance. S01 review ownership stays with this draft until explicit acceptance/handoff; S02 next reserved, not implicitly promoted. Shared index update deferred to its exclusive owner. No asset or code edits.
