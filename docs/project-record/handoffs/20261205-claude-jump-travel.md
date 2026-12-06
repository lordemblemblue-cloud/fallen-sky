# Hand-back: the jump carries the held direction (2026-12-05)

```
Project / feature:            Fallen Sky (Game 3D), the player's jump. Owner request OWNER-20261205-JUMP-TRAVEL.
Branch / head commit / PR:    claude/jump-travel-20261205 (from main 5d16130). No PR: no gh auth in this session; the owner
                              or the hub opens it.
Completed:                    A plain jump taken while a direction is held leaves with the keys' ground speed and
                              heading (a running jump covers about 10.8 m), the keys steer it in the air (0.2 s ease),
                              let go it coasts (momentum fading over 1.5 s), and with a direction still held at landing
                              it lands into the walk / run instead of the standing landing. A standing jump is unchanged.
                              player/jumpHover.mjs (JUMP_TRAVEL, stepJumpTravel), LunaDashboardPlayerController.jsx
                              (requestJump, updateMotion's jump branch and landing, setJumpTravelWish, getJumpTravel),
                              GameWorld3D.jsx (the keys' ground velocity handed over every frame, the body turned toward
                              the keys in the jump's air). Design and numbers: docs/game3d/JUMP_TRAVEL_20261205.md.
Approved:                     The request itself (owner, Animation Studio session, 2026-12-05 21:11 EST). The values
                              (0.2 s steer, 1.5 s coast, landing into the run) are this session's reading of "they can
                              continue moving": not yet seen by the owner.
Left incomplete:              Running-jump poses. The jump still uses the studio's standing-jump clips (feet together at
                              the take-off, a tucked airborne loop) while the body travels. Own clips (a one-leg
                              take-off leaning into the run, a striding airborne pose) need Blender on the owner's PC.
Next step:                    The owner plays a running jump with Adam and Eve and says whether the distance, the air
                              steering and the landing feel right; then, if wanted, running-jump clips from the studio.
Files changed:                src/components/game3d/player/jumpHover.mjs, src/components/game3d/player/
                              LunaDashboardPlayerController.jsx, src/components/game3d/GameWorld3D.jsx (CRLF kept),
                              tests/game3d-jump-travel.test.mjs (new), tests/game3d-jump-travel-live.test.mjs (new),
                              docs/game3d/JUMP_TRAVEL_20261205.md (new), docs/project-record/FALLEN_SKY_RECORD.md (one
                              row), this file.
Decisions to preserve:        Owner-protected bow and dagger systems (AGENTS.md 2026-12-02): bow hops and combat jumps
                              carry no travel; air shots, air combos and the hover keep the world's own key movement; the
                              jump's travel moves the body only while the world does not (one rule: movementOverridden).
Assets required:              None.
Unresolved dependencies:      None.
Tests performed:              Sandbox (Linux, Node 22, no npm installs possible):
                              - node --test tests/game3d-jump-travel.test.mjs: 12/12 pass.
                              - The 63 existing test files that read GameWorld3D / the controller / jumpHover and need
                                no three.js: the same results before and after the change (274 pass, 38 fail, the 38
                                failing on main already).
                              - The real controller logic driven with a minimal three.js stand-in and a fake mixer (not
                                committed): running jump 10.80 m, top 3.24 m, poses jumpStart > jumpLoop > fallLoop > run,
                                not busy after landing; standing jump moved 0 m, landed standing; let go at the top 5.40 m
                                + 4.43 m coasting, landed standing; D pressed 0.3 s into a standing jump 6.39 m sideways,
                                ran on; a bow hop 0.3 s into a running jump: stationary from there; hovering: the
                                controller does not move the body, 4.05 m carried after it, ran on; paused 0.25 s: not
                                moved, then 1.80 m in 0.2 s.
                              NOT RUN: tests/game3d-jump-travel-live.test.mjs and the other three.js / esbuild suites
                              (no installs in the sandbox); ESLint (not installed).
Live / visual checks:         NOT RUN (no browser session on the game from the sandbox).
Remaining problems:           Multiplayer: remote players see the travel through the normal position sync. Duels: the
                              travel goes through the same mover and guards as the dodges.
Missing information filed:    None.
```
