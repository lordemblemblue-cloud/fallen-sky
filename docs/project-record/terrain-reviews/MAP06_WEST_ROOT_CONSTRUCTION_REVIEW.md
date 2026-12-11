# MAP06 — West Root construction review (candidate, documentation only)

Session chatgpt-environments-map06-map17-20261129-0234Z; base c52d877e117df0965f332f36c966c197b1e6fe45; coordination [#506](https://github.com/lordemblemblue-cloud/fallen-sky/issues/506). This packet consolidates the five preceding read-only passes. It is **not** a surveyed layout, implemented terrain, approved canon, or permission to construct. Claude retains physical terrain and preview ownership. The MAP07 reservation is for its standalone review only.

## Source lock and regional boundary

Read-only sources in `docs/game3d/threads-of-our-pain/`: S02.md 58d6746c, S03.md dcbed4b8, D03.md b02d8232, R87 1f4b756c, R87B 7a135e83, R111 8c07c7fb, R115 d863ff5d, R122 2dc2503b, R123. Use the latest approved versions at handoff. S02 ceremonial offering chamber, S03 guardian crypt and D03 burial annex are distinct sites within one precinct. The original cache and registry setting share geological silhouettes, not necessarily building footprints or history. Do not infer identity between the guardian and the D03 witness. D07/S09/M07 neighboring cave seam is a survey question, not a confirmed shared cave. Do not reinstate retired Wolfveil/Three Roads geography. No new global coordinates, quest IDs, canon or phase windows.

## Low blockout construction tickets (proposed, not authorized)

| Ticket | Module and construction instruction | Required return |
|---|---|---|
| T00 | Survey approach, root ridge and neighboring connections; establish local origin and surveyed world transform | Scale, actual xyz/yaw, topology, slope, external seam, owner signoff |
| T01 | Woodland 4 m proposed clear approach, faceted root ridge, wet limestone shoulder, dry return | Width at roots, actual floor, sightline to camp, clear camera route |
| T02 | Camp 28×22 m; talk pocket, combat pocket, side tunnel 3 m; tools, cloth and timber outside pedestrian lane | Three independent approach walks and noncombat return |
| T03 | Latch-safe vestibule and 9×11 m offering chamber; material contrast between mine and ceremonial masonry | Neutral retry, accessible latch cue, direct S02 gate, independent S03 access, no false S02 receipt |
| T04 | Inner crypt 14×18 m; plinth outside ward sweep, talk/restoration position, combat recovery pocket, separate exit; retreat 3 m candidate | Actual ward clearance, safe waiting pockets, no forced combat, guardian remains after defense |
| T05 | Separate D03 burial annex 30×36 m candidate envelope; dry threshold, gallery bypass, lower witness/relic, upper vista and independent maintenance return | Genuine paired focus, floor ready before admission, distinct relic and vista, occupied support and exit |
| T06 | Original cache, token stand, desk and arch; separate scene-local frame; corresponding ridge and arch silhouettes | Measured pair alignments, actual actor/phase eligibility, no inferred shared histories |
| T07 | Low-only inspection preview in authorized isolated harness, no live store or rewards | Reusable assets, actual movement and collision, source receipt stubs labeled test-only, teardown |
| T08 | Low visual review and benchmark; only after acceptance derive Mid/High from same anchors and colliders | Device/backend evidence, same views/paths, fallback, resource counts, owner approval |

## Anchors and environment direction

| Group | Source aliases / required observations | Construction intent |
|---|---|---|
| A01 | WEST_ROOT_APPROACH, CAMP_ENTRY | Dry approach, signpost or source clue, clear return |
| A02 | BANDIT_TALK, CAMP_A/B, COMBAT_POCKET | Talk and combat not occupying same primary lane |
| A03 | SIDE_TUNNEL, LATCH_SAFE, LATCH15 | Alternative tunnel converges at latch; retry from safe ledge |
| A04 | CEREMONIAL_THRESHOLD, OFFERING15, VOICE15 | Distinct ceremonial stone, offering inspect and custody not D03 entitlement |
| A05 | WEST_ROOT_SIDE_ACCESS, S03_THRESHOLD, S03_SAFE | Independent access, checkpoint before arena |
| A06 | GUARDIAN_TALK, OFFERING_RECESS, ARENA_CENTER, WARD_EDGE, RETREAT_SAFE | Peaceful restoration or defense, plinth beyond attack sweep |
| A07 | TESTIMONY_SEAT, RETURN_EXIT | Guarded/relieved testimony, safe return |
| A08 | F15_NICHE, GLYPH, PILLAR, D03_BRANCH | Readable ring geometry, voluntary camera, no S01 requirement |
| A09 | ENTRY, SAFE, JUNCTION, GALLERY, LOOSE_STONE | Dry vestibule, warned hazard and stable bypass |
| A10 | WITNESS, RELIC, FOCUS_B, EXIT | Separate witness, relic and second vista; maintenance egress |
| A11 | CACHE18, LATCH18, CRATE18 | Original practical supply cache, independent optional assistance |
| A12 | TOKEN_STAND18, ARCH18, RIDGE18, FAMILY18, DESK18, ACCOUNT_BOARD18 | Actual original context; distinct D03/S03 evidence |
| A13 | Neighboring trail, M07/D07/S09 interface | Survey only; no invented connection |

A01–A13 are review worksheet labels, not runtime IDs. For every anchor return actual frame, xyz/yaw, extent, floor/collision owner, entry/exit heading, minimum width, slope, headroom, camera sweep, actor/phase restrictions, cue fallback and evidence. All measured transforms are UNKNOWN.

Materials: gray angular limestone, dark wet bases and exposed roots outside clear tread; rough mining timber, canvas, painted wear and ordinary amber lamps; older ceremonial dressed stone, shallow carved seams, dry chalky crypt, restrained silver spirit light. Original cache uses practical timber, sacks, dust and subdued daylight; no assumption of ceremonial architecture. No new faction identity or mythology. Use opaque shared atlas/vertex colors, instanced niches/trees, few local lights, visual debris distinct from collision; preserve meaningful silhouettes at every quality. No paid assets or asset provenance claims.

## Elevation feasibility and risk

D03 source candidate envelope 30×36 m; lower −2 to −3 m and upper +2 m. Detached analytical choice −2.5 m and grade <=12.5% gives 20 m descent, 36 m ascent, 16.042 m return and flat 30 m vestibule egress. Three-meter lanes and 4 m parallel centerline separation beyond vestibule are proposals only. These centerlines are not a complete assembled floor plan. Before adopting, demonstrate room packing, turn landings, ceiling/floor vertical separation, all route intersections, collision, exits and no disconnected floors. Reject or revise if footprint cannot contain actual routes; do not alter canonical events or force jumps.

Existing controller source uses a 0.62 m radius for several collision handlers (not validated avatar capsule), so two nominal 1.24 m diameters consume 2.48 m. A 2.5 m corridor leaves only 0.02 m theoretical space; 3 m leaves 0.52 m. Separate NPC holds and actual swept clearance still required. AXE config step .45 m and slope 44 degrees are not verified world-controller limits. Current GameWorld3D 8fc96f4b ground sampling can choose an overhead surface if all hits exceed reachable height. New stacked cells require explicit connected floor ownership, no upward snap, fail-closed null contact and tested retreat. Click-to-move b56cd48a uses direct steering and comments that Game 3D has no navmesh; do not claim navmesh is already available. Checkpoint v1 73f07ba5 only accepts wolfveil/forest; do not alias MAP06 or edit shared allowlist. Temporary platform 29fe2087 remains enabled. No changes to any of these files.

## State and acceptance contract

S02 may use talk/combat/side route and actual offering inspection with custody/protection; latch mistake resets safely. S03 can enter independently; restore or resolve defense, actual testimony, one offering receipt; no renewed hostility after restoration. D03 paired observations in either order; no entry before collision-ready destination and voluntary focus. Focus release closes new admission, retains occupied threshold/approach/interior floor until verified safe exterior. Destination failure keeps source floor; stale load callbacks must not activate or dispose current scene. D03 completion requires actual relic and separate second vista; no duplicate older inventory; safe exit independent. Original cache help, S03 account and D03 F18 are different receipts. No fabricated historical completion. R111 unresolved O18 phase windows block live migration; no chronology inference. No live quest or reward authority in review preview.

| Acceptance | Required proof | Current |
|---|---|---|
| Geometry and placement | Actual asset paths/provenance, transforms, section, connected floor and swept clearance | NOT RUN |
| Walk and retreat | Both directions, safe slopes/steps, camera, all paths and alternate routes | NOT RUN |
| NPCs and combat | Actor eligibility, navmesh/path avoidance, peaceful branch and ward clearance | NOT RUN |
| Focus and streaming | Actual destination preflight, release while occupied, retry and resource teardown | NOT RUN |
| Checkpoints | Valid region authority, restore safe floor, no false completion | NOT RUN |
| Accessibility | Keyboard/controller/touch, text/shape cues, adjustable focus, captions, reduced motion | NOT RUN |
| Rendering | Low only, WebGPU/fallback on desktop/mobile, measured draws/triangles/p95/p99/memory/load; then variants | NOT RUN |
| Integration | Owner-approved source/terrain, no old map restore, security and rollback | BLOCKED |

Historical local results (not rerun or uploaded into this PR): 14/14 abstract route tests, 13/13 analytical probes, 25/25 synthetic streaming tests, 13/13 detached dimensional tests = 65/65 across prior sessions. Evidence and limitations: [route](https://github.com/lordemblemblue-cloud/fallen-sky/issues/506#issuecomment-7249551815), [technical](https://github.com/lordemblemblue-cloud/fallen-sky/issues/506#issuecomment-7249620248), [streaming](https://github.com/lordemblemblue-cloud/fallen-sky/issues/506#issuecomment-7249792548), [dimensions](https://github.com/lordemblemblue-cloud/fallen-sky/issues/506#issuecomment-7249824580). None establish physical gameplay, actual collision, geometry, renderer or production acceptance.

## Handoff and release

Return exact terrain owner, assigned branch and paths, authorized isolated preview scope, surveyed anchor register and T00 evidence. Keep story, asset, systems, renderer and other terrain owners read-only unless separate verified handoff. No merge or deploy. MAP07 reserved only for a standalone archive construction review after MAP06 review is accepted or explicitly handed off; not authorization to start MAP07 terrain. Region acceptance remains 0/12.
