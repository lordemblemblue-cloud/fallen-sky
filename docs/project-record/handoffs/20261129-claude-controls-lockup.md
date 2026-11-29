# Hand-back: the controls lock-up, the keyboard stuck in the world chat (2026-11-29)

```
Project / feature:            Fallen Sky (Game 3D). The controls locking up until another part of the interface is
                              clicked. Board task OWNER-20261129-CONTROLS-LOCKUP. No backlog or work-package row
                              existed.
Branch / head commit / PR:    claude/controls-lockup-20261129, on main d1d0aa8b.
                              - fe597597, the fix: IN MAIN. The owner merged it as PR 611 on 2026-11-29 (main b14c743c).
                              - 17d03a97, opening the chat lets go of the held keys only: pushed, NOT in main.
                              - The docs follow, ending with this file's commit: pushed, not in main.
                              - What is left to merge:
                                https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/controls-lockup-20261129
                              - A second pull request from the same branch, to be opened by the owner (no gh auth on
                                this PC).
Completed:                    - The cause, reproduced with real key presses and reported to the hub with file and line
                                before any change.
                              - A press on the game view takes the keyboard back from a text field.
                              - A text field taking the keyboard lets go of every held key, and of nothing else.
                              - A lone Alt keeps its browser default prevented.
                              - The chat is in typing mode only while its field has the keyboard; the text is kept.
                              New file: src/components/game3d/player/gameKeyboardFocus.mjs.
                              Feature record: docs/game3d/CONTROLS_LOCKUP_20261129.md.
Approved:                     The owner, 2026-11-29, relayed by the hub verbatim. Asked whether someone should track
                              down the controls locking up, the owner chose "Yes, track it down". The owner merged the
                              first commit (PR 611). The second commit is not approved to merge yet.
Left incomplete:              - Alt was not reproduced as a lock-up: the browser's own menu is out of the test pane's
                                reach.
                              - A real captured pointer was not tested: the pane refuses the capture.
Next step:                    The owner opens a pull request for 17d03a97 and the docs, and reviews it. Until it merges,
                              main frees the captured look every time the chat opens (see Remaining problems).
Files changed:                src/components/game3d/player/gameKeyboardFocus.mjs (new)
                              src/components/game3d/GameWorld3D.jsx (the mouse handler's first lines, the Alt lines of
                                the key handlers, one focus listener, releaseHeldKeys)
                              src/components/game3d/social/WorldChatPanel.jsx (one line: the field's onBlur)
                              tests/game3d-controls-lockup.test.mjs (new)
                              docs/game3d/CONTROLS_LOCKUP_20261129.md (new), this file
Decisions to preserve:        - "Yes, track it down" (owner, 2026-11-29).
                              - Hub, 2026-11-29: find the real cause first and report it with file and line before
                                fixing; the fix needs a test that fails without it.
                              - Enter still opens the chat, and keys typed into it still stay in it. Not changed here.
                              - Opening the chat lets go of keys only. The mouse keeps its holds, its drag and its
                                captured look. This is the studio's choice, made after the first commit: the owner
                                can ask for the lost window's wider release instead.
                              - The blink's and the jump's test files are not changed: their pinned lines
                                (onInputBlur's first two statements, the blur listener) are untouched.
Assets required:              None.
Unresolved dependencies:      None. The air dodge (fe7929e9), the ground rule (6f7c3aa1) and the bow session's hop
                              wiring are in main d1d0aa8b.
Tests performed:              Windows 11, Node, this worktree. Raw counts:
                              - node --test tests/game3d-controls-lockup.test.mjs: 7 tests, 7 pass, 0 fail. The same
                                file on main d1d0aa8b without the fix: 7 fail.
                              - With the chat, blink, blink effect, air dodge, jump and bow files (11 files): 154
                                tests, 152 pass. The 2 failures (game3d-clone-bow-movement-during-charge) are on
                                main's list.
                              - Full suite, each tests/*.test.mjs on its own with node --test (240 s cap), compared by
                                failing-test name with main d1d0aa8b run the same way: main 120 names in 529 files;
                                this branch at 17d03a97 121 names in 530 files. The 120 are the same names. The one
                                extra is tests/duelist-server.test.mjs ("Online quick-match chooses only TDM, CTF or
                                Three-Point Control and lets bots fill seats"), a Duelist test this branch does not
                                touch. Run again on its own it passed 5 times of 5 here, and failed once in 3 on main
                                d1d0aa8b: it is flaky on main.
                              - ESLint, default formatter, the four changed source and test files: 0 errors, 35
                                warnings. Main d1d0aa8b has the same 35 in GameWorld3D.jsx (unused names).
                              - npm run build: exit 0, at fe597597 and again at 17d03a97.
Live / visual checks:         The feature record has the table. In short, with real key presses and clicks, on both
                              bodies, on the dev server and on a production build of the final code: keys typed into
                              the chat no longer strand the hero, one click on the game takes the keyboard back, a
                              held key is let go when the chat opens, and the captured look is not freed.
Remaining problems:           - MAIN HAS THE FIRST COMMIT ONLY. There, opening the chat lets go of the keys the way a
                                lost window does, which also frees the captured look (read in the code: onInputBlur
                                calls clearWorldMapMovement, which calls exitPointerLock). In a browser that has
                                captured the pointer, mouse-look would stop when the chat opens, until the next click
                                on the game. Not seen in a real browser. 17d03a97 removes this.
                              - After a click on a HUD button such as a weapon slot, the button keeps the focus. Enter
                                then presses it again and does not open the chat, until something else is clicked.
                                Movement is not affected. Older than this branch; not changed.
                              - Enter still opens the chat in a fight. Whether it should is the owner's call.
                              - Not run: the WebGPU renderer, touch and mobile, two clients at once. Multiplayer: the
                                change is to the local page's keyboard focus only; nothing is sent differently.
                              - No other game was touched.
Missing information filed:    None.
```

## Parallel-work handoff note

- **Agent/session ID and prompt ID:** claude-local-animation-studio-8085e085-20261129-controls-lockup /
  hub-owner-controls-lockup-20261129
- **Current task ID / stage / state:** OWNER-20261129-CONTROLS-LOCKUP. Complete, awaiting review of the second commit.
- **Main SHA / branch / PR or issue:** d1d0aa8b at the last rebase; b14c743c when this was written (it holds PR 611) /
  claude/controls-lockup-20261129 / the compare link above.
- **Exclusive paths, assets, shared interfaces:** as listed under Files changed. In `GameWorld3D.jsx`, only the lines
  named there; the bow lines stay the bow-attack claim. `WorldChatPanel.jsx` was added to the claim when the second
  cause was found: one line.
- **Other agents checked:** the board at ee7fcccf (no other claim on the input handlers or on the chat panel) and the
  remote branches not in main on 2026-11-29 (288 checked; four touch the chat panel, all from 2026-11-12 to 2026-11-20,
  none since).
- [x] main fetched [x] other agents and next reservations checked [x] open PRs/branches checked
- [x] no path/asset/interface overlap [x] prerequisites/approval clear [x] CAS claim verified
- **Next intended task:** none reserved.
- **Completed/evidence and remaining work:** above.
- **Exact tests / live checks / failures:** above and in the feature record.
- **Handoff recipient/owner decision / release:** the hub (Claude local_9972c5cc) for the owner. Merge and publish are
  the owner's.
- **Updated UTC:** 2026-11-29
