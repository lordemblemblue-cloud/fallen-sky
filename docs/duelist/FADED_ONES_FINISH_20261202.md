# The Faded Ones — finishing story mission 3 (2026-12-02 / 12-03)

Branch `claude/duelist-faded-ones-finish-20261202`, from main `c1cd7270` (PR #643 merged). Not merged: the owner
merges on GitHub. Compare: https://github.com/lordemblemblue-cloud/fallen-sky/compare/main...claude/duelist-faded-ones-finish-20261202?expand=1

| Commit | What |
|---|---|
| `47bf8b1a` | The hangar fight is played as the player's own class (abilities 1–4, the special and its meter), the class weapon on the Commander, an ability strip on the HUD, Space jumps during the infiltration, Aya's uniform line at the right moment |
| `b1c58938` | Every story line recorded with ElevenLabs, the same pipeline as the earlier missions' comms |
| `1b548a23` | The owner's answers: the Commander keeps one man's voice; Aya a woman's |
| `74f69ed5` | The opening line plays from its recording (it used to start before the recordings list had arrived) |

## Owner decisions (2026-12-03, relayed by the hub session "Combo and weapon systems")

1. **Script: "Voice all 20 lines".** The owner approves the 17 lines the earlier ChatGPT agent drafted, exactly as
   they are in the game, together with the 3 lines recovered from the owner's own writing. All 20 are voiced. The
   approval is also noted beside the lines in `storySession.mjs` (`OWNER_LINES`).
2. **Aya: "Female voice".** No model was given, so Aya keeps the stand-in body (the owner-uploaded Masked Warrior,
   `public/models/characters/duelist/masked-warrior.glb`). No new model was generated. **Open: which model is Aya?**
3. **Commander: "Always male".** One man's voice whatever body the player picks.
4. **Map:** "the new map" is the owner's own level file, *The Faded Ones* studio level viewer (23 sectors), already
   built into `campaign/fadedOnes/environment.mjs` (344 colliders). Not the Fallen Sky modular map. The owner did
   not object.

## What was used (the owner's material)

- The level file `duelist_adventure_the_faded_ones_studio_3d_inspector_level_viewer.html` (in main before this branch).
- The 23-stage story order of the mission README and `campaign.mjs` (unchanged).
- The 3 recovered lines: "This must be the place." / "Aya. We need a sample of that drug." / "I’ll be your backup.
  I’m with you to the end, Commander."
- The 17 drafted lines, unchanged (now owner-approved). No new story or dialogue was written by this branch.

## What was added

**The player's class in the fight** (`nativeHangar.mjs`, `classKit.mjs`, `storyRig.mjs`, `FadedOnesSoloPreview.jsx`)
- The class and level come from the player's saved Duelist preferences (`duelist.prefs`: class, class XP → level,
  cap 25). The fight adds the player to the native Duelist world with that class, so it plays exactly as a match:
  abilities on 1–4, the class special on Q, Veil Breach on R, Alt dash and C roll, guard on the right mouse.
- The special meter fills like a match seat's (`sim/match.mjs chargeSpecials`): landed hits, heals on others,
  takedowns; a special the world allows spends it.
- The Commander carries the class's crystal weapon (one blade, twin blades or the staff, with its stance), hidden
  while in disguise.
- A HUD strip (top right) shows the class, level, each ability's cooldown, the meter and Veil Breach.

**Jump** (`storySession.mjs`): Space jumps during the infiltration, at the Duelist's jump height (`MOVES.jump.leap`,
2.6 m, gravity 18). A jump never carries the player lower than one jump below where it started (no falling off the
landing pad to the street), steering only over floor it can land on. Nothing is started in mid-air; no jump while
crouched, in the elevator, on the motorcycle or in a cutscene.

**Aya's uniform line**: "Take a uniform…" is said as the disguise objective starts (it used to come after it was done).

**Voices** (`public/audio/duelist/voices/`, `client/voices.mjs`, `tools/duelist/comms-lines.mjs`, `tools/duelist/record-comms.mjs`)
- The 20 lines are in `lines.json` under mission `faded-ones` and each has an ElevenLabs recording (`eleven_v4`,
  `mp3_44100_64`), listed in `voices.json`: 20 MP3 files.
