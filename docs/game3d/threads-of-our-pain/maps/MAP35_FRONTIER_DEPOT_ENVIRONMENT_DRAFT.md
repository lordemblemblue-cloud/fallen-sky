# MAP35 — Frontier store and original depot
**Standalone review draft, not approved terrain.** Owner assignment MAP35–MAP45; session chatgpt-remote-maps-20261129-0234Z. Source main `c52d877e117df0965f332f36c966c197b1e6fe45`. Coordination [#510](https://github.com/lordemblemblue-cloud/fallen-sky/issues/510). This path only is claimed; MAP36 review document reserved next. Claude owns physical survey/blockout/implementation. No world coordinates or new runtime IDs; no changes to primary scripts, shared index, assets, platform, runtime, saves, economy, renderer, or deployment.

## 1. Source constraints
- [D37/S53 primary](../D37_S53.md), [R126 §09](../R126_D31_D40_S31_S40_OPTIONAL_CONSTRUCTION_PROMPTS.md), [R128 S53](../R128_S51_S55_FINAL_OPTIONAL_CONSTRUCTION_AND_COVERAGE.md), [R129](../R129_SOURCE_TO_PRODUCTION_READINESS_MATRIX.md), [R122](../R122_MAIN_CAMPAIGN_CONSTRUCTION_DEPENDENCY_AND_ASSET_MANIFEST.md).
- Age 15: windswept ridge, ruined public frontier store, three crate marks (crate end, beam, threshold), protected inscription, concealed receiving cave, bag and survivor note, required second vista and independent exit. Public store remains reachable without discovery.
- Age 18: corresponding ridge, working rescue depot, stocked crates, protected loading ramp, actual original marks/approved archived variant, cart route to threatened refugee camp, alternate service exit. Older hero already owns bag; no duplicate or removal. D37 is optional and not required to complete S53. S53 actual load/unload/scout evidence is independent of observation; full completion policy and original actor phases unresolved.
- Both observation orders, voluntary focus, no forced zoom/weather gate, occupied collision lease and safe egress, second vista required, once-only verified entitlement. No assumed same building, chronology, cross-reality goods, late historical credit, legacy map restoration or new settlement adjacency.

## 2. Layout and character
All dimensions below are source proposals, not surveyed. Approach 55–85 m with 4–7 m rise; 7 × 7 m candidate landing; 12 × 18 m public store; cave 35–50 m with 2–4 m descent. Original depot to camp 90–140 m, 4 m cart lane, 6 m turning pocket, 3–5 m relief, 20 × 24 m camp, 30–45 m service exit. Survey actual controller, cart swept clearance and camera; no numeric slope threshold assumed. Safe walking route mandatory; glide optional only after measured reach and collider readiness. No mandatory swim/climb/grapple; these belong to other source-approved regions.

**P15 public loop:** RIDGE → FOCUS15 → PUBLIC_STORE → INSCRIPTION → TRAIL_RETURN → RIDGE. Hidden branch conditional: PUBLIC_STORE → RECEIVING → MAINT_GALLERY → BAG_BENCH / NOTE_NICHE → FOCUS_B → EXIT_RAMP → RIDGE. Early retreat RECEIVING → EXIT_RAMP. RACK_SHORTCUT is optional, clear-state only, with visible movement, creak, dust, safe stop and bypass. No opaque clipping door or floor deletion during occupancy.

**O18 convoy:** DEPOT → AUTHORIZED_LOAD → CART_CHECK → PULL_OFF_A → LOWER_BEND or UPPER_BYPASS → PULL_OFF_B → CAMP_UNLOAD → SERVICE_EXIT → MARK_A/B → SCOUT_ARRIVAL. Hold when both lanes blocked; retry safely, never teleport cargo or grant arrival. Child stays behind rail; enemies excluded from camp and cart volume. Separate stationary focus target from cart movement. Protected camp remains a safe bay, not a combat arena.

**Proposed art direction:** broad faceted sandstone/gray stone ridges, scrub grass and sparse wind-bent trees; P15 faded timber frames, weathered crate-end carving, empty shelves, dark wax stains and warm reflected cave light. O18 shared ridge silhouettes, recently repaired timber, canvas awnings, rope, stocked sacks, bounded ash outside shelter. Preserve high-contrast crate marks and captioned/audio cues on Low; use static lighting, reusable stone/timber/cloth atlas, batched crates, modest decals, bounded dust, avoid per-crate real-time shadows or transparent overdraw. No new historical verdict, actor identity, licensed asset assumption or paid generation. Return actual asset paths and provenance before use.

## 3. Survey manifest — all fields TBD
Each row requires scoped reality/phase, source/asset identity, local and world XYZ, heading, floor normal, width/clearance, camera and sightline, collision/navmesh identifiers, checkpoint eligibility, resource ownership, screenshots/trace and surveyed commit. Labels are worksheet anchors only.

| Group | Physical return required |
|---|---|
| Ridge / FOCUS15 | Approach slope, safe stance, near/mid/far crate silhouettes, assist tolerance |
| Public store / inscription | Ordinary ingress and egress with hidden state disabled |
| Threshold / receiving | Floor, door swept volume, standing and exit readiness |
| Rack / maintenance gallery | Telegraph, bypass width/headroom, safe reset |
| Bag bench / note / FOCUS_B | Reachable pose and actual second vista |
| Exit ramp / return | Continuous independent egress, safe spawn beyond door sweep |
| Optional glide landing | Measured reach, approach clearance, loaded collider, outside cart lane |
| Original depot / FOCUS18 | Actual stocked marks/valid archived variant, protected ramp |
| Cart / pull-offs / bypass | Real cart swept clearance and two safe holds |
| Camp / unload / child | Safe yard, rail, valid unload pose, no hostile spawns |
| Service exit / markers / scout | Continuous escape lane and actual arrival evidence |

## 4. Existing interfaces and safe construction order
Pinned source findings: `temporaryPlatform.mjs` enables the 24 m staging platform; `GameView.jsx` suppresses ordinary travel/world discovery there. `worldCheckpoint.mjs` v1 only accepts wolfveil/forest; do not alias MAP35 or change allowlist here. `pairedDiscoveryModel.mjs` is an isolated fixture with occupancy lease, preflight and required vista; not a live authority. `WolfveilAreaLoader.mjs` is specific to the old builder, not proof of a generic region loader. `haloWingFlightRules.mjs` provides progression durations, not measured glide distance. Renderer readiness configuration and frame-time helpers are present; no MAP35 benchmark. Keep one active reality and a bounded visual proxy; no shared interface ownership claimed.

After explicit terrain handoff and authorized isolated preview: (1) survey replacement-world entry and neighboring seams; (2) build and walk public Low loop before hidden branch; (3) add actual threshold, independent egress and sightlines; (4) build original depot/convoy branches/camp; (5) implement fixture-only readiness producer with current transition epoch, occupied resource leases, stale callback rejection, validated safe return and optional flight preflight; (6) return Low evidence for owner review before Mid/High. Use separate synthetic state; no live save, entitlement or server reward writes. Keep geometry/collision/anchors identical between quality variants. No new runtime route, platform toggle or deployment without separate authorization.

## 5. Physical acceptance scenarios — NOT RUN
| ID | Required observed outcome |
|---|---|
| P01 | Public inscription and return with discovery flags absent |
| P02 | Both ridge approach directions stable, marks legible and accessible |
| P03 | Both observation orders; no reveal/entry until actual collision and exit ready |
| P04 | Focus cancellation before/inside/while exiting never removes occupied floor |
| P05 | Interrupted load and reload: no movement onto unloaded collision; validated recovery |
| P06 | Obstructed rack bypass and reset; no invisible hazard |
| P07 | Bag interaction and second vista independent; no repeat entitlement |
| P08 | Walk and optional flight; actual safe approach, landing and return |
| O01 | Cart and NPCs fit each clear route with actual swept volume |
| O02 | Both blocked or stall: wait and retry from validated hold |
| O03 | Unload, marker and scout retry: genuine arrivals, no duplicate cargo |
| X01 | Repeat/cancel transition; no stale mutation or lost occupied resource |
| X02 | Low/Mid/High and keyboard/controller/touch parity |
| X03 | WebGPU/fallback and device-loss recovery; no invalid spawn or black screen |

## 6. Measurement and return
Pin commit, route, hardware/GPU/RAM, OS/browser, renderer, resolution/framebuffer, profile, warmup/sample count and duration. Return p50/p95/p99 frame times, draws, triangles, live geometry/texture counts, cache hits/misses/evictions, cold/warm load latency, peak and post-transition memory where observable, collision/navmesh failures, recovery time. Candidate stress sequence 20 actual transitions; distinguish retained shared assets from leaked unique assets. Use same route/settings across renderers. Desktop WebGPU and fallback plus physical mobile; unsupported measurements explicitly unavailable, not zero. Numerical performance thresholds pending approved device baseline. No real GPU, collision, cache, navmesh or performance tests executed.

## 7. Evidence and status
Previous issue records: [source compatibility](https://github.com/lordemblemblue-cloud/fallen-sky/issues/510#issuecomment-7249553649), [local route fixture](https://github.com/lordemblemblue-cloud/fallen-sky/issues/510#issuecomment-7249785547), [local recovery fixture](https://github.com/lordemblemblue-cloud/fallen-sky/issues/510#issuecomment-7249802239). These are reported previous local proposal checks, not physical tests. Earlier 23 component checks not independently reproduced here. No new acceptance test executed for this document; no implementation or merge. All 11 survey groups and 14 physical scenarios remain unverified. New accepted playable regions 0/11; overall project percentage unknown. Draft review packet only; MAP36 is reserved at the same document-only scope, not started. Physical MAP35 ownership and implementation approval still required.
