# Hand-back: the controls lock-up, the keyboard kept by the interface (2026-11-29)

```
Project / feature:            Fallen Sky (Game 3D). The controls locking up until another part of the interface is
                              clicked; no chat on Enter in a fight; the HUD's buttons giving the keyboard back.
                              Board task OWNER-20261129-CONTROLS-LOCKUP. No backlog or work-package row existed.
Branch / head commit / PR:    claude/controls-lockup-20261129, on main d1d0aa8b. ALL OF IT IS IN MAIN, merged by the
                              owner on 2026-11-29:
                              - fe597597, the first fix: PR 611 (main b14c743c).
                              - 17d03a97, opening the chat lets go of the held keys only: PR 614 (main 2f0ad1b2).
                              - 6745e901, the first docs: PR 614.
                              - 67628e5d, no chat on Enter in a fight, and a HUD click gives the keyboard back: PR 614.
                              - ac1603a6, the docs for those: PR 614.
                              - Only the commit that corrects this note to say so came after PR 614. It is on the
                                branch, docs only:
                                https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/controls-lockup-20261129
Completed:                    - The cause, reproduced with real key presses and reported to the hub with file and line
                                before any change.
                              - A press on the game view takes the keyboard back from whatever control has it.
                              - A text field taking the keyboard lets go of every held key, and of nothing else.
                              - A lone Alt keeps its browser default prevented.
                              - The chat is in typing mode only while its field has the keyboard; the text is kept.
                              - In a fight, Enter does not open the chat. A chat already open stays usable.
                              - After a mouse click on the interface, the control that was clicked does not keep the
                                keyboard. Menus, dialogs, forms, typing fields and the keyboard's own presses keep it.
                              Rules: src/components/game3d/player/gameKeyboardFocus.mjs.
                              Feature record: docs/game3d/CONTROLS_LOCKUP_20261129.md.
Approved:                     The owner, 2026-11-29, relayed by the hub verbatim:
                              - asked whether someone should track down the controls locking up: "Yes, track it down";
                              - asked "Should Enter still open the chat in the middle of combat?": "Not during combat".
                              The hub, the same day: fix the HUD button and Enter on the same branch, and keep 17d03a97.
                              The owner merged the first commit as PR 611 and the rest as PR 614.
Left incomplete:              - Alt was not reproduced as a lock-up: the browser's own menu is out of the test pane's
                                reach.
                              - A real captured pointer was not tested: the pane refuses the capture.
Next step:                    None for this task. Publishing the site is the owner's; this session did not publish.
Files changed:                src/components/game3d/player/gameKeyboardFocus.mjs (new)
                              src/components/game3d/GameWorld3D.jsx (the mouse handler's first lines, the Alt lines of
                                the key handlers, releaseHeldKeys, gameTakesInput, and three window listeners: focusin,
                                a pointer press, a click)
                              src/components/game3d/social/WorldChatPanel.jsx (the field's onBlur; one more argument in
                                the Enter handler and its import)
                              src/components/game3d/social/chatVisibilityModel.mjs (nextChatEnterState: inCombat)
                              tests/game3d-controls-lockup.test.mjs (new)
                              docs/game3d/CONTROLS_LOCKUP_20261129.md (new), this file
Decisions to preserve:        - "Yes, track it down" and "Not during combat" (owner, 2026-11-29).
                              - "No hint" (owner, 2026-11-29, directly in the animation-studio session, asked "Should
                                the game show a short hint when Enter is refused in combat?"): nothing is shown when
                                Enter is refused in a fight.
                              - Hub, 2026-11-29: find the real cause first and report it with file and line before
                                fixing; each fix needs a test that fails without it; a chat already open when combat
                                starts is left alone; keyboard navigation of menus must keep working.
                              - "In combat" is the game's own isInCombat() (combatMusicController.jsx), not a new test.
                              - Opening the chat lets go of keys only. The mouse keeps its holds, its drag and its
                                captured look.
                              - Only a real mouse click hands the keyboard back, and only when its press began while
                                the game was taking input. A control pressed with Enter or Space keeps the keyboard.
                              - The blink's and the jump's test files are not changed: their pinned lines
                                (onInputBlur's first two statements, the blur listener) are untouched.
Assets required:              None.
Unresolved dependencies:      None.
Tests performed:              Windows 11, Node, this worktree. Raw counts:
                              - node --test tests/game3d-controls-lockup.test.mjs: 12 tests, 12 pass, 0 fail. The same
                                file on main b14c743c: 9 fail, 3 pass (those cover what main already has).
                              - With the chat, blink, air dodge and jump files (6 files): 92 tests, 92 pass.
                              - Full suite, each tests/*.test.mjs on its own with node --test (240 s cap), compared by
                                failing-test name with main b14c743c run the same way: main 120 names in 530 files;
                                this branch at 67628e5d 120 names in 530 files, the same names. None new. (The flaky
                                Duelist server test of the earlier run passed on both sides this time.)
                              - ESLint, default formatter, the five changed source and test files: 0 errors, 35
                                warnings. Main has the same 35 in GameWorld3D.jsx (unused names).
                              - npm run build: exit 0 at 67628e5d.
Live / visual checks:         The feature record has the tables. In short, with real key presses and clicks, on both
                              bodies, on the dev server and on a production build of 67628e5d:
                              - the first sequence again: keys typed into the chat, one click on the game takes the
                                keyboard back, a held key is let go when the chat opens, the captured look is not
                                freed, Alt is prevented;
                              - Enter in combat does not open the chat; a chat already open goes on working; 7 to 8 s
                                after the last combat event Enter opens it again;
                              - after a mouse click on a weapon slot the keyboard is the page's, and Enter opens the
                                chat;
                              - on main b14c743c, for comparison: the slot keeps the keyboard and Enter never opens the
                                chat; after a click on Horizon Vision's checkbox the hero cannot move.
Remaining problems:           - Between PR 611 and PR 614 main had the first commit only. There, opening the chat also
                                freed the captured look (seen with a counter on main's dev server), a HUD button kept
                                the keyboard after a click, a HUD checkbox stopped the hero moving until the game was
                                clicked, and Enter opened the chat in a fight. A site published from main b14c743c has
                                those; one published from 2f0ad1b2 or later does not.
                              - A sword swing at nothing counts as combat for 5 s by the game's own rule, so Enter does
                                not open the chat in that time. Whether it should is the owner's call.
                              - Nothing tells the player why Enter did nothing in a fight. That is the owner's choice
                                ("No hint"), not a defect.
                              - Enter pressed in the 0.2 s while the Services menu is closing presses the tile that had
                                the keyboard. Older than this branch; not changed. In the test pane's background tab
                                that animation does not advance, which made the window endless there.
                              - Not run: the WebGPU renderer, touch and mobile, two clients at once. Multiplayer: the
                                change is to the local page's keyboard focus and to opening the local chat field;
                                nothing is sent differently.
                              - No other game was touched.
Missing information filed:    None.
```

