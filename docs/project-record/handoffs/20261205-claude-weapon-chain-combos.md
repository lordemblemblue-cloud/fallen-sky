# Hand-back: the three-weapon combo chain and the switched-in blend (2026-12-05)

Record of one session's work on Fallen Sky's combat. Written so that another agent can check or repeat it
without this session. The page for the owner is
[`docs/game3d/WEAPON_CHAIN_COMBOS_20261205.md`](../../game3d/WEAPON_CHAIN_COMBOS_20261205.md); this record adds
the method, the commands and the counts.

## 0. Who did this, with what

| | |
|---|---|
| Agent | Claude (Anthropic), in a claude.ai cloud session linked to the owner's PC |
| Model | Claude Fable 5.2, model ID `claude-fable-5-2` |
| Session | https://claude.ai/code/session_014yTTuPZkZi38bpWRjCsL9H |
| Branch | `claude/weapon-chain-combos-20261205`: four commits on main `77e0001`, then a clean merge of main `f15c571`. Main moved four times while this was under way (the owner merged PR #702, #703, #704 and #706; none touches these files). The branch was created on `2c03a48`, moved onto `903c0dd` before any file was edited and onto `77e0001` before the first commit, with the checks below repeated; `f15c571` was merged in after the commits; `49849a6` (PR #706) came after that and is not merged in |
| Pull request | Draft PR #705, https://github.com/lordemblemblue-cloud/fallen-sky/pull/705 |
| Workboard claim | `OWNER-20261205-WEAPON-CHAIN-COMBOS` on `coordination/fallen-sky-workboard` (board commit `638a952`, read back before the first edit) |
| Session tools | Node v22.23.5 (`node --test`). three.js 0.171.0 from the owner's working copy; its CommonJS build (`build/three.cjs`), which the controller tests require, was made on this machine with esbuild and is not in the repository. Found already on the cloud machine and used for checks only: esbuild 0.28.2, ESLint 10.1.0 (without `@eslint/js`, `globals` and `eslint-plugin-react-hooks`), Python Playwright with headless Chromium (software WebGL), Pillow. Package installs are off for this account: nothing was installed |

## 1. The owner's request

Typed, Saturday 2026-12-05 04:48 EST:

> please do the combat make sure the combat is smooth and the combo  we have 3 weapon you can alternate between
> weapon while doing combo to  chain your different attack like fable/ the new game phantom blade

Reading taken, and recorded in the claim before any edit: the explicit request for a combo to carry on across
sword, bow and daggers when the weapon changes mid-combo, and for that change to look smooth. The two games are
references for the feel. A web search confirmed what each is known for (Phantom Blade Zero: the new weapon's
attacks go on from where the previous weapon's combo left off; the 2026 Fable: melee, ranged and magic woven
together without a break). Nothing was taken from either.

AGENTS.md protects the approved bow and dagger animation and combo systems "unless the owner explicitly requests
that particular change". This request is taken as that for two things only: the count passing to and from the
sword, and the blend of a swing that follows another weapon's swing. Everything else about those systems was
left alone (section 5 lists how that was checked).

## 2. What was read before changing anything

- AGENTS.md (the protected bow and dagger section, guest-only entry, plain JavaScript, lint), the hand-off
  protocol, the parallel-work rules, the workboard (`f115cf2`), the open pull requests.
- `docs/game3d/UNREAL_COMBOS_20261201.md` (slices 1 to 5 and its open requests), `DAGGER_COMBO_20261128.md`,
  `WEAPON_FEEL_20261118.md`, the hand-off `20261201-claude-unreal-combos.md`.
- Code: `player/LunaDashboardPlayerController.jsx` (the combo start, request, queue, blend and equipment
  context), `weapons/weaponSwitchCombo.mjs`, `weaponComboClips.js`, `weaponComboBinder.js`, `weaponClipPack.mjs`,
  `unrealComboSegments.mjs`, `playerWeaponSummon.js`, `weaponConstructFx.js`, `player/weaponRightClick.mjs`,
  `player/combatJumpMontage.mjs`, `combat/phantomBlade/` (planner, runtime, config), `combat/CombatActionQueue.mjs`,
  the basic attack press and the cue loop in `GameWorld3D.jsx`, `hud/JadeSoulHUD.jsx`,
  `axe/weapons/AXEWeaponRoleSlots.js`, `AXEWeaponQuickSwitchMount.jsx`, `AXEWeaponAffinityStore.js`,
  `tests/game3d-unreal-combos.test.mjs`.

Overlap found and declared. Claim `OWNER-20261201-UNREAL-COMBOS` (a Claude session on the owner's PC,
IN_PROGRESS, last checked 2026-12-02, PR #632 not merged) lists the controller's "weapon combo selection and
chaining for bow and dagger (... cross-weapon chain)" as a shared interface and `weaponSwitchCombo.mjs`, its
tests and its docs as exclusive paths. None of its exclusive paths were edited; the shared lines changed are
listed in section 4.2; a notice was posted on PR #632
(https://github.com/lordemblemblue-cloud/fallen-sky/pull/632#issuecomment-7436213832), as the notices there on
2026-12-03 did. The claim's `pathAssetInterfaceOverlapClear` marker is false on purpose.

## 3. Findings

Measured with the real controller on both fused bodies before any change (main `2c03a48`, then `903c0dd`; the
numbers were the same again on `77e0001`).

1. **The sword never carried the count.** `weaponSwitchCombo.mjs` lists the bow's and the daggers' chains only.
   Sword, bow, daggers at the cancel points played steps 1, 1, 2; the count could not pass 2 with three weapons.
   UNREAL_COMBOS_20261201.md had asked the owner "whether swords should join the switch" (MI-UC-04).
2. **A swing of another weapon snapped in.** The controller cuts the next hit in over 0.06 s whenever a swing is
   on screen, whatever weapon it belongs to. Inside one weapon the clips follow each other. Across weapons the
   frame-to-frame change of hand speed was about two and a half times as large (median 17.5 against 7.1 m/s
   on Adam) and the body reached the new pose in four frames.
3. **Three weapons can already be alternated.** The HUD has three weapon sockets and Q cycles them (also the
   arrow keys and Shift+C); Shift+1 and Shift+2 draw two quick slots. The first survey note, that only two
   weapons could be switched quickly, was wrong and no input was changed.
4. **The sword has no air chain.** A sword click in the jump's air is refused by the controller. Read from
   `GameWorld3D.jsx`, not seen live: a press that starts no combo swing has its strike resolved at once.
   Not changed (request MI-WC-01).
5. **A click already waiting behind a swing when the weapon changes plays the old weapon's swing.** As before,
   for all weapons. Not changed: the world priced and aimed that strike with the old weapon.
6. **Three files of this session's earlier pull request (#701, merged) fail the project's lint rule for `.mjs`
   files.** They used `URL`, `process` and `console` without declaring them; the project's ESLint config gives
   browser and Node globals to `.js` and `.jsx` files only. The earlier check on this machine gave those
   globals to every file and so missed it. Fixed here (section 4.5).

## 4. Code written or changed

### 4.1 `src/components/game3d/weapons/weaponChainCombo.mjs` (new; pure)

- `WEAPON_CHAIN_COMBO`: `sword: true`; `switchIn: { enabled, windUpShare 0.7, maxSeconds 0.16, minSeconds 0.1,
  contactLead 0.7, cutSeconds 0.06 }`.
- `SWORD_CHAIN_FAMILY` (`swordCombo`, `swordTwoHand`), `CHAIN_COMBO_FAMILY` (those and the five kinds of
  `SWITCH_COMBO_FAMILY`), `chainWeapon(kind)`.
- `chainCarry(chain, kind, at)`: asks `switchCarry` first and returns its answer when it has one or the sword is
  off; otherwise, for a pair with the sword, the same conditions and the same window (`chain.until` + 0.6 s).
- `switchInBlend({ from, to, hit, startAt, speed })`: null unless the two kinds are chains of different weapons;
  else `{ seconds, ease: true }` with seconds = max(shortest, min(maxSeconds, windUp x windUpShare)), where
  windUp = (hit - startAt) / speed and shortest = max(cutSeconds, min(minSeconds, windUp / contactLead)). A clip
  that names no contact frame gets the plain 0.06 s (the controller reads a missing contact as 0).
- `easeBlend(t)`: smoothstep.

The values were chosen by measuring and by looking at rendered frames (section 6): with the old 0.06 s floor an
eased blend was rougher than the straight cut for the earliest contacts; 0.12 s left the bow's second ground
step (contact 0.07 s after its start at its 1.2 speed) only 78% in when its arrow leaves; 0.10 s gives 93% on
that frame.

### 4.2 `src/components/game3d/player/LunaDashboardPlayerController.jsx` (changed: 17 lines added, 12 removed)

- The import of `switchCarry` became `chainCarry, switchInBlend, easeBlend`.
- `advanceBlend`: reads `ease` from the transition and uses `easeBlend(amount)` for the weights when set.
- `startWeaponCombo`: `carried` asks `chainCarry`; before `playState`, `switchIn` is `switchInBlend(...)` when a
  combo swing is on screen (`comboAction()`), from that swing's kind to the new one, with the new clip's contact
  frame and speed; the fade is `switchIn.seconds` when there is one, else the former expression unchanged
  (0.06 s over an upper-body state, `MONTAGE_BLEND.inSeconds` otherwise).
- `playState`: the transition records `ease: !!options.ease`.
- `comboCarryFor` asks `chainCarry`.

No other line changed: not the queue, the cancel points, the hold-to-charge, the air chains, the combat jump,
the dodge, the bow's draw, hops or spirit shots.

### 4.3 `tests/game3d-weapon-chain.test.mjs` (new, 24 tests)

Seven tests of the rule (900 bow/dagger combinations equal to `switchCarry`; the sword's pairs and window; each
half switched off; the kinds; the blend's values and limits; which pairs blend; the eased weight). Eight tests
on each body with the real controller, the weapon pack's clips and the Archer segments read from the
repository: the five-step chain through all three weapons with Phantom Blade's own planner and fitted speed;
the other orders and the two-hand stance; the window; a click queued behind a swing; one weapon's own chain and
its 0.06 s cut; thirteen cut-ins whose blend weight follows the rule frame by frame and whose contact comes on
the frame the clip's own timing gives; three cut-ins that snapped and no longer do; what does not carry and the
sword in the air. One test of the lines in the world and the controller this depends on.

### 4.4 `tools/fallen-sky-combat/chain-check/` (new)

`build.mjs`, `entry.js`, `page.html`, `check.py`: the rendered check (README there). `measure.mjs`,
`measure-harness.js`: every cut-in in numbers, under Node. `.gitignore` for `dist/` and `shots/`.

### 4.5 Lint fixes to files from PR #701

`tests/game3d/story/threadsQuestLog.test.mjs` and `tests/game3d/story/plainJsxHooks.mjs` import `URL` from
`node:url`; `tools/fallen-sky-story/quest-log-check/build.mjs` declares `process` and `console`. No behaviour
changed (story tests 38 of 38).

## 5. Results

| Check | Result |
|---|---|
| `node --test tests/game3d-weapon-chain.test.mjs` | 24 of 24 pass |
| `node --test tests/game3d-unreal-combos.test.mjs` (the other claim's file, not edited) | 42 of 42 pass, as on main |
| `node --test tests/game3d/story/*.test.mjs` | 38 of 38 pass |
| Whole suite, `node --test --test-reporter=tap`, main `f15c571` | 5,506 tests: 5,134 pass, 299 fail, 72 skipped, 1 todo |
| Whole suite, this branch with main `f15c571` merged in (`153ccf9`) | 5,530 tests: 5,158 pass, 299 fail, 72 skipped, 1 todo. The failing names are the same list as on main (300 `not ok` lines in each, compared as a multiset); the 24 more tests are this branch's and pass. The same held against main `77e0001` (5,498 and 5,522 tests) and `903c0dd` (5,497 and 5,521), 299 failing in each |
| 24 changes undone one at a time (the rule, the count's call sites, the blend, the easing, the 0.06 s cut, each value) | each one fails at least one of the 24 tests |
| `measure.mjs` on main and on the branch, then `--compare` | owner's page, section 2. Contact on the same frame in 151 of 151 cut-ins per body; the 15 same-weapon cut-ins per body identical to the last digit |
| `check.py --before` (headless Chromium, both bodies, main's page above this branch's) | 116 of 116 checks pass |
| ESLint 10.1.0, its recommended rules, with the globals the project's config gives each file type | 0 errors in the 10 changed or new script files |
| `npm run lint` | NOT RUN (its packages are not installed and installs are off) |
| `vite build` | NOT RUN (same reason) |
| The game, `/gameview`, both bodies | NOT RUN (no dev server on this machine) |

## 6. How to go over it again

```
git fetch origin && git checkout claude/weapon-chain-combos-20261205
node --test tests/game3d-weapon-chain.test.mjs tests/game3d-unreal-combos.test.mjs

# every cut-in in numbers; --root is a second checkout of main for the comparison
node tools/fallen-sky-combat/chain-check/measure.mjs --root ../fallen-sky-main --out before.json
node tools/fallen-sky-combat/chain-check/measure.mjs --out after.json
node tools/fallen-sky-combat/chain-check/measure.mjs --compare before.json after.json

# frame by frame, with the weapons in the hands
node tools/fallen-sky-combat/chain-check/build.mjs
node tools/fallen-sky-combat/chain-check/build.mjs --root ../fallen-sky-main --label before
python3 tools/fallen-sky-combat/chain-check/check.py --before
```

The controller tests need three.js's CommonJS build. Where `node_modules/three/build/three.cjs` is missing:
`npx esbuild node_modules/three/build/three.module.js --bundle --format=cjs --platform=node --outfile=node_modules/three/build/three.cjs`.

To try other blend values, change `WEAPON_CHAIN_COMBO.switchIn` and run `measure.mjs` and `check.py` again; the
first test of the blend pins the values and will say so.

## 7. Hand-back record

```
Project / feature:            Fallen Sky (Game 3D) combat: a combo carries its count across the sword, the
                              bow and the daggers, and a swing that follows another weapon's swing blends
                              in (owner request typed 2026-12-05). No backlog row or work package ID.
                              Answers the first half of MI-UC-04 (UNREAL_COMBOS_20261201.md).
Branch / head commit / PR:    claude/weapon-chain-combos-20261205: f6424f7 source and tests, bc1e8ee the
                              check tool, ce0ef16 lint fixes, b94374f docs (on main 77e0001), 153ccf9 a
                              clean merge of main f15c571, then this record's update. Workboard claim
                              OWNER-20261205-WEAPON-CHAIN-COMBOS. Draft PR #705.
Completed:                    Section 4. weapons/weaponChainCombo.mjs (the sword in the count, the
                              switched-in blend); five places in LunaDashboardPlayerController.jsx; 24
                              tests; the chain check tool (rendered check and measurements); two docs
                              with four pictures; three lint fixes to files of PR #701.
Approved:                     The request (2026-12-05 04:48 EST). The result is not owner-approved and
                              not seen in the game: the blend's values and the count's wrapping for
                              three weapons are this session's choices (owner's page, section 5).
Left incomplete:              The check in the game on both bodies (not possible here). The sword in
                              the air (MI-WC-01). Skills, charges, heavy strikes, the stab, the hop
                              combo, launchers and slams stay outside the count, as before.
Next step:                    The owner plays the six steps of the owner's page, section 6, on Adam and
                              on Eve, answers MI-WC-01 to MI-WC-05, and merges or asks for changes. If
                              the Dagger pack's cuts look wrong after a switch, say which pair.
Files changed:                New: src/components/game3d/weapons/weaponChainCombo.mjs,
                              tests/game3d-weapon-chain.test.mjs,
                              tools/fallen-sky-combat/chain-check/ (7 files and .gitignore),
                              docs/game3d/WEAPON_CHAIN_COMBOS_20261205.md,
                              docs/game3d/weapon-chain-combos-20261205/ (4 pictures), this record.
                              Changed: src/components/game3d/player/LunaDashboardPlayerController.jsx,
                              tests/game3d/story/threadsQuestLog.test.mjs,
                              tests/game3d/story/plainJsxHooks.mjs,
                              tools/fallen-sky-story/quest-log-check/build.mjs.
                              Not edited: GameWorld3D.jsx, combat/phantomBlade/, weaponSwitchCombo.mjs,
                              weaponComboClips.js, weaponComboBinder.js, weaponClipPack.mjs,
                              unrealComboSegments.mjs, the clip files and manifests,
                              tests/game3d-unreal-combos.test.mjs, UNREAL_COMBOS_20261201.md, the HUD
                              and weapon socket files.
Decisions to preserve:        The bow and dagger animation and combo systems stay owner-protected
                              (AGENTS.md, 2026-12-02): only how a chain passes between weapons was
                              changed, on the owner's request of 2026-12-05. Between the bow and the
                              daggers the count is switchCarry's own answer. The window stays 0.6 s
                              (MI-UC-04, open). The contact frame, cancel point, speed and travel of
                              every clip are not touched by the blend. No input was added: Q, the
                              arrow keys, Shift+C, Shift+1 and Shift+2 already switch three weapons.
Assets required:              None used or added. For MI-WC-01 answer B and MI-WC-05: clips made by
                              the owner in the Weapon Animation Studio, for both bodies.
Unresolved dependencies:      OWNER-20261201-UNREAL-COMBOS (PR #632, not merged) shares the two
                              controller lines of section 4.2; its exclusive files are untouched.
                              The Dagger pack's attack clips are on the media host and were not
                              reachable: Phantom Blade's cuts were measured and drawn with the weapon
                              pack's clips.
Tests performed:              Section 5, with commands and counts. NOT RUN: npm run lint, vite build.
Live / visual checks:         NOT RUN in the game. Run instead: tools/fallen-sky-combat/chain-check on
                              both bodies in headless Chromium (software WebGL), the real controller,
                              weapon runtime and clips, 1/60 s a frame, main beside the branch: 116 of
                              116 checks. The tool writes ten cut-ins and three rotations per body;
                              the frames of three cut-ins and one rotation were looked at on each
                              body. Seen: the body moves into the new swing over 6 to 10 frames
                              instead of 4; the contact frame is the same. Not seen: the summon's
                              effect, enemies, the camera, the Dagger pack's clips, the game's frame
                              rate, and the low-poly Eve and Knight costume that PR #704 added (the
                              same rigs and clips).
Remaining problems:           Some pairs still pass through an open-armed pose for a few frames, and
                              the sword's first swing into the right-to-left dagger cut is as rough as
                              before (MI-WC-05). With one click per weapon in a fixed order the sword
                              always plays its first swing (MI-WC-02). The new weapon may still be
                              forming when its first swing lands (MI-WC-03). A click queued before a
                              switch plays the old weapon's swing. Duels: the count only chooses the
                              animation; the server still resolves damage and no step number is sent
                              for a basic attack. Other games: not touched.
Missing information filed:    MI-WC-01 to MI-WC-05, in the owner's page, section 5, in the
                              MISSING_INFORMATION.md format. MI-UC-04: first half answered by the
                              request, second half carried as MI-WC-04.
```
