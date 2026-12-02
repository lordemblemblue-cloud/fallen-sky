# Hand-back: combos from the retargeted Archer and Dagger packs, slice 1 (2026-12-01)

Claude local session `claude-local-bow-spirit-f4a62544-20261129` (desktop session local_f4a62544), working directly with
the owner. Board claim `OWNER-20261201-UNREAL-COMBOS` on `coordination/fallen-sky-workboard`. Full write-up:
`docs/game3d/UNREAL_COMBOS_20261201.md`.

```
Project / feature:            Fallen Sky (Game 3D): combos from the retargeted Unreal Archer and Dagger packs (owner
                              request 2026-12-01). Slice 1 of six: left click on the ground and in the air.
Branch / head commit / PR:    claude/unreal-combos-20261201 (from main d4fe130a). Head in the board claim. Compare:
                              https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/unreal-combos-20261201
                              (no gh sign-in on this PC: the owner opens the draft PR).
Completed:                    - weapons/unrealComboSegments.mjs: 18 segments measured from the packs' motion on both bodies
                                (strikes, bow releases, cancel points), each resampled into its own clip, played in
                                place, its travel handed to the world as root motion; one table of values.
                              - Left click: the bow chains the Archer combo 3 on the ground and the Archer air combo in
                                the air; daggers chain the Dagger air combo in the air; on the ground Phantom Blade keeps
                                its rules and its six cuts play single strikes cut from Dagger combos 1 and 2.
                              - The air hang: each air step stops the fall with a small pop, and gravity is lighter while
                                it plays.
                              - The body follows each segment's travel through moveWorldActor (walls, ledges, reach rule).
Approved:                     Owner 2026-12-01: the request (quoted in the doc); "Phantom Blade, new clips"; "Match the
                              sword skills (Recommended)"; "All here, one at a time"; "Continue here now".
Left incomplete:              Slices 2-6: weapon switch mid-combo; the four skills; launch/juggle/slam; dodge and run
                              polish; Duelist Adventure daggers. Owner requests MI-UC-01..03 in the doc.
Files changed:                src/components/game3d/weapons/{unrealComboSegments.mjs (new),weaponComboClips.js},
                              src/components/game3d/player/{LunaDashboardPlayerController.jsx (combo routing, segment
                              speed, root motion, air hang; one gravity line in the jump physics),weaponRightClick.mjs},
                              src/components/game3d/combat/ArcheryChargeRules.mjs, src/components/game3d/vfx/sumiInk/
                              sumiInkTiming.mjs (one set each), src/components/game3d/GameWorld3D.jsx (the segments'
                              load, the root-motion step, two gates), tests/game3d-unreal-combos.test.mjs (new),
                              docs/game3d/UNREAL_COMBOS_20261201.md, this file.
Decisions to preserve:        Segment timing is measured, never guessed; the later cancel of the two bodies is kept.
                              Phantom Blade's cuts travel nowhere (its spacing rules place the hero). One arrow per click.
                              The hop combo's code is untouched; it runs where a body lacks the Archer pack's combo.
Assets required:              None new. The Dagger pack's attacks are fetched from the owner's Base44 media host (the
                              manifest's completion chunks); where they cannot be had, Phantom Blade keeps the studio's
                              segments and the daggers' air press keeps the game's own moves.
Unresolved dependencies:      None.
Tests performed:              Windows 11, Node v26.13.0. Full suite (node --test tests/ server/game3d/tests/) against
                              main d4fe130a by failing-test name: main 5345 tests / 226 failing; the branch's only new
                              names were two pins this change moves (the bow release kinds; Phantom Blade's manifest
                              check), both widened and passing. game3d-unreal-combos 8/8 (both bodies, the real
                              controller and the real Archer segments). One bow-spirit pin (arrowFrom) already fails on
                              main and is unchanged. ESLint on the changed files: 0 errors.
Live / visual checks:         Dev server (WebGPU), own background tab, audio muted, a new test character on Eve:
                              bow on the ground: four clicks played bowGround 1-4 in order, four arrows each on its
                              step's release, the body following an 11 m path of lunges and rolls; bow in the air
                              after a plain jump: the air steps in order with their arrows; daggers on the ground:
                              Phantom Blade's four cuts on the pack's segments; daggers in the air: daggerAir 1-4 into
                              the somersault, the hang holding 2.2-3.1 m. No errors from this work. Found and fixed on
                              the way: main sends a basic bow press as 'bowQuick'; a plain jump kept the air chains
                              out; an air step kept a jump's rise. Adam: the real controller tests only (both bodies).
Remaining problems:           See "Owner requests" in the doc.
Missing information filed:    MI-UC-01 (the hop combo), MI-UC-02 (defaults), MI-UC-03 (several releases per step).
```

## Slice 2 (2026-12-02): switching weapons mid-combo

