# Hand-back: the dodge in the air (2026-11-29)

```
Project / feature:            Fallen Sky (Game 3D). The blink dodge granted in a jump, a hover and a bow hop.
                              Board task OWNER-20261129-AIR-DODGE. No backlog or work-package row existed.
Branch / head commit / PR:    claude/air-dodge-20261129, from main e216a26a.
                              - Code: 70e9223c and 3d855277. The docs follow, ending with the commit that adds this file.
                              - Compare: https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/air-dodge-20261129
                              - Draft PR to be opened by the owner (no gh auth on this PC). Not merged.
Completed:                    - The blink is granted in the jump's air: a jump, a hover, a bow hop. Same double tap,
                                direction by the body, 3.5 m, 22 stamina, invulnerability, timing and look.
                              - The jump flies on: its top and its landing time are unchanged.
                              - The jump's own poses never refuse it: take-off, airborne loop, the fall's pose, and
                                the landing's recovery.
                              - In the jump's air a dodge cuts a shot or a swing from its cancel point on. Before it,
                                a strike is not cut, as on the ground.
                              - The air's blink is planned at the feet's own height, through the world's own mover:
                                walls, rails and the map's edge stop it; a drop does not; ground the jump may not land
                                on ends it; never over a place with no ground.
                              - The hero stays unseen for the whole blink, also inside the bow's combo (ground too).
                              New file: src/components/game3d/player/airBlinkDodge.mjs.
                              Feature record: docs/game3d/AIR_DODGE_20261129.md.
Approved:                     The owner, 2026-11-29, directly in the animation-studio session: "Yes, fix the dodge".
                              Nothing here is approved to merge yet.
Left incomplete:              - Ledge falls and the glider still refuse a dodge (the world owns the height there).
                              - Not seen live on uneven ground: the temporary platform is flat. The tests cover walls,
                                drops and ledges.
Next step:                    The owner opens the draft PR and reviews it.
Files changed:                src/components/game3d/player/airBlinkDodge.mjs (new)
                              src/components/game3d/player/LunaDashboardPlayerController.jsx (requestBlink, the
                                take-off's end, one comment on startSpecialMove)
                              src/components/game3d/GameWorld3D.jsx (the blink's start and its step in flight)
                              tests/game3d-air-dodge.test.mjs (new)
                              tests/game3d-high-jump-hover.test.mjs (the line that pinned the refusal)
                              docs/game3d/AIR_DODGE_20261129.md (new), this file
                              docs/game3d/blink-dodge/README.md (its one line on where the blink is refused)
Decisions to preserve:        - The owner wants the dodge in the jumps (2026-11-29).
                              - The blink's own rules are kept (docs/game3d/blink-dodge/README.md, owner 2026-11-28).
                              - The cancel-point rule is for the jump's air only. It is this session's reading of
                                "dodge while doing those jumps", not the owner's own words: the owner can keep it,
                                extend it to the ground, or drop it (cutsAirRecovery in requestBlink).
                              - The landing's recovery no longer refuses a dodge: the same reading.
Assets required:              None.
Unresolved dependencies:      None.
Tests performed:              Windows 11, Node, this worktree. Raw counts:
                              - node --test tests/game3d-air-dodge.test.mjs: 18 tests, 18 pass, 0 fail.
                              - node --test tests/game3d-blink-dodge.test.mjs tests/game3d-blink-dodge-vfx.test.mjs:
                                33 pass, 0 fail (those files are not changed).
                              - node --test tests/game3d-high-jump-hover.test.mjs: 28 pass, 0 fail.
                              - Those with the Phantom Blade, bow hop combo and bow spirit files: 132 pass, 0 fail.
                              - Full suite, each tests/*.test.mjs on its own with node --test (240 s cap), compared by
                                failing-test name with main e216a26a run the same way: see "Full suite" below.
                              - ESLint, default formatter, the changed source and test files: 0 errors, 35 warnings
                                (the two big files' own, as on main).
Live / visual checks:         See "Live checks" below.
Remaining problems:           - The bow session's runtime still shows the body when its sequence ends on a dodge
                                (bowManifestationRuntime.mjs, setHidden(false)). The blink overrides it now; the
                                one-line fix there is the bow session's.
                              - Multiplayer: other players see the blink through the same packets as before; not
                                tested with two clients.
                              - In-world duels: the dodge in the air is not switched off there. That changes PvP; it
                                is the owner's call.
                              - No other game was touched.
Missing information filed:    None.
```

## Full suite

Each `tests/*.test.mjs` on its own with `node --test` (240 s cap), failing tests compared by name:

