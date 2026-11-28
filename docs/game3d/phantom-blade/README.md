# Phantom Blade: the basic dual-dagger combination (stage 1)

The owner's spec of 2026-11-28 is in [OWNER_SPEC_20261128.md](OWNER_SPEC_20261128.md); what it leaves open is in
[OWNER_REQUESTS.md](OWNER_REQUESTS.md). This branch is stage 1: the rules, the positions and the dodge-cancel, playing
the existing dagger clips. Stage 2 is the studio's clips and the dagger camera; stage 3 is the ink effects through the
ink session.

## How it plays now

With daggers in hand, outside a duel and on foot:

1. **Frontal cuts (§3).** Each left click is the next frontal cut. Four of them (PB-2) play the existing hooks,
   alternating, each fitted into the owner's 160–220 ms.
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
- **The animation studio.** Its proposed `pb*` clips replace the hooks through `phantomCutClip`: add the states to
  `WEAPON_COMBO_STATES` and the pack's authorable list. One press lands one strike (§14 keeps weapon statistics);
  extra contacts in a clip are effects only.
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

## Limits (stage 1)

- **Clips.** The six directional cuts and the four rear attacks all play the two existing hooks. §3's distinct
  animations wait for the studio's clips.
- **Look.** No phantom look yet: the body is hidden only while it travels. The ink, wind and spirit effects are stage 3.
- **Not built.** The aerial attack (§6), the spin (§7) and the directional variations (§8) wait on PB-1, PB-4 and PB-5.
- **Duels.** Off there: the server owns both positions (`server/game3d/authority.mjs`), and giving it a passage rule is
  separate work.
- **Not covered.** The right-click stab and the held charge are unchanged. Neither is part of the spec's combination.
