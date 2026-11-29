# Hand-back: the bow's spirit combo, its cleanup and the hop combo (2026-11-29)

Claude local session `claude-local-bow-spirit-f4a62544-20261129` (desktop session local_f4a62544), dispatched by the
hub (local_9972c5cc). Board claim `OWNER-20261129-BOW-SPIRIT-COMBO` on `coordination/fallen-sky-workboard`. The full
write-up is `docs/game3d/BOW_SPIRIT_20261128.md`.

```
Project / feature:            Fallen Sky (Game 3D): the basic bow attack (left click). Owner directions relayed by the
                              hub on 2026-11-28 and 2026-11-29; no backlog row exists for it.
Branch / head commit / PR:    claude/bow-spirit-manifestation-20261128 (from main e24d5cf5). The head is in the board
                              claim. Compare: https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/bow-spirit-manifestation-20261128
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
                              - The owner's answers to MI-FS-BOW-06: a full high jump of rise per hop (3.24 m, waiting
                                for the studio's hook), one full body spin on the last hop (360° over 300 ms, on top of
                                the world's aim facing), spirits shooting too. A refused shot never hops. The bow's
                                dodge-cancel chain moved, so the studio's branch merges with this one cleanly.
Approved:                     Owner 2026-11-28: "Around the target", "3 shots", "About 3.5 m", "All spirits fire at
                              once", "Jade like the ink", "Manifestation sequence". Owner 2026-11-29: MI-FS-BOW-04 (a)
                              "From me (Recommended)", (b) "Ring toward crosshair (Recommended)"; the hop direction
                              (quoted in the doc) and "Me and my spirits"; MI-FS-BOW-06 "Back, up-right, up-left
                              (Recommended)", "Full high jump", "Spin on the last hop", "Spirits shoot too
                              (Recommended)"; fall damage "No, keep none". The hub approved the four small touches in
                              other sessions' code (2026-11-29).
Left incomplete:              - The rise ("climbing a ladder backwards"): waits for the studio's hook
                                playerAnim.launchBowHop({ rise }), asked through the hub (the controller writes the
                                hero's height every frame). The world already calls it when present.
                              - Unique animations (aerial shot, rising hops, a spin if wanted): from the animation
                                pipeline, asked of the studio through the hub.
                              - Shots while hovering: the studio's hover branch (its read-only air state).
                              - The owner answered the last two on 2026-11-29: MI-FS-BOW-04 (c) "Ahead of me
                                (Recommended)" and MI-FS-BOW-05 "Three arrows' worth", both as built. Defaults left: the
                                spin's 300 ms and direction (toward the travel side), the hops' zero stamina cost.
                              - The owner said "Yes, check and merge" for a4788eda with the stand-in jump clips; the
                                studio's clips follow as a separate update.
Next step:                    When the studio's branch provides launchBowHop and the air state, check the rising hops
                              and air shots live on its branch; swap in the pipeline clips; apply the owner's answers.
Files changed:                src/components/game3d/combat/{BowCinematicRules,bowManifestation,bowHopCombo}.mjs,
                              src/components/game3d/player/{bowManifestationRuntime,bowCinematicCamera}.mjs,
                              src/components/game3d/vfx/{Game3DBowSpiritVfx,Game3DBowSpiritBird,Game3DBlinkDodgeVfx}.mjs,
                              src/components/game3d/GameWorld3D.jsx (bow lines only);
                              tests/game3d-bow-{spirit,release-repick,shot-visuals,camera-aim-spirit-bird,
                              cinematic-rules,cinematic-camera,directional}.test.mjs, tests/game3d-{hold-charge,
                              phantom-blade,sumi-ink-hooks}.test.mjs (pins widened);
                              docs/game3d/BOW_SPIRIT_20261128.md, docs/game3d/BOW_CINEMATIC_20261128.md, this file.
Decisions to preserve:        The hop combo replaces, for this combo only, the revision spec's anchored camera and
                              the return to the original combo position (owner 2026-11-29). The third side of the
                              2026-11-28 mode is ahead, because 3.5 m behind the hero is where the camera stands
                              (measured 0.6-1.0 m from the lens). Every displacement goes through the blink's own
                              sweep, run on the ground under the hero. One hitbox, on the hero's body.
Assets required:              Pipeline clips for both fused bodies (owner's animation pipeline; provenance per AN-01).
Unresolved dependencies:      claude/high-jump-hover-20261129 (studio claim OWNER-20261129-HIGH-JUMP-HOVER): the lift
                              hook and the air/hover state.
Tests performed:              Windows 11, Node v26.13.0. node --test --test-reporter=tap tests/ server/game3d/tests/
                              on the branch: 5244 tests, 4983 pass, 210 fail; main e24d5cf5: 5218 tests, 4957 pass,
                              210 fail; the failing names are identical (none new). The touched bow, blink, Phantom
                              Blade, ink, hold-charge and weapon-feel files: 131/131. ESLint on the 20 changed
                              JS files: 0 errors (35 warnings, all main's in GameWorld3D.jsx).
Live / visual checks:         /gameview in the desktop app's browser pane, own background tab, audio muted: the dev
                              server (WebGPU, both bodies; the WebGL fallback for the spirits) and a production build
                              (vite build + preview, WebGPU, both bodies). Results table in the doc. A 16:9 still
                              showed the hop's stroke and the spirit's arrow, with no red line and no white streak.
Remaining problems:           Until the lift hook and clips exist, a hop reads as a fast glide with the shot pose.
                              Main's Eve dodge clips never load (dodgeMoves.js clones the body; bodySprings'
                              userData is circular): not this work. Three bow pins already fail on main (stale
                              patterns in game3d-bow-feedback-contract and game3d-bow-camera-aim-spirit-bird).
                              Multiplayer: other players see the hero's own hops (the body moves) but not the
                              spirits, which are local presentation.
Missing information filed:    MI-FS-BOW-04, MI-FS-BOW-05 and MI-FS-BOW-06 in docs/game3d/BOW_SPIRIT_20261128.md:
                              all answered by the owner on 2026-11-29.
```
