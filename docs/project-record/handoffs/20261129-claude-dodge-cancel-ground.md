# Hand-back: a dodge cuts an attack from its cancel point on, on the ground too (2026-11-29)

```
Project / feature:            Fallen Sky (Game 3D). The dodge's cancel-point rule extended from the air to the ground.
                              Board task OWNER-20261129-DODGE-CANCEL-GROUND. No backlog or work-package row existed.
Branch / head commit / PR:    claude/dodge-cancel-ground-20261129, on top of claude/air-dodge-20261129 (fe7929e9),
                              which is from main e216a26a.
                              - Code: 782542df. A data check: d23fcd63. The docs follow, ending with this file's commit.
                              - Compare: https://github.com/lordemblemblue-cloud/fallen-sky/compare/claude/air-dodge-20261129...claude/dodge-cancel-ground-20261129
                              - Draft PR to be opened by the owner (no gh auth on this PC). Not merged. Merge after the
                                air dodge.
Completed:                    - From a shot's or a swing's cancel point on, a dodge cuts its recovery, wherever the hero
                                is. Before the cancel point a strike is not cut.
                              - The world's dodge hook (the Phantom Blade's and the bow combo's own attacks end at any
                                stage) is asked first, once per dodge; the recovery cut follows it.
                              - A ledge fall, the glider, swimming, riding and death keep refusing a dodge.
Approved:                     The owner, 2026-11-29, relayed by the hub verbatim. Asked whether to keep the studio's
                              rule, the owner chose "Also on the ground", whose option read: "Let a dodge cut an attack
                              from its cancel point on the ground too."
                              Nothing here is approved to merge yet.
Left incomplete:              Nothing in this task.
Next step:                    The owner opens the draft PR and reviews it. This session goes on to the controls
                              lock-up (OWNER-20261129-CONTROLS-LOCKUP, owner: "Yes, track it down").
Files changed:                src/components/game3d/player/LunaDashboardPlayerController.jsx (requestBlink and the dodge
                                hook's holder)
                              tests/game3d-air-dodge.test.mjs
                              docs/game3d/AIR_DODGE_20261129.md, docs/game3d/blink-dodge/README.md (one line), this file
Decisions to preserve:        - "Also on the ground" (owner, 2026-11-29).
                              - Hub, 2026-11-29: every weapon keeps its hit before its cancel point; the Phantom
                                Blade's and the bow's hooks run first; ledge falls and the glider keep refusing.
                              - The blink's own test file is not changed: its two pinned lines stay adjacent, because
                                the recovery cut lives in the controller's dodgeCancel, after the world's hook.
Assets required:              None.
Unresolved dependencies:      The air dodge (fe7929e9) merges first; the owner said "Yes, both" to merging it and the
                              bow session's hop wiring, and the hub is checking them for main.
Tests performed:              Windows 11, Node, this worktree. Raw counts:
                              - node --test tests/game3d-air-dodge.test.mjs: 21 tests, 21 pass, 0 fail.
                              - With the blink, its effect, the jump, the Phantom Blade, the hold-charge and the
                                weapon-montage files: 139 of 140 pass. The one failure
                                (game3d-weapon-montage: "the legs pass runs after the mixer") is on main's list.
                              - Full suite, each tests/*.test.mjs on its own with node --test (240 s cap), compared by
                                failing-test name with main e216a26a run the same way: main 120 names in 527 files;
                                this branch at 782542df 120 names in 528 files, the same names. None new.
                              - ESLint, default formatter, the changed source and test files: 0 errors.
                              - npm run build: exit 0.
Live / visual checks:         See "Live checks" below.
Remaining problems:           - On the ground a dodge still waits for the cancel point: 0.33 s into the sword's first
                                swing. That is the rule the owner chose, not a defect.
                              - Multiplayer and in-world duels: the dodge is the same there; not tested with two
                                clients. In a duel this changes PvP timing; it is the owner's call.
                              - No other game was touched.
Missing information filed:    None.
```

## Live checks

Route `/gameview?renderer=webgl` in the Claude desktop app's browser pane, classic WebGL, the temporary platform. Keys
and clicks were sent to the page as real key and mouse events. The Fantasy Sword's first swing (`swordCombo1`) lands its
hit at 0.217 s, has its cancel point at 0.333 s and lasts 0.5 s.

**Dev server (`vite dev`), both bodies.** The dodge's moment is the swing's own clip time, read from the dev debug
handle.

| Check | Adam | Eve |
| --- | --- | --- |
| Double tap early: first tap 0.06 s, the dodge asked at 0.12 s | refused; the swing plays on; 6 stamina (the swing's) | the same |
| Double tap round the cancel point: first tap 0.29 s, the dodge asked at 0.35 s | granted with the body still busy; 3.63 m; unseen 8 frames; 28 stamina (6 + 22) | the same, twice |

In the second row the first tap ends before the cancel point, so a step had not freed the body: the dodge itself cut the
recovery. On the old rule that request was refused.

**Production build (`npm run build` + `vite preview`), both bodies.** No debug handle there, so the moment is the time
since the click.

| Check | Adam | Eve |
| --- | --- | --- |
| Sword: the dodge asked 0.11 s after the click | refused; 0.26 m (the taps' own step); never unseen | the same |
| Sword: first tap at 0.24 s, the dodge asked 0.40 s after the click | granted; 3.63 m; unseen 5 to 6 frames (twice) | granted; 3.63 m; unseen 6 frames (twice) |
| A jump with a double tap on the way up (the air dodge, again) | 3.5 m across; top 3.24 m; lands at 1.21 s | 3.5 m across; top 3.24 m; lands at 1.20 s |
| Bow hop combo, a dodge at 0.10 and 0.45 s of a hop (the air dodge, again) | granted both times; 3.83 and 3.66 m; unseen 7 frames; the hop lands | granted both times; 3.83 and 3.64 m; unseen 7 frames; the hop lands |
| Walking afterwards | works | works |

**Not run:** the WebGPU renderer, mobile or touch, multiplayer, the daggers live (the Phantom Blade's hook ends its own
attacks as before; its tests pass unchanged).

## Parallel-work handoff note

- **Agent/session ID and prompt ID:** claude-local-animation-studio-8085e085-20261129-dodge-ground /
  hub-owner-dodge-cancel-ground-20261129
- **Current task ID / stage / state:** OWNER-20261129-DODGE-CANCEL-GROUND. Complete, awaiting review.
- **Main SHA / branch / PR or issue:** e216a26a / claude/dodge-cancel-ground-20261129 (on top of fe7929e9) / the compare
  link above.
- **Exclusive paths, assets, shared interfaces:** as listed under Files changed. In the controller, only `requestBlink`
  and the dodge hook's holder. The bow lines stay the bow-attack claim.
- **Other agents checked:** the board at 5e680f4d (26 claims; the bow-attack claim holds the bow lines only) and the open
  PRs on 2026-11-29 (99; none touches the blink or dodge lines).
- [x] main fetched [x] other agents and next reservations checked [x] open PRs/branches checked
- [x] no path/asset/interface overlap [x] prerequisites/approval clear [x] CAS claim verified
- **Next intended task:** OWNER-20261129-CONTROLS-LOCKUP, reserved on the board.
- **Completed/evidence and remaining work:** above.
- **Exact tests / live checks / failures:** above.
- **Handoff recipient/owner decision / release:** the hub (Claude local_9972c5cc) for the owner. Merge and publish are
  the owner's.
- **Updated UTC:** 2026-11-29
