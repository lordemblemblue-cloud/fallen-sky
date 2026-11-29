# Hand-back: the higher jump and the hover (2026-11-29)

```
Project / feature:            Fallen Sky (Game 3D). The owner's request of 2026-11-29, relayed by the hub
                              (Claude local_9972c5cc): the jump about 4 times higher, and a right-click hover in the
                              air. Board task OWNER-20261129-HIGH-JUMP-HOVER. No backlog or work-package row existed;
                              the AN-05 jump clips are reused.
Branch / head commit / PR:    claude/high-jump-hover-20261129, from main e24d5cf5.
                              - Last code change: e1e5cc70. The docs follow it, ending with the commit that adds this file.
                              - Compare: https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/high-jump-hover-20261129
                              - Draft PR to be opened by the owner (no gh auth on this PC). Not merged.
Completed:                    - The jump: top 0.81 m -> 3.24 m. Take-off 10.8 m/s at gravity 18; 1.2 s in the air on
                                flat ground.
                              - The poses: take-off, airborne loop, the fall's pose past the top, landing.
                              - A ceiling check over the jump.
                              - The reach rule: the jump reaches no higher ground than before.
                              - The hover: right button held in the air, with every weapon or none. It sinks at
                                1.08 m/s, 20% of the jump's own average fall speed. At most 3.5 s, once per airborne
                                period, ready again on landing. It also slows a fall from a ledge.
                              - The hover legs: the studio clip Hover_Loop, legs only, under any upper body (stance,
                                bow draw and shots, sword and dagger strikes).
                              - A read-only air state for the bow-attack session: playerAnim.getAirState().
                              - A fix: a swing or shot ending in the air no longer leaves the hero floating (resetBusy).
                              - The bow-attack session's hop hook (hub 2026-11-29), playerAnim.launchBowHop({ rise }):
                                a full high jump above where the body is; no take-off clip; it ends a hover; shots and
                                draws play on over the airborne legs. getAirState() adds heightAboveGround, velocityY
                                and phase 'flying'.
                              - No dodge or blink in the jump's air.
                              - The Halo flight is kept out of the jump's reach rule, hover and hops.
                              - The world's landing report no longer plays a second landing over a drawn bow.
                              - The bow hop combo's clips, both bodies, in the weapon pack (2cd744b3): bowHopBack,
                                bowHopUpRight, bowHopUpLeft (0.6 s), bowAirRelease (0.5 s) and bowSpinShot (0.6 s).
                                The spin is one turn counter-clockwise from above over 0.5 s; the arrow leaves at
                                0.5 s, the end of the turn, as the bow session asked (a2f7110f). They are keyed in the
                                Animation Studio's bow-hops package and marked airborne, so they keep their own legs
                                in the air, except under the hover. They await the bow session's states and timing.
                              Values: src/components/game3d/player/jumpHover.mjs.
                              Feature record: docs/game3d/HIGH_JUMP_HOVER_20261129.md.
Approved:                     The owner's request and answers, relayed by the hub on 2026-11-29:
                              - the hover is for "Every weapon";
                              - "Once per jump (Recommended)";
                              - on fall damage: "No, keep none".
                              Nothing here is approved to merge yet.
Left incomplete:              - Ledge falls and ceilings were not seen live (the temporary platform has neither); the
                                node tests cover them.
                              - The reach for higher ledges stays at 1.9 m above the take-off. This is an owner
                                decision (JUMP.ledgeReach).
Next step:                    - The owner opens the draft PR and reviews it.
                              - The hop hook and the bow hop clips are done on this branch (the hub widened this claim
                                on 2026-11-29; board 50966f72).
                              - The bow-attack session merges this branch and wires the clips as its combo states.
Files changed:                src/components/game3d/player/jumpHover.mjs (new)
                              src/components/game3d/player/LunaDashboardPlayerController.jsx
                              src/components/game3d/player/playerGlide.mjs
                              src/components/game3d/player/playerAnimationLibrary.jsx
                              src/components/game3d/GameWorld3D.jsx (jump, fall, hover, reach lines only)
                              public/models/animations/mocap/Hover_Loop.glb, female/Hover_Loop.glb, manifest.json
                              tests/game3d-high-jump-hover.test.mjs (new), tests/game3d-dodge-flight-moments.test.mjs
                              public/models/animations/weapons/{,female/}bow{HopBack,HopUpRight,HopUpLeft,AirRelease,
                                SpinShot}.glb and manifest.json (entries added, nothing else changed)
                              src/components/game3d/weapons/weaponClipPack.mjs (the airborne flag)
                              tests/game3d-weapon-clip-pack.test.mjs (the five listed as awaiting wiring)
                              docs/game3d/HIGH_JUMP_HOVER_20261129.md (new), this file
Decisions to preserve:        - No fall damage: the owner, 2026-11-29, "No, keep none".
                              - Hover: 1.08 m/s, 3.5 s at most, once per airborne period. Held while rising, it waits
                                for the top.
                              - The jump reaches no new places (the reach rule in moveWorldActor).
                              - Space with a weapon drawn still puts it away (unchanged).
                              - resetBusy() ends only a landing.
Assets required:              Hover_Loop.glb for both bodies.
                              - Keyed in the owner's Animation Studio (C:\Users\marcu\AtomXEveAnimationStudio,
                                package locomotion, Blender headless with per-frame IK).
                              - No outside source, no capture, no other game's animation.
                              The bow hop clips, for both bodies:
                              - Made in the same studio, package bow-hops (Blender 5.2, the studio's own scripts),
                                from its bow-game and locomotion clips.
                              - Licence trail in the package; shippable; no non-commercial tool touched them.
Unresolved dependencies:      None for the jump and the hover. The bow-attack session (Claude local_f4a62544) depends on
                              getAirState (in place) and launchBowHop (next).
Tests performed:              Windows 11, Node, this worktree. Raw counts:
                              - node --test tests/game3d-high-jump-hover.test.mjs: 14 tests, 14 pass, 0 fail (the jump
                                and hover). With the hop hook: 21 tests, 21 pass. With the clips: 28 tests, 28 pass.
                              - The weapon, bow, pack, clip, montage, archer and combo tests (38 files): the same failing
                                names as main once the five clips were listed as awaiting wiring.
                              - Studio QA (qa/bow-hops/male.json, female.json): every check passes on both bodies.
                              - node --test tests/game3d-phantom-blade.test.mjs tests/game3d-high-jump-hover.test.mjs:
                                46 pass, 0 fail.
                              - Full suite, each tests/*.test.mjs on its own with node --test (240 s cap), compared by
                                failing-test name with main e24d5cf5 run the same way:
                                - main: 120 failing names in 523 files;
                                - branch at 27d36058: 121. The extra one was the Phantom Blade wiring test, fixed in
                                  e1e5cc70;
                                - branch, final code: 120 failing names in 524 files, the same names as main.
                              - ESLint, default formatter, the 7 changed source and test files:
                                - branch: 0 errors, 35 warnings;
                                - main (the 6 that exist there): 0 errors, 35 warnings, the same warnings.
                              - npm run build: exit 0.
Live / visual checks:         Both runs: /gameview?renderer=webgl in the Claude desktop app's browser pane, WebGL,
                              the temporary platform.
                              - Dev server (vite dev), both bodies:
                                - plain jump: top 3.24 m, landing at 1.2 s, the poses in order;
                                - hover from the top until landing at about 3.8 s, with empty hands, daggers (a cut in
                                  the air), sword (a strike, the stance) and bow (drawn, loosed, drawn again);
                                - after every landing, the height is 0.
                              - Production (npm run build + vite preview), both bodies:
                                - Adam plain jump: top 3.239 m, landing at 1.20 s;
                                - Eve plain jump: top 3.240 m, landing at 1.21 s;
                                - hover, both bodies: top 3.243 m, then 1.078 m/s down, landing at 3.80 s;
                                - let go at 1.6 s: gravity again, landing 0.46 s later; pressing again did not bring
                                  the hover back.
                              - The hop hook, dev server, both bodies, called through the debug handle:
                                - three hops: 3.239, 6.479 and 9.718 m (Eve); 3.239, 6.478 and 9.715 m (Adam);
                                  landing at 2.85 and 2.86 s, not busy;
                                - bow drawn: the draw held through the rise, the hover took over at the top, a second
                                  hop ended it, and the hero landed still drawn.
                              NOT RUN: WebGPU renderer, mobile/touch, multiplayer, a live ledge fall or ceiling, the
                              hops driven by the bow combo itself (that wiring is the bow session's).
Remaining problems:           - Multiplayer: other players see the higher jump through position sync; not tested
                                with two clients.
                              - In-world duels: the jump and the hover are not switched off there. That changes PvP;
                                it is the owner's call.
                              - Jump_Start keeps its studio QA flags from AN-05 (needs review).
                              - No other game was touched.
Missing information filed:    None. The owner answered the fall-damage question directly.
```

