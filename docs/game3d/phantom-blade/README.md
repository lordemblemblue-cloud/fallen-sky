# Phantom Blade: the basic dual-dagger combination

The owner's spec of 2026-11-28 is in [OWNER_SPEC_20261128.md](OWNER_SPEC_20261128.md); what it leaves open is in
[OWNER_REQUESTS.md](OWNER_REQUESTS.md).
- **Stage 1** (in main, PR #489): the rules, the positions and the dodge-cancel.
- **Stage 2, first part:** the animation studio's segments wired in (see "The studio's segments" below).
- **Still to come:** the dagger camera (stage 2), then the ink effects through the ink session (stage 3).

## How it plays now

With daggers in hand, outside a duel and on foot:

1. **Frontal cuts (§3).** Each left click is the next frontal cut, four of them (PB-2). On a body that has the studio's
   six segments, they play `pbCutLeftToRight`, `pbCutRightToLeft`, `pbCutRising` and `pbCutFalling`. Otherwise they
   play the existing hooks, alternating. Each is fitted into the owner's 160–220 ms.
2. **The passage (§4).** The next left click, inside the 700 ms window and with an enemy the cuts could reach in front,
   passes through it:
   - The press waits for the cut on screen to reach its cancel point.
   - The body dissolves for 70 ms, then the unseen phantom travels 125 ms along a straight line through the enemy.
   - It emerges right behind the enemy, 5 cm clear of its body, and turns to face it (PB-7).
   - This press is a basic attack (its stamina and cooldown), with no strike of its own and no invulnerability.
   - A press made during the passage waits for the phantom to emerge.
3. **Rear cuts (§5).** Each left click is the next rear attack, struck from behind by the game's normal melee check.
   After the fourth (PB-3) the combination is complete and the hero materializes where they stand.
4. **The window (§10).** A press within 700 ms of the last cut's hit or release event (missed or not) continues the
   combination. A press made before that event continues it too: nothing waits. With no press for 700 ms, the
   combination ends: a phantom materializes (100 ms) where it stands, and a physical hero simply stops.
5. **Dodge-cancel (§9).** A dodge at any stage:
   - Ends the attack.
   - Puts a phantom caught halfway through an enemy at the closest spot on or near its own line that is clear of every
     body.
   - Makes the hero visible, and the dodge then starts from there with its own stamina, invulnerability and lock.
   - A strike whose contact frame had passed has landed. A swing cut before it lands nothing.
   - The next attack works when the dodge allows it, and starts a new combination (PB-6).
6. **Never back (§2).** Nothing stores or returns to where a combination began. Every validated displacement moves the
   hero's own model.

## Positions and safety (§4, §13)

- **One combat entity.** The phantom is the hero's own model, so the melee check strikes from wherever it now stands.
  Nothing cosmetic strikes.
- **The probe.** Every displacement is walked a step at a time through the hero's own collision, using the same probe as
  the blink dodge (`moveWorldActor` and the feet's ground). It never goes through walls, gates, rails or terrain, off
  the ground's edge or over a ledge. Enemies are not in that collision, so the phantom passes through them.
- **Bodies.** Enemy bodies are circles measured once from each model: the mean horizontal half extent, clamped to
  0.3–2.5 m. Where a model can't be measured, the game's actor capsule (0.55 m) is used. The hero's own capsule is
  0.55 m.
- **Where the phantom emerges.**
  - It never ends inside a body.
  - Straight behind first. If that spot is blocked, the closest spot around the enemy, out to a quarter turn either
    side. If none is free, there is no passage, and the next press opens a new combination.
  - An enemy that moves during the passage is checked again where the phantom comes out.
  - The hero is checked again when they materialize.
- **Limits.**
  - One passage moves at most the reach (2 m) plus the largest body plus the clearance.
  - A body bigger than 2.5 m (a giant boss) can't be passed through.

## Files

- `src/components/game3d/combat/phantomBlade/`
  - `phantomBladeConfig.mjs`: the owner's numbers and the provisional ones (PENDING).
  - `phantomBladeCombo.mjs`: the combination's state machine (pure).
  - `phantomBladePositioning.mjs`: the sweep, the passage plan, the closest clear spot (pure).
  - `phantomBladeRuntime.mjs`: the world side (the model, the controller, the cues).
- `player/LunaDashboardPlayerController.jsx`:
  - `getWeaponComboTiming`, `interruptWeaponCombo`.
  - `setDodgeCancel`: every dodge request asks it before the busy check.
- `GameWorld3D.jsx`, small hooks:
  - Creating the runtime next to `moveWorldActor`.
  - The press in the basic strike block, the passage branch, the held press.
  - The cue, the per-frame update after the walk, the body kept unseen while travelling.
  - Death and teardown.
- `tests/game3d-phantom-blade.test.mjs`: 32 tests, each naming the spec section it checks.
- **A fix it needed in the melee check.** The PvE strike pick read the hero's yaw from `model.rotation.y`. Past about
  90° that reads the facing wrongly (three.js keeps an XYZ Euler: π, π − yaw, π), so a foe straight ahead counted as
  behind and the strike missed. This hit every melee weapon at those headings, and would have hit the rear cuts in
  about half of all directions. The pick now reads the yaw in YXZ order. The duel's `combatFacing` still sends
  `rotation.y`: that is the duel protocol, a follow-up.

## For the other sessions

- **The blink dodge.** Its branch `claude/blink-dodge-20261128` (3a717e35, rebased on main 2485cc3b) already carries
  the hook: `requestBlink` calls `if (dodgeCancel && !isDead && !isMounted) dodgeCancel();` before its busy check, the
  same call `startSpecialMove` makes on every dodge request, a swing on screen or not. `startBlinkDodge` reads
  `model.position` after `requestBlink`, so the blink starts from the resolved spot.
  - **Tested together by the blink session.**
    - A controller test fails without the line.
    - The 32 Phantom Blade tests pass.
    - Live on WebGPU with daggers: a blink in the middle of a frontal cut and one between cuts were both granted. The
      body travelled 3.5 m, the combination ended, and the next attack opened a new one.
  - **Not tried live:** a blink out of the passage through an enemy (it needs a target on the platform). The tests
    cover it.
  - **Status:** not merged yet; it waits for the owner. Main keeps the old double-tap dodges, which go through
    `startSpecialMove` and its hook.
- **The animation studio.** Its eight `pb*` segments are wired in (above).
  - The four rear clips wait for PB-7. When they come, add them as `WEAPON_COMBO_STATES.daggerPhantomRear` and to
    `PACK_ONLY_COMBO_STATES`, and return them from `phantomPackClip('rear', i)`.
  - One press lands one strike (§14 keeps weapon statistics); extra contacts in a clip are effects only.
- **The ink effects.** Every stage sends a cue (`passage-pending`, `dissolve`, `travel`, `emerge`, `materialize`,
  `materialized`, `complete`, `passage-refused`). They are recorded in `window.__gw3dPhantomCues` in development builds,
  for the effects to subscribe to.
- **The camera.** Today's follow camera follows the moved model and does not turn with the body. The 10–15% pull-back
  and the aerial and spin framing are stage 2.

## Evidence (2026-11-28)

### Tests

- **New tests.** `node --test tests/game3d-phantom-blade.test.mjs`: 32 of 32 pass.
- **Neighbours.** With `game3d-weapon-combos`, `game3d-dodge-flight-moments`, `game3d-dodge-moves` and
  `game3d-eight-way-dodge-roll-20261117`: 77 of 77 pass.
- **Full suite.** `node --test --test-reporter=tap tests/ server/game3d/tests/`, compared by failing-test name with
  clean `main` 7790c11e:
  - Main: 5036 tests, 211 fail.
  - This branch: 5066 tests, 210 fail.
  - No failure is new. The one test that fails on main only ("in a crew, a dropped member is played by the autopilot
    while the others carry on") is flaky on main.
- **Lint.** ESLint on the changed files: no errors (GameWorld3D's warnings are main's own).

### Live check, WebGPU, both bodies

- **Setup.** Run on a dev server of the branch on the 24 m platform, on both fused bodies (`fused-female-v1` and
  `fused-male-v1`). The Whisper Dagger was equipped. The target was a stationary 1.1 m box with a measured radius of
  0.55 m, standing 1.5 m in front, on the boss path so it neither moves nor hides.
- **The combination.**
  - Four frontal cuts in place.
  - The passage: dissolving, then unseen in travel, then out at exactly 1.15 m behind the target's centre (5 cm
    between bodies), facing it.
  - Four rear cuts from there, then complete, materialized where the hero stood.
  - Every press was resolved by the game's combat check (8 per combination, hits and its own misses). The passage
    press struck nothing.
- **Dodge halfway through.** The hero came out at the nearer clear spot on the phantom's line (5 cm from the body),
  materialized, and the dodge ran from there.
- **Dodge between cuts.** Materialized first, at the clearance, then the dodge.
- **Dodge, then attack.** The next attack was a new frontal cut.
- **Stopping.** Still the phantom at 650 ms; physical at 900 ms, where it stood (moved 0.4 mm).
- **Console.** No script errors. The only errors came from the local Base44 backend, which isn't configured here.
- **What the live check fixed.** Every dodge now asks the Phantom Blade hook, not only during a swing, and a phantom
  that stepped into a body's clearance materializes clear of it.

## The studio's segments (stage 2, first part)

The animation studio's eight segments (`docs/game3d/PHANTOM_BLADE_CLIPS_20261128.md`, branch
`claude/phantom-blade-clips-20261128`, merged in here) are wired into the game.

- **The state lists** (`weapons/weaponComboClips.js`):
  - `daggerPhantom`: the six frontal cuts, in the spec's order.
  - `daggerPhantomAerial` and `daggerPhantomSpin`.
  - As combo states, the controller binds them and the pack loader loads them. They are pack-only states
    (`PACK_ONLY_COMBO_STATES`), with no code-made pose.
  - A held frontal cut still turns into the dagger's charge.
- **The loader** (`weapons/weaponClipPack.mjs`) reads `hits`, every contact of a segment. `hit` stays the one that
  strikes: one press, one strike (§14 keeps weapon statistics). The others are for the effects.
- **The binder** (`weapons/weaponComboBinder.js`) hands the pack-only clips to the controller as they are. There is no
  baked clip for them to replace, so without this they would never reach the controller.
- **The runtime** gives a frontal cut its own segment when this body has the whole set. The controller swings a kind
  only when all of its states are bound. Otherwise the cut plays the hooks as before.
  - The rear cuts keep the hooks until the owner decides their facing (PB-7).
  - The aerial and the spin are bound, but no input starts them yet (PB-1).
- **Landing.** `daggerPhantom` lands at its own contact frame, like the hooks (`player/weaponRightClick.mjs`
  `BASIC_MELEE_COMBOS`), and GameWorld3D swings the cut's own kind.
- **Other players.** Their avatars bake the code-made clips only and never load the pack. A `pb*` state they are sent
  plays the hook that cut stood in for (`weapons/remoteWeaponCombos.js`, `PACK_ONLY_REMOTE_STAND_INS`), so they see
  what they saw before.

### Evidence (2026-11-28)

- **Tests.** `tests/game3d-phantom-blade-segments.test.mjs`: 6 of 6 pass. Run with the studio's
  `game3d-phantom-blade-clip-pack`, `game3d-weapon-clip-pack`, `game3d-weapon-combos`, `game3d-hold-charge`,
  `game3d-dagger-clip-pack`, the two clone combo tests and `game3d-phantom-blade`: 80 of 83 pass. The 3 failures fail
  on main too.
- **Live, WebGPU, both bodies.**
  - On both fused bodies, all eight segments bind from the pack, with the manifest's timing and `hits`.
  - Four frontal cuts played `pbCutLeftToRight`, `pbCutRightToLeft`, `pbCutRising` and `pbCutFalling`, each with its
    sweep and hit cues.
  - The passage came out 5 cm behind the target. The rear cuts played the hooks.
  - All 8 strikes of each combination were resolved by the game's combat check (hits and its own misses).
  - No script errors.

## Limits

- **Clips.** The four rear attacks play the two existing hooks until the owner answers PB-7 and the studio makes them.
- **Look.** No phantom look yet: the body is hidden only while it travels. The ink, wind and spirit effects are stage 3.
- **Not built.** The aerial attack (§6), the spin (§7) and the directional variations (§8) wait on PB-1, PB-4 and PB-5.
- **Duels.** Off there: the server owns both positions (`server/game3d/authority.mjs`), and giving it a passage rule is
  separate work.
- **Not covered.** The right-click stab and the held charge are unchanged. Neither is part of the spec's combination.
