# Weapon chain combos: three weapons, one combo (2026-12-05)

The owner's request, typed 2026-12-05 04:48 EST:

> please do the combat make sure the combat is smooth and the combo  we have 3 weapon you can alternate between
> weapon while doing combo to  chain your different attack like fable/ the new game phantom blade

Read as: a combo should carry on when the weapon changes in the middle of it, across all three weapons (sword,
bow, daggers), and the change should look smooth. The two games named are references for the feel only: in
Phantom Blade Zero the new weapon's attacks go on from where the last weapon's combo left off, and the new
Fable weaves melee, ranged and magic without a break. No names, moves or art were taken from either.

This page is for the owner. The method, the commands and the counts are in
[the hand-back record](../project-record/handoffs/20261205-claude-weapon-chain-combos.md).

## 1. What changed in play

### The sword now carries the count

Before, the bow and the daggers already passed a combo's count to each other
([UNREAL_COMBOS_20261201.md](UNREAL_COMBOS_20261201.md), "Switching weapons mid-combo"). The sword did not:
a sword swing after the bow or the daggers started at swing 1, and a shot or a cut after the sword started at
step 1. With three weapons in rotation the count could never pass 2.

Now all three share one count. Sword 1, 2, then the bow plays its step 3, then the daggers their cut 4, then
the sword its step 5 (the count wraps to each weapon's own chain, so step 5 of the sword is its second swing).

![Eve: sword, sword, bow, daggers, sword. Main above, this branch below](weapon-chain-combos-20261205/count-eve.jpg)

Each frame is one click, drawn at its contact. Above (main): the bow starts over at its first shot, and the
sword starts over too. Below: steps 1 to 5.

What counts and what does not, unchanged from the bow and dagger rule:

- The chains: the sword's three swings, the two-hand swings of its stance, the bow's ground and air steps,
  Phantom Blade's cuts, the daggers' hooks and air steps.
- Not the chains: a skill, a charged strike, a heavy strike, the dagger stab, the bow's hop combo, a launcher
  or a slam. Each plays as before and starts its own count.
- The window is the same: until the swing ends, plus the chain's own 0.55 s, plus 0.6 s for a click with
  another weapon. After that the next click starts at step 1.
- A click made during a swing still waits for that swing's cancel point (up to 0.6 s), so click, switch,
  click works at any pace.

The keys are the ones the game already has. Q cycles the three weapon sockets (Damage, Ranged, Defense), the
left and right arrows cycle both ways, the up arrow draws the Damage socket, Shift+C cycles, and Shift+1 and
Shift+2 draw the two quick slots. No key was added or changed.

### The swing that comes in after a switch no longer snaps

Inside one weapon, the next hit cuts in over 0.06 s. Those clips are made to follow each other, so it looks
right. Across weapons the same 0.06 s cut was used, from a pose the next clip was never made to follow: the
whole body jumped into the new pose in four frames.

A swing of another weapon's chain now blends in over its own wind-up, eased at both ends:

- 0.15 to 0.16 s into a sword swing (its contact is 0.22 to 0.23 s after the click),
- 0.10 to 0.15 s into a bow step,
- about 0.10 s into a dagger cut or hook.

![Eve: out of the bow's lunge into the sword. Main above, this branch below](weapon-chain-combos-20261205/lunge-to-sword-eve.jpg)

One frame every 1/60 s from the click. Above (main): upright in four frames. Below: she rises out of the
lunge over ten frames and the swing follows; the contact is on the same frame in both (0.233 s).

Only the blend's weight changed. The clip, where it starts, its speed, its contact frame, its cancel point and
its travel are what they were, and so is every swing inside one weapon.

## 2. What was measured

With the real player controller on both bodies and the clips the game plays (the weapon pack edited in
Blender, the Archer pack's segments), every cut-in between two weapons was played at the outgoing swing's
cancel point: 136 per body.

How much a hand's speed changes from one frame to the next, in the 0.2 s after the click (m/s; a snap is a
large change). Median, 9 in 10, largest:

| | Adam | Eve |
|---|---|---|
| Next hit of the same weapon (15 cut-ins, for comparison) | 7.1, 14.4, 20.6 | 7.2, 14.2, 19.7 |
| Another weapon, before | 17.5, 26.2, 33.9 | 17.1, 24.9, 33.9 |
| Another weapon, now | 8.3, 13.2, 33.5 | 8.7, 12.8, 32.1 |

The fastest a hand moves in that time (m/s). Median, 9 in 10, largest:

| | Adam | Eve |
|---|---|---|
| Next hit of the same weapon | 11.4, 22.4, 22.5 | 11.8, 21.8, 21.8 |
| Another weapon, before | 22.5, 30.1, 36.4 | 22.4, 29.9, 36.1 |
| Another weapon, now | 17.9, 26.2, 36.4 | 17.8, 25.4, 35.2 |

- The frame-to-frame change is smaller in 134 of Adam's 136 cut-ins and 133 of Eve's, and larger in none. A
  change of weapon now snaps about as little as the next hit of the same weapon.
- The hands still move faster than inside one weapon: the next weapon's pose is further away. The top speed is
  lower in 120 and 119 cut-ins and higher in 4 and 5, by at most 3.1 m/s, all into a dagger cut or hook.
- The contact came on the same frame in all 151 cut-ins per body, before and after.
- The 15 same-weapon cut-ins per body gave the same numbers before and after, to the last digit.

By the weapon that comes in: the frame-to-frame change, median and largest, before and now.

| Into | Adam before | Adam now | Eve before | Eve now |
|---|---|---|---|---|
| the sword | 8.1 and 24.1 | 3.8 and 6.8 | 7.8 and 23.0 | 4.0 and 6.5 |
| the bow | 20.6 and 30.3 | 9.5 and 12.1 | 19.6 and 29.3 | 9.4 and 12.4 |
| a Phantom Blade cut | 17.8 and 33.9 | 10.4 and 33.5 | 17.8 and 33.9 | 10.2 and 32.1 |
| a dagger hook | 18.0 and 27.6 | 11.0 and 14.2 | 18.2 and 27.6 | 10.2 and 14.2 |

The largest value did not move for the dagger cuts: one pair, the sword's first swing into the right-to-left
cut, is as rough as it was (section 5).

## 3. What was left exactly as it was

The bow and dagger animations are owner-protected (AGENTS.md, 2026-12-02). This request covers how a chain
passes from one weapon to another; nothing else about them was touched.

- Every clip, its speed, contact frame, cancel point and travel; the bow's hops and spirit shots; Phantom
  Blade's cuts, passage and positioning; the dodge and its cancelling; the air chains and the combat jump.
- The count between the bow and the daggers. It is still asked of the same function in the same file
  (`weaponSwitchCombo.mjs`, not edited), and a test asks 900 combinations of chain, step and time and gets the
  same answer.
- Every chain inside one weapon: its order, its count, its 0.06 s cut (tested on both bodies).
- `GameWorld3D.jsx`, `combat/phantomBlade/`, the clip files and their manifests: not edited.
- The other session's files for the Unreal pack combos (workboard claim OWNER-20261201-UNREAL-COMBOS, PR #632):
  not edited; its test file passes as it did (42 of 42).

What did change for the bow and the daggers, because the request asks for it:

1. A bow shot or a dagger cut that follows a **sword** swing inside the window now plays the next step in the
   count instead of its first.
2. A bow step or a dagger cut that cuts in over **another weapon's** swing (the sword's, and also bow over
   daggers and daggers over bow) blends in over 0.10 to 0.15 s instead of 0.06 s. Its contact is on the same
   frame as before.

Either can be switched off in one line each, in `src/components/game3d/weapons/weaponChainCombo.mjs`:
`sword: false` takes the sword out of the count; `switchIn.enabled: false` puts the 0.06 s cut back.

## 4. How it works

`src/components/game3d/weapons/weaponChainCombo.mjs` (new, no clock, no three.js):

- `chainCarry(chain, kind, at)`: the count a click of `kind` carries from the chain on record, or nothing.
  Bow and daggers: `switchCarry`'s own answer. A pair with the sword: the same rule and the same window.
- `switchInBlend({ from, to, hit, startAt, speed })`: how long the incoming swing blends in.
  0.7 of its wind-up (its start to its contact, at its speed), at most 0.16 s, at least 0.10 s; shorter than
  0.10 s only when the contact comes so soon that the swing would be less than about three quarters in when it
  lands (then wind-up / 0.7), and never under 0.06 s.
- `easeBlend(t)`: the eased weight.

`LunaDashboardPlayerController.jsx` asks them in three places: the line in `startWeaponCombo` that reads the
carried count, the line there that sets the blend, and `comboCarryFor` (which the world asks for Phantom
Blade). `playState` and `advanceBlend` pass one easing flag. 17 lines added, 12 removed.

The world needed no change. A basic sword click already goes to the controller without a step number, and a
dagger click already asks the controller for the carry.

## 5. For the owner to decide

Each of these is a request in the project's format (Project: Fallen Sky, Game 3D combat, in all of them).

### MI-WC-01 The sword in the air
- **Feature or section:** basic sword clicks during a jump.
- **What has already been completed:** the bow and the daggers have air chains from the Unreal packs; the
  count passes between them in the air.
- **What information is missing:** what a sword swing in the air should be.
- **Why this information is required:** the sword has no air chain. A sword click in the jump's air starts no
  swing (the controller refuses it, as before this work). Read from the code, not seen live: the world then
  resolves that click's strike at once, so it can land with no swing on screen. In the air the three-weapon
  count therefore stops at the sword.
- **Specific questions that must be answered:** (A) play the sword's ground swings in the air, on the upper
  body, as the bow's shots already can; quick to build, no new clips; (B) author or choose an air set for the
  sword (which clips?); (C) leave the sword without air attacks, and should its click in the air then do
  nothing at all?
- **Required files or assets:** for B, the clips, for both bodies.
- **Other systems affected:** the combat jump (it bridges ground swings into air chains for the bow and the
  daggers only), stamina and damage of air attacks.
- **Work that can continue without this information:** everything on the ground.

### MI-WC-02 When a weapon comes back later in the same combo
- **Feature or section:** which step a weapon plays the second time it is drawn in one combo.
- **What has already been completed:** one running count for all three weapons, wrapped to each chain's
  length (the bow and dagger rule, extended).
- **What information is missing:** whether that is the rule wanted for three weapons.
- **Why this information is required:** the sword's chain has three swings and there are three weapons. With
  one click per weapon in a fixed order (sword, bow, daggers, sword, ...) the sword always lands on its first
  swing: the count is 1, 4, 7. With two clicks per weapon it plays swings 1 and 2 and never its third.

  ![Adam: one click each, twice round. Main above, this branch below](weapon-chain-combos-20261205/rotation-adam.jpg)

- **Specific questions that must be answered:** keep the running count (A), or let each weapon pick up after
  its own last swing in this combo (B: sword 1, bow 1, daggers 1, sword 2, bow 2, ...), or the running count
  the first time and its own order after that (C)? B and C would also change what the bow and the daggers do
  between themselves, which is owner-approved as it is.
- **Required files or assets:** none.
- **Other systems affected:** Phantom Blade's order of cuts and when its passage comes.
- **Work that can continue without this information:** all of it; the rule is one function.

### MI-WC-03 The weapon forming in the hand during a combo
- **Feature or section:** the summon's effect when the weapon changes mid-combo.
- **What has already been completed:** nothing here; the summon was not touched.
- **What information is missing:** whether the new weapon should be in the hand faster during a combo.
- **Why this information is required:** the old weapon melts over 0.8 s and the new one forms over 1.05 s.
  A switched-in swing lands under a quarter of a second after its click, so it can land while its weapon is
  still forming.
  This could not be looked at here (no game on this machine).
- **Specific questions that must be answered:** keep the full effect, or form faster (how fast?) when a combo
  is open?
- **Required files or assets:** none.
- **Other systems affected:** `weapons/playerWeaponSummon.js`, `weaponConstructFx.js`.
- **Work that can continue without this information:** all of it.

### MI-WC-04 The window
- **Feature or section:** how long after a swing a click with another weapon still carries the count.
- **What has already been completed:** 0.6 s on top of the chain's 0.55 s, kept from the bow and dagger rule.
- **What information is missing:** the value, after playing. This is the open half of MI-UC-04 in
  UNREAL_COMBOS_20261201.md; its other half ("whether swords should join the switch") is answered by this
  request.
- **Why this information is required:** Q may be pressed twice to reach the third weapon.
- **Specific questions that must be answered:** is 0.6 s right with three weapons?
- **Required files or assets:** none.
- **Other systems affected:** none.
- **Work that can continue without this information:** all of it.

### MI-WC-05 A move of its own for the change of weapon
- **Feature or section:** pairs whose poses are far apart.
- **What has already been completed:** the eased blend (section 1).
- **What information is missing:** whether switch-in moves should be made.
- **Why this information is required:** a blend goes straight from one pose to the other. Where the arms have
  far to go they pass through an open pose for a few frames; the blend makes that slower, not different.
  One pair is as rough as before: the sword's first swing into the right-to-left dagger cut, where the left
  arm crosses in a single frame.

  ![Adam: the sword's first swing into the right-to-left cut. Main above, this branch below](weapon-chain-combos-20261205/sword-to-dagger-cut-adam.jpg)

  These are the weapon pack's cuts. In the game Phantom Blade plays the Dagger pack's own clips once they have
  loaded from the media host; those could not be loaded here, so this pair may look different there.
- **Specific questions that must be answered:** leave it, or make a short switch-in move per weapon (in the
  Weapon Animation Studio, for both bodies)?
- **Required files or assets:** for the second answer, the clips.
- **Other systems affected:** `weapons/weaponComboClips.js` and the clip pack (both owner-protected).
- **Work that can continue without this information:** all of it.

## 6. How to check it

Tests (Node, both bodies, the real controller and clips):

```
node --test tests/game3d-weapon-chain.test.mjs      # 24 tests: the rule, the count, the blend, what did not change
node --test tests/game3d-unreal-combos.test.mjs     # 42 tests: the bow and dagger chains, not edited
```

Frame by frame in a browser, with the weapons in the hands, and the numbers of section 2
([tools/fallen-sky-combat/chain-check](../../tools/fallen-sky-combat/chain-check/README.md)):

```
node tools/fallen-sky-combat/chain-check/build.mjs
python3 tools/fallen-sky-combat/chain-check/check.py          # both bodies, pictures in shots/
node tools/fallen-sky-combat/chain-check/measure.mjs          # every cut-in, no browser
```

In the game (`/gameview`), on Adam and on Eve, with a sword, a bow and daggers in the three sockets:

1. Sword: click, click. Q to the bow, click. The bow should not start with its first shot.
2. Q to the daggers, click, then Q to the sword, click. Each goes on from the one before.
3. The same, clicking while the last swing is still playing: the click should wait and then play.
4. Stop for two seconds, then click: the count should start at 1 again.
5. Each weapon on its own, for four or five clicks: nothing should look different from before.
6. Watch the change itself: the body should move into the new swing, not jump. Note any pair that looks wrong,
   with the two weapons and the order.

## 7. Not done here

- **The check in the game on both bodies: NOT RUN.** This machine has no dev server and package installs are
  off for this account. The protected-systems rule asks for that check before the change counts as verified.
- **The Dagger pack's clips** (Phantom Blade's cuts and the daggers' air chain as the game plays them) are on
  the media host and could not be loaded. The measurements and pictures use the weapon pack's cuts.
- **`npm run lint` and the Vite build: NOT RUN** (their packages are not installed). The changed and new files
  were checked with the ESLint on this machine, with the recommended rules and the globals the project's
  config gives each file type: no errors.
- A click already waiting behind a swing when the weapon changes still plays the old weapon's swing (as
  before, for the bow and the daggers too). Its strike was priced and aimed with that weapon.
- The game drops a basic click made in the first 0.2 s after the last one (the basic attack cooldown, at
  attack speed 1). Not changed.
