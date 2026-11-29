# The bow's spirit manifestation attack (2026-11-28)

This is the basic bow attack (left click) as the owner defined it, built on the merged camera, 700 ms window, dodge
cancellation and timing table (`docs/game3d/BOW_CINEMATIC_20261128.md`) and on the bow fixes in
`docs/game3d/BOW_DIRECTIONAL_20261128.md`.

## The owner's definition

The words, as the hub relayed them (speech-to-text: "goal" = bow, "omnic" = omnidirectional): "Did you create the
basic goal attack, which would be the omnic system where you would attack, vanish, create the virtual effect to have a
spiritual version of yourself appear left, right, backwards, forward, etc.?"

| Question | The owner's answer |
|---|---|
| Where does the spirit appear on each shot? | **"Around the target"** ("It circles the target, appearing on a new side each shot.") |
| How many shots before the finisher? | **"3 shots"** |
| How far? ("How far from your body should the spirit appear?") | **"About 3.5 m"** ("The same distance as the blink dodge.") |
| The finisher | **"All spirits fire at once"** ("Every spirit reappears around you and they all release together.") |
| The colour (asked earlier) | **"Jade like the ink"** |
| The combinations (asked earlier) | **"Manifestation sequence"**: `bowCombo1–3` stays retired |
| MI-FS-BOW-04 (a), 2026-11-29: "when the enemy is far away, where should the 3.5 m be measured?" | **"From me (Recommended)"**, whose option read: "Each spirit appears 3.5 m from you on a new side (left, then right, then behind) and shoots at the enemy. The finisher gathers all three around you." Owner-approved; it matches the build (`around: 'hero'`). |
| MI-FS-BOW-04 (b), 2026-11-29: "what should happen when there's no target (nothing locked on, nothing under the crosshair)?" | **"Ring toward crosshair (Recommended)"**, whose option read: "The same ring of spirits around you, turned to face where your crosshair points, with arrows flying to the crosshair's aim point." Owner-approved; it matches the build (`noTarget: 'aim'`). |

The owner's revision spec still applies as written (camera, 700 ms window, dodge cancellation, timing targets,
fairness), except where the hop combo below replaces it.

## The hop combo (owner, 2026-11-29): the default

The owner's words (relayed by the hub; the jump and hover parts went to the studio): "we need to add way more to it
because it's too bland. It's just simply dodging, it's just using dodge animations to compensate for the combo. We need
to add more to it, like for example, a 360. So we got up, right, up, left, etc. ... if the person can jump, and let's
say they'll end up at a 90 degrees angle from the right or left, back right or left. I'll say back, upper right, left,
like you climbing up a ladder backwards or something like that. It's kind of like a combo that can go around the enemy
doing lots of damage, but the camera will follow you as well. So it's not a true 360, it's just pretty much you move
around the enemy, and it makes it feel high pace and high speed combat. So I want you to integrate that to the actual
basic combo process as well." Asked who moves: **"Me and my spirits"**, "You move around and up the enemy, and spirit
versions of you appear along the way and shoot too."

The latest instruction wins, and the compatible earlier answers stay: Jade, about 3.5 m steps from you, the ring toward
the crosshair with no target, and the finisher where all spirits fire at once. **For this combo, the revision spec's
anchored camera and its return to the original combo position are replaced: the hero moves and the camera follows.**

What a player sees, click by click (`hop.enabled: true`, the default):

