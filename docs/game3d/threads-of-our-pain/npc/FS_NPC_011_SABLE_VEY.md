# FS_NPC_011 — Sable Vey | character development dossier
**DRAFT / owner review only.** This is not approved canon, an actor binding, a quest script replacement, or a runtime implementation. Coordination: issue #503; current exclusive dossier only, FS_NPC_012 reserved next. Base main c52d877e117df0965f332f36c966c197b1e6fe45. All new dialogue, personal history, and schedule details are candidates.

## Source and identity boundary
Phase42 registry (3e9772a2): neutral mediator, PRESERVED, neutral hall / Wolfveil fountain, S06/S29/S37 and M14–M16 associations, disabled. Covenant of Three and SAB prefix are proposals, not an entitlement. M14 (916065f2) explicitly names Sable and is mandatory independently of optional quests. S38 (R45–R47 recovered source, 330e06f6) explicitly names Sable and is an additional source reference, not a registry mutation. S37 unnamed diplomat is not automatically Sable. S29 independent clerk remains distinct. R66 (b36e2bc4) early S27 verified-receipt eligibility is proposed only; R83 (96140c1d) historical/deceased in sacrifice; fusion survival unresolved. No inference of identity from legacy Three Roads model/name, no original-world counterpart, no reincarnation assertion. Source scripts and shared registries/index remain read-only.

## Character direction
Sable's occupation is the quiet work of preserving civic access: making sure people can share a road, receive supplies, and testify without turning rumors into weapons. She uses separate folders and asks what each witness directly saw. Proposed formative experience: a disagreement over ordinary access became a dispute about allegiance; she learned to preserve separate accounts. Date, location, age, former employer and named participants remain unset. Her central flaw is promising peace she cannot guarantee; after the envoy's death she learns to distinguish useful action from the burden of fixing every decision. Family theme for review: a household obligation competes with work that always seems urgent. No specific kinship, spouse, children, loss, residence or faction assigned. Tome, Henut and Livilla are professional interlocutors; Hesper is an investigation subject, not proven guilty or a personal relation. No romance/faction trust system.

## Presence and daily schedule (candidate)
| Context | Behavior / availability |
|---|---|
| Dawn/morning | Review notices at surveyed civic work anchor; sort correspondence and keep pedestrian lane clear. |
| Midday before M14 | Prepare neutral table and chairs; live S06 only in authored post-M06/pre-M14 window. |
| Afternoon | File notes; walk to hall by surveyed route. S29 neutral inn or S38 vault only in authorized context. |
| Evening | Close folder and retire offstage via validated exit; no invented home. |
| Rain or unsafe route | Authorized shelter or unavailable; no unsafe relocation. |
| M14 active | Mandatory briefing/council role overrides ambient schedule and optional scenes. |
| After M14 | No replay of live parley; use legitimate retrospective record/contact when authorized. |
| Conflict | Civilian access, documentation and approved clerk-mediated services; no guaranteed road opening. |
| Ending A | Historical/deceased treatment only; no living actor. |
| Ending B | Individual survival/route must be approved; otherwise absent. |
| Original realm | No Sable actor inferred. |

Use local authored phase/light band, not device clock. Hold a safe conversation position until exit; never teleport in view. One actor instance per loaded phase; no duplicate quest giver. No required waiting or time pressure. If unavailable use only source-authorized contact/record, never fabricate a visit or attendance.