- Cast (ElevenLabs premade voices): Commander — Brian; Aya — Blondie (a woman's voice, owner); Shipment guard —
  Roger; Cargo supervisor — Bill; Pilot — Charlie; Liaison — Eric. None of them is used by the earlier missions.
- `FADED_ONES_CAST` (browser-voice fallback parts) is separate from the earlier missions' `CAST`;
  `castVoices` / `createVoices` take a `parts` table (default `CAST`, so nothing changes for other pages).
  `createVoices` also returns `ready` (settles when `voices.json` answers or fails); the Faded Ones page waits for it
  before its first line.
- Every recording ends at least 0.25 s before its line leaves the screen (tightest: 0.27 s), so no line is cut off.
- ElevenLabs characters: 1,289 for the 25 clips recorded first. 5 of them (the Commander in a woman's voice, about
  170 characters) were deleted after the owner chose "Always male".

To re-record after a line changes: `node tools/duelist/comms-lines.mjs`, then
`node --env-file=<git-ignored .env with ELEVENLABS_API_KEY> tools/duelist/record-comms.mjs --only <ids>`.

## Tests (run 2026-12-03, Node 24, Windows)

```
node --test tests/duelist-faded-ones-finish.test.mjs src/components/duelist/campaign/fadedOnes/campaign.test.mjs src/components/duelist/campaign/fadedOnes/traversal.test.mjs tests/duelist-faded-ones-menu.test.mjs tests/duelist-controls.test.mjs
```
**42/42 pass.** New (`tests/duelist-faded-ones-finish.test.mjs`, 13): each class's own kit and level in the fight;
another class's ability refused; the meter filled by hits and takedowns, spent by the special, empty special
refused; class and level from saved prefs; jump height and landing; no fall off the pad edge; nothing started in
mid-air, no jump while crouched; the uniform line on time; all 20 approved lines listed and recorded; every clip
shorter than its line's time on screen; the Commander part male and Aya's female; the page's crew cast in the
browser fallback; `ready` before the first line.

All Duelist tests (`node --test tests/duelist-*.test.mjs src/components/duelist/campaign/fadedOnes/*.test.mjs`):
662 tests, 656 pass, 6 fail. 4 of them (`tests/duelist-levels.test.mjs`: mastery 25, live match boost, joining
mid-match, reconciliation) fail the same way on main `c1cd7270` (checked in a separate checkout). The other 2
(`duelist-server`, `duelist-story-supplies-server`) pass when run alone, twice: they fail only under the full
parallel run.

Lint on the changed files: clean, except 2 errors already in `storySession.mjs` on main (`clock`, `old` unused)
and JSX components reported as unused (the lint config does not see JSX use).

## Live play-through (dev server, 2026-12-03)

`/duelist-next/faded-ones` on Vite (port 5396), in Claude's browser pane, audio muted by logging each `play()`;
empty saved preferences, so the default Duelist class, level 1. Driven through the real keyboard events and the
camera yaw.

- **All 23 objectives completed in 408 s**, briefing to rendezvous ("Operation complete — local campaign").
- In the fight: Telekinetic Pull 11×, Quickstep 7×, Blade Throw 10×, Guard and Counter 10×; the special
  (Execution) landed on weakened guards and was refused on a healthy one ("target-too-healthy", the class's
  rule). The driver only spams attacks, so it died twice in the fight and came back from the checkpoint.
- Space jump during the approach.
- **Every one of the 20 lines played from its recording.** Before `74f69ed5` the opening Commander line played in
  the browser's voice (it was said before the recordings list arrived); after it, `33e8dfd7.mp3` played. Aya's
  "We were spotted…" (`e5f8745e.mp3`) was heard by walking into the shipment area standing up; it puts the
  player back at the approach, crouched.

Reproduce: check out the branch, start Vite (`node node_modules/vite/bin/vite.js dev`), open
`/duelist-next/faded-ones`. Choose another class in the Duelist settings to play the fight with its kit.

## Left open / known limits

- **Which model is Aya?** She still uses the male Masked Warrior body as a stand-in, now with a woman's voice.
- No double jump or air dash during the infiltration (one jump; the fight uses the match's own movement).
- After the vent the player stays crouched until C is pressed (as before this branch).
- Solo only: no co-op crew and no account rewards (the page says so at the end), as before.
- 31 of the 50 earlier missions' comms lines (Contraband, Saltmarch) still have no recording on main and play in the
  browser's voice. Outside this task; not recorded here.
- Regenerating `lines.json` moved one Contraband line (Rooke, "Seal it…") within its mission: same id, still
  recorded.

## Regression risk

- `client/voices.mjs` is shared with `DuelistGame.jsx`: the changes are additive (a `parts` option defaulting to
  the old table, a `ready` promise); the earlier missions' casting and recording tests pass unchanged.
- No change to `sim/`, matches, menus, other missions or the server. The fight still uses the native Duelist world.
