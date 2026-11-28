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
  missing earlier spec (Q1). The colour is also undecided (Q2).
- **Displacement and return.** In this build nothing moves the player. `dissolve`, `return` and `commit` are
  emitted for the presentation that will play them.
- **Fairness rules.** Because nothing moves, this branch keeps these unchanged:
  - the one authoritative hitbox, and what opponents see of it;
  - the dodge's stamina, its invulnerability and its lock;
  - the bow's cooldown and damage.
- **The finisher** (Q1).
- **The rapid-fire interval.** Applying it would slow the bow's current basic fire rate. That is a balance change
  (Q4).
- **Manifestation colours** (Q2).

## Hooks for the manifestation work, agreed with the blink dodge

The blink dodge (`player/game3dBlinkDodge.mjs`, branch `claude/blink-dodge-20261128`) is the dodge.

How the two fit today:
- This branch builds no dodge of its own.
- It reads the world's dodge counter (`playerDodgeSequence`), which the blink still increments. A sequence therefore
  ends on the update after any dodge, and none of the blink's lines are edited.

Proposed for when manifestations exist (sent to the hub):
1. **Dodge origin.** `startBlinkDodge` takes its start from `bowCinematic.dodgeOrigin() || model.position`. The
   player's physical position is first placed at the manifestation's validated spot, then the blink runs from there.
   That is the spec's "materialize at that manifestation's validated position and immediately perform the requested
   directional dodge".
2. **Validation.** A manifestation's spot is validated by the blink's own sweep (`planBlinkDestination` with
   `blinkStepTo`, through `moveWorldActor` and the ground under the feet). There is then one collision path for
   displacements and dodges.
3. **Reporting a manifestation.** The manifestation system reports each validated spot with
   `bowCinematic.setManifestation(position)`. The camera leans toward it, and a dodge commits there.

## Owner request record

Written in the owner directive's format (as in `docs/project-record/MISSING_INFORMATION.md`).

### MI-FS-BOW-01 The earlier spiritual manifestation archery specification

- **Project:** Fallen Sky.
- **Feature or section:** basic bow attack (left click): spiritual manifestations.
- **What has already been completed:**
  - this branch: the camera anchor, pullback and recovery, the 700 ms window, stopping, dodge cancellation, the
    finisher rule, and the table of values;
  - 19 unit tests;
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

### MI-FS-BOW-02 Manifestation colours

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

- `tests/game3d-bow-cinematic-rules.test.mjs` (10 tests) covers:
  - the table and the owner's targets;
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
