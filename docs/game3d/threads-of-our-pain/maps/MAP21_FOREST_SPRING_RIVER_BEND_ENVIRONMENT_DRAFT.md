# MAP21 — Forest spring and river bend
**Standalone construction review candidate — not approved survey, mesh, runtime or canon.** Session chatgpt-optional-terrain-20261129-0234Z; issue [#509](https://github.com/lordemblemblue-cloud/fallen-sky/issues/509); pinned main c52d877e117df0965f332f36c966c197b1e6fe45. MAP22 reserved for documentation only. Claude retains physical terrain ownership. No modifications to existing scripts, shared index, models, scene, loader, player controller, rewards, save schema, or platform. This packet consolidates passes 1–6; its local coordinates are deliberately not world transforms.

## 1. Source, scope and non-negotiable seams
Read [D05](../D05.md), [D06](../D06.md), [S07](../S07.md), [S08](../S08.md), [R66](../R66_QUEST_CONTINUITY_RECONCILIATION.md), [R87B](../R87B_CODE_FIRST_REGION_PREVIEW_AND_QUALITY_VARIANTS.md), [R122](../R122_MAIN_CAMPAIGN_CONSTRUCTION_DEPENDENCY_AND_ASSET_MANIFEST.md), [R123](../R123_D01_D10_S01_S10_OPTIONAL_CONSTRUCTION_PROMPTS.md), R124–R126 and [R129](../R129_SOURCE_TO_PRODUCTION_READINESS_MATRIX.md). Pinned D05 blob d8a67148bdc18942abb8a01874b13cfb0878bea1; D06 0d5535cb883786f1353678c40fbcb3289e02566f. R123 stages 07/08 are binding source proposals, not surveyed placement. Preserve D33 lunar spring and D35 gorge as separate sites. Neither proves shared adjacency to the other. A01 host/seam must be surveyed. Age 15 preserved (P), age 18 original (O); matching silhouette geography, not identical settlement history. No ending-world access inferred. R111 original phase and actor access unresolved; no new migration.

D05: actual paired paw (pebble ring and two reflected branches / original well rim and shadows); D06: paired bridge sign (broken pier, river bend, distant arch / intact bridge). First observations may be in either order; both required for reveal, with voluntary focus, collision and exit preflight. Older hero already owns charm/belt; no physical item transfer. Separate post-claim second vista required under R66. Exit does not require second vista; earned items persist. S07 contamination/relocation/cleanup and S08 letters/rescue/medicine delivery remain separate receipts; neither public quest needs discovery, nor discovery needs public quest. No forced wolf combat, mandatory swimming, glide, jump or siege combat. No invented poisoner, real water treatment or timed civilian death.

## 2. Site-local metric candidate
Coordinate order (x,y,z) meters, y up; independent frames for D05 and D06 and original counterparts. Values from local pass-6 analytical worksheet; labels below are worksheet aliases, not approved runtime identifiers. D05 exterior envelope 35x45, cave envelope 25x35, relic y=-3.5. D06 illustrative envelope 90x60, cave 22x30, 30x4.5 bridge and +3 vista. Actual chamber bounding footprints, terrain thickness, sightlines and controller dimensions still require survey. No implied shared absolute origin.

| D05 P anchor | x,y,z | role |
|---|---|---|
| trail | -15,0,-18 | public ingress |
| tracks | -10,0,-12 | independent hoof/paw clues |
| bank | -6,0,-7 | first focus shelf |
| spring | 0,0,-3 | public inspection |
| meadow | -14,0,8 | public animal recovery |
| entry | -5,0,-2 | proposed slit threshold |
| ramp_turn | -8,-1.4,9 | dry turn |
| safe | 8,-3.5,16 | dry recovery landing |
| fork | 6,-3.5,9 | route choice |
| dry | 9,-3.5,2 | bypass |
| surge | 3,-4,-1 | optional hazard |
| relic | 8,-3.5,-5 | basin charm/token |
| vista | 10,-2.5,-14 | second alignment window |
| exit_turn | -7,-1.3,-15 | return slope |
| exit_approach | -10,-0.5,-21 | southern exit approach |
| exit | -15,0,-21 | exterior safe return |

Public directed edges: trail→tracks→bank→spring; tracks→meadow→trail. Bank→entry is gated; entry→ramp_turn→safe→fork, then dry or surge→relic; relic→vista or directly exit_turn, vista→exit_turn→exit_approach→exit→trail. Public exits do not create a reverse secret entrance; physical enforcement must be demonstrated. Most routes 3 m wide; optional surge 2.6 m. Dry maximum 12.2788% (candidate 1:8 threshold, not approved controller limit). Two nonincident cap-touching boundaries remain at public trail / exit_approach-to-exit; design physical separation and one-way return without locking the player in. Proposed entry shift 3 m from prior local point must preserve actual boulder and perspective silhouette; reject if survey contradicts.

| D06 P anchor | x,y,z | role |
|---|---|---|
| road | -39,0,-12 | public approach |
| ridge | -35,1,3 | high walking option |
| bank | -15,0,0 | near focus shelf |
| far_bank | 15,0,0 | bridge safe landing |
| entry | 20,0,2 | arch notch |
| safe | 23,0,5 | recovery |
| fork | 25,0,9 | choice |
| dry | 30,0,11 | dry bypass |
| surge | 28,-0.5,5 | optional channel |
| relic | 33,0,9 | satchel bench |
| vista | 39,3,-15 | second view |
| exit_turn | 42,1,7 | return |
| exit | 23,0,20 | safe bank exit |
| high_return | 18,0,26 | far-bank public route candidate |

Public road→ridge→bank or road→bank. Bank→far_bank uses leased bridge; far_bank→entry→safe→fork, dry or surge→relic; relic→vista or exit_turn; vista→exit_turn→exit→high_return. Far-bank world connection not yet surveyed: do not invent another river crossing or permit bypass of initial flags. A safe return to ordinary playable geography is an acceptance blocker. Dry max grade 12.127%; widths 3 m dry and 2.6 m hazard, bridge 4.5 m. Determine real deck supports, rail clearance, slip recovery and continuous ground.

Original D05 anchors: well (0,0,-3), boulder (-5,0,-5), focus_rim (-6,0,-7), staging (-11,0,-7), child_wait (-9,0,-11), animal_shade (8,0,-12), clean_jars (-13,0,0), exit (-16,0,2), animal_waypoint (-16,0,-16), animal_turn (8,0,-16). Public exit→staging→focus_rim/child_wait/clean_jars; separate animal route exit→animal_waypoint→animal_turn→animal_shade. Well is blocked from unsafe interaction. Distinct caregiver and child staging, stable rim with accessible counterpart paw; clean jar/actual child-water vista. Original D06 near/far piers (-15,0,0)/(15,0,0), focus_stand (-20,0,-6), pedestrian endpoints (-15,0,-1.5)/(15,0,-1.5), cart endpoints (-15,0,1.5)/(15,0,1.5), med_stage (-24,0,-6), shelter (22,0,-6). Illustrative ped 2 m, cart 2.5 m; measure lane separation, turning radii and refuge against actual assets. Protected focus away from traffic and attack zones. No actual migration, delivery or child aid generated by layout.

## 3. Numbered construction and evidence sequence
Execute only after actual terrain scope/preview authorization; use one LOW regional fieldbook with separate D05/D06 frames and reality switches; no source mutation until accepted.

1. Pin current main and source/actor/reward boundaries. Report actual host geography and seam owner, workboard and approval. No legacy Three Roads resurrection.
2. Survey each site: terrain envelope, waterline, ground thickness, safe world ingress/egress, coordinate frame, anchors and headings; resolve D06 far-bank link. Report actual vs proposed transforms.
3. Approve a local isolated preview entry; no live stores, network grants or hidden flags. Keep 24 m staging platform unchanged. Verify controller/camera capsule, step, slope, turning and mobile input before sizing paths.
4. Build D05 P low-poly split boulder, gravel ledge, pebble ring, branches, spring, tracks and meadow; separate S07 public route and wolf retreat; retain static reflection proxy on lowest settings.
5. Build D05 O matching natural silhouette, masonry well, warning cloth, canvas awning, safe rim, clean jars, animal shade and child/caretaker lanes. No identical history implication.
6. Build D05 cave modular entrance, dry vestibule, descending ramps, mineral-banded gallery, fork, upper dry shelf, optional lower flow-control stones, basin charm/token, window and southern exit. Preserve dry collision; verify two remaining touching boundary pairs and actual physical gate.
7. Build D06 P muddy road/ridge, broken pier, willows, far arch, distinct three public letter catch zones and rescue shelf; no public route through hidden chamber. Long public walking alternative must follow surveyed terrain.
8. Build D06 O intact masonry/timber bridge, cart and pedestrian paths, refuge, protected focus stand, medicine staging and shelter; authored siege warning outside observation. No mandatory kill or timed deaths.
9. Create local focus-dependent bridge and far notch: preloaded near/far collision, stable center lane, visible parapet, occupied crossing lease and independent safe exit. On focus loss outside close admission; on occupied crossing retain support and return lane until actual safe exterior confirmation.
10. Construct D06 cave dry shelf, optional surge branch, bench/satchel, upper vista framing deck/arch/bend, separate high bank egress. No S08 letter as relic or receipt, no invented river crossing.
11. Prove both initial alignments and post-claim vista through actual projected geometry and authored observations. Hold/toggle, adjustable tolerance, non-color shape/captions, static reflection/silhouette fallback, reduced motion, no forced zoom or rotation. No claim from focus alone.
12. Hazards: waterline/ripple plus localized audio/caption before surge; alternate high shelf always traversable; wait safely, reset only unoccupied, misstep returns to dry recovery. Flow stones optional with harmless overflow and reset. No lethal invisible volume, sudden disappearing support or mandatory swim.
13. Collision/navmesh: continuous walkable floor and headroom, real capsule sweeps and camera clearance, simplified separate colliders, rail/ledge edges, shallow recovery ramps, phase-aware NPC routes, gates absent from navmesh until ready, no reverse intrusion via return; test simultaneous actor/cart paths and wolf retreat.
14. Streaming and recovery: preflight collision/landing/exit before reveal and keep occupied cells pinned; resource disposal only after safe release; retry device loss/stale asynchronous loads without falling or duplicating evidence. Existing checkpoint v1 rejects new regions and discards reality/cell/anchor; no alias to wolfveil/forest. Versioned recovery and authoritative receipt owners must approve separate work. Failed load returns to verified safe checkpoint; committed relic retained, second vista not fabricated.
15. Sensory and performance: faceted limestone, mineral bands, moss, bronze, wet slate and timber modules; muted woodland daylight, restrained cave amber/bounce, original dust/canvas/ash/lanterns; local ripples, creak, cart and echo with captions. Instanced foliage, shared atlases and material instances, local water/fog and light budgets, avoid real-time reflection dependency. Test Low first, derive Mid/High with identical collision, anchors, exits and triggers. Measure actual WebGPU/WebGL fallback, frame p95/p99, draws/triangles/resource counts, repeated streaming, resize, device loss and mobile input on representative devices; budgets set only from evidence.
16. Return actual layout, source-to-anchor/phase table, build revision, asset/material inventory and rights, collision/navmesh/sweep evidence, raw performance logs and route captures, known defects and rollback. Owner and Claude accept Low before integration; separate reviewed implementation branch; no merge/publish by this packet.

## 4. Acceptance cases (planned for real terrain, NOT RUN)
A01 public access S07/S08 independent; A02 both actual F15/F18 orders, one flag insufficient; A03 false alignment/low reflections/muted audio/access assist; A04 boulder slit or bridge visible only after collision/exit; A05 focus release before entry; A06 release occupied threshold/crossing; A07 occupancy unknown or stream failure retains support; A08 dry bypass with hazard active; A09 surge/reset/misstep recovery; A10 real continuous floor and headroom; A11 camera/capsule and mobile walk all routes; A12 no exit reverse exploit; A13 reach relic/leave without vista; A14 actual second alignment later; A15 no duplicate entitlement or older inventory change; A16 S07 skipped/cleaned/relocated/wolf fled; A17 S08 skipped/active/complete and actual letters/delivery/rescue independent; A18 save/reload at near bank, occupied crossing, inside, after claim; A19 D06 far-bank external walkable return; A20 lane/actor collision and original phase access; A21 quality/fallback parity; A22 repeated streaming/device recovery and measured performance; A23 no unauthorized story/canon/receipt changes. Return actual evidence per case.

## 5. Prior detached evidence and limitations
- [Pass 2](https://github.com/lordemblemblue-cloud/fallen-sky/issues/509#issuecomment-7249560919): 14/14 local graph tests, not actual world geometry.
- [Pass 3](https://github.com/lordemblemblue-cloud/fallen-sky/issues/509#issuecomment-7249599870): 8/8 exact copied checkpoint source tests (blob 73f07ba515a8218e6e40dd18333d5196fb9818e1); v1 only wolfveil/forest, discards reality metadata, finite pose not safe physical spawn.
- [Pass 4](https://github.com/lordemblemblue-cloud/fallen-sky/issues/509#issuecomment-7249787276): 15/15 metric assertions after grade correction; earlier draft coordinates superseded by this local worksheet.
- [Pass 5](https://github.com/lordemblemblue-cloud/fallen-sky/issues/509#issuecomment-7249828633): 15/15 planar corridor assertions; D05 width flags 8→2, public/egress centerline intersections 3→0; original well point route margin 5.711 m is a proxy, not collider clearance.
- [Pass 6](https://github.com/lordemblemblue-cloud/fallen-sky/issues/509#issuecomment-7249866376): 17/17 local analytical tests, rerun pass 7: 17 tests in 0.017s, OK. Remaining nonincident width overlaps 2→0, min entry public edge margin 0.60555 m, 0.40555 m with widening by 0.4 m. Two zero-margin exit cap pairs reported. These are planar centerline proxies, not proof of physical separation, capsule/headroom or safe gate. 69 distinct reported local test cases; no new geometry/runtime/device tests. Prior local files are chat artifacts, not repository files.

## 6. Coordination and completion
Documentation-only claim MAP21 with MAP22 reservation; legacy story automation excludes these dedicated files, retains other instructions/schedule; workboard remains globally unreconciled. PR #44 terrain owner request [comment](https://github.com/lordemblemblue-cloud/fallen-sky/pull/44#issuecomment-7249826116), discovery [#501](https://github.com/lordemblemblue-cloud/fallen-sky/issues/501#issuecomment-7249863500), quest [#496](https://github.com/lordemblemblue-cloud/fallen-sky/issues/496#issuecomment-7249863776) remain actual interface/terrain clearance gates. PR #320/#73 shared runtime excluded. No ownership transfer claimed. The present candidate is ready for **document review only**; 0/14 newly accepted physical regions, 0% integrated geometry. MAP22 next documentation candidate uses D08/S10, separate public drain/lantern receipts, local side curtain, no traversal through falling water. Do not promote physical work or reserve additional tasks without fresh ownership and dependency check. No merge or deployment.
