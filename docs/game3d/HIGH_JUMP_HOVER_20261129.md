# The higher jump and the hover in the air (2026-11-29)

The owner's request, relayed by the hub (the parts about the bow are the bow-attack session's):

> "The player needs to be able to jump way higher than that. The jump should be roughly about 4 times what it currently
> is right now. Make sure the animations play smoothly with it [...] When the player holds the right key, when the right
> click on the mouse, they [are] left stuck in the air and they slowly descend, or they slowly decrease their height,
> let's say by 80%, so it goes 80% slower. This allows them to shoot, and this effect only can be done for about, let's
> say, for 3 to 4 seconds before it [...] stopped. This should be used to break fall damage and possibly shoot enemies in
> the air."

The owner's answers to the hub: the hover is for **every weapon** (or none), and **once per jump**.

All the values are in one place: `src/components/game3d/player/jumpHover.mjs`.

## The jump

| | Before | Now |
| --- | --- | --- |
| Top of the jump (flat ground) | 0.81 m | **3.24 m** (4 times) |
| Take-off speed | 5.4 m/s | 10.8 m/s |
| Gravity | 18 m/s² | 18 m/s² (unchanged) |
| In the air (flat ground) | 0.6 s | 1.2 s |

- **The poses.** The take-off (`Jump_Start`), then the airborne loop (`Jump_Loop`). Past the top, once the body falls
  faster than 1.2 m/s, the fall's pose (`Fall_Loop`, 0.3 s crossfade), then the landing (`Jump_Land`).
  - These are the Animation Studio's jump clips (AN-05), unchanged.
  - `Fall_Loop` now plays on every jump; before, it was only seen falling off an edge, and the platform has none.
  - The take-off now lasts exactly as long as its clip, so its last pose is never held for a frame.
- **Ceilings.** A ceiling over the jump stops the rise with the feet 1.95 m under it (the head clear). It uses the same
  upward ray as the Halo Air Walk (`sampleAirWalkCeilingY`). There was none for the jump before.
- **Reach.** The higher jump gives height and time in the air, not new places. In the jump's air, ground is a wall, and
  the move into it is taken back, when it is:
  - more than **1.9 m above the ground it took off from**, the old jump's reach (0.81 m top + the 1.1 m step the feet take); or
  - more than **a step (1.1 m) above the feet**.

  Anything lower is landed on when the feet come down to it. Ground rising under the body in the air (a step, a box)
  no longer lifts it; before, it popped the body up by the rise. `jumpMoveBlocked`, called from `moveWorldActor`.
  Owner decision: raise `JUMP.ledgeReach` (to about 3.7 m) if the higher jump should reach higher ledges.
- **The glide.** Space in the air still opens the glider. The higher jump now gets above its 1.6 m opening height on
  flat ground, where the old jump never did; the glide's own rules (2 m walls) are unchanged.
- **The Halo Air Walk, the blink and the double tap** are unchanged.
- **Space with a weapon drawn** still puts it away (`resolveSpaceAction`), so a jump always takes off with empty hands.
  In the air, the left button brings the weapon back: the bow's draw, or a strike.

## The hover

- **Holding the right button in the air**, with any weapon or none, the body sinks at a steady **1.08 m/s**.
  - That is 20% ("80% slower") of the full jump's own average falling speed: 3.24 m in 0.6 s, so 5.4 m/s.
  - From the top of a jump it lasts about 3 s, until landing. It never lasts more than **3.5 s**; then normal falling
    resumes.
- **Held while the jump is still rising**, it waits for the top. So a player who holds the right button (the bow's aim)
  before jumping still gets the whole height. Pressed falling, it starts at once.
- **The speed eases** into the descent over about 0.18 s (no jolt).
- **Once each time in the air:** let go, it does not come back until the feet touch the ground.
- **It slows a fall from a ledge too.** That fall is `playerGlide`'s fall mode.
- **It does not work** with the glider open, the Halo Wings, swimming, riding, or dead.
- **The pose.** The weapon's own upper body plays over the hover's legs: its stance, the bow's draw and shots, the sword's
  and the daggers' strikes.
  - The legs are a new Animation Studio clip, `Hover_Loop`: keyed in Blender with per-frame IK, both bodies, studio QA pass.
  - It is calm and suspended: the legs hang loose with the knees softly bent and the toes pointed, trading slowly over 1.6 s.
  - Only its legs are used.
- **Fall damage.** The game has none (`playerGlide.mjs`: "landing does no damage (the game has no fall damage)").
  - Owner decision, 2026-11-29, relayed by the hub. Asked whether to add fall damage, the owner answered: "No, keep
    none".
  - The hover's purpose is to slow the fall and to let the player shoot in the air.

## For the bow-attack session: the air state and the hop hook

Agreed through the hub on 2026-11-29 with the bow-attack session (OWNER-20261129-BOW-SPIRIT-COMBO). The owner chose a
full high jump for each hop.

**`playerAnim.getAirState()`** (read only) returns:
- `airborne`, `jumping`, `falling`, `vy`, `airSeconds`;
- `phase`: `'rising' | 'falling' | 'hovering' | 'flying' | null`, where `'flying'` is the Halo Air Walk or wings;
- `velocityY`: m/s, positive up. In a ledge fall it is the speed the world last gave; 0 on the ground; null in Halo
  flight.
- `heightAboveGround`: the jump's height; null in a ledge fall or in flight;
- `hovering`, `hoverSeconds`, `hoverSecondsLeft`, `hoverAvailable`.

**`playerAnim.launchBowHop({ rise = 3.24 })`** returns true when the hop starts.
- **Height:** the body rises `rise` metres above where it is, under the jump's own gravity, terminal fall, ceiling and
  landing.
- **From the ground** there is no take-off clip. **In the air** a hop is more of the same airborne period, so the reach
  rule still measures from the ground the chain left.
- **The hover:** a hop ends it, and it stays spent until landing.
- **Poses:** a drawn bow or a shot plays on over the airborne legs; otherwise the airborne loop shows. A hop doesn't touch
  the busy flag under a shot; it clears the jump's own busy when it takes over from the jump's pose.
- **Refused** when dead, mounted, swimming, gliding, in a ledge fall, in Halo flight, or busy with something else (a hit,
  a dodge).
- **x/z is the bow code's.** Move through `moveWorldActor`, which applies the reach rule, or test `jumpMoveBlocked` with
  `getJumpReach().takeoffY`. Three full hops reach 9.72 m.

**Holding the right button through a hop** (the bow's aim) is also the hover: at the top of the first hop the hover
takes over, and the next hop ends it.

**In the jump's air** (a jump or a hop):
- under a shot, a draw or a swing, the legs are the airborne loop's while rising and the fall's while falling;
- a drawn bow stays drawn;
- there is no dodge or blink, as before the hover, when the jump kept the body busy.

## The bow hop combo's clips

The hub asked for these on 2026-11-29, for the bow-attack session. Both bodies have them, in the weapon pack
(`public/models/animations/weapons/`, plus `female/`) and its manifest. Each entry is marked `airborne: true`.

| Clip (game state) | Seconds | What it shows | Proposed timing |
| --- | --- | --- | --- |
| `Bow_Hop_Back` (`bowHopBack`) | 0.6 | a full hop's rise, the bow ready, the body leaning back 12° | cancel 0.6 |
| `Bow_Hop_UpRight` (`bowHopUpRight`) | 0.6 | turned 20° to the right and leaning 8° into it | cancel 0.6 |
| `Bow_Hop_UpLeft` (`bowHopUpLeft`) | 0.6 | the same to the left | cancel 0.6 |
| `Bow_Air_Release` (`bowAirRelease`) | 0.5 | the loose from full draw, legs three-quarter tucked | hit 0, cancel 0.16 |
| `Bow_Spin_Shot` (`bowSpinShot`) | 0.6 | one full turn over 0.5 s while drawing, at full draw facing where it started when the turn ends; the loose there and the start of its follow-through; a half tuck | nock 0.1778, full 0.5, hit 0.5, cancel 0.6 |

- **How they were made.** The Animation Studio's `bow-hops` package, in Blender 5.2, keys each frame at 60 fps:
  - the upper body and the hips come from the studio's own bow-game clips;
  - the legs come from its locomotion clips (the jump's toe-off into the airborne tuck);
  - then the lean, the twist or the spin is keyed as a rotation of the hips about their own position.

  The clips are in place, with no capture and no outside reference.
- **The spin direction** is counter-clockwise seen from above, toward the left. The third hop is up-left, and the hub
  chose "toward the travel side". It is one value to flip: `spinDirection` in the studio package.
- **Studio QA, both bodies, all pass:**
  - the composed hips and legs turn at most 1.8° a frame;
  - the spin measures 360°;
  - the hips stay over one spot;
  - the bow clears the thighs and shins: 4.5 mm at the closest for Adam's hops, about 5 cm for Eve.
- **The spin shot's release** comes at the end of the turn. The bow session asked for this through the hub on
  2026-11-29, so the third arrow leaves after the spin and the finisher follows it. When the clip lands, the bow session
  switches off its own procedural spin.
- **Their own legs in the air.** The pack carries the `airborne` flag into the clip, and the controller's airborne legs
  leave such a clip alone, so its own tucked legs show. Under the hover the hover's calm legs stay, because the bow
  session plays the aerial release for every release in the air, hovering included.
- **Who wires them.** The bow-attack session adds the states and their timing (`WEAPON_COMBO_STATES`,
  `weaponComboClips.js`). Until then the pack loader skips them, and `tests/game3d-weapon-clip-pack.test.mjs` lists
  them as awaiting wiring, like the Phantom Blade segments. Once they are wired, that test wants a `hit` in each entry;
  the hops have none, since nothing is loosed in a hop.

## Bugs found on the way

- **Floating after a mid-air strike.** `resetBusy()`, which runs when any swing or shot ends, cleared the jump's phase but
  not its height. Before the hover nothing could end mid-air, because a jump kept the body busy. With the hover, a strike
  ended in the air, and the hero was left floating at that height. Now it ends only a landing.
- **The Halo flight was treated as the jump.** The Air Walk and the wings set the jump's phase too. The reach rule would
  have blocked Air Walk flight over high ground, and the hover could have engaged during flight. The jump's rules now
  stay out of the Halo flight.
- **A second landing.** The world reports each landing the frame after the jump lands. A landing under a drawn bow played
  the landing clip over the draw (seen live). The report is now ignored for 0.25 s after the jump's own landing.

## Evidence

- **`tests/game3d-high-jump-hover.test.mjs`:** 14 pass. It covers:
  - the values;
  - the hover's rules;
  - the reach rule;
  - a 30 m ledge fall hovering;
  - the world's wiring;
  - the clip on both bodies;
  - the real controller on both bodies: the top 3.240 m, 1.18 s in the air, the poses in order, nothing held or popping,
    a ceiling, and the hover over the sword's stance and the bow's draw, with a sword strike that ends mid-air and still
    lands.
- **The full suite, file by file, compared by failing-test name with main e24d5cf5:**
  - Main had 120 failing names in 523 files.
  - The branch at 27d36058 had one more: the Phantom Blade wiring test, which wants `phantomBlade.update()` right
    before the ground glue.
  - Fixed in e1e5cc70: the hover's update now runs just above it. `game3d-phantom-blade` and `game3d-high-jump-hover`
    pass 46/46.
  - Rerun at the final code: 120 failing names in 524 files, the same names as main, none new.
- **Production build (`npm run build`, `vite preview`, WebGL, final code), both bodies:**
  - Adam: top 3.239 m at 0.59 s, landing at 1.20 s.
  - Eve: top 3.240 m at 0.60 s, landing at 1.21 s.
  - The hover held from the rise, both bodies: top 3.243 m, then a steady 1.078 m/s down, landing at 3.80 s.
  - Let go at 1.6 s (2.34 m and 2.36 m): gravity again, landing 0.46 s later. Pressing again did not bring the hover
    back.
- **Live, dev server, both bodies, on the temporary platform:**
  - the plain jump: 3.24 m, landing at 1.2 s, the poses in order;
  - the hover from the top: about 1.0 m/s average (the ease included) until landing at 3.8 s;
  - with empty hands, daggers (a Phantom Blade cut in the air), sword (a strike and the two-hand stance) and bow (drawn,
    loosed and drawn again);
  - no height left over after any landing.
- **The hop hook:**
  - `tests/game3d-high-jump-hover.test.mjs`, 21 tests, all pass: three hops reaching 3.24, 6.48 and 9.72 m on both
    bodies; a drawn bow over the airborne legs; a hop out of a hover; a ceiling; the refusals; Halo flight.
  - Live on the dev server, called through the debug handle: three hops reached 3.239, 6.479 and 9.718 m (Eve) and
    3.239, 6.478 and 9.715 m (Adam). They landed at 2.85 and 2.86 s, not busy.
  - With the bow drawn by the right button, on both bodies: the draw held through the rise, the hover took over at the
    top, a second hop ended it, and the hero landed still drawn (no landing clip, after the fix above).

## Limits

- **Ledge falls and ceilings were not seen live:** the platform has neither. The tests cover them.
- **The jump is still measured from the ground under the body.** Going down a slope mid-jump, the body follows the
  slope, as before.
- **`Jump_Start` keeps its studio QA flags** for a few fast frames (AN-05, needs review); unchanged.