## Organic encounter and dialogue (additive candidates)
At the fountain before M14, Sable moves a chair out of the walkway and makes room for someone without a uniform. Player can approach, overhear, or walk past; no quest acceptance from proximity or ambient dialogue. 
- Player asks why the chair is empty. Sable: “A table isn't neutral if someone has to ask permission to sit.” She gestures toward the space, not a faction emblem.
- Player asks about a rumor. “Did you see it yourself, or did somebody tell you?” Direct observation: “Then tell me only what was in front of you.” Reported: “I'll keep the source beside it.” Uncertain: “We can leave a question unanswered.”
- Player declines discussion. “You don't owe me an answer.” No penalty or hidden allegiance.
- After actual M14: “We couldn't keep every road open. That doesn't make the ones still open worthless.” No suggestion S06 occurred if skipped. If player actually helped in S05, acknowledge only supported receipt. No invented rescue or oath.
- In authorized S29 context, fewer than two eligible sources: “One account is still one account.” After accepted statement: “We can make a correction without making another accusation.” Third source is an addendum, no repeat reward.
- In authorized S38 context: “A name on a record is not a signature we can trust.” Preserve clerk custody, no guilt or divine identity.
- Conflict: “It wasn't your duty to stop every soldier. We can still make room for the next traveler.” No promise of safety or changed outcome.
Stage direction: controlled voice, hands on folder or slate, pauses rather than grand gestures; never force camera. Existing authored quest dialogue prevails.

## Quest boundaries and evidence
S06: live neutral parley before M14, retrospective after; actual participation/keepsake only, no assassination replay. S29: distinct eligible S26/S27/S28 evidence, any two under approved policy; early S27 receipt requires owner decision, no duplicates, no S35/S38 qualifying source. Third evidence addendum no repeat reward. Original recorder independent. S37: independent diplomat/assistant/guard and D26, no automatic Sable mapping. S38: Sable directs investigation, neutral clerk retains originals, authorized alternate contact, limited findings (Hesper name used, recorded payments, unreliable signature), no guilt or identity proof. M14 mandatory and not gated by optional evidence; M15/M16 only supported associations. No new quest ID, item grant, ledger field or player reward from ambient encounters.

## Asset, voice, map, implementation handoff (requests only)
Reuse surveyed SABLE_PARLEY/TABLE_NEUTRAL/BENCH_LATE/M14_SABLE and authorized S29 table/clerk and S38 vault. These names are proposed/known source anchors, not final transforms. Map agent returns actual locations, pedestrian route, shelter and egress; no new geometry requested. Animation requests: idle/write/sort/chair-adjust/listen, folder/slate sockets, interruptible walk/turn, safe seating clearance, fallback stationary idle. No generated assets or rig binding. Voice: measured, practical, warmth expressed by pauses; grief restrained, no actor/accent/voice ID or spend. Captions, readable non-color evidence, keyboard/controller/touch, no mandatory listening. Quest/runtime agents own authoritative receipt validation, actor lifetime, save and reward changes; no schema or code supplied.

## Review/acceptance checklist (planned, not executed against game)
1. Source actor mapping and owner review for all new personal history and lines.
2. P only; unknown lifetime absent; no live sacrifice-era or unapproved fusion spawn.
3. M14 priority, S06 before/after, optional S04/S05 skipped or partial; no fabricated evidence.
4. One instance, mid-talk schedule hold, valid weather/shelter/streaming/reload, no unsafe teleport.
5. S29 all distinct pairs, duplicate/invalid source rejection, proposed early S27 off unless approved, third no duplicate.
6. S37 and D26 separate; S38 custody/access/reports and no accusation.
7. No reward or quest acceptance from ambient dialogue; accessibility and actual device testing.
8. Main progression without any optional quests and no shared-source modifications.
Prior issue #503 pass 3: 22/22 self-authored abstract assertions, not repository/runtime tests; no new tests performed for this dossier. Actual actor/model, terrain, voice, runtime, save, economy, canon and ending approvals still required. No integration, merge or deployment authorization.

## Handoff
Owner review: Sable formative experience/family theme, proposed schedule and additive dialogue, exact actor mapping, survival/availability decisions. Next FS_NPC_012 Elias remains reserved; do not edit until promotion or explicit review handoff under workboard rules. Related review-only reports: #503 comments 7249564015, 7249596985, 7249777180, 7249803734.