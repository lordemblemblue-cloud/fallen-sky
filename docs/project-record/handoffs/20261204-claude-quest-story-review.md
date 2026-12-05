# Hand-back: the quest and story system reviewed and fixed (2026-12-04)

Record of one session's work on the Fallen Sky quest and story system. Written so that another agent can
check or repeat it without this session. The page for the owner is
[`docs/game3d/QUEST_STORY_REVIEW_20261204.md`](../../game3d/QUEST_STORY_REVIEW_20261204.md); this record adds
the method, the commands and the counts.

## 0. Who did this, with what

| | |
|---|---|
| Agent | Claude (Anthropic), in a claude.ai cloud session linked to the owner's PC |
| Model | Claude Fable 5.2, model ID `claude-fable-5-2` |
| Session | https://claude.ai/code/session_014yTTuPZkZi38bpWRjCsL9H |
| Branch | `claude/quest-system-review-20261204`, on main `a0b6779` (started on `7a2005c7`; main moved when the owner merged PR #699, the branch was moved onto it before the first commit) |
| Workboard claim | `OWNER-20261204-QUEST-STORY-REVIEW` on `coordination/fallen-sky-workboard`. Draft PR #701 |
| Session tools | Node v22.23.5 (`node --test`). three.js 0.171.0, copied earlier from the owner's working copy. Found already on the cloud machine under `/opt` and used for checks only: esbuild 0.28.2, React and react-dom 19.2.8, react-icons, ESLint 10.1.0, Python Playwright with headless Chromium (SwiftShader). Nothing was installed: package installs are switched off for this account. |

## 1. The owner's request

By voice, 2026-12-04, 20:42 to 20:43 EST, then typed "keep going" at 23:27:

- "I want you to focus on the story we want to make sure all the storyline is working. I want you to review the actual quest. Make sure the text makes sense. Make sure the interactables work. The dialogue appear when it's supposed to appear."
- "Make sure the quest appears inside the quest log book. Make sure you get proper experience with the quest. Make sure the experience system makes sense as well. I really want to heavily focus on the quest system. Make sure that the quest is spread across the map in different areas that it will make sense for it to be in. Make sure the side quests interact with each individual environment it's supposed to be in."
- "I want you to really heavily focus on the download [most likely: dialogue] for the main story. Make sure it all makes sense. The way it's worded, the way they say it, and even the boss fights and stuff like that. If the boss give them give the boss fights dialogue, make sure the boss can get like a three stage fight or something like that. Just make it really interesting."
- "I want you just to heavily focus on the quest system. You want to make sure that that's good. And I want you to correct, fix it, and work on that."

No backlog row or work package exists for this. It touches backlog row FS-S15 (the older quests) and requests
MI-FS-S1, MI-FS-S4 and MI-FS-S8, which stay open (section 7).

## 2. What was read before changing anything

- The live story: `src/components/game3d/story/threads/` (`threadsIntroScript.mjs`, `threadsStoryRuntime.mjs`,
  `threadsDialogue.mjs`, `threadsStoryUi.mjs`, `storyDragonEncounter.mjs`, `dragonPowerStore.mjs`),
  `hud/ThreadsStoryOverlay.jsx`, and where `GameWorld3D.jsx` creates and drives the runtime.
- The quest system: `questData.jsx` (32 quests), `useQuestStore.jsx`, `axe/quests/AXEQuestFramework.js`,
  `AXEQuestEventProgress.js`, `questRewards.jsx`, `questEnemySpawner.jsx`, `QuestDialogueBox`'s handlers in
  `GameWorld3D.jsx`, `axe/services/AXEQuestLogbookWorkspace.jsx`, `hud/JadeQuestTracker.jsx`,
  `hud/questTrackerViewModel.js`, the pledge engine (`pledges/`, `threeroads/pledgeworld/pledgeRegistration.mjs`),
  the isolated narrative models (`narrative/storyQuestGate.mjs`, `openingQuestAdapter.mjs`,
  `m01MerchantBridge.mjs`, `m02ClearingBridge.mjs`, `m03QuestBridge.mjs`).
- Experience: `gameWorldConfig.jsx` (`XP_TABLE`, `xpForLevel`, `ENEMY_TIERS`), `playerHUDStore.jsx` (`awardXP`),
  `base44/shared/axePowerBudget.ts` (tier strengths), the kill path in `GameWorld3D.jsx`.
- The story's sources: `docs/game3d/threads-of-our-pain/M01.md`, `M02.md`, `M03.md`, `R77`, `R137`, `R139A`
  (head), `docs/game3d/STORY_DRAGON_20261203.md`, the project record (`FALLEN_SKY_RECORD.md`, `BACKLOG.md`,
  `MISSING_INFORMATION.md`, `AGENT_HANDOFF_PROTOCOL.md`).
- The atlas's quest data (`ownerAtlasWorld.mjs`: `MAPS_DATA`, `NPCS_DATA`, `QUESTS_DATA`), dumped by building
  the atlas runtime in Node.
- The workboard and the open pull requests (section 7, "Unresolved dependencies").

## 3. Findings

The table of what was wrong and what changed is section 2 of the owner's page (13 rows). The facts behind the
parts that were measured:

- **Playable:** M01, M02, M03 only. `storyQuestGate.mjs` and `R77` put every S and D quest after M06.
- **Experience:** `XP_TABLE` = 5, 7, 14, 22, 35, 50, 70, 95, 125, 160 (sum 583), then 160 a level to the cap of
  155. World enemies pay 1 (normal), 3 (champion), 5 (elite). Quest-spawned enemies pay 15, 30 (elite), 70
  (champion) (`questEnemySpawner.jsx`). The 20 arena quests pay 12,370 XP and spawn 155 enemies worth 2,940:
  15,310 XP, which is level 103 from level 1. Tier strength (`axePowerBudget.ts`): champion hp x2.5, damage
  x1.25; elite hp x5, damage x1.5. The story dragon's boss entry has `xpReward: 0`.
- **The older quest givers:** `QUEST_NPCS` positions (6,-3), (-6,-3), (4,5), (-4,5), (0,-7). `npcsVisibleRef`
  starts `false` outside `wolfveil` and the lunar cave; the proximity loop set `visible` from it but picked the
  nearest giver without it, so the "Speak with" prompt and the E key worked on givers that were not drawn.
- **The atlas data:** 125 quests on 41 of 45 maps by the register (`QUESTS_DATA[].map`). The per-map lists
  (`MAPS_DATA[].quests`) hold the quest that the register places there for only 15 of 125 quests; four maps'
  lists equal the register (MAP02, MAP18, MAP42, MAP43). Not used by the game.
- **Notices:** `ThreadsStoryOverlay` draws a notice only outside a conversation and under the fade; the runtime
  counted its seconds regardless.

## 4. Code written or changed

All paths are under `src/components/game3d/` unless they start with `tests/`, `tools/` or `docs/`.

### 4.1 `story/threads/threadsQuestLog.mjs` (new; pure, no React, no three.js, no storage)

| Export | What it does |
|---|---|
| `THREADS_STORY_QUESTS` | The three chapters as the quest store, logbook and tracker read quests: ids `M01`, `M02`, `M03`; no giver; `mainStory`, `cannotAbandon`, `campaignName`, `location` (the atlas's map name), `objectives`, `reward.xp`. Step ids are the ones the narrative models use (`merchant_warning`, `fragment_cue`, `voluntary_clearing_arrival`; `clearing_approach`, `barrier_observation`, `wolf_observation_and_warning`, `voluntary_readiness`; `boss_defeated`, `aftermath_acknowledged`). A step may carry `revealAfter`. |
| `THREADS_STORY_XP` | `{ M01: 5, M02: 7, M03: 36 }`: proposed, tied to `XP_TABLE` by a test. |
| `installThreadsStoryQuests(quests)` | Adds the chapters to the game's quest list once (the pattern of `installThreeRoadsPledges`). `questData.jsx` is not edited: two pledge tests assert that file's list is 32 long, and they failed when the chapters were pushed there. |
| `projectThreadsQuestLog(progress)` | The story's `{ quest, flags }` as log entries: `locked`, `active` or `completed`, and the done steps. |
| `syncThreadsQuestLog(progress, store)` | Accepts, reports and completes through the store so the log equals the projection. Safe to repeat. |
| `threadsRewardsDue(progress)` | Chapters completed (M03: defeated) and not in `flags.rewarded`. |
| `listedQuestSteps(rows)` | The steps a log lists: done ones, and those whose `revealAfter` steps are done. |
| `threadsStepEvent`, `threadsStoryQuest`, `threadsQuestLogSignature`, `THREADS_CAMPAIGN_NAME` | Helpers. |

### 4.2 `story/threads/threadsStoryRuntime.mjs` (changed)

- New options `questLog` and `awardStoryXp` (both optional; without them the story plays as before).
- `syncQuestLog(dt)`: when the story's log key changes, and every 5 s, calls `syncThreadsQuestLog` and pays what
  `threadsRewardsDue` lists. A paid chapter is recorded in `flags.rewarded` (saved with the story's progress).
  It waits for an active character (`getCharacterId`).
- Objectives by progress (`objectiveNow`, `refreshObjective`).
- M01: the merchant's call (`m01_merchant_call`) for a player who passes within 30 m and walks 8 m further away
  without stopping; `MERCHANT_EARSHOT = 60`: beyond it the fall plays `m01_sky_alone`; the open reply closes
  out of earshot; the glow line waits until 55 m in that case; a save left during the fall is repaired on load.
- Notices: a queue, kinds, `dropNotices`; a notice's time runs only when it can be seen.
- The fight: `enterStage` (card, hint, the stage's beat), `updateStageBeat`, barrier threat, interrupt and hit
  notices, `flags.beastDefeated`.
- **Not touched:** the `STORY_DRAGONS` table and the `updateDragonSites` loop (PR #677 and #678 edit them).

### 4.3 Other story files

- `threadsIntroScript.mjs`: written texts (`m01Road`, `m01Onward`, `m02Edge`, `m02Moves`, `m02Stand`,
  `m03Aftermath`), `THREADS_BOSS_STAGES`, `THREADS_FIGHT_TEXT`, `THREADS_SITE_NAMES`; beats `m01_merchant_call`,
  `m01_sky_alone`, `m03_final`, all made of lines that already exist; `combat: true` on the three fight beats.
  `THREADS_INTRO_LINES` is unchanged (68 lines).
- `threadsDialogue.mjs`: a line carries `combat`; `conversing` says whether a conversation is on screen.
- `storyDragonEncounter.mjs`: one new optional callback, `onBarrierThreat`, called when a blast is aimed at the
  fragment. No move, damage, threshold or timing changed.

### 4.4 Components

- `hud/ThreadsStoryOverlay.jsx`: a fight line is drawn as a caption (`data-testid="threads-fight-line"`,
  no pointer events) and does not set conversation mode; the objective panel is not drawn while the quest store
  holds the chapter (and server-verified quests are off); the notice may be as wide as the screen.
- `axe/services/AXEQuestLogbookWorkspace.jsx`: `mainStory` quests are Main Story; a quest without a giver shows
  "Location"; `campaignName`; no Abandon for `cannotAbandon`; steps listed through `listedQuestSteps`. The
  verified-reader path is not changed.
- `GameWorld3D.jsx` (CRLF file, kept CRLF): `payQuestExperience` (one payout for quest givers' quests and the
  chapters, starting from the progression store); the claim handler calls it; `installThreadsStoryQuests(QUESTS)`
  at world set-up; `questLog` and `awardStoryXp` passed to the runtime; hidden quest givers and the living quest
  giver are skipped by the talk prompt (`questGiversAbsent`).
- `questXpPayout.mjs` (new): `addQuestExperience`, the sum the claim handler did inline.

### 4.5 Tests and tools

- `tests/game3d/story/threadsIntro.test.mjs`: 7 tests added (12 in all).
- `tests/game3d/story/threadsQuestLog.test.mjs` (new, 13 tests): the second half plays the story against the
  game's real quest store, quest list, experience curve and tracker view model.
- `tests/game3d/story/plainJsxHooks.mjs` (new): a Node loader hook that resolves extensionless imports and
  loads `.jsx` files that hold no JSX, so those modules import without a bundler.
- `tools/fallen-sky-story/quest-log-check/` (new): `build.mjs`, `entry.jsx`, `page.html`, `check.py`,
  `README.md`. The real logbook, tracker and overlay in a headless browser (29 checks, 5 screenshots).

## 5. Results

- A new character: level 2 after M01, 3 after M02, 5 after the fight; 48 XP in all, each chapter paid once.
- The log after each step of the walk is asserted in `threadsQuestLog.test.mjs` ("played through").
- Full suite, same machine, same day: main `a0b6779` 3,600 tests, 3,254 pass, 344 fail; this branch 3,620 tests,
  3,274 pass, 344 fail; the failing names are the same on both (345 "not ok" entries each, compared by name).
  The 20 extra tests are this work's and pass. The failures come from packages this machine does not have
  (fflate, ws, three-mesh-bvh, sharp, jsdom, lucide-react, react inside test bundles).
- The pictures in the owner's page are from the browser check.

## 6. How to go over it again

```
node --test tests/game3d/story/threadsIntro.test.mjs tests/game3d/story/threadsQuestLog.test.mjs \
  tests/game3d/story/storyDragon.test.mjs tests/game3d/story/moonFragmentNpcMotion.test.mjs
node --test tests/game3d-pledge-store.test.mjs tests/game3d-three-roads-pledge-registration.test.mjs \
  tests/game3d-three-roads-pledge-ui.test.mjs
node tools/fallen-sky-story/quest-log-check/build.mjs      # add --modules <folder> without npm install
python3 tools/fallen-sky-story/quest-log-check/check.py
```

To see a test bite, undo one fix and run it: the list of 24 such undo-and-run checks that were done is under
"Tests performed" below.

In the game: section 9 of the owner's page (six steps).

## 7. Hand-back record

```
Project / feature:            Fallen Sky (Game 3D): the quest and story system reviewed and fixed (owner
                              request by voice, 2026-12-04). No backlog row or work package ID. Touches
                              FS-S15 / decision FS-S-D9 (older quests: not decided here) and requests
                              MI-FS-S1, MI-FS-S4, MI-FS-S8 (not answered here).
Branch / head commit / PR:    claude/quest-system-review-20261204 on main a0b6779. Workboard claim
                              OWNER-20261204-QUEST-STORY-REVIEW. Draft PR #701 (85e3bf3 source and
                              tests, 7c0869d the check tool, 1cca0ad docs, then two small record
                              commits).
Completed:                    Section 4. The three intro chapters in the Quest Logbook and HUD tracker
                              (story/threads/threadsQuestLog.mjs); one-time chapter experience
                              (questXpPayout.mjs, GameWorld3D.jsx payQuestExperience); dialogue trigger
                              fixes in M01 and objectives that follow M01 and M02
                              (threadsStoryRuntime.mjs, threadsIntroScript.mjs); three shown and spoken
                              stages for the M03 fight and stage cards for the other story dragons;
                              fight lines as captions (ThreadsStoryOverlay.jsx); notices that wait until
                              they can be seen; hidden quest givers no longer answer E; tests; the
                              browser check tool; two docs.
Approved:                     The request (voice, 2026-12-04 20:42 EST; "keep going" 23:27). The result
                              is not owner-approved: the experience numbers, the creature's repeated
                              line in stage 3 and the written stage cards are proposals.
Left incomplete:              Everything that needs an owner decision (owner's page, section 7): the
                              older quests' place, text and numbers; experience for the other dragons;
                              new spoken fight lines. No side quest or discovery was built: all of them
                              come after M06 (R77) and M04 onward waits for MI-FS-S1. M02's other two
                              clues, M01's hold action, M03's retry menu, assist mode and loaner weapon
                              are not built.
Next step:                    The owner plays the intro in /gameview (six steps in the owner's page),
                              answers the six decisions, and merges or asks for changes.
Files changed:                New: story/threads/threadsQuestLog.mjs, questXpPayout.mjs,
                              tests/game3d/story/threadsQuestLog.test.mjs,
                              tests/game3d/story/plainJsxHooks.mjs,
                              tools/fallen-sky-story/quest-log-check/ (5 files and .gitignore),
                              docs/game3d/QUEST_STORY_REVIEW_20261204.md,
                              docs/game3d/quest-story-review-20261204/ (2 pictures), this record.
                              Changed: story/threads/threadsStoryRuntime.mjs, threadsIntroScript.mjs,
                              threadsDialogue.mjs, storyDragonEncounter.mjs,
                              hud/ThreadsStoryOverlay.jsx, axe/services/AXEQuestLogbookWorkspace.jsx,
                              GameWorld3D.jsx, tests/game3d/story/threadsIntro.test.mjs.
                              Not changed: questData.jsx, useQuestStore.jsx, the tracker, the 32 older
                              quests, any bow or dagger animation or combo file.
Decisions to preserve:        (1) The story is the source and the quest log shows it; the log cannot
                              advance the story (R137: the Questbook is read-only state; "Never direct
                              complete, give reward"). (2) Every spoken line stays word for word from
                              M01-M03 with its recording (threadsIntroScript.mjs header; the two tests
                              at the top of threadsIntro.test.mjs). New beats reuse existing lines.
                              (3) Written texts are the script's own words where it has them; each has
                              its source beside it in threadsIntroScript.mjs. (4) A step that is not
                              reached is not listed (R137: "no omniscient journal"). (5) A chapter pays
                              once per character; M03 pays at the defeat (M03: "At defeat award once
                              ... No duplicate reward on retry"). (6) The chapters join the quest list
                              at world set-up, not in questData.jsx (the pledge tests guard its 32).
                              (7) The older quests and their numbers are not touched (MI-FS-P1: no
                              silent rebalancing; FS-S-D9 open). (8) The merchant's exchange needs him
                              in earshot (M01 scene 3: "calling from the roadside"); he calls after a
                              player who passes (M01 scene 2: "proximity voice"). (9) Fight lines are
                              captions; conversations still hide the HUD (commit 4b65ae5, the owner's
                              design for conversations).
Assets required:              None. No model, sound or recording was added. New spoken lines would
                              need the owner's words and ElevenLabs recordings
                              (tools/fallen-sky-story/record-story-voices.mjs, the owner's key).
Unresolved dependencies:      PR #677 and #678 (Sirocco) edit the STORY_DRAGONS sand dragon line and one
                              line of updateDragonSites in threadsStoryRuntime.mjs; this branch leaves
                              both alone, so they should merge without conflict. PR #673 (Codex,
                              sanctum fragment, base 42072eec) edits lines of the same file that main
                              has since rewritten; it conflicts with main already. Claim
                              OWNER-20261204-MAGIC-SKILLS adds one import and one per-frame call to
                              GameWorld3D.jsx beside processCompanionAbilityPress; this branch adds two
                              import lines after the story import and changes the useQuestStore import.
                              PR #658 (storms) adds six lines to GameWorld3D.jsx.
Tests performed:              Cloud session, Linux, Node v22.23.5, 2026-12-05 UTC.
                              node --test tests/game3d/story/*.test.mjs : 38 tests, 38 pass
                              (threadsIntro 12, threadsQuestLog 13, storyDragon 10,
                              moonFragmentNpcMotion 3).
                              node --test tests/game3d-pledge-store.test.mjs
                              tests/game3d-three-roads-pledge-registration.test.mjs
                              tests/game3d-three-roads-pledge-ui.test.mjs : pass (two of them failed
                              while the chapters were pushed in questData.jsx; that approach was
                              dropped).
                              node --test over every test file (601 on main, 602 here): main a0b6779
                              3,600 / 3,254 pass / 344 fail; branch 3,620 / 3,274 pass / 344 fail; same
                              failing names.
                              Undo-and-run checks, each caught by a test: 18 in the story modules (no
                              merchant call; exchange always; reply stays open; fight lines not
                              captions; no stage cards; no stage hints; stale stage notices after a
                              defeat; after a reset; no stage-3 line; stage beats once only; no barrier
                              warning; notices run during conversations; a chapter paid twice; M03
                              paid only after the aftermath; log not looked at again; M02 objective
                              not following; all steps listed; the mid-fall repair) and 6 in the
                              components through the browser check (Abandon back; giver row; all steps
                              listed; campaign name; fight line hides the HUD; objective shown twice).
                              ESLint 10.1.0 with its recommended core rules (64) as errors, JSX,
                              browser and node globals: 0 new errors in the 14 changed or new source,
                              test and tool files, compared with main file by file.
                              esbuild transform of GameWorld3D.jsx, AXEQuestLogbookWorkspace.jsx and
                              ThreadsStoryOverlay.jsx: they parse.
                              The repository's own checks on the PR head b32b42e (GitHub Actions, with
                              the project's packages installed), read from the job logs: 22 workflows,
                              14 passed. Among the passed: "Game 3D Death Respawn Checks" (the
                              project's ESLint config on GameWorld3D.jsx, then npm run build) and five
                              more jobs that end in a Vite production build. 8 failed, each at the
                              same step and with the same failing tests as on PR #698 (head 79b862b,
                              the last merged change to GameWorld3D.jsx): the dependency audit
                              (security), guard-and-build (2 tests), Air Walk (1), bow-aim (2),
                              bow-centre-contract (2), the Combat Quest 95.1 release gate (1), Halo
                              flight (1), Suigen town (3), and "WebGPU migration validation", which
                              runs the top-level unit tests: 3,602 tests, 3,459 pass, 143 fail on
                              both. Its first attempt here had one more failure,
                              tests/duelist-story-supplies-server.test.mjs (Duelist Adventure: a
                              health value of 95.13 where 95 was expected, on a live server tick);
                              the job was run again and that test passed.
                              No workflow runs tests/game3d/story/, so the story tests' evidence is
                              the local runs above.
                              NOT RUN by the agent: npm run lint over the whole repository (the
                              project's config needs @eslint/js, eslint-plugin-react-hooks and
                              globals, which the cloud machine does not have, and no check on this PR
                              ran it; rules-of-hooks for ThreadsStoryOverlay.jsx was checked by
                              reading: its two new hooks are above the early return) and vite build
                              (the CI builds above stand in for it).
Live / visual checks:         Headless Chromium (SwiftShader), 1440 x 900, the real
                              AXEQuestLogbookWorkspace, JadeQuestTracker and ThreadsStoryOverlay with
                              the real story runtime and quest store, a stand-in player:
                              tools/fallen-sky-story/quest-log-check, 29 of 29 checks, no page error.
                              lucide-react and @base44/sdk were stood in for on this machine.
                              NOT RUN: /gameview in the game on any device. The project's packages are
                              not installed here and cannot be, so no dev server. Not seen live: the
                              teleports into and out of the sanctum with the new notices, the XP float
                              and sounds, the captions' place over the real HUD, the town fountain
                              without the prompt, the tracker beside the real HUD.
Remaining problems:           (1) The captions' place (above the skill bar: bottom max(150 px, 24 vh))
                              was chosen without seeing the real HUD. (2) The hidden-giver fix has a
                              source-reading test only. (3) A character who finished the intro earlier
                              gets 48 XP, the quest sound and a notice in the first moment after
                              entering. (4) The chapters are in the quest list only after a game world
                              has been set up in the session. (5) With server-verified quests switched
                              on, the logbook and tracker show the server's quests only; the chapters
                              are local, like the story's progress (browser storage per character).
                              (6) Chapter experience goes through the local progression store, as the
                              quest givers' rewards do; no server grants it (R139A's gap applies to
                              both). Nothing here is sent to other players. (7) The stage cards and
                              hints are new written text; the creature's second line is a staging
                              choice. (8) Other games (Fantasy Battle, Duelist Adventure) are not
                              touched.
Missing information filed:    No new request ID. The open points belong to existing ones and are listed
                              for the owner in the owner's page, section 7: MI-FS-S4 (experience per
                              reward: the three chapter numbers are proposals; the other dragons pay
                              0), MI-FS-S8 (approved lines and recordings: six proposed fight lines),
                              MI-FS-S1 (M04 onward), decision FS-S-D9 / backlog FS-S15 (the older
                              quests, with their experience and the champion and elite order).
```

## 8. For the record: PR #699

The landscaping redo (PR #699) was merged by the owner while this work was under way (`a0b6779`). Its claim
`OWNER-20261204-ATLAS-RELANDSCAPE` was moved from REVIEW to HANDED_OFF on the workboard; the owner's
`/gameview` check on a WebGPU device is still the open step there. The full-suite counts taken after that
branch was rebased onto `7a2005c7`, which did not reach its PR text: main 3,207 tests, 2,978 pass, 225 fail;
branch 3,211, 2,982 pass, 225 fail; same failing names (measured before esbuild was found on this machine,
which is why those totals are lower than the ones above).