## Parallel-work handoff note

- **Agent/session ID and prompt ID:** claude-local-animation-studio-8085e085-20261129-controls-lockup /
  hub-owner-controls-lockup-20261129
- **Current task ID / stage / state:** OWNER-20261129-CONTROLS-LOCKUP. Complete and merged.
- **Main SHA / branch / PR or issue:** 2f0ad1b2 (it holds PR 611 and PR 614). The suite and the live checks were run
  against main b14c743c, before PR 614 / claude/controls-lockup-20261129 / PR 611 and PR 614.
- **Exclusive paths, assets, shared interfaces:** as listed under Files changed. In `GameWorld3D.jsx`, only the lines
  named there; the bow lines stay the bow-attack claim. `combatMusicController.jsx` is read, not changed.
- **Other agents checked:** the board at da923968 before reopening (no other claim on the input handlers, the chat
  panel or the chat model) and the remote branches not in main on 2026-11-29 (288 checked; four touch the chat panel,
  all from 2026-11-12 to 2026-11-20, none since).
- [x] main fetched [x] other agents and next reservations checked [x] open PRs/branches checked
- [x] no path/asset/interface overlap [x] prerequisites/approval clear [x] CAS claim verified
- **Next intended task:** none reserved.
- **Completed/evidence and remaining work:** above.
- **Exact tests / live checks / failures:** above and in the feature record.
- **Handoff recipient/owner decision / release:** the hub (Claude local_9972c5cc) for the owner. Merge and publish are
  the owner's.
- **Updated UTC:** 2026-11-29
