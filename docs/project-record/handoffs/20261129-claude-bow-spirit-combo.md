# Hand-back: the bow's spirit combo, its cleanup, the hop combo and its clips (2026-11-29)

Claude local session `claude-local-bow-spirit-f4a62544-20261129` (desktop session local_f4a62544), dispatched by the
hub (local_9972c5cc). Board claim `OWNER-20261129-BOW-SPIRIT-COMBO` on `coordination/fallen-sky-workboard`. The full
write-up is `docs/game3d/BOW_SPIRIT_20261128.md`.

```
Project / feature:            Fallen Sky (Game 3D): the basic bow attack (left click). Owner directions relayed by the
                              hub on 2026-11-28 and 2026-11-29; no backlog row exists for it.
Branch / head commit / PR:    claude/bow-spirit-manifestation-20261128 (from main e24d5cf5; a4788eda merged to main as
                              PR 607; main e216a26a merged back in). The head is in the board claim. Compare:
                              https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/bow-spirit-manifestation-20261128
                              (no gh sign-in on this PC: the owner opens the draft PR).
Completed:                    - 03494785: the spirit manifestation (2026-11-28 answers): Jade spirits of the hero at
                                3.5 m, 3 shots, the finisher volley, dodge from a spirit, the release-frame re-pick fix.
                              - 3f3c3c5a: the owner's cleanup: no red line from the bow (the shot trace, red on a miss)
                                and no white streak at the bow hand (CombatWeaponTrails' ranged release), in one table
                                (vfx/Game3DBowSpiritBird.mjs BOW_SHOT_VISUALS); the re-pick test; the answers to
                                MI-FS-BOW-04 (a) and (b) recorded.
                              - The hop combo (the default, hop.enabled): each basic shot hops the hero about 3.5 m
                                (back, right, left of the line to the target) on paths their own collision allows; a
                                Jade spirit stays where each hop began and looses its arrow with the hero's; the camera
                                follows; after the third arrow every spirit reappears around the hero for one volley;
                                a dodge cuts a hop where the hero is; nothing returns. combat/bowHopCombo.mjs,
                                player/bowManifestationRuntime.mjs, BowCinematicRules hop section, GameWorld3D bow lines.
                              - The owner's answers to MI-FS-BOW-06: a full high jump of rise per hop (3.24 m, through
                                the studio's hook playerAnim.launchBowHop, merged in), one full body spin on the last hop,
                                spirits shooting too. A refused shot never hops. Hops move through moveWorldActor (the
                                jump's reach rule). a4788eda is in main (PR 607).
                              - 93187a41: the studio's clips wired (the studio's 056cb25c merged in): in the air each hop
                                plays the hop of its side, then its shot in the air as the same swing (its press's
                                number); the last hop plays the spin shot, whose arrows leave at the end of its turn, and
                                the code's own turn stays off. Other players see the two shots as the loose from full draw
                                and the power shot. weapons/weaponComboClips.js, combat/bowHopCombo.mjs bowHopClip, the
                                controller's bow lines. The weapon pack test's hit check exempts the hops (adjusted, no
                                hit invented: nothing is loosed in a hop).
                              - Every bow shot in the air plays the aerial release (owner "Yes, all air shots"): the
                                hover, a ledge fall, the air after a hop, a skill's arrows. A held draw's release becomes
                                it; a quick shot carries on into it at its own release frame (the arrow keeps its time),
                                or looses as on the ground if the hero lands first. A plain jump's shot now takes over
                                from the airborne pose (bowShotOverJump; the take-off still refuses it); before, the
                                controller refused it and the arrow flew with no shot. One switch,
                                BOW_AERIAL_RELEASE_IN_AIR in the controller; the Halo flight is left out. The carry-on
                                also runs in the cue poll, so one long frame cannot lose the arrow (1c475a23).
                              - 60318b36: the combo shows again only a body it hid itself (the studio found the body
                                briefly seen one frame into a blink; relayed by the hub).
Approved:                     Owner 2026-11-28: "Around the target", "3 shots", "About 3.5 m", "All spirits fire at
                              once", "Jade like the ink", "Manifestation sequence". Owner 2026-11-29: MI-FS-BOW-04 (a)
                              "From me (Recommended)", (b) "Ring toward crosshair (Recommended)", (c) "Ahead of me
                              (Recommended)"; MI-FS-BOW-05 "Three arrows' worth"; the hop direction (quoted in the doc)
                              and "Me and my spirits"; MI-FS-BOW-06 "Back, up-right, up-left (Recommended)", "Full high
                              jump", "Spin on the last hop", "Spirits shoot too (Recommended)"; fall damage "No, keep
                              none"; "Yes, check and merge" for a4788eda; "Yes, all air shots" (asked in this session
                              whether plain shots in the air should use the aerial release). The hub approved the four
                              small touches in other sessions' code (2026-11-29) and asked for the clip wiring.
Left incomplete:              - Defaults, not the owner's: the spin's direction (toward the travel side) and the code's
                                own spin time (300 ms, used only without the spin shot clip), the hops' zero stamina
                                cost, hop.releaseAfterMs 200 (the quick shot's release frame, so the arrows keep the
                                approved timing).
Next step:                    The hub merges this branch (it is main e216a26a plus a52c7aa6's records and the wiring).
                              The owner plays the combo; the values to tune are in BowCinematicRules' hop section.
Files changed:                src/components/game3d/combat/{BowCinematicRules,bowManifestation,bowHopCombo,
                              ArcheryChargeRules}.mjs, src/components/game3d/player/{bowManifestationRuntime,
                              bowCinematicCamera}.mjs, src/components/game3d/vfx/{Game3DBowSpiritVfx,Game3DBowSpiritBird,
                              Game3DBlinkDodgeVfx}.mjs, src/components/game3d/vfx/sumiInk/sumiInkTiming.mjs (one set),
                              src/components/game3d/weapons/weaponComboClips.js, the bow lines of GameWorld3D.jsx and
                              player/LunaDashboardPlayerController.jsx;
                              tests/game3d-bow-{spirit,hop-clips,release-repick,shot-visuals,camera-aim-spirit-bird,
                              cinematic-rules,cinematic-camera,directional}.test.mjs, tests/game3d-{hold-charge,
                              phantom-blade,phantom-blade-segments,sumi-ink-hooks,weapon-clip-pack}.test.mjs (pins
                              widened; the clip pack check as the hub asked);
                              docs/game3d/BOW_SPIRIT_20261128.md, docs/game3d/BOW_CINEMATIC_20261128.md, this file.
Decisions to preserve:        The hop combo replaces, for this combo only, the revision spec's anchored camera and
                              the return to the original combo position (owner 2026-11-29). The third side of the
                              2026-11-28 mode is ahead, because 3.5 m behind the hero is where the camera stands
                              (measured 0.6-1.0 m from the lens). Every displacement goes through the blink's own
                              sweep, run on the ground under the hero, and through moveWorldActor's reach rule. One
                              hitbox, on the hero's body. A hop's shot in the air is the same swing as the hop, so its
                              arrow keeps the press's number; a hop never sends a 'hit' cue.
Assets required:              None more: the studio's five clips for both fused bodies are in the weapon pack.
Unresolved dependencies:      None. The studio's branch (claude/high-jump-hover-20261129, 056cb25c) is merged in and in
                              main as PR 608.
Tests performed:              Windows 11, Node v26.13.0. node --test --test-reporter=tap tests/ server/game3d/tests/
                              (2026-11-29, the head 60318b36): 5292 tests, 5031 pass, 210 fail; main e216a26a 5275 /
                              210; the failing names are identical. With the studio's dodge branches
                              (claude/dodge-cancel-ground-20261129 d23fcd63, which holds claude/air-dodge-20261129
                              fe7929e9): a clean merge, and in a local merge (never pushed) the air dodge, hover, bow
                              and Phantom Blade tests pass 145/145.
                              (Earlier, the clips): the branch (93187a41 + main e216a26a merged in) 5284 tests, 5023
                              pass, 210 fail; main e216a26a 5275 tests, 5014 pass, 210 fail; the failing names are
                              identical (none new). The 9 new tests (game3d-bow-hop-clips 8, the runtime's clip choice
                              in game3d-bow-spirit 1) pass. ESLint on the changed files: 0 errors (the 35 warnings in
                              GameWorld3D.jsx and the 3 console errors at lines 73-75 of game3d-weapon-clip-pack are
                              main's). Earlier rounds: the same comparison against main e24d5cf5 and f1871d82.
Live / visual checks:         /gameview in the desktop app's browser pane, own background tab, audio muted.
                              Before the clips: the dev server (WebGPU, both bodies; the WebGL fallback for the spirits)
                              and a production build (vite build + preview, WebGPU, both bodies).
                              The clips (2026-11-29): the dev server and a production build, WebGPU, both bodies, three
                              taps 400 ms apart: the clips in order, 9 arrows each run, the third pair 0.5 s into the spin
                              shot, the hips turning one full turn with the body's own turn at 0°, peaks 8.5-9.2 m, no
                              errors from this work. One long frame (114-192 ms) per run at a press, cause not found.
                              Tables in the doc.
                              Every air shot (2026-11-29, dev server, WebGPU, both bodies, plain arrows): a tap in a
                              plain jump's air carried on into the aerial release about 0.2 s in, its arrow with it; a
                              held draw in the hover loosed with it; no errors from this work.
Remaining problems:           Main's Eve dodge clips never load (dodgeMoves.js clones the body; bodySprings' userData is
                              circular): not this work. Bow pins already failing on main stay as they were (stale
                              patterns in game3d-bow-feedback-contract and game3d-bow-camera-aim-spirit-bird).
                              Multiplayer: other players see the hero's own hops (the body moves) in its base pose until
                              the shot, and the two shots as their stand-ins; not the spirits, which are local.
Missing information filed:    MI-FS-BOW-04, MI-FS-BOW-05 and MI-FS-BOW-06 in docs/game3d/BOW_SPIRIT_20261128.md:
                              all answered by the owner on 2026-11-29.
```