- **Main e216a26a:** 120 failing names in 527 files.
- **The branch, final code (3d855277):** 120 failing names in 528 files, the same names. None new, none fixed. The one
  extra file is the new test.

## Live checks

Route `/gameview?renderer=webgl` in the Claude desktop app's browser pane, classic WebGL, the temporary platform. Keys
and clicks were sent to the page as real key and mouse events.

**Dev server (`vite dev`), both bodies.** The bow hop rows are on the final code (3d855277). The jump and hover rows
were measured on the first commit (70e9223c); Eve's jump and hover were measured again on the final code, with the same
results.

| Check | Adam | Eve |
| --- | --- | --- |
| Jump, double-tap W while rising | 3.5 m across; top 3.24 m; lands at 1.17 s | 3.5 m across; top 3.24 m; lands at 1.17 s |
| Jump, double tap while falling | 3.5 m across; lands at 1.17 s | 3.5 m across; lands at 1.18 s |
| Out of the take-off | 3.5 m; top 3.24 m | 3.5 m; top 3.24 m |
| A, S and D in the air | by the body | by the body |
| Out of the landing's recovery | not run | 3.5 m; ends standing |
| Hover (right button held) | four blinks, each 3.5 m, the hover holds | four blinks, each 3.5 m, the hover holds |
| A fifth blink in that hover | refused, "Not enough stamina to dodge"; walking works after | the same |
| Bow hop combo, a dodge at nine moments of a hop (0.03 to 0.95 s after the shot) | granted nine times; 3.6 to 3.8 m; unseen 6 to 7 frames; lands | granted nine times; 3.6 to 4.0 m from the platform's middle; unseen for the whole travel; lands |

- The distances over 3.5 m include the first tap's small step and the hop's own motion.
- At the platform's edge a blink is cut short or happens in place, in the air as on the ground. Eve's first sweep showed
  2.9 m and 0.1 m there; from the middle every blink planned the full 3.5 m.
- After every run the hero was visible, standing, not busy, with no height left over.

**Production build (`npm run build` + `vite preview`), final code:**

| Check | Adam | Eve |
| --- | --- | --- |
| Jump, double-tap W at 0.3 s | 3.5 m across; top 3.239 m; lands at 1.20 s; unseen 8 frames | 3.5 m across; top 3.240 m; lands at 1.21 s; unseen 7 frames |
| Hover, two blinks | 3.64 m each; the hover holds; lands at 3.42 s | 3.64 m each; the hover holds; lands at 3.42 s |
| Bow hop combo, a dodge at 0.10, 0.28, 0.45 and 0.65 s of a hop | granted four times; 3.56 to 3.64 m; unseen 7 frames; lands | granted four times; 3.55 to 3.64 m; unseen 6 to 7 frames; lands |
| Walking afterwards | works | works |

- The production page has no debug handle, so the hero was read from the scene.
- Its saved data is separate from the dev server's. The two test characters' equipment was copied over so they hold the
  bow.
- Before each bow hop try the hero was put back at the platform's middle (test only), away from the edge.

**Not run:** the WebGPU renderer, mobile or touch, multiplayer, uneven ground, a ledge or a wall live.

## Parallel-work handoff note

- **Agent/session ID and prompt ID:** claude-local-animation-studio-8085e085-20261129 / owner-direct-air-dodge-20261129
- **Current task ID / stage / state:** OWNER-20261129-AIR-DODGE. Complete, awaiting review.
- **Main SHA / branch / PR or issue:** e216a26a / claude/air-dodge-20261129 / the compare link above (draft PR by the
  owner).
- **Exclusive paths, assets, shared interfaces:** as listed under Files changed.
  - In `GameWorld3D.jsx` and the controller, only the blink dodge lines and the jump lines.
  - The blink dodge session's planner (`game3dBlinkDodge.mjs`) and its tests are used as they are, not changed.
  - The bow lines stay the bow-attack claim (OWNER-20261129-BOW-SPIRIT-COMBO).
- **Other agents checked:** the board at 663835d4 (26 claims, all REVIEW; the bow-attack claim holds the bow lines only)
  and the open PRs on 2026-11-29 (99; none touches the blink or dodge lines).
- [x] main fetched [x] other agents and next reservations checked [x] open PRs/branches checked
- [x] no path/asset/interface overlap [x] prerequisites/approval clear [x] CAS claim verified
- **Next intended task:** none reserved.
- **Completed/evidence and remaining work:** above.
- **Exact tests / live checks / failures:** above.
- **Handoff recipient/owner decision / release:** the owner; the hub (Claude local_9972c5cc) is informed through the
  session report. Merge and publish are the owner's.
- **Updated UTC:** 2026-11-29