## Parallel-work handoff note

- **Agent/session ID and prompt ID:** claude-local-animation-studio-8085e085-20261129 / hub-owner-high-jump-hover-20261129
- **Current task ID / stage / state:** OWNER-20261129-HIGH-JUMP-HOVER. The jump and hover are complete and await
  review. The claim widens to the bow-hop hook (see the board).
- **Main SHA / branch / PR or issue:** e24d5cf5 / claude/high-jump-hover-20261129 / the compare link above (draft PR by
  the owner).
- **Exclusive paths, assets, shared interfaces:** as listed under Files changed.
  - In GameWorld3D.jsx and the controller, only the jump, fall, ceiling, reach and hover lines.
  - The bow-attack session (OWNER-20261129-BOW-SPIRIT-COMBO) holds the bow lines of the same two files.
- **Other agents checked:** the board and the open PRs at the claim (board 88a604b3, 2026-11-29T05:55Z), and the bow
  session's claim 6ba86a91 (relayed by the hub).
- [x] main fetched [x] other agents and next reservations checked [x] open PRs/branches checked
- [x] no path/asset/interface overlap [x] prerequisites/approval clear [x] CAS claim verified
- **Next intended task:** the bow-hop hook. Same files, same claim widened, as the hub directed.
- **Completed/evidence and remaining work:** above.
- **Exact tests / live checks / failures:** above.
- **Handoff recipient/owner decision / release:** the hub (Claude local_9972c5cc) for the owner. Merge and publish are
  the owner's.
- **Updated UTC:** 2026-11-29