```text
Branch / head:                claude/unreal-combos-20261201 (main 76a5845b merged in first).
What changed:                 A combo's step count carries across a bow <-> daggers switch inside the chain's window
                              (weapons/weaponSwitchCombo.mjs, new); Phantom Blade takes it as a carry (its frontal cuts
                              go on from the next cut); a weapon switch no longer makes Phantom Blade cut the swing and
                              clear the chain; a bow step queued behind a dagger cut waits for its own release.
Files:                        src/components/game3d/weapons/weaponSwitchCombo.mjs (new),
                              src/components/game3d/player/LunaDashboardPlayerController.jsx (chain step, carry,
                              comboCarryFor, getComboChain, queuedKind), src/components/game3d/combat/phantomBlade/
                              {phantomBladeCombo.mjs (carry), phantomBladeRuntime.mjs (carry, switchedAway)},
                              src/components/game3d/GameWorld3D.jsx (the carry into Phantom Blade, switchedAway, the
                              queued bow step's release wait), tests/game3d-unreal-combos.test.mjs (5 new tests, 2 pins
                              moved), tests/game3d-phantom-blade.test.mjs (one pin widened: it failed since slice 1),
                              docs/game3d/UNREAL_COMBOS_20261201.md, this file.
Tests performed:              Windows 11, Node v26.13.0. game3d-unreal-combos 13/13. Every test file that reads the
                              controller, Phantom Blade or GameWorld3D (109 files, 940 tests) with and without this
                              change: the same 67 failing names both ways (main's own: Base44 commits since d4fe130a),
                              none new. One of them is in game3d-phantom-blade (main's dodge visibility line); its
                              Phantom pin this slice touches passes. ESLint on the changed modules: 0 errors.
Live / visual checks:         Adam, dev server 5386, real mouse/key events on the canvas, the guest cloud save blocked
                              in the pane: bow 1, 2 -> Shift+1 -> Phantom Blade cut 3; daggers 1 -> Shift+2 -> bow
                              step 2 with its arrows. Found and fixed: Phantom Blade's switch-off cut the dagger swing
                              and cleared the chain. Air switch: the real-controller test only.
Missing information filed:    MI-UC-04 (the switch window; swords).
```

## Slice 3 (2026-12-02): the bow's and daggers' skills

```text
Owner decision:               "Rework first slots" (Ranged Art 2, Double Shot, Crushing Blow, Twin Fang take the sword's
                              numbers and the packs' moves; ids kept; the duel rules file updated, the owner deploys).
What changed:                 The four skills' numbers (registry, core-ladder override, duel combo and charge policies);
                              16 pack skill kinds (4 tiers x single/3-hit x bow/daggers) from 32 measured segments;
                              weaponSkillComboKind picks the move for the weapon in hand; a bow skill's arrow waits for its
                              release (at most 0.7 s, then lands anyway); Double Shot rides the 3-hit schedule with its
                              sound; per-segment rootScale for three long dashes.
Files:                        src/components/game3d/weapons/{unrealComboSegments.mjs, weaponComboClips.js},
                              src/components/game3d/skills/{skillRegistry.jsx, skillExecutor.jsx},
                              src/components/game3d/axe/skills/AXECoreSkillLadder.js,
                              src/components/game3d/combat/ArcheryChargeRules.mjs, src/components/game3d/vfx/sumiInk/
                              sumiInkTiming.mjs (the bow skill kinds), src/components/game3d/GameWorld3D.jsx (the skill
                              move, the release wait), base44/shared/{duelComboPolicy.mjs, duelChargePolicy.mjs},
                              tests: game3d-unreal-combos (7 new), game3d-skill-damage-curve (Twin Fang 3 hits),
                              game3d-bow-directional, game3d-bow-release-repick, game3d-weapon-feel (pins widened).
Tests performed:              Windows 11, Node v26.13.0. game3d-unreal-combos 20/20. Every test file reading the
                              controller, world, skills, duel rules or these modules (122 files, 1034 tests) with and
                              without the change: the same 76 failing names both ways (main's), none new. ESLint: 0
                              errors (one old warning in skillExecutor, not this change).
Live / visual checks:         Adam, dev server 5386: all 16 skill kinds loaded; the four skills cast with castSkill played
                              their tier-1 pack moves in order. Pane hidden (~1.3 fps): timing and arrows by the tests.
Missing information filed:    MI-UC-05 (names), MI-UC-06 (deploy the duel rules).
```

## Slice 4 (2026-12-02): launch, juggle and slam

