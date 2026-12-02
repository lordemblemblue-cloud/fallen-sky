# The Faded Ones — campaign intake (2026-12-02)

Owner supplied `duelist_adventure_the_faded_ones_studio_3d_inspector_level_viewer.html` and requested a new Duelist Adventure mission. This branch preserves the existing Contraband/Saltmarch missions and PR #340; it does not assert approval of the separate rewrite. This is an additive, **unregistered** native geometry and objective contract, not a playable release.

## Files
- environment.mjs: extracts the 23 sectors, procedural material textures, existing movable props and coordinates into a disposable Three.js group; accepts the game's Three instance instead of CDN imports; no own renderer, DOM inspector UI, frame loop, or network calls. Canvas textures still require browser DOM at construction. Debug route layer hidden. Exposes state setters, authored collider records, elevator tick and bike group. Source geometry intentionally retained pending physical repair.
- campaign.mjs: 23 sequential objectives across M1 infiltration and M2 extraction; objective guards, world flag changes, ordered pursuit checkpoints, retry state. Trusted simulation events only, NOT a public client event API.
- campaign.test.mjs: focused Node test file. Run `node --test src/components/duelist/campaign/fadedOnes/campaign.test.mjs`.

## Physical blockers discovered in supplied level
1. Primary vent legs have a 1.8 m elevation discontinuity and intersect the solid west hangar wall. Cut and frame the real aperture and build a traversable transition, not noclip.
2. Stairs are created with collide:false; walker only moves camera, does not resolve any colliders. Elevator floor updates a playerState object unrelated to the camera movement. Need capsule/grounded traversal, crouch, stairs, shaft and floor attachment, camera collision, both door leaves and moving collider coverage.
3. Crane window is at authored Y=44 inside hangar X0..96 Y0..64; exterior platform is Y-44..0. The drawn descent crosses hangar structure. Survey and relocate office or build physically open exterior access path; preserve actual story and existing map dimensions where possible. Owner review of major relocation required.
4. Ramp is sixteen stepped boxes (0.75 m increments), not a smooth 15% surface. Bike uses X-only elevation and no obstacle/road boundaries. Replace with continuous sloped mesh and rideable collision, prevent crossing outside route, reset to safe checkpoint.
5. Some lights and materials are expensive, many separate meshes, and rain in inspector falls indoors. Profile actual renderer, instance/merge static geometry by material and sector, budget lights and effects, prevent duplicate scene/frame loops; WebGPU and fallback verification required.
6. No real actors, AI, combat, dialogue, aircraft choreography, inventory receipt, clinic scene or animation bindings in supplied viewer. Aircraft shapes are clearance placeholders; don't treat them as production assets. Existing scene geometry is not validated visually here.

## Native integration gate
Current main's sim/level.mjs collision/nav is planar X/Z; sim/mission.mjs has fixed Contraband/Saltmarch registry and stage hooks using 2D distance. Existing Story menu launches /duelist-next/play. PR #340 changes menu/missions.js and story scripts. Coordinate with its owner before any registry/menu edits; do not overwrite. Build an isolated height-aware campaign collision/nav adapter and bind real local simulation events, actor ownership, player/companion models, F-key interactions, cutscene completion, encounter clearance, sample inventory, checkpoint persistence and vehicle controller. Use existing Duelist classes/controls, renderer lifecycle, HUD and save conventions; no Base44 privilege changes. Start solo until authoritative multiplayer is verified. Add the campaign to Story menu only once the real playable path works; don't route to CAD inspector or falsely expose co-op. Preserve other modes and stories.
 
## Story contract
Clinic flashback → exterior → grille and ducts → hangar → overheard Codefen shipment → Commander/Aya disguise → catwalk/admin vent → elevator → Crane office → download and alarm → window/descent → same platform (M2) → reenter and clear hangar → collect Codefen → friendly aircraft event → Aya boards → Commander mounts hover bike → ramp and two-turn pursuit → rendezvous. New numerical encounter balance, dialogue, assets, cinematic timing and map corrections are not finalized by this intake.

## Verification
The pre-commit reducer functions were exercised with 78 assertions in the connector JavaScript harness, including sequential completion, range, disguise, elevator, encounter and pursuit ordering. The committed Node test suite, visual/gameplay, lint/build, WebGPU device checks and deployment have NOT been run. Full local repository checkout unavailable (container could not resolve github.com). Do not merge as a production-ready campaign.
