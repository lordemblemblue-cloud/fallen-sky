# FS_NPC_002 — Kael, the outlaw

**Status:** Proposed character dossier; disabled Phase42 registry candidate; not canon-approved, bound to an actor, implemented, or accepted.  
**Scope:** One NPC-only documentation file. Existing quest scripts, registry, shared index, world geometry, assets, reward/save and runtime files are read-only.  
**Baseline:** main c52d877e117df0965f332f36c966c197b1e6fe45. [Coordination #505](https://github.com/lordemblemblue-cloud/fallen-sky/issues/505), [S02 writer draft #546](https://github.com/lordemblemblue-cloud/fallen-sky/pull/546), [Aldren review handoff #524](https://github.com/lordemblemblue-cloud/fallen-sky/pull/524#issuecomment-7249945934). Current claim FS_NPC_002; next FS_NPC_003 reserved. Legacy story automation excludes these dossiers.

## 1. Source facts and limits

[Phase42 registry](../NPC_PHASE42_REGISTRY.json) describes Kael as an outlaw in the preserved reality, proposed West Root location, S02 coordination, M06 association, proposed personal reward Fangs of Redemption and proposed prefix KAE. Disabled; none of these are approved runtime bindings. [S02 — The Thief's Treasure](../S02.md) is an independent adventure involving an unnamed camp bandit, excavation under an unnamed patron, alternative approaches, ceremonial latch and grave offering. S02 proposes modest supplies and standard XP, not a unique reward. [M06 — A Life Forgotten](../M06.md) opens exploration through Lyra, not Kael; association does not place Kael in that scene. [S03](../S03.md) owns the spirit's defense, testimony and restoration. D03 owns its independent annex, ring, charm and paired focus. [R61](../R61_STABLE_ID_INDEX.md) preserves stable IDs; [R67](../R67_ACTOR_PHASE_REGISTER.md) and [R68](../R68_LATE_CAMPAIGN_PHASE_REGISTER.md) retain separate local phases. MI-FS-S5 mapping and lifetime unresolved.

Kael is **not established** as S02's camp speaker, one of S01's robbers, Aldren's acquaintance, an agent of a faction or the patron, an original-world counterpart, or the voice behind the wall. All proposed responses to these roles below are conditional on separately approved mapping and actual scene presence. Do not bind the camp speaker to Kael merely because both are outlaws; do not rewrite S02 around this dossier.

## 2. Character portrait (proposal)

Kael survives by making himself useful in places where ordinary contracts are unreliable. He learns which supplies are needed, what work can be completed before a route closes, and which promises are dangerous to accept. His humor is dry, usually used to deflect a difficult question; when a conversation turns to responsibility he stops joking and looks directly at the other person. He values independence but mistakes isolation for freedom. He is not an inherently good or evil representative of outlaws.

**Proposed background:** once earned a living through temporary hauling, salvage and repair work around frontier trails; uneven employment pushed him into informal work outside established civic agreements. Exact offense, outlaw status origin, conviction, employer, birthplace, age, family and past victims remain unset. Do not imply that poverty explains or excuses every harmful action.

**Motivation:** gain enough control of his life that he can refuse a dangerous job. **Fear:** being disposable to an employer, or committing to someone who later expects obedience rather than cooperation. **Ambition:** find a dependable livelihood he can leave or return to on his own terms. **Flaw:** suspects even reasonable offers of help; sometimes protects his own freedom before considering someone else's cost. **Strength:** improvisation, practical repairs, noticing when a companion is frightened, admitting a mistake in concrete terms rather than speeches. **Occupation:** irregular salvage, camp maintenance and route work; no guaranteed payment, stolen-item market, criminal mechanic or vendor service implied.

**Mannerisms:** turns a damaged cooking utensil over while thinking, checks the fit of his pack before leaving, pauses rather than threatening when challenged, keeps a conversational distance. The player should see ordinary work and disagreement before hearing personal explanations. His actions can contradict his words: he complains about sharing supplies but passes a spare cup to a tired worker; he claims he can leave whenever he wants, yet delays departure to finish a repair. These scenes propose an independent life, not proof of benevolence, culpability or redemption.

## 3. Relationships and daily life

| Role | Proposed interaction | Boundary |
|---|---|---|
| Camp worker | Divides ordinary camp chores; disagrees over leaving unsafe excavation | Unnamed role, only if independently available; no new quest or patron identity |
| Supply carrier | Discusses honest trade and an unfinished repair | No purchase, debt, payment or inventory state invented |
| Local traveler | Gives ordinary route caution from observed conditions | Never reveals a secret entrance or quest answer |
| Aldren | No established relationship; possible ordinary trade recognition after owner approval | No automatic S01 culpability, friendship or forgiveness |
| Garran | No established history; optional role conflict over safe access only after mapping | No wanted-status, arrest or pardon system |
| Eryndor | No approved relationship or spirit knowledge | S03 voice and testimony remain independently authored |
| Protagonist | Stranger whose actions may change local conversation | No hidden morality, trust score, forced allegiance or romance |

**NPC-to-NPC sample scenes**, proposed and only if both actors are approved, safely present and not in an authored encounter:

- Dawn, worker beside cold campfire. Worker: “There's another split in the handle.” Kael takes the pot, tests it, returns it. “Then use the other one. I'll look at this when there's light.” Worker: “You said that yesterday.” Kael: “And yesterday I was wrong about how much daylight we had.” He actually sets the damaged utensil aside. No player objective.
- Midday, carrier arrives: “I can leave the bundle here, but I need the strap back.” Kael: “Wait while I untie it. Don't lose your own kit on my account.” He returns the approved prop only through presentation; no actual economy transaction.
- Before departure, camp worker: “Are we staying another night?” Kael looks toward the route, then says, “If the path's clear, I'm leaving. You can make your own decision.” If the road is unsafe he says, “Not by that way.” No fabricated map knowledge or scheduled evacuation event.
- If no counterpart is present, Kael repairs a pot or sorts his own pack instead. Do not spawn a replacement conversation partner. Player observation is not required for these ordinary activities.

## 4. Schedule and positioning proposal

Local clock, not real-world time; time intervals, intent names and anchors below are unapproved symbolic requests. Exact survey and host integration required.

| Local segment | Intent | Anchor candidate | Behavior |
|---|---|---|---|
| 06–08 dawn | MAINTAIN_CAMP | CAMP_WORK | Check cookware, pack and work area |
| 08–11 morning | ROUTE_CHECK | CAMP_EDGE | Observe actual safe route from public perimeter |
| 11–14 midday | SALVAGE_WORK | WORK_POCKET | Repair/sort ordinary supplies; no collectible spawn |
| 14–17 afternoon | RETURN | CAMP_WORK | Walk back along surveyed accessible route |
| 17–20 evening | SHARE_MEAL | CAMP_REST | Eat/rest, talk with present companion if safe |
| 20–06 night | REST | REST_SITE | Sleep at approved location, no forced wake dialogue |
| Authored encounter | SCENE_HOLD | S02_ROLE_HOLD | Only if mapped and actually eligible; quest engine owns pose and outcome |
| Danger or uncertain route | SHELTER | SAFE_HOLD | Seek surveyed safe location or request safe host hold |

Terrain owner retains West Root MAP06 and all geometry. S02 anchors BANDIT_TALK, CAMP_A/B, LATCH15, OFFERING15, S03_THRESHOLD, D03_BRANCH are authored candidates, not positions granted to Kael. Do not place him inside the S03 crypt or D03 annex, historical cache, unsafe ledge or hidden tunnel. Request a surveyed camp work pocket, walkable public perimeter, rest site, safe approach/retreat, talk radius clear of traversal, collision/animation clearance, navmesh, streaming and LOD evidence. No hidden-route reveal, new cave, forced traversal or geometry rebuild. Do not move a visible NPC by teleport; host owns unique lease, navigation and safe retirement. If current anchor unsafe or not surveyed, defer spawn or request safe host transition, never imply death.

## 5. Existing narrative and conditional dialogue

M06's open-world transition belongs to the existing main script. Kael may become an eligible ordinary world actor only after approved local phase/lifetime and terrain readiness; do not add a requirement to meet him. S02 independently starts via tracks, actual loaned map, or entry. Peaceful permission, actual resolved encounter and side passage all reach the same latch. Do not add a fee, charisma roll, compulsory interaction, stronger reward, hidden punishment or permanent faction hostility. The quest writer owns all authored dialogue, combat, access, offering, safe exit and completion predicates. Proposed ambient lines are supplementary candidates, not alternate mandatory scenes.

| Dialogue candidate | Line and delivery | Eligibility |
|---|---|---|
| CAMP_REPAIR | “It doesn't need to look new. It needs to hold.” Dry, inspecting a repair. | Ordinary safe work |
| STRANGER | “If you're looking for the road, don't step on the loose stones.” Plain, not threatening. | Actual observed hazard, ordinary public perimeter |
| PERMISSION | “You kept to what we agreed.” Relieved rather than praising. | Actual S02 peaceful access and confirmed mapped actor; no claim of completion |
| SIDE_ROUTE | “Didn't see you come through. You all right?” Brief uncertainty. | Host-confirmed subsequent encounter only; no knowledge of unseen player action, no hidden-route reveal |
| AFTER_CONFLICT | “I'm not looking for another fight.” Guarded, hands visible. | Only if Kael actually survived, withdrew, and subsequent nonhostile talk approved |
| OFFERING_PROTECTED | “Some things aren't ours to carry away.” Looks aside, then back. | Actual S02 protection/custody witnessed by approved actor; no spirit identity |
| RETURN_PROPERTY | “That's been returned, then. Leave it there.” Low and factual. | Real S01 return via existing receipt, actor actually aware; no guilt or confession inferred |
| RETREAT | “Come back if you need to. I'm not keeping you here.” Matter-of-fact. | Safe encounter exit; no penalty or extra objective |
| UNSAFE | “Not worth crossing that today.” Brief, in safe shelter. | Actual unsafe route, no automatic playback |

**Personal narrative direction:** first show self-reliance and distrust through ordinary chores. Later, if the player sees a legitimate encounter and acts peacefully, Kael may acknowledge that one agreement was kept. If the player protects the offering, he may reconsider what is worth taking only when he actually witnesses the choice and mapping allows it. If the player bypasses him, he continues independent work; no fabricated encounter, resentment or friendship. If conflict occurs, use actual authored actor outcome. Death never produces a later living conversation merely because a schedule advanced. If the player leaves, let the adventure remain resumable where the source permits, without a penalty or invented deadline. No personal quest ID, confession, pardon, employer reveal, spiritual conversion or guaranteed redemption. No personal reward substitution.

## 6. Quest-state and reward boundaries

- S01 loan or property return is optional S01 context, not an S02 requirement or a second grant. Do not assert Kael stole property. If S02 is completed first, preserve its state and allow only legitimate retrospective evidence.
- Actual S02 access, latch, inspection and committed custody/protection are separate events; no successful completion from a conversation, route choice alone, inventory item, historical cache or inferred actor relationship. S03-first requires actual placed offering observation and acknowledgment; never remove it to replay S02.
- Offering is a logical non-sellable object owned by S02/S03, not ordinary inventory loot or Kael's property. D03 remains independent. O18 quartermaster and crate/cache are distinct; no Kael counterpart or migrated knowledge.
- Registry's Fangs of Redemption and KAE prefix are unapproved candidates. Preserve S02's modest supplies/standard XP proposal only under actual reward authority. Do not add weapon stats, item ID, drop, skill, XP amount, gold, new personal quest ID, duplicate grant or guaranteed reward. No shop access or sale of stolen goods.
- Ending A: no living preserved Kael in the restored reality absent an independently approved historical depiction; never infer death from unavailable actor. Fusion B: exact survival/identity/access requires separate approval. Unknown phase/lifetime and coda defer; no NPC migration across realities or unexplained knowledge.

## 7. Visual, animation and voice handoff (all proposals)

Practical weathered traveling layers; modest asymmetrical repair patches, ordinary pack, sturdy footwear, unmarked head covering optional. No approved age, face, body proportions, hair, skin color, ancestry, scars, faction symbols or weapon. Avoid making an outlaw uniformly sinister through silhouette. Reference everyday worker motions: seated pot repair, sorting pack, cautious stand/turn, ordinary walking, short conversational gesture, meal/rest idle, hands-open de-escalation, safe retreat. Combat assets and exact encounter actions stay with approved combat/quest owner; no weapon or attack definition here.

Return actual model/rig, skeleton compatibility, material/texture budget, clip IDs, prop attachments, collision bounds, idle/walk blend, safe interruption and recovery, terrain fit, LOD and measured desktop/mobile renderer evidence. No T-pose; use approved neutral fallback if a clip is absent. Voice: conversational restrained, dry humor, terse under pressure, softened on agreement; no named casting, accent, exact age or paid recording. Caption all lines; optional audio and normal camera, readable touch/controller/keyboard interaction, no compulsory camera lock. Return actual audio duration, captions, dialogue eligibility, animation alignment and fallback. No asset generation authorized.

## 8. Proposed read-only behavior integration

Host supplies approved binding, phase, local reality, actual actor lifetime/outcome, unique lease, real navigation status, actual encounter presence and witnessed events, not arbitrary user-controlled facts. Output candidate schedule intent, anchor, stance and eligible bark only; no quest, reward, relationship, economy, save or enemy-state writes. Fail closed for unknown binding/lifetime or unauthorized realm, disabled draft, or stale lease; distinguish defer spawn from safe retirement of a present actor. Danger overrides ambient or scene activity via approved host recovery, never forces a quest outcome. Authored scene has priority over routine when safe. An absent partner or unknown phase suppresses conditional speech. Use actual dialogue delivery receipts, proposed cooldown/visit history only after host owner approval; no dialogue repetition on reload or fabricated witnesses. No hostile-to-friendly transition from elapsed time alone; actual outcome and approved scene contract required. No new quest engine or authority endpoint.

## 9. Acceptance and handoff

**Planned, not executed gameplay tests:** actor unmapped/disabled, valid local lease across load/unload, six time segments, unavailable partner, route failure, scene interruption and safe resume, optional M06 skipped, S02 map absent/present, negotiation/combat/side-route equivalence, retreat/retry, encounter death/survival/unresolved outcomes, actual witness versus unseen action, S01 prior/after/declined, S03-first protection, D03 independent, historical cache independent, no duplicate rewards/knowledge, no Fangs grant, save/reload and dialogue dedupe, ending A/fusion unknown, actual rig/contact/captions/mobile/WebGPU/fallback. Native suite, CI, build/lint, live gameplay, terrain/asset verification NOT RUN by this dossier author.

**Source evidence:** registry blob 3e9772a2bb9938fcaa890eb7c81bc1aa769de516; S02 primary 58d6746c5a949c53097833a928b6441e6cd257e5; M06 primary 56253433f4ae11b378857198478b49628213d6ad; S02 draft #546 blob b57430e2af8cc16ab69a411947bfd373b5bf59d4 (unapproved, read-only). Aldren draft #524 remains under owner review, not a source of approved actor facts.

**Owner/hub:** decide whether Kael maps to any existing camp role, his actual personal background, visual identity, lifetime and realm eligibility; reject or approve any reward proposal separately. Quest owner returns actual route/receipt/witness and actor outcomes; terrain owner returns surveyed anchors; asset/voice owner returns verified references; systems owner approves actual read-only host projection and state behavior. Keep the registry disabled pending approval. No shared index update or merge authorized. Eryndor FS_NPC_003 is reserved only; S03/S20/M07/M08 primary sources require separate review. This draft is not an implemented or accepted character.