```text
Owner decision:               "Back + click": hold S + left click on the ground launches, in the air slams.
What changed:                 combat/airJuggle.mjs (new: who is up, lying or getting up; launch, hit, slam, update);
                              4 pack segments (bow/dagger launcher Attack_Up_01, slam Air_to_Floor_01_End) with a dive
                              (slamDive 22 m/s); the world places held bodies, skips their AI, routes S + click, applies
                              launch / juggle / slam on a strike's hit; the staging dummy takes them (no damage).
Files:                        src/components/game3d/combat/airJuggle.mjs (new), src/components/game3d/weapons/
                              {unrealComboSegments.mjs, weaponComboClips.js}, src/components/game3d/player/
                              {LunaDashboardPlayerController.jsx (slams in the air, the dive), weaponRightClick.mjs},
                              src/components/game3d/combat/ArcheryChargeRules.mjs, src/components/game3d/vfx/sumiInk/
                              sumiInkTiming.mjs, src/components/game3d/GameWorld3D.jsx, tests/game3d-unreal-combos
                              (7 new), tests/game3d-bow-directional (release kinds pin).
Tests performed:              Windows 11, Node v26.13.0. game3d-unreal-combos 27/27. The wide set (122 files, 1041
                              tests): the same failing names as before slice 3 (main's), none new. ESLint 0 errors.
Live / visual checks:         Adam on the staging platform: the daggers' launcher lifted the dummy to 3.2 m (down,
                              up again); an air combo juggled it at 1.75 m and the slam drove it down in ~0.1 s with the
                              hero diving. The bow's launcher/slam and real enemies were not seen live.
Missing information filed:    MI-UC-07 (values), MI-UC-08 (juggle limit, slam damage).
```

## Slice 5, first half (2026-12-02): fast, fluid dodges

```text
What changed:                 player/packDodgeTiming.mjs (new): the 64 measured timings (pack, folder, direction) of the
                              97 pack dodge clips and packDodgePlan (start at the first motion, control back at 0.6 s /
                              0.45 s in the air, travel only in the measured window, the measured distance). The world's
                              double-tap dodge passes the plan; the controller's requestDodge / startSpecialMove take it
                              (startAt, timeScale, duration, travel). No plan: as before.
Files:                        src/components/game3d/player/packDodgeTiming.mjs (new), src/components/game3d/player/
                              LunaDashboardPlayerController.jsx (requestDodge, startSpecialMove: the plan only),
                              src/components/game3d/GameWorld3D.jsx (startDirectionalDodge), tests/game3d-unreal-combos
                              (5 new; the harness's mover), tests/game3d-eight-way-dodge-roll-20261117 (one pin widened).
Tests performed:              Windows 11, Node v26.13.0. game3d-unreal-combos 32/32. The wide set plus every dodge test
                              (126 files, 1087 tests): no new failing name (the blink trail test fails with and without
                              this change). ESLint 0 errors.
Live / visual checks:         Adam: ground bow dodge 0.56 s on screen (was 1.68 s), travel done at 0.39 s; air dodge
                              0.41 s at 3.1 m (was 0.93 s). The dodge-into-run clips are not used yet.
Missing information filed:    MI-UC-09 (the dodge's feel).
Shared interface note:        requestDodge / startSpecialMove were listed as other claims' lines; those claims (air dodge,
                              dodge cancel) are in main, and the owner gave this session the dodge polish. Only an
                              optional plan argument was added.
```

## Slice 5, second half (2026-12-02): hybrid walk, jog and run

```text
Owner decision:               "Use the new animation packs for slower movement and jogging, and retain the existing
                              running animations at full speed" (repeated after the speed correction).
What changed:                 player/packRunCycles.mjs (new: the packs' walk and run loops as bowPackWalk*/bowPackRun*/
                              daggerPackWalk*/daggerPackRun*, in place, from the left touchdown, with planted-foot speed);
                              LunaDashboardPlayerController.jsx (PACK_GAIT_STATES, PACK_GAIT, FAMILY_GAIT, the measured
                              speed in updateMotion, packGaitFor in gaitState, the band switch in lateUpdate,
                              setPackGaitClips / getMeasuredSpeed / getPackGaitTier, setGroundSpeed(speed, bodyScale),
                              the pack gaits in LOOP_STATES, STRIDE_STATE and the diagonal blend); fusedLocomotionSync.js
                              (the pack states; stride by the measured speed); GameWorld3D.jsx (one block: the loops'
                              load next to the combo segments).
Coordination:                 main 99b5ae4e merged in (Codex's map integration 599a09ce / PR #629 and the terrain commit),
                              -X renormalize, no conflicts; different sections of GameWorld3D.jsx.
Tests performed:              Windows 11, Node v26.13.0. game3d-unreal-combos 38/38. The wide set (133 files, 1183 tests)
                              before the merge: the same 76 failing names with and without this change. After the merge,
                              plus Codex's new world tests (1204 tests): one more failing name, fallen-sky-temporary-
                              platform, which main itself fails (FALLEN_SKY_PLATFORM_MODE is off). ESLint 0 errors.
Live / visual checks:         Adam, pane hidden (~2 fps): dagger and bow 4 m/s = pack jog with no slide (feet = measured),
                              Shift = today's run, lean 0, a shot while jogging back to the jog; Codex's streamed map the
                              same. Two bugs found and fixed live (clamped-dt measurement, stale speed at a fresh start).
                              Not seen live: a dodge while moving; smoothness by eye.
```
