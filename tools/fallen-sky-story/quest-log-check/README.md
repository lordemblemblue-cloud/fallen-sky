# Quest log check

Plays the Threads intro (M01 to M03) with a stand-in player and looks at what the player would see in the
real Quest Logbook, the real HUD quest tracker and the real story overlay, in a headless browser. It exists
because those three are React components: the Node tests reach the story, the quest store and the tracker's
data, but not what is drawn.

What is real: `AXEQuestLogbookWorkspace.jsx` and its stylesheet, `JadeQuestTracker.jsx`,
`ThreadsStoryOverlay.jsx`, the story runtime, the quest store, the quest list and the experience curve.
What is not there: the 3D world (the stand-in player is moved by the script, as in the tests) and the
game's Tailwind build (so the story overlay is checked by its elements, not shown in the pictures).

## Run

```
node tools/fallen-sky-story/quest-log-check/build.mjs
python3 tools/fallen-sky-story/quest-log-check/check.py
```

`build.mjs` writes `dist/` here (ignored by git). `check.py` serves it, runs 29 checks, writes five
screenshots to `shots/` and exits 1 if a check fails. It needs Python Playwright with Chromium.

On a machine without `npm install`, point the build at any folder that has esbuild, react, react-dom and
react-icons:

```
node tools/fallen-sky-story/quest-log-check/build.mjs --modules /opt/npm-tools/node_modules
```

Two packages are then stood in for, and the build says so: `lucide-react` (the same Lucide icons, drawn by
`react-icons/lu`) and `@base44/sdk` (a client with no session, so the check plays as a guest with no server).
With the project's own `node_modules` installed nothing is stood in for.

## What it checks

| Moment | Checked |
|---|---|
| M01, on the road | The chapter is in the tracker from the first moment; the tracker's line follows the story. |
| M02, two steps done | The logbook lists the chapter under Main Story with its place and the story's name; done and reached steps are listed, the step not reached yet is not; the reward is listed; there is no Abandon button; M01 is under Completed with all its steps. |
| Before the fight | The talk is a conversation: the HUD is hidden. |
| Stage 2 of the fight | A line is a caption, the HUD stays, the caption takes no clicks; the stage card is on screen; the overlay leaves the objective to the tracker. |
| After the intro | The three chapters paid once (5, 7, 36), the character is level 5, the tracker holds nothing of the story, the logbook holds three completed chapters. |
| Whole run | No page error. |

`entry.jsx` holds the walk (the same route as `tests/game3d/story/threadsQuestLog.test.mjs`).
