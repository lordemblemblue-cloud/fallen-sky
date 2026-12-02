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
