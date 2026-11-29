# MAP18 — The world that survived
Standalone environment review draft | 2026-11-28 Detroit / 2026-11-29 UTC | M20 sacrifice/restoration | Workboard MAP18 | Issue [#507](https://github.com/lordemblemblue-cloud/fallen-sky/issues/507)

**Status: DOCUMENTATION REVIEW ONLY — NOT APPROVED FOR CONSTRUCTION OR SHIPPING.** Scope is this file alone. Claude owns terrain, survey, blockout and implementation. The finale, systems, NPC, quest, renderer and legacy story agents retain their own files and decisions. No changes to existing sources, shared index, asset IDs, runtime schemas or canon. Current main at intake: c52d877e117df0965f332f36c966c197b1e6fe45.

## 1. Authority and non-negotiable constraints
Read [R64A](../R64A_OWNER_ENDING_RECONCILIATION.md), [R65](../R65_M19-M20_REVISED_FINALE.md), [R83](../R83_CANON_CHRONOLOGY_ACTOR_ENDING_RECONCILIATION.md), [R84](../R84_UNIFIED_NEW_GAME_PLUS_PROGRESSION_CONTRACT.md), [R111](../R111_LAWS_BETWEEN_REALITIES_WRITER_DECISION_PACKET.md), [R121](../R121_M19_M20_FINALE_AND_POSTGAME_CONSTRUCTION_PROMPTS.md) stages 17–18, 22–25, [R122](../R122_MAIN_CAMPAIGN_CONSTRUCTION_DEPENDENCY_AND_ASSET_MANIFEST.md) A19/I10, [R87B](../R87B_CODE_FIRST_REGION_PREVIEW_AND_QUALITY_VARIANTS.md) and [terrain handoff](../CLAUDE_TERRAIN_HANDOFF.md). Additional historical evidence: [Phase69 intake, pinned source](https://github.com/lordemblemblue-cloud/fallen-sky/blob/1a1f2cd12fa3532d39fee2fc2ca5b25d66ba38bb/docs/game3d/threads-of-our-pain/NPC_PHASE69_M20_INTAKE.json), blob 8e798d0ae7793270c7ca256a16b75bee81c8b6df; disabled, not runtime authority.

- One age-18 protagonist awakens into restored existence, ordinary sky, green ground. No burning sky, mandatory amnesia, living former age-15 acquaintances, two playable avatars, old-world portal, automatic reincarnation/spirit rescue or new ability.
- Preserved lives were real, now ancient history. Elapsed generations are communicated through evidence, not a fixed thousand-year caption. R111 causal chronology remains unresolved; visual continuity is not causal proof.
- Preserve earned level, legitimately owned equipment, instance IDs, enhancement/socket state and eligible objective receipts. No automatic reward, gear loss/duplication, ghost inventory, invented skipped memory or auto NG+. Exact expanded A exploration and actor lifetimes remain pending.
- Main story does not require D50/S55 or any optional objective. The public garden/grass and historical marker are not substitutes for actual prior events. Third reality placement, inhabitants and playability unresolved and excluded.

## 2. Environmental and emotional direction
Design proposal: the awakening is quiet enough to hear wind moving through grass, in contrast to the previous alarm and damaged horizon. Use the same ridge silhouette and broad camera heading as the surveyed campaign counterpart. Do not erase history with an identical pristine duplicate or stage a mass reunion. Let the meadow and ordinary sky communicate relief first; layered stone and a weathered record communicate the passage of time later.

| Area | Visual and architectural direction | Emotional intent / access |
|---|---|---|
| Wake patch | low meadow, small grass clusters, visible firm ground beneath feet; avoid tall vegetation covering the player or interaction | authored transition then safe local control |
| Ridge | recognizable split contour; restrained distant landscape silhouettes; natural erosion, not arbitrary replacement mountains | recognition; walkable approved trail only |
| Historical junction | weathered carved stone, rounded edges, lichen, repair seams, legible protected record surface | grief through material evidence; static record fallback |
| Lower trail | compacted earth or simple maintained stone, visibly distinct from protected remains | accessible main approach; no forced jump or glide |
| Overlook | broad view of the ordinary horizon, optional if surveyed safe, bounded distant proxies | quiet reflection; no new playable realm |
| Rest point | firm floor and clear route back, subtle shelter/bench only if compatible with existing survey | safety and continuing life; no new NPC or service unlock |

Possible future civilization language: reused masonry, successive stone joints, maintained drainage and practical timber repair convey generations of ordinary care. These are material suggestions, not evidence of a named settlement or its inhabitants. No new functioning market, shrine, political power, named survivor or genealogical claim is approved. If a custodian is not approved, use the authored historical record. Keep natural birds/wind, accessible captions and reduced-motion dissolve; avoid constant expensive particles or a mandatory camera tilt.

## 3. Route, anchors and access
Existing aliases only; actual IDs, coordinates, headings, elevations, widths, cell bounds and collision ownership are TBD until survey. Suggested wake clearance 6 x 6 m, interaction envelope 2 m, ridge sightline shelf 10 m, all provisional (R65).

```text
R65_A_WAKE -- common trail -- RIDGE -- R65_A_MARKER / RECORD -- R65_A_REST
                \ candidate accessible lower approach /
                                    \ optional surveyed overlook -> safe return
```

The lower approach and overlook are alternative geometry proposals; they are not newly authorized anchors. Do not allow a shortcut to bypass narrative evidence; route access and objective completion are separate. Any optional overlook must retain safe return, otherwise omit it. Cinematic-only: transition hand match, distant historic vistas and any inaccessible proxy. Playable candidate: wake, ridge, marker/record, rest and surveyed connecting paths. Free exploration beyond this slice is not approved.

| Alias | Required survey return |
|---|---|
| R65_A_WAKE | position, heading, stable floor ID, capsule radius/height, camera sweep, source-to-target clearance and load-ready record |
| RIDGE | matching geographical anchor and horizon angle, terrain grades, two matched A/B sightline screenshots |
| R65_A_MARKER / RECORD | surveyed location, interaction reach, accessible approach, actor/record provenance, no exact date unless verified |
| R65_A_REST | safe radius, return route, checkpoint identity and source/cycle/branch binding (runtime owner) |
| Lower trail / overlook | widths/grades/edge protection, reachable footprint samples, quality-tier route parity, omit if unsafe |

## 4. Scene interaction and actor lifetime contract
The eight A-stage IDs are existing Phase69 source names; do not create production IDs. A_GRASS, A_SKY and A_RIDGE are independently observed in any of six orders; a generic arrival or skip cannot fabricate all three. Provide accessible equivalents for a player unable to aim a camera upward or inspect a tiny object. After the three observations, the ridge realization leads to the historical marker, reflection (including silence), then safe rest. Do not require a specific optional quest, focus mode, equipment, combat or timed input.

| Stage | Map evidence; actual receipt owner external |
|---|---|
| A_AWAKEN | stable dry ground, ordinary sky, single playable actor, accepted destination readiness |
| A_GRASS | separately observable meadow cue, accessible equivalent |
| A_SKY | independently observable sky cue, captions/no forced camera |
| A_RIDGE | independently recognizable landmark or accessible equivalent |
| A_REALIZATION | actual three observation receipts; no new causal assertion |
| A_HISTORICAL_RECORD | actual marker or authorized custodian record, deceased former acquaintances not live actors |
| A_REFLECTION | actual response or silence; journal intention only |
| A_REST | verified trail rest location, immutable ending and ownership unchanged |

All historical Phase69 actor runtime IDs are null. Do not assign model/registry IDs, infer named survivors or use an age-15 clone as present-day NPC. NPC owner returns actual lifetime eligibility; quest owner returns valid postgame availability including missed chapter-exclusive events. Unknown is not available or complete.

## 5. Modular construction sequence — for Claude review
Each step requires evidence before its successor; no build authorization from this document. Use R87B's isolated code-based Low preview, not restored retired terrain or a public admin shortcut.

1. Survey authoritative ridge counterparts and trail topology; return actual transforms, elevation/route graph, ownership and conflicts.
2. Establish isolated development-only scene and rollback, synthetic character/state, no live save, inventory, rewards or endpoint changes.
3. Block out wake, ridge and rest with simple reusable low-poly geometry; survey foot coverage and route widths.
4. Add historical junction and readable record geometry; maintain clear interaction envelope and camera contact.
5. Add candidate lower route and optional overlook only when survey confirms safe return; no mandatory jump/glide.
6. Map distinct grass/sky/ridge evidence points to existing scene semantics; actual quest binding remains disabled.
7. Stage symbolic awakening transition and safe control handoff; no new canonical power.
8. Build simple modular natural materials and age/repair details; keep decoration out of collision-critical pathways.
9. Add ordinary sky, quiet natural ambience, restrained light and accessibility cues; captions and reduced-motion option.
10. Verify controller footprint, edges, slopes, stacked floors, obstructions, camera and navmesh; test each route both ways.
11. Measure Low geometry/lighting/streaming on actual supported renderer/device; submit screenshots, route/collision logs and resource counters.
12. Review Low with owner, terrain and finale leads; stop on unresolved design or evidence.
13. Derive Mid/High only after accepted Low; preserve exact transforms, floors, routes, triggers, actor lifetimes and collision.
14. Compare variants and distance LOD; stage safe fallback without simultaneous persistent variants.
15. Separate authorized runtime integration only after actual checkpoint/receipt/actor/quest/reward approvals; preserve guest access and security.
16. Run full validation, rollback and owner acceptance; no merge/deploy from this draft.

## 6. Collision, checkpoint, streaming and recovery
The current [worldCheckpoint.mjs](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/worldCheckpoint.mjs) blob 73f07ba5 accepts v1 Wolfveil/Forest only; local position storage is not branch authority. [Temporary platform](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/worlds/temporaryPlatform.mjs) remains enabled. Do not alias new destinations as old regions or disable the platform. SYS13 owns an approved destination registry and committed branch/cycle/identity contract; old save migration and authority pending.

Precommit cancel/failure recovers at source; after durable commitment recover only the same branch. Before control enablement, require actual surveyed floor, capsule/footprint clearance, camera, renderer and mobility reset readiness for matching destination identity/generation. Retain occupied source collision until safe transfer. A visually loaded scene is not a collision receipt; [legacy loader](https://github.com/lordemblemblue-cloud/fallen-sky/blob/c52d877e117df0965f332f36c966c197b1e6fe45/src/components/game3d/wolfveil/streaming/WolfveilAreaLoader.mjs) explicitly reports collisionStreaming:false. It is reference only, not authorized replacement code. SYS13 demonstrated stale swim height on a reused state instance in a synthetic probe; require appropriate accepted-transfer reset via approved adapters, not a reset on canceled transfer or ordinary shore exit.

One interactive reality, with bounded noninteractive proxies only. Keep shared geometry/texture owners tracked and release only when no remaining live reference; fence superseded loader callbacks; repeat recovery without new ending selection or reward. No physical collision or GPU behavior verified by previous abstract tests.

## 7. WebGPU and accessibility acceptance
| Case | Required evidence | Status |
|---|---|---|
| W01 | actual route and collision parity Low/Mid/High incl. camera/footprint | NOT RUN |
| W02 | pre/postcommit failure, stale callback, device loss, same-branch recovery | NOT RUN |
| W03 | actual WebGPU renderer selected and supported fallback, desktop + mobile | NOT RUN |
| W04 | steady p50/p95 frame time, draw calls, instances/triangles, GPU memory if exposed | NOT RUN |
| W05 | cold/warm load, collision-ready time, five repeated transitions, cleanup counters | NOT RUN |
| W06 | touch/controller/keyboard, captions, reduced motion, no forced camera | NOT RUN |
| W07 | actual three observation receipts, all six orders, omitted and wrong-branch rejection | NOT RUN |
| W08 | expired/eligible quests, gear/level, no duplicate reward or former-world portal | NOT RUN |

Proposed benchmark protocol: same hardware/browser/resolution/quality and route, 30s steady samples after recorded warm-up, five repeated transitions. Log renderer/backend, commit, scene assets, p50/p95, peak/steady memory if exposed (otherwise unavailable), load times and exact conditions. Obtain budget from renderer owner; do not assert FPS or acceptance thresholds from documents. Use restrained instancing/LOD, bounded lights/shadows/effects and one active sector. Low must retain all narrative evidence and traversability.

## 8. Handoffs, decisions and evidence
- Claude/hub: exact survey/mesh/asset/branch ownership; anchor transforms and route evidence before preview; no old-world geometry revival.
- Finale [#497](https://github.com/lordemblemblue-cloud/fallen-sky/issues/497): scene receipts, accessible equivalents, immutable outcome; isolated narrative packet paths separate.
- SYS13 [#516](https://github.com/lordemblemblue-cloud/fallen-sky/issues/516): approved checkpoint registration, identity/branch/cycle, accepted movement reset, collision-ready destination and recovery; no generic location save as branch receipt.
- NPC/quest/reward owners: actor lifetime ledger, historical record fallback, actual eligible quest predicates and equipment/reward authority.
- Renderer owner: physical WebGPU/fallback baseline and cleanup measurements; no renderer edits here.
- Owner decisions: R111 chronology, A exact exploration beyond trail, actor lifetimes, location of third reality (not assigned to this map), save contract. Proposed initial approval scope is M20 trail only. MAP19 reservation is documentation only; future coda remains distinct from playable spawn. MAP20 proposal only, no invasion history.

Earlier evidence: [checkpoint diagnostic](https://github.com/lordemblemblue-cloud/fallen-sky/issues/507#issuecomment-7249570496), [route diagnostic](https://github.com/lordemblemblue-cloud/fallen-sky/issues/507#issuecomment-7249603983), [presentation readiness](https://github.com/lordemblemblue-cloud/fallen-sky/issues/507#issuecomment-7249775094), [streaming audit](https://github.com/lordemblemblue-cloud/fallen-sky/issues/507#issuecomment-7249795467), [executed 35 source/fixture checks](https://github.com/lordemblemblue-cloud/fallen-sky/issues/507#issuecomment-7249814017). These are prior reported diagnostics and static evidence, not physical acceptance. No new live tests in this packet. Return actual source/asset hashes, survey, screenshots, runtime logs and reviewer sign-off. Global workboard remains unreconciled; this scoped claim does not establish global or construction ownership. No merge/deployment/spend.