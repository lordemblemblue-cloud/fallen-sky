# S16 — Medicine for the Deep | isolated production-script candidate

**Status:** review-only narrative and gameplay design proposal. Not canon lock, implemented, terrain-built, or approved for activation. Stable ID S16; D13 and M11 independent. Owner-assigned queue S16–S25. Coordination issue [#502](https://github.com/lordemblemblue-cloud/fallen-sky/issues/502); source base `c52d877e117df0965f332f36c966c197b1e6fe45`. This file is the only write path. No shared index, primary source, NPC registry, terrain, runtime, asset or reward interface edits.

## Source and boundaries

- [D13/S16 primary](D13_S16.md), [R61](R61_STABLE_ID_INDEX.md), [R66](R66_QUEST_CONTINUITY_RECONCILIATION.md), [R78](R78_QUEST_OBJECTIVE_AVAILABILITY_D11_D20_S11_S20.md), [R100](R100_D11-D20_S11-S20_OPPORTUNITY_WINDOW_AUDIT.md), [R111](R111_LAWS_BETWEEN_REALITIES_WRITER_DECISION_PACKET.md), [R124 §18](R124_D11_D20_S11_S20_OPTIONAL_CONSTRUCTION_PROMPTS.md), [R117](R117_M11_M12_REFUGE_AND_FAMILY_MEMORY_CONSTRUCTION_PROMPTS.md), [Phase 58](NPC_PHASE58_M11_HANDOFF.md). S16 original-world actual delivery; no P15 lane, no invented visit. Exact actor IDs and local opening/closing predicates are unresolved.
- Fictional pale moss is a game object, not real medical advice. The hero's existing worn pouch is never consumed or delivered. Fresh parcel distinct from D13 empty container/Restorative Salve recipe and S17 wooden bird. No treatment simulation, guarantee of recovery, death consequence for declining, or inference of counterpart identity.
- Mandatory source beats: carrier and steward dispute damaged route; safe acquisition, genuine player delivery involvement, healer acknowledgment, optional counter and family trust; three choices reward-equivalent. Additional dialogue and logical evidence aliases below are proposed, not final localization keys or schemas.

## Encounter and dialogue

### S16.01 — The loading gate (O18, organic witness)
Canvas partitions, worn ropes, quiet voices, damp rock. Carrier holds at safe gate, steward checks ward. No objective before observed cue or healer request. Player retains movement and camera.
- Steward: “We have people waiting.”
- Carrier: “Then we need a path that will still be there when I come back.”
- Hero: “Show me where it stopped being safe.”
Choices (no timed response):
A. “Show me the upper trail.” Scout and personally gather or help gather.
B. “I'll walk with you.” Escort carrier, assist acquisition and delivery.
C. “I'll tell the healer what happened.” Healer arranges assistance or replacement carrier; player still participates in acquisition and delivery.
D. “I need to come back.” Decline/pause; ordinary NPC behavior, no credit or penalty.
Healer alternate contact: “The ridge shelf. The last carrier turned back when the lower path gave way. Take the upper path if it's still sound.” Hero: “Where do you need me?”

### S16.02 — A way that will hold
Inspect fork and route before moving carrier. Upper dry bypass remains available when authored safe. Lower route lever clears lightweight barrier; do not move carrier while obstruction or collision is unsafe. Optional existing-region wildlife only at separate clearing; visible avoidance, no mandatory fight. Carrier waits at safe anchor.
- Carrier (upper): “This one still has a good footing.”
- Hero: “Wait here until I've checked it.”
- Steward (lower): “If we clear that, the next carrier can use it too.”
- Hero: “Not until we've made sure it holds.”
- Healer (assisted): “I'll ask someone to go with you. Bring back what the ward needs.”
If route becomes unavailable, hold, reassess or take another valid route; no arbitrary expiry.

### S16.03 — What the ward needs
Gather marked fictional moss or assist carrier at authored nodes; no real medicinal preparation, quantity tuning TBD. Validate source-specific supply participation and authorized parcel. The hero's existing pouch and unrelated inventory are untouched. Accessible interaction instead of precision physics carry. If interrupted, retain valid acquisition evidence and last safe checkpoint; no duplicate parcel issuance.
- Carrier: “That's enough for this parcel.”
- Hero: “Let's get it back to the healer.”

### S16.04 — Delivery bench
Escort/assist parcel to correct ward bench. Healer checks actual parcel; validate destination and participation before acknowledgment. No player-administered treatment. If healer busy or destination unsafe, wait in safe area.
- Hero: “It's here.”
- Healer: “I'll take it from here.”
- Caregiver: “I thought you were another person telling us to wait.”
- Hero: “The healer has it now.”
Branch acknowledgment only if performed: Carrier “Next time I'll take the ridge.” / Steward “I'll put a sign at the fork.” / Healer “You did the right thing bringing the problem here.”
The sign is a proposed persistent consequence only for actually cleared route, not a new travel system.

### S16.05 — The crooked counter (optional, after genuine delivery)
Child: “You can have that one. It's the crooked one.”
Hero: “It stands up.”
Child: “Only that way.”
Player may accept the offered non-stat keepsake if approved by inventory owner or leave it for the game. No choice changes reward or survival. Caregiver continues their ordinary activity; later greeting/meal invitation reflects actual trust only. No diagnosis, treatment or promised outcome. D13 skipped-S16 baseline observation can show an authored lived delivery but not player assistance credit. D13 second view remains independent; no new focus or migration.

## Questbook and state contract (logical only)
Witnessed → accepted → route chosen → acquisition verified → actual parcel delivery verified → healer acknowledgment → complete → reward once. Optional counter conversation after actual receipt; separate trust record. Journal prompts: “Find a safe route to the ridge”; “Help gather the ward's supplies”; “Bring the parcel to the healer”; “Speak with the healer.” Visible waiting reason when unloaded/unsafe/busy, no premature missed flag. No forced real-time deadline. Decline before acceptance leaves normal scenes; withdrawal/death/disconnect restores last safe committed stage; resume only valid actor/phase and route. No teleport of carrier through obstacles; no auto credit from NPC arrival. If genuine irreversible authored closure with no remaining legitimate opportunity, mark missed this cycle, preserve earned receipts and unique entitlements; NG+ fresh genuine action only. Both endings retain earned items; actual postgame actor/route access unresolved. M11 can contribute an earlier genuine matching receipt only if approved identity/destination/purpose/participation mapping explicitly verifies S16; generic M11 flag or D13 view insufficient; do not force repeat of identical verified receipt. Receipt adapter pending owner approval. Do not mount or alter runtime.

Conceptual evidence: quest/cycle, original reality, actor and permitted phase, route safety, source acquisition/assistance, parcel and destination, player delivery participation, actual acknowledgment, reward receipt. Unique server-authoritative transaction through existing approved guest policy; no privileged endpoint bypass. Repeated interaction/reconnect cannot multiply reward. Full inventory uses approved pending claim flow; no numerical amounts set. Reward proposal modest XP and ordinary crafting materials, local family trust; optional counter non-stat subject to approval. No recipe, M11 flag, faction benefit, main gate or ending score.

## Claude environment handoff (read-only dependency, not ownership)
Reuse surveyed refuge ridge and D13/R117 geography. Original adjacency: LOADING_GATE → WARD/HEALER → TRAIL_FORK → UPPER_SAFE or LOWER_LEVER → MOSS_NODES → DELIVERY_BENCH → FAMILY_BED; safe carrier holds at gate, fork and return; optional wildlife clearing off main route. Preserve clear ward aisle and camera clearance, no hostile navigation through family areas. Source provisional path width 2.5–3.5m, safe shelf 5×6m, rise 8–14m; actual dimensions/transforms TBD. Existing ridge contours, damp limestone, pale moss, canvas and warm ward lamps; low graphics readable nodes and hazard warnings, captioned audio, non-color route labels, touch/controller/keyboard and accessible carry alternative. Avoid mandatory glide; safe walking route always. Only active reality and necessary cells; stable collision/navmesh before traversal, bounded light/particles, instanced props, LOD; report actual WebGPU/fallback desktop/mobile measurements, not predicted FPS. Preserved apothecary is D13 context only; no mirrored refuge or new ending geography. Terrain owner returns surveyed anchors/headings, adjacency, safe route and collision/navigation evidence, phase-valid actors, performance and discrepancies.

## Acceptance checklist (planned, not runtime-executed)
1. Organic carrier and healer entries; decline then return; all three variants.
2. Upper route, lower lever, optional wildlife bypass, safe carrier holds; no mandatory combat.
3. Gather or assist, NPC-only negative, incorrect parcel/destination negative, acknowledgment missing negative.
4. Death/disconnect/menu/abandon and safe checkpoint retry; no duplicated acquisition or reward.
5. Temporarily unavailable vs verified closure; NG+ current cycle; both endings only approved reachability.
6. D13 skipped/complete independent, no recipe or view credit; existing older pouch unchanged.
7. M11 generic receipt rejected; approved exact match pending adapter tests; no forced repeat or automatic completion.
8. Counter accept/leave, actual trust greeting, no guaranteed recovery or invented family identity.
9. Keyboard/controller/touch, muted/low graphics, accessible path and safe interaction; physical tests pending.
10. Authoritative reward retry/full inventory, guest authorization and no duplicated reward; integration and security tests pending.

## Evidence and handoff
Existing source review: 12/12 text assertions across S16/S17 documented in issue #502; source D13 reread before this draft. All ten queue candidates have preliminary review, 90 source assertions supported and 85 synthetic checks passed across prior sessions; not native tests. This document is an independent proposal, not a new runtime ID. No native lint/build/gameplay/device/security/terrain tests run. Review required: story/canon owner (R111), M11 receipt mapping, NPC actor lifetimes, terrain survey, quest/reward authority, accessibility and implementation tests. Keep S16 review ownership and S17 reservation; do not promote until appropriate handoff/acceptance. No merge/deploy authorization.
