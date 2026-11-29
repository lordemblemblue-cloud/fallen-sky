# Basic bow attack: cinematic camera and continuation window (2026-11-28)

The owner asked for this "for base bow attack left click". It comes with the spec
"Fallen Sky — Basic Archery Cinematic Camera and Manifestation Rules", reproduced word for word at the end of this
file.

That spec revises an earlier "spiritual manifestation archery specification". The earlier spec is not in the
repository:
- not in any of the 580 branches on GitHub (searched `docs/` and `src/`);
- not in any commit message;
- not in the hub's notes.

Under the owner's rule to implement only complete, approved design, this branch builds only what the new spec
defines in full. Everything else is asked for in the request record below.

## What is built

| Part | Behaviour | Where |
|---|---|---|
| One table of values | Every timing, distance and share used in one frozen table, next to the owner's target ranges. Playtest values can be laid over it. | `src/components/game3d/combat/BowCinematicRules.mjs` (`BOW_CINEMATIC`, `BOW_CINEMATIC_TARGETS`) |
| Continuation window | Each basic arrow's release opens a 700 ms window. | `createBowAttackSequence` (same file) |
| Continuing | Another basic arrow inside the window advances to the next step. A press that went down inside the window also continues: while the bow is drawn, the window cannot run out. | same |
| Stopping | No attack for 700 ms ends the sequence. It emits `dissolve` (80 ms) and `return` (to the original combo position, 125 ms), then `end`. | same |
| Dodge cancellation | A dodge during a sequence commits on the next simulation update. It emits `commit` (at the manifestation's spot, or the player's own spot while none exists) and `end`. No return follows. | same |
| Finisher | Completing the standard sequence emits `complete`, `return`, then `finisher`. The length is missing, so this never happens in the game yet. | same |
| Interruptions | Death, riding, swimming, gliding or no bow in hand end the sequence at once. | same |
| Camera anchor | The pivot stays on the player's physical (hitbox) position for the whole sequence. Toward an active manifestation it leans a capped share of the way across the ground, and up a little for an aerial one. There is no lean while aiming with the right button. | `src/components/game3d/player/bowCinematicCamera.mjs` |
| Pullback | When a sequence begins, the eye eases back 15 % over 215 ms, along its own line to the pivot. | same |
| Recovery | When a sequence ends (stopped, completed, dodged or interrupted), the eye eases back to normal over 250 ms, starting from wherever it is. | same |
| Aimed camera | With the right button held (the shoulder camera), the eye moves back by 15 % of the 3 m boom, along the same view line. | `PlayerCameraSystem.jsx` |
| Hooks | Each basic arrow (never a skill's) calls `release`. Once a frame, `update` runs just before the camera. | `GameWorld3D.jsx` (5 small hooks) |

Other behaviour:
- **Aim.** The camera never turns. Mouse look, the centre reticle and every arrow's aim stay exactly as before. The
  tests check this to within 1e-6 rad.
- **Collision.** The pulled-back eye still goes through the camera's terrain and wall tests.
- **No harder cuts.** There are no dramatic angles or cuts; the spec reserves those for special abilities,
  ultimates and executions.
- **Switch.** `?bowCinematic=0` in the page URL turns the whole feature off for a comparison.
- **QA and playtests.** In the browser console, `window.__fallenSkyBowCinematic`:
  - `.describe()` gives the phase, the step, the camera's sample and the latest events;
  - `.setTuning({ camera: { distanceIncrease: 0.2 } })` changes values live.

## The values

| Value | Owner's target | Used now | Source |
|---|---|---|---|
| Spiritual disappearance | 80 ms | 80 ms | owner |
| Directional displacement | 120–180 ms | 150 ms | middle of the owner's range (Q6). Nothing is displaced yet. |
| Rapid-fire attack interval | 250–350 ms | 300 ms, **not applied** | middle of the owner's range (Q4) |
| Combo continuation window | 700 ms | 700 ms | owner |
| Camera pullback | 180–250 ms | 215 ms | middle (Q6) |
| Return displacement | 100–150 ms | 125 ms | middle (Q6) |
| Dodge cancellation | next simulation update | the first update after the dodge (`dodgeCancelDelayMs: 0`) | owner |
| Normal camera recovery | 200–300 ms | 250 ms | middle (Q6) |
| Camera distance increase | about 10–20 % | 15 % | middle (Q6) |
| Lean toward a manifestation | "subtle" | 20 % of the way, at most 0.75 m | **starting value, not the owner's** (Q6) |
| Aerial lift | "gently upward" | 30 % of the height, at most 1 m, from 1.2 m up | **starting value, not the owner's** (Q6) |
| Standard sequence length | not given | `null` (no finisher) | missing (Q1) |
| Displacement distance | not given | `null` (no displacement) | missing (Q1) |

## What is not built, and why

- **Manifestations.** What one is, how it appears and looks, where each one stands, and the aerial ones: all in the
  missing earlier spec (Q1). The colour is decided: Jade, like the bow's ink (MI-FS-BOW-02, answered).
- **Displacement and return.** In this build nothing moves the player. `dissolve`, `return` and `commit` are
  emitted for the presentation that will play them.
- **Fairness rules.** Because nothing moves, this branch keeps these unchanged:
  - the one authoritative hitbox, and what opponents see of it;
  - the dodge's stamina, its invulnerability and its lock;
  - the bow's cooldown and damage.
- **The finisher** (Q1).
- **The rapid-fire interval.** Applying it would slow the bow's current basic fire rate. That is a balance change
  (Q4).

## Hooks for the manifestation work, agreed with the blink dodge

The blink dodge (`player/game3dBlinkDodge.mjs`, branch `claude/blink-dodge-20261128`) is the dodge.

How the two fit today:
- This branch builds no dodge of its own.
- It reads the world's dodge counter (`playerDodgeSequence`). The blink session confirmed that the counter goes up
  by one for each granted blink and never for a refused one. A sequence therefore ends on the update after any
  dodge, and none of the blink's lines are edited.

Agreed with the blink-dodge session (through the hub, 2026-11-28) for when manifestations exist:
1. **Dodge origin: a general provider registry, not a bow-only line.**
   - The blink module (`player/game3dBlinkDodge.mjs`) gets `createBlinkOriginProviders()`:
     - `add(fn)` registers a provider and returns its remover;
     - `resolve(bodyPosition)` returns the first provider's finite `{ x, y, z }`, or else the body's own position.
   - `startBlinkDodge` reads it once, before its sweep. When a provider answers, the hero is placed there first and
     the blink runs from there. That is the spec's "materialize at that manifestation's validated position and
     immediately perform the requested directional dodge".
   - The bow's provider is `() => bowCinematic.dodgeOrigin()`, which returns `null` while no manifestation is
     active.
   - **Who builds it.** The registry is not built yet. When the bow's manifestations are ready, the bow session tells
     the hub; the blink session then adds the registry and moves the afterimage to the provided origin in one go,
     so only one session ever edits `startBlinkDodge`. If the blink session is not running then, the bow session may
     add exactly this shape itself.
   - **Or the Phantom Blade's way.** The Phantom Blade daggers (branch `claude/phantom-blade-20261128`) do not use
     the registry. Their controller hook `setDodgeCancel(fn)` cancels the attack, resolves the phantom's validated
     spot and places the hero there before any dodge; the blink needs one line for it in `requestBlink`. The bow
     could use the same kind of hook instead. The choice is made, and told to the hub, once the bow's manifestations
     exist.
   - **The bow is not ready.** It has no manifestations until the earlier spec arrives (MI-FS-BOW-01).
2. **Validating a spot: the blink's own sweep, so displacements and dodges share one collision path.**
   - Call `planBlinkDestination({ from, dir, distance, stepTo: blinkStepTo, maxStepUp, maxStepDown })`, sweeping
     from the hero toward the manifestation's spot with `distance` set to the gap.
   - It returns `{ x, y, z, travelled, blocked }`; `blocked === null` means the whole run is clear.
   - `planBlinkDestination` is a pure export. `blinkStepTo` is the world's closure over `moveWorldActor` and the
     ground under the feet.
   - The sweep has no enemy collision (`moveWorldActor` never had any): a displacement may pass through enemies, but
     never through world geometry.
3. **Reporting a manifestation.** The manifestation system reports each validated spot with
   `bowCinematic.setManifestation(position)`. The camera leans toward it, and a dodge commits there.

The blink exists only on branch `claude/blink-dodge-20261128` until the owner merges it. Main still has the
double-tap dodges, which also increment `playerDodgeSequence`.

## Owner request record

Written in the owner directive's format (as in `docs/project-record/MISSING_INFORMATION.md`).

### MI-FS-BOW-01 The earlier spiritual manifestation archery specification

**Update, 2026-11-29: built.** The owner defined the manifestation in their own words and answered four questions
(where, how many, how far, the finisher). It is built in `docs/game3d/BOW_SPIRIT_20261128.md`. Only `aerial` stays
open here; the spirits' places and the finisher's damage are MI-FS-BOW-04 and MI-FS-BOW-05 there.

**Update, 2026-11-28.** Asked which bow combinations they meant, the owner answered "Manifestation sequence".
- The bow's combinations are therefore this sequence, and the older `bowCombo1–3` stays retired.
- The spec is still missing, and the hub has asked for it again.
- The integration points are ready, with no invented content
  (`docs/game3d/BOW_DIRECTIONAL_20261128.md`, branch `claude/bow-directional-combos-20261128`):
  - empty slots in `BOW_MANIFESTATION_SPEC` for `form`, `placements`, `aerial`, `finisher` and `displaces`;
  - `bowManifestationGaps()`;
  - the presenter hook `onSequenceEvent`;
  - the existing `setManifestation` and `dodgeOrigin`.

- **Project:** Fallen Sky.
- **Feature or section:** basic bow attack (left click): spiritual manifestations, which are the bow's combinations
  (owner, 2026-11-28).
- **What has already been completed:**
  - this branch: the camera anchor, pullback and recovery, the 700 ms window, stopping, dodge cancellation, the
    finisher rule, and the table of values;
  - 20 unit tests;
  - the search for the earlier spec described at the top of this file.
- **What information is missing:** the earlier "spiritual manifestation archery specification" that the 2026-11-28
  rules revise.
- **Why this information is required:** the new rules say what happens around manifestations but not what they
  are. The owner's rule forbids inventing mechanics or timings.
- **Specific questions that must be answered:**
  1. What is a spiritual manifestation? For example, a spirit form of the archer that fires the arrow, or a
     projection beside them.
  2. How many shots make the standard attack sequence?
  3. Where does each manifestation appear: the direction and distance from the original combo position, per shot,
     and whether the aim or the camera changes it?
  4. When is a manifestation aerial, and how does it get there?
  5. What is the finishing attack: its motion, damage, range and effects?
  6. What does "directional displacement" (120–180 ms) move: the spirit, the visible body, or both? Does the
     "spiritual disappearance" (80 ms) happen when a manifestation appears, when it dissolves, or both?
- **Required files or assets:** the spec's text (paste it, or say which conversation holds it), and any sketches or
  references for the manifestations and the finisher.
- **Other systems affected:**
  - the blink dodge (dodge origin);
  - the ink effects (manifestation colours);
  - the animation studio (manifestation poses, the finisher);
  - remote players and PvP (what opponents see);
  - combat (the finisher's damage).
- **Work that can continue without this information:** everything in this branch. The blink dodge and the ink
  effects continue in their own sessions.

### MI-FS-BOW-02 Manifestation colours: ANSWERED

**Answer (owner, 2026-11-28, asked by the hub): "Jade like the ink".**
- The manifestations take the bow's Jade from the ink effects, in place of the spec's "crimson energy".
- The rest of the art direction stands: blue and white cutting wind, Sumi-e splashes, luminous arrow trails.
- Recorded in code as `BOW_MANIFESTATION_ART` (`combat/BowCinematicRules.mjs`). Nothing draws a manifestation yet
  (MI-FS-BOW-01).

The request as it was asked:

- **Project:** Fallen Sky.
- **Feature or section:** the basic bow attack's manifestations and arrow trails.
- **What has already been completed:** in the ink-effects session the owner chose Jade for the bow's ink (dagger
  Azure, sword Crimson).
- **What information is missing:** which colour the manifestations use.
- **Why this information is required:** the new spec's art direction names "crimson energy" and "blue and white
  cutting wind", which differs from the bow's Jade ink.
- **Specific questions that must be answered:** should the bow's manifestations be Crimson, with blue and white
  wind, as the spec says, or Jade like the bow's ink?
- **Required files or assets:** none.
- **Other systems affected:** the ink effects (`vfx/sumiInk/**`) and the bow's spirit-bird arrow effect.
- **Work that can continue without this information:** all of this branch, since it has no visuals.

### MI-FS-BOW-03 Smaller decisions in the new rules

- **Project:** Fallen Sky.
- **Feature or section:** the basic bow attack's sequence, as built in this branch.
- **What has already been completed:** each question below is built the way described, where that was possible,
  and can be changed in the table or in a few lines.
- **What information is missing:** the owner's choice on each point.
- **Why this information is required:** each point is open in the new rules, and each changes how the feature
  plays.
- **Specific questions that must be answered:**
  - **Q3. Hitbox position.** During a manifestation, where are the visible body and the one authoritative hitbox:
    at the original combo position, or at the manifestation? This decides how opponents are shown the hitbox.
  - **Q4. Rapid-fire interval.** Does the 250–350 ms interval replace the bow's current basic pace? Today that is a
    0.2 s cooldown divided by attack speed, and a tap shot reaches its cancel point at 0.22 s, so applying it would
    make the basic bow slower. Or is it the pace at which manifestations fire? It is not applied until you say.
  - **Q5. Walking.** Can the player walk during a sequence, as the bow allows today? If so, does the original combo
    position move with them? Built: the camera's anchor is the physical body, which walks, and nothing is ever
    pulled back to where the sequence began.
  - **Q6. Starting values.** Inside each range the middle is used: 215, 250, 125, 150 and 300 ms, and 15 %. The
    lean (20 % of the way, at most 0.75 m) and the aerial lift (30 % of the height above 1.2 m, at most 1 m) are
    starting values with no number from you. Keep them, or give values?
  - **Q7. What counts as continuing.** Built: an arrow released inside the window, or a press that went down inside
    it and is still held to draw. The step advances on each arrow's release. Is that right?
  - **Q8. Clicks during the finisher's return.** Built: they wait. Alternatively, a click could start a new sequence.
    This only matters once the finisher exists.
  - **Q9. Riding.** Built: no cinematic camera while riding. Is that right?
- **Required files or assets:** none.
- **Other systems affected:** the bow's fire rate (Q4) and PvP presentation (Q3).
- **Work that can continue without this information:** everything built here.

## Tests

- `tests/game3d-bow-cinematic-rules.test.mjs` (11 tests) covers:
  - the table and the owner's targets, and the owner's Jade answer;
  - playtest overrides;
  - continuing, held draws, stopping, dodge cancellation (including a configured delay), the finisher,
    interruptions and the anchor.
- `tests/game3d-bow-cinematic-camera.test.mjs` (9 tests) covers:
  - the pullback and recovery timing, with no jump when a sequence ends mid-pullback;
  - the capped lean and the aerial lift;
  - a committed dodge handing over the camera;
  - the view direction kept exactly;
  - the real `PlayerCameraSystem` bundled with esbuild: 15 % out and back, the aim unchanged, the shoulder camera,
    the off switch;
  - the world's hooks.

## Verification (2026-11-28)

**Full suite,** `node --test --test-reporter=tap tests/ server/game3d/tests/`, compared by failing-test name:

| | Tests | Fail |
|---|---|---|
| Clean main 9f5a0c5e | 5036 | 210 |
| This branch | 5055 (the new tests) | 211 |

- **The one extra failure** is "41.0 aggregate deadline stops a late SECOND verifier and closes candidate", in
  `server/game3d/tests/combat413.recoveryContinuity.test.mjs`.
  - That file is unchanged here.
  - Alone it passes 3 of 3 on both trees, so it is a timing flake under full-suite load.
- **No other test fails on the branch** that passes on main.
- **The existing bow and camera test files** fail the same 6 tests by name on both trees.

**ESLint** on the changed files: 0 errors. The 35 warnings are main's own, in `GameWorld3D.jsx`.

**Live check.**
- **Setup.**
  - Own Vite server on 127.0.0.1, `/gameview`, the 24 m platform.
  - The browser pane was hidden, so the game ran on a MessageChannel frame pump at about 57 fps; audio was muted.
  - Each body was a new local character with the bow equipped.
- **Inputs.**
  - Three left-click taps 400 ms apart.
  - A pause.
  - A fourth tap, then a double-tap D dodge.
- **Results.** The normal camera reach is 3.4648 m on both bodies.

| | Eve, WebGPU | Adam (`fused-male-v1`), WebGPU |
|---|---|---|
| Sequence | begin, advance, advance | begin, advance, advance |
| Pullback reached 1.15× | 251 ms after the first arrow | 270 ms after the first arrow |
| Held during the sequence | 1.148–1.150× | 1.150× |
| Window ran out (`dissolve` + `return`) | 706 ms after the last arrow | 714 ms after the last arrow |
| `end: stopped` | 128 ms later | 131 ms later |
| Back to 1.0× | 255 ms after the stop | 260 ms after the stop |
| View direction turned | 0° | 0° |
| Dodge | `commit` + `end: dodge` on the first frame after the second D (2.95 m moved); recovered in 255 ms | the same (2.98 m moved); recovered in 256 ms |

Reading the results:
- The 215 ms ease starts on the frame after the arrow, and the pump's frames ran 16–40 ms, which explains the
  extra time to reach 1.15×.
- The arrows, damage and the dodge's stamina were the game's own throughout.

**WebGL fallback** (`?renderer=webgl`, Adam):
- The world loaded with no page errors.
- One tap pulled the camera to 1.15×, and it returned to 1.0× after the window.
- The saved renderer choice (`fallen_sky_renderer_v1`) was removed afterwards.

**Not checked:**
- PvP (the duel path's `release` is source-checked only);
- touch and gamepad attacks;
- the armoured bodies;
- a visible pane at full frame rate.

## Undo

Take out the five `bowCinematic` hooks in `GameWorld3D.jsx` and the three lines in `PlayerCameraSystem.jsx`. The two
new modules then do nothing. For a quick test, `?bowCinematic=0` turns everything off.

## Source: the owner's spec, word for word (pasted 2026-11-28)

> Fallen Sky — Basic Archery Cinematic Camera and Manifestation Rules
> Revise the existing spiritual manifestation archery specification. The following requirements supersede previous conflicting camera and materialization instructions.
> Camera behavior
> Do not aggressively follow every spiritual manifestation.
> Maintain the original combo position as the primary camera anchor throughout the basic bow attack sequence.
> When the manifestation sequence begins, smoothly increase the camera distance by approximately 10–20%, allowing the player to see the surrounding combat area, enemy movements, spiritual projections, projectile trails, and Sumi-e visual effects.
> Allow subtle directional camera tracking toward active manifestations without fully transferring camera ownership.
> Preserve manual camera rotation, aiming, target visibility, and environmental awareness.
> For aerial manifestations, gently adjust the camera upward without completely abandoning the original camera anchor.
> Attack continuation and cancellation
> Maintain a configurable 700-millisecond continuation window following each arrow release.
> If the player continues attacking, advance to the next spiritual manifestation.
> If the player stops attacking without dodging, dissolve the manifestation and return the physical character to the original combo position.
> If the player dodges from an active manifestation, materialize at that manifestation's validated position and immediately perform the requested directional dodge.
> Dodging commits the player's physical position to the new location.
> Only transfer full camera tracking to the manifestation location when the player commits to a valid dodge.
> If the player completes the entire standard attack sequence, return to the original combo position and perform the finishing attack.
> Initial timing targets
> * Spiritual disappearance: 80 milliseconds.
> * Directional displacement: 120–180 milliseconds.
> * Rapid-fire attack interval: 250–350 milliseconds.
> * Combo continuation window: 700 milliseconds.
> * Camera pullback: 180–250 milliseconds.
> * Return displacement: 100–150 milliseconds.
> * Dodge cancellation: next available simulation update.
> * Normal camera recovery: 200–300 milliseconds.
> Combat fairness
> Maintain existing dodge resources and restrictions.
> Basic manifestation attacks must not provide unlimited permanent repositioning or automatic invulnerability.
> Maintain one authoritative player hitbox and clearly communicate its position to opponents. Validate all displacement and dodge destinations against collision geometry.
> Artistic direction
> Combine Devil May Cry-inspired cinematic combat with Fallen Sky's original Sumi-e splash painting effects, crimson energy, blue and white cutting wind, spiritual embodiments, and luminous arrow trails.
> The camera should make the player feel as though they are witnessing their own cinematic combat choreography while maintaining complete control.
> Reserve more aggressive camera movement and dramatic cinematic angles for special abilities, ultimates, and executions.
> All camera distances, transition speeds, displacement distances, and animation timings must remain configurable for playtesting.

The "Devil May Cry-inspired" line is taken as the feel of cinematic combat only. No names, moves, art or camera shots
from that game are used.