1. **Each left click inside the 700 ms window** hops the hero about 3.5 m: first back, then right, then left of the line
   toward the target (a lock-on or what the reticle covers; with no target, toward the crosshair's aim point).
   - A hop takes the owner's directional displacement time (150 ms). Its path is the hero's own collision walked toward
     its end (the blink's sweep: walls, the map's edge, ledges), on the ground under the hero even when they are in the
     air. It is also kept out of enemy bodies.
   - Input movement waits during a hop, as during a blink. The body stays visible and keeps its one hitbox, which moves
     with it. The camera follows (the 15 % pullback still applies; there is no lean toward a spirit).
   - Each frame of a hop moves the hero through the world's own mover (`moveWorldActor`). That applies the walls, rails
     and ground edges, and in the jump's air the studio's reach rule (`player/jumpHover.mjs` `jumpMoveBlocked`), so three
     full-height hops never land on a roof, a bridge or a ledge the game keeps out of reach; such a move is taken back.
2. **A Jade spirit stays where the hop started**, in the hero's live pose, so it draws and looses with them. On the shot's
   release frame two arrows leave: the hero's from the hero, and the spirit's from the spirit, with its Jade flick. Each
   re-picks its target from where it leaves. Then that spirit lets go.
3. **The third hop spins the body once around** (the owner's "Spin on the last hop": "One full body spin during the final
   hop, before the finisher"), eased over 300 ms, toward the left. The spin is laid on top of the world's aim facing each
   frame and taken off before the next facing step, so it ends exactly on the facing it began from.
4. **After the third arrow** every spirit reappears around the hero, wherever the hops took them (floating at the hero's
   height in the air), and after 150 ms they loose together: the finisher.
5. **No click for 700 ms**: the last spirit dissolves; the hero stays where they are (nothing returns).
6. **A dodge during the combo** stops a hop in flight where the hero is, ends a spin on the body's facing, cuts the shot,
   lets the spirits go, and dodges from there.

Arrows per three-click sequence: 2 + 2 + 2, then 3 together (9; each a basic arrow through the existing authority, a
spirit's uncharged).

**The rising part comes from the studio's hook** (on its branch since `a624fd89`; checked live merged with this one, see
the results below). Each hop rises a full high jump (the owner's "Full high jump", "About
3.2 m per hop (the new 4x jump)": 3.24 m, `hop.riseMeters`, which the owner may tune after playing). Three quick hops
can climb about 3 × 3.24 m. The ceiling checks are the jump physics' own, and the camera follows the body up. The owner
chose no fall damage ("No, keep none"), so the high finish needs nothing beyond the hover. Until the studio's clips land,
the hub's placeholders are the AN-05 jump clips, which the jump physics plays under the bow shot once it lifts the
hero. "Rising like climbing a ladder backwards" needs the jump physics to lift the hero. The controller writes the hero's height every frame (`ground + jumpOffset`), and `requestJump` refuses in the
air, so the bow code cannot lift them itself. The hook asked of the studio through the hub is
`playerAnim.launchBowHop({ rise })`: the airborne phase from the ground or mid-air, rising `rise` metres under the
jump's own gravity and ceiling checks, with no take-off clip over a bow shot. The read-only air state it offered also
helps. The world calls the hook when it exists, and the hop then carries x and z only. Until then the hops stay on the
ground. A hop that starts in the air (after a jump) keeps the hero's height.

**Not built yet:**
- unique animations: the aerial shot, the rising hops and a spin, from the animation pipeline (asked of the studio
  through the hub); the hop plays the bow shot over the hero's current pose;
- shots while hovering: the studio's hover state and the bow's air shots meet on its branch.

The 2026-11-28 spirit manifestation is one value away (`hop.enabled: false`) and is described next.

## The spirit manifestation (2026-11-28; `hop.enabled: false`)

The order of events for one three-shot sequence:

1. **First left click.** The body vanishes into ink where it stands (the blink dodge's afterimage). A brush stroke
   (the blink's trail) carries the eye to the side over 150 ms, and a Jade spirit of the hero appears 3.5 m away, on
   the target's left.
   - The spirit is the hero's own body drawn again: the same pose live, turned to face the target.
   - Its look is the blink's ink-and-glass material: jade and azurite over ink, with a glass glint.
   - The spirit looses the arrow on the shot's release frame, with a Jade ink flick at its bow. The arrow and its
     luminous trace fly from the spirit to the reticle's target, and the ink splash lands on impact.
   - The release frame comes 130–180 ms after the click, so the spirit is 85–100 % materialized when it looses.
2. **Second click within 700 ms.** That spirit dissolves (80 ms) and a new one appears on the right. On the third
   click, one appears ahead, between the hero and the target. The camera stays anchored at the body's spot: 15 %
   pullback, a capped lean toward each spirit, no handover.
3. **After the third arrow.** The third spirit dissolves and a stroke returns to the body's spot (125 ms), where the
   hero reappears. All three spirits then reappear around the hero in the last arrow's release pose, and after 150 ms
   they loose together: three arrows, each through the same authority as a basic arrow.
4. **No click for 700 ms.** The spirit dissolves, a stroke returns to the body's spot, and the hero reappears there
   after 125 ms.
5. **A dodge (double-tap) while a spirit stands.** The hero materializes at the spirit's spot, the shot under way is
   cut, and the blink dodge starts from there in the direction asked. The camera's full tracking goes with the hero.
   This is the only way the sequence moves the hero.

## Fairness, as the revision spec requires

- **One combat entity.** The body carries the one authoritative hitbox, and what other players see is the body.
  - The hop combo: the body itself hops (the owner's "Me and my spirits"), with its hitbox, on paths its own collision
    allows. It is never hidden and never invulnerable during a hop.
  - The 2026-11-28 mode: the body stays at the original combo position, where enemies attack it and other players see
    it, and the network position never moves.
- **The spirits are cosmetic.** They have no hitbox, no collider and no raycast target, and grant no invulnerability.
  In the 2026-11-28 mode the body is only unseen locally.
- **No free repositioning.** The hop combo moves the hero only along its own validated hops, at most 3.5 m a shot, no
  faster than the rapid-fire interval. In the 2026-11-28 mode only a committed dodge moves the hero, using the dodge's
  own stamina, lock and invulnerability. Its start (the spirit's spot) is validated, and so is its landing (the blink's
  own sweep).
- **Every spirit spot is validated.**
  - The hero's own collision is walked from the body toward the spot (`planBlinkDestination` with the world's
    `blinkStepTo`: walls, trunks, rails, ledges and the ground's edge).
  - The spot is kept out of every enemy body (Phantom Blade's `resolveClearSpot`).
- **Arrows use the existing authority.**
  - Target selection (`selectCameraBowTarget` from the spirit's spot: range and line of fire from there), the hit,
    crit, defense and damage resolution, kills and XP are the same code as a basic arrow.
  - The finisher's arrows are uncharged basic arrows, three of them. They cost no stamina, and their damage is three
    normal arrows' worth (owner, MI-FS-BOW-05: "Three arrows' worth").
- **The owner's rapid-fire interval** (250–350 ms, 300 used) now applies, to manifestation shots only. The next spirit
  shot comes no sooner than 300 ms after the previous one, through the attack cooldown. Outside a sequence the bow's
  0.2 s cooldown is unchanged.
- **Where it is off:** duels, riding, swimming, gliding, death and other weapons. A sequence under way ends at once
  there, and the body shows.

## The values (one table: `combat/BowCinematicRules.mjs`)

| Value | Used | Source |
|---|---|---|
| Shots before the finisher | 3 | owner |
| Distance | 3.5 m | owner (the blink dodge's `BLINK_DODGE.distance`) |
| Sides, shot by shot (the 2026-11-28 mode) | left, right, ahead (90°, −90°, 0° from the line to the target) | owner, MI-FS-BOW-04 (c): "Ahead of me (Recommended)" |
| What the ring circles | the hero | owner, MI-FS-BOW-04 (a): "From me (Recommended)" |
| No target | the ring turns to the reticle's aim point | owner, MI-FS-BOW-04 (b): "Ring toward crosshair (Recommended)" |
| Finisher | every spirit around the hero, one volley, three normal arrows' worth | owner; MI-FS-BOW-05: "Three arrows' worth" |
| Spiritual disappearance / displacement / return | 80 / 150 / 125 ms | owner's ranges (middle) |
| Rapid-fire interval | 300 ms | owner's range (middle) |
| Window, camera pullback / recovery, lean | 700 ms, 15 % over 215 ms / 250 ms, 20 % at most 0.75 m | as merged |
| The hop combo (`hop`) | on | owner, 2026-11-29 |
| A hop's length and time | 3.5 m in 150 ms | "about 3.5 m steps from you"; the owner's directional displacement |
| Hops, one by one | back, up-right, up-left (180°, −90°, 90° from the line to the target) | owner, MI-FS-BOW-06 (a): "Back, up-right, up-left (Recommended)" |
| A hop's rise | 3.24 m (a full high jump), through the studio's hook | owner, MI-FS-BOW-06 (b): "Full high jump" |
| The last hop's spin | one full turn (360°) over 300 ms, toward the side the last hop travels (up-left: left, counter-clockwise seen from above; a straight hop turns left) | owner, MI-FS-BOW-06 (c): "Spin on the last hop"; **the 300 ms and the direction are defaults** (the direction is the hub's suggestion; `spinDeg: -360` turns against the travel side) |
| A spirit along each hop, shooting with the hero | on; each arrow one basic arrow's damage | owner, MI-FS-BOW-06 (d) and (e): "Spirits shoot too (Recommended)" |
| A hop's cost | none, like the basic shot | default, MI-FS-BOW-06 (f) (not asked) |

**Why ahead and not behind.** 3.5 m straight behind the hero is where the shoulder camera stands. Measured live, that
spirit was 0.6–1.0 m from the lens: a blur across the corner of the view, never a spirit loosing an arrow. Straight
back is one value away (`bearingsDeg: [90, -90, 180]`).

Every value can be changed live in the browser console, for example
`window.__fallenSkyBowCinematic.setTuning({ manifestation: { around: 'target' } })`.

## Files

- **`combat/BowCinematicRules.mjs`.**
  - The owner's values and the `manifestation` section; `BOW_MANIFESTATION_SPEC` filled in (only `aerial` is still
    open).
  - The sequence's new `shot()`: a step begins with the shot, before its arrow; completion counts arrows loosed, so
    overlapping shots never skip a step; a shot cut short stops holding the sequence after the window.
- **`combat/bowManifestation.mjs`:** where each spirit stands, and their validation through injected probes (pure).
- **`combat/bowHopCombo.mjs`:** where each hop of the hero ends (`planBowHop`) and the hop in flight
  (`createBowHopFlight`, eased like the blink's) (pure).
- **`player/bowManifestationRuntime.mjs`:** the runtime for both modes: planShot, the hops and the spirit along each,
  the 2026-11-28 vanish and return, the finisher's volley, the dodge cancel, the ink.
- **`vfx/Game3DBowSpiritVfx.mjs`:** the spirits.
  - Ghosts share the hero's geometry and use their own skeletons, whose bone matrices are the hero's moved to the
    spot.
  - Both skin bindings are handled: attached (the fused bodies) and detached. A test checks every vertex against the
    skinning shader's own formula.
  - Three slots, made and drawn unseen when the hero loads, so their shaders exist before the first shot.
- **`player/bowCinematicCamera.mjs`:** `shot()` and `frame()` on the facade.
- **`GameWorld3D.jsx`:**
  - the spirit planned for each basic PvE bow shot before the cooldown;
  - the arrow's origin and the re-aim inside the strike, and the finisher's volley through the same strike;
  - bind, release, update and dispose.
- **Touch points in other sessions' code** (approved by the hub, 2026-11-29):
  - the blink VFX module: two exports, `createBlinkAfterimageMaterial` and `isBlinkGhostable`;
  - the dodge-cancel chain `phantomBlade.cancelForDodge() || bowSpirit.cancelForDodge()`. It is registered after the
    spirits are bound and replaces main's Phantom Blade line, which stays as it was. That way the studio's jump and
    hover branch, which adds a line beside main's, merges with this one without a conflict (checked with
    `git merge-tree`);
  - the model-visibility line;
  - the ink cue line: while a spirit looses, its flick is drawn at the spirit.
  - The tests that pin those lines were widened accordingly: `game3d-phantom-blade`, `game3d-hold-charge` and
    `game3d-sumi-ink-hooks` (one optional group in its `const inked = …` pattern).
- **The hop combo's lines in `GameWorld3D.jsx`'s movement step** (bow lines; the studio's claim covers only the jump,
  fall, ceiling, reach and hover lines):
  - right after the blink's step, the hop's step (`bowSpirit.stepHop(delta)`: x and z, y only for a ground hop);
  - `!bowSpirit.hopping()` in `canMove`, beside `!blinkDodge.isActive()`;
  - the runtime's `launchHop` calls `playerAnim.launchBowHop` when the studio's branch provides it.
- **The release streak's two emit lines** (both attack paths) ask `BOW_SHOT_VISUALS.releaseStreak` for a bow.

**A fix to the merged release-frame arrow (PR 604).** A delayed bow arrow now re-picks its target from where and when
it leaves. A target picked at the press could have died before the release frame, and the kill block (it runs on
`hp <= 0`) would then have credited the kill and its XP a second time. `tests/game3d-bow-release-repick.test.mjs` pins
it: a target that dies between the press and the release frame is not struck again, so no second kill and no XP.

## The bow cleanup (owner, 2026-11-29)

The owner's words: "we gotta take out that line that shoots from the actual bow. I believe it's a red line. It's not
anything that you done. It was something that was already there before." And: "when you're shooting with the bow,
there's some weird animation that occurs by the bow itself, like a white animation, whatever it is, that needs to be
removed as well." Both were in main before this work. Both are now off for the player, in one table
(`BOW_SHOT_VISUALS` in `vfx/Game3DBowSpiritBird.mjs`):

| What the owner saw | What it was | Now |
|---|---|---|
| The red line from the bow | The shot trace in `vfx/Game3DBowSpiritBird.mjs`: a straight line from the bow to the hit point, with a thin shaft along it. It was gold in flight, then green on a hit and **red on a miss**, held for 1.2 s. The code called it "the debug path". | `trace: false`: neither is created. |
| The white effect at the bow | `vfx/CombatWeaponTrails.jsx`'s ranged release (`AXERangedRelease`): a 1.1 m light-blue line with a **white** glow line at the bow hand for 0.13 s. The attack code emitted it on every bow shot, because only swords and daggers were left out of the swing trail. | `releaseStreak: false`: both attack paths skip it for a bow. |

The arrow itself (the spirit falcon along the shot), its impact splash, the reticle and its HIT / MISS readout are
unchanged. `tests/game3d-bow-shot-visuals.test.mjs` covers the defaults. The older trace tests switch the trace on
explicitly (`showTrace: true`).

## Verification (2026-11-29)

- **Unit tests.** `tests/game3d-bow-spirit.test.mjs` (11 tests) and the touched bow, Phantom Blade, hold-charge and
  ink test files: 88 of 88 pass.
- **Full suite.** Compared with main e24d5cf5 by failing-test name: the same failures, none new.
- **ESLint** on every changed file: 0 errors. The 35 warnings in `GameWorld3D.jsx` are main's own.
- **Live, on the dev server (WebGPU), both bodies.**
  - Three taps 400 ms apart: arrows 241–253, 594–605 and 991–1003 ms after the first press. The finisher's three
    arrows leave together at 1280–1289 ms.
  - Each spirit stood 3.5 m out on its side. Once it had appeared, its drawn hips were within 1 cm of its spot.
  - The body stayed hidden from the first press to the finisher and never moved.
  - Stopping: the spirit dissolved 700 ms after its arrow, and the body showed 125 ms later where it stood.
  - Dodging from a spirit: the hero appeared on the spirit's spot and the blink went on from there (7.0 m from the
    start in all).
- **The WebGL fallback** (`?renderer=webgl`): the same sequence and timings, no errors. The stored renderer choice was
  cleared afterwards.
- **Production build** (`vite build`, then `vite preview`), WebGPU, both bodies: the same results with the sides left,
  right, ahead. Ahead stood in the middle of the view, about 7 m from the camera. A still shows it as a Jade glass
  figure with the blue cutting wind.
- **The console** had nothing from this work: no shader or WGSL errors, no uncaught errors.

### The hop combo and the cleanup, live (2026-11-29)

Run in my own background tab, never the one the owner used. Each run: three taps 400 ms apart, one tap left alone,
and one tap followed by a double-tapped A.

| | Dev server, WebGPU, Eve | Dev server, WebGPU, Adam | Production build, WebGPU, Adam | Production build, WebGPU, Eve |
|---|---|---|---|---|
| Hops (each 3.5 m) | back, right, left | back, right, left | back, right, left | back, right, left |
| Arrows | +2, +2, +2, +3 = 9 | 9 | 9 | 9 |
| Camera to hero | 3.13–4.14 m (follows) | 3.25–4.14 m | 3.32–4.15 m | 3.12–4.14 m |
| Body hidden | never | never | never | never |
| Stop | spirit gone, hero stays at the hop's end | same | same | same |
| Dodge mid-hop | hop cut, blink from there (3.66 m) | — | 3.63 m | 3.63 m |
| Trace lines / release streaks drawn | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Console errors | none | none | none | none |

Without the studio's lift hook the hops stayed on the ground (rise 0), as designed. During a hop the controller played
bowDraw, then bowQuick, over the hero's standing pose: it reads as a fast glide until the lift and the new clips exist.

**The owner's answers, live (2026-11-29).** The same three taps on the dev server and on a production build (WebGPU,
both bodies) gave 9 arrows each time. The third hop turned the body one full turn toward the left in about 290 ms:
- dev Eve 875–1173 ms, dev Adam 866–1151 ms;
- production Adam 865–1154 ms, production Eve 875–1160 ms.

Each spin ended on the aim facing, 5.4° off the camera line, which is the shoulder offset, as before the spin. There
were no trace lines, no release streaks and no console errors. The 3.24 m rise is not seen yet: it waits for the
studio's hook.

**With the studio's hook, live (2026-11-29).** The studio's branch (`claude/high-jump-hover-20261129` at `a624fd89`) added
`playerAnim.launchBowHop({ rise })` and the air state. In a throwaway local merge of this branch with it (a clean
merge, never pushed), the same three taps on the dev server (WebGPU) gave this on each body:

| | Eve | Adam |
|---|---|---|
| Arrows (pairs, then the volley), and their height | 9: 1.4 m, 4.0 m, 6.9 m, then 8.6 m | 9: 1.0 m, 3.7 m, 6.6 m, then 8.3 m |
| Highest point | 8.87 m at 1.45 s | 8.53 m at 1.45 s |
| Landed | at 2.48 s | at 2.44 s |
| The spin (third hop, in the air) | 872–1158 ms | 867–1154 ms |
| Camera above / behind the hero | 1.7–3.0 m / 3.0–4.2 m | 1.7–3.0 m / 3.3–4.2 m |
| The finisher's spirits | at the hero's height (7.9 m) | at the hero's height (7.6 m) |
| Console errors | none | none |

The climb is the owner's "very high very fast": about three full jumps (8.5–8.9 m), each pair of arrows loosed
higher than the last. The studio's air state reported the phases rising and falling.

**The hook merged into this branch (2026-11-29).** The studio's branch at `1490a007` (the hook in `a624fd89` and
`d23f4779`) is merged into this one, as the hub asked; the owner merges both to main later. With the hops moving
through `moveWorldActor`, Eve on the dev server:
- three taps went back, right and left (3.5 m each) and climbed to 8.61 m at 1.45 s, landing at 2.47 s;
- 9 arrows left at 1.2, 3.7 and 6.7 m, then the volley at 8.3 m;
- the up-left hop turned the body a full turn to the left;
- the camera stayed 1.7–3.0 m above the hero, the finisher's spirits floated at the hero's height, and there were no
  errors.

**A refused shot never hops.** One production load had the known first-load fault (the bow never came out). It showed
that a shot the controller could not play still hopped, a free 3.5 m move. A refused shot now ends its hop at once
(`if (bowSpiritShot?.hop && !swingAccepted) bowSpirit.cancel()`), before the hero moves.

## Not in this branch

- **The unique clips** (Bow_Hop_Back, Bow_Hop_UpRight, Bow_Hop_UpLeft, Bow_Air_Release, Bow_Spin_Shot, both bodies)
  come from the studio as a separate update, on the contract confirmed through the hub. The jump clips stand in until
  then (the owner approved merging with them). When the spin shot lands, the procedural spin switches off.
- **Other players** do not see the spirits. They see the hero's own body and its hops, which is where the hitbox is.
  Sending the spirits over the network is not asked for.
- **Seen on main, not this work:** cloning Eve's body for the dodge clips fails (`player/dodgeMoves.js` clones the
  body, whose `userData.axeFemaleBodySprings` from `onboarding/bodySprings.js` is circular). The game then logs
  "Dodge moves unavailable" and keeps its generated dodges.

## Owner request record (the owner directive's format)

### MI-FS-BOW-04 Where the spirits stand

**Status, 2026-11-29: answered, owner-approved** (relayed by the hub, verbatim), all three as built:
- (a) **"From me (Recommended)"** and (b) **"Ring toward crosshair (Recommended)"** (the table above).
- (c) Asked "you said the spirits go 'left, then right, then behind'. The build puts the third spirit ahead of you,
  because behind you is right where the camera sits. Which do you want?": **"Ahead of me (Recommended)"**, whose option
  read "The third spirit stands in front of you, so it stays in view."

The owner's direction of 2026-11-29 then moved the hero itself (MI-FS-BOW-06); these places stay the 2026-11-28 mode's.

The request as it was asked:

- **Project:** Fallen Sky.
- **Feature or section:** the bow's spirit manifestation, the spirits' places.
- **What has already been completed:** the whole attack, with the defaults below. Each one is one line of the table.
- **What information is missing:** two readings of the answers, and which three sides.
- **Why this information is required:**
  - "Around the target" and "3.5 m from your body" disagree when the target is far away.
  - With the ring 3.5 m around the hero, the camera cannot show every side. Measured on a 16:9 screen:
    - the left and right spirits stand at the very edge of the view;
    - the finisher's two side spirits are just outside it;
    - a spirit straight behind stands 0.6–1.0 m from the camera.
- **Specific questions that must be answered:**
  - **(a)** Is the 3.5 m measured from you, with each shot taking a new side of the line to the target (the default,
    `around: 'hero'`)? Or is it a circle of about 3.5 m around the target itself (`around: 'target'`, built too)?
    Around the target, every spirit stands in the middle of the view.
  - **(b)** With no target (no lock-on, nothing under the reticle): is the same ring around you, turned to where the
    reticle points (the default), right? Or should there be a different fixed order?
  - **(c)** Which three sides, in which order? The default is left, right, ahead.
    - Behind is built (`180`) but cannot be seen.
    - Sides turned toward the front (for example 45° and −45° in place of 90° and −90°) would stay inside the view.
- **Required files or assets:** none.
- **Other systems affected:** the camera (its 10–20 % pullback and its lean decide how much of the ring is seen).
- **Work that can continue without this information:** all of it.

### MI-FS-BOW-06 The hop combo's details

**Status, 2026-11-29: answered, owner-approved** (relayed by the hub, verbatim):
- (a) **"Back, up-right, up-left (Recommended)"**: "3 hops as you described, climbing like a ladder backwards, then the
  finisher where all spirits fire at once." As built.
- (b) **"Full high jump"**: "About 3.2 m per hop (the new 4x jump), which goes very high very fast." Built: 3.24 m
  (`hop.riseMeters`; the owner may tune it after playing).
- (c) **"Spin on the last hop"**: "One full body spin during the final hop, before the finisher." Built: 360° over
  300 ms (`hop.spinDeg`, `hop.spinMs`); the time is a default.
- (d) **"Spirits shoot too (Recommended)"**: "A spirit stays where each hop started and shoots with you: 2 arrows per
  click, each a normal arrow's damage. The finisher gathers them for one volley." As built. That also answers (e).
- (f) Not asked: the hops cost no stamina (the default, which the hub will tell the owner).
- Fall damage: the owner chose "No, keep none", so the high finish needs no landing protection beyond the hover.

The request as it was asked:

- **Project:** Fallen Sky.
- **Feature or section:** the basic bow combo's hops (the owner's direction of 2026-11-29).
- **What has already been completed:** the hops (back, right, left; 3.5 m; the hero's own collision), the spirit along
  each hop and its arrow, the camera following, the finisher around the hero, the dodge and the stop. Every value is in
  `BOW_CINEMATIC.hop`.
- **What information is missing:** six details the direction does not give.
- **Why this information is required:** each one changes what the combo looks like or how strong it is.
- **Specific questions that must be answered** (the default is what is built):
  - **(a) Hop order and count.** Default: the owner's own "back, upper right, left", that is hop 1 back, hop 2 right,
    hop 3 left, then the finisher (3 hops, as the earlier "3 shots"). Alternative: four hops (right, left, back-right,
    back-left).
  - **(b) Height per hop.** Default: one normal jump (0.81 m, the jump before the 4× change), so quick shots climb like
    ladder rungs. Alternative: the full 4× jump (3.24 m). It waits for the studio's hook either way.
  - **(c) "A 360".** Default: the movement around and up the enemy only, no body spin, since "it's not a true 360".
    Alternative: one full spin of the body during a hop (which one?).
  - **(d) Spirits along the way.** Default: a spirit stays where each hop started and looses its arrow with yours, so
    each click is 2 arrows; the finisher gathers them around you for one volley.
  - **(e) A spirit's arrow** does one basic arrow's damage (as in MI-FS-BOW-05).
  - **(f) Cost.** The hops cost no stamina, like the basic shot.
- **Required files or assets:** the unique clips (aerial shot, rising hop, a spin if (c) wants one), from the animation
  pipeline.
- **Other systems affected:** the studio's jump physics (the lift hook) and hover; the camera (it follows the hero).
- **Work that can continue without this information:** all of it, with the defaults.

### MI-FS-BOW-05 The finisher's damage

**Status, 2026-11-29: answered, owner-approved** (relayed by the hub, verbatim). Asked "How strong should the finisher
volley be, where all the spirits fire at once?": **"Three arrows' worth"**, whose option read "The volley does the damage
of three normal arrows, one per spirit." As built.

The request as it was asked:

- **Project:** Fallen Sky.
- **Feature or section:** the finisher ("All spirits fire at once").
- **What has already been completed:** three spirits loose three uncharged basic arrows together, through the normal
  hit and damage rules.
- **What information is missing:** whether that is the intended strength.
- **Why this information is required:** it is a balance choice.
- **Specific questions that must be answered:** is three basic arrows right, or should the volley count as one strike,
  or carry its own multiplier?
- **Required files or assets:** none.
- **Other systems affected:** PvE balance (PvP is untouched).
- **Work that can continue without this information:** all of it.
