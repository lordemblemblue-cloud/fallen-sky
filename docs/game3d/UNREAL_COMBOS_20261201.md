# Combos from the retargeted Archer and Dagger packs (2026-12-01)

Owner request, 2026-12-01 (to the bow session, local_f4a62544):
- "I've just added new animations ... for the bow and also for the actual daggers. I need to use those animations to make
  combos. In-air combos, on the ground combos."
- "When you click left click, you attack with the bow. It play a montage of single animations mixed together."
- "Skills, like maybe make a single hit skill and a 3-hit skill. Do the same thing for the dagger."
- Duelist Adventure: daggers instead of the dual stab blades, with their run, dodge, counter and air combo animations.
- "Make sure all the dodge animations, the run animations, that's in both the air and on the ground works perfectly.
  Make sure it's fast and fluid as well."

The owner's answers the same day:
- **Fallen Sky combos:** "mix both the bow combos with the actual dagger combos ... when you're doing hits with your
  dagger, you can switch to the bow, and ... continue with the combo"; "air combos where you can hit your enemies in the
  air"; "make it look complex"; two named action games as inspiration for feel and variety. Per the project rules, those
  games are references for feel and mechanics only: no names, moves or art from them.
- **Duelist Adventure:** "something simple": long daggers held in a reverse grip like Fallen Sky's, swinging left and
  right; the same moveset; air combos that hit people in the air and then hit them down.
- **Dagger left click:** "Phantom Blade, new clips".
- **Skill values:** "Match the sword skills (Recommended)".
- **Sessions:** "All here, one at a time".
- **Usage:** "Continue here now", on extra usage.

## The packs

`public/models/animations/unreal-retargeted/` (main d39971f8, catalog `montage-map.json`): about 500 Archer clips and
900 Dagger clips per fused body, retargeted from the Unreal mannequin to the fused rigs. They are loaded on demand
(`player/unrealAnimationPack.mjs`). The Dagger pack's attacks sit in five "completion" chunks per body that are hosted on
the owner's Base44 media host, not in the repository. The game fetches them from there like any other chunk.

Each pack has:
- **Attacks:** five four-part ground combos, an air combo, skills and ultimates, launchers (`Attack_Up`), air-to-floor
  slams, run, dash-air and dodge attacks, parry counters and executions.
- **Movement:** eight-way dodges and rolls (ground, combat and air), jumps and double jumps, and full locomotion.

## How the segments were made

The pack's clips carry no strike or release markers, so they were measured from the motion on both bodies:
- **Melee strikes:** the hands' speed relative to the hips.
- **Bow releases:** the string hand's snap after holding near full draw.
- **Cancel point:** after the last strike, the first moment the hands stay below 30% of the segment's peak speed for
  0.1 s.

Contact sheets (frames every 0.1 s, marks on the measured moments) were used to check the moves and choose the
segments. Both bodies agree within a frame. The later of the two cancel points is kept.

`weapons/unrealComboSegments.mjs` builds each segment as its own clip:
- every track is resampled at 60 fps from the segment's start to its end;
- the hips' travel over the ground is taken out, so the clip plays in place, and is handed to the world as root motion;
- the timing is shifted to the segment's start.

The world carries the body along that travel each frame through `moveWorldActor`: walls, rails, ledges, and the jump's
reach rule in the air. Phantom Blade's cuts are the exception and keep the hero where its own spacing rules put them.

## What left click does now (slice 1)

| Weapon, where | Chain (combo kind) | Source |
|---|---|---|
| Bow, on the ground | `bowGround` 1-4 | Archer combo 3: a lunge shot, a jumping shot, a dive roll, a flip into a jump shot |
| Bow, in the air | `bowAir` 1-4 | Archer air combo: four aerial spin shots |
| Daggers, on the ground | Phantom Blade, its rules unchanged | its six frontal cuts are single strikes cut from Dagger combos 1 and 2 |
| Daggers, in the air | `daggerAir` 1-4 | Dagger air combo: aerial slashes into the somersault finisher |

- **One step per click.** A press during a step waits for that step's cancel point; the chain continues while presses
  keep coming.
- **The bow's arrow** leaves on the step's first measured release (one arrow per click, as before), through the same
  authority as before.
- **A dagger step** lands its strike on its contact frame, like the other basic melee moves. Its cutting arc drives the
  ink stroke and the blade trail.
- **The air hang:** each air step stops the fall with a small upward pop, and gravity is lighter while it plays. A chain
  of air steps therefore holds the hero up about where it began, and the hero lands once the chain stops.
- **Skills** keep their own moves for now: the packs serve basic presses only.

### Values (one place: `UNREAL_COMBOS`)

These are defaults chosen for this build, not the owner's numbers:

| Value | Default |
|---|---|
| Time scale of the steps (on top of attack speed) | bow ground 1.2, bow air 1.25, dagger air 1.2; Phantom Blade fits its own |
| Share of the pack's travel the body follows | 1 |
| Air hang | pop 1.5 m/s; gravity 0.2 of the jump's while an air step plays |
| A dagger step's cutting arc around its strike | 0.06 s before, 0.08 s after |

## The hop combo

The bow's hop combo (owner, 2026-11-29) was driven by left click. While a body has the Archer pack's ground combo,
left click chains that instead, and the hop combo (with its spirits) does not run. Its code is unchanged and comes back
as soon as the pack's combo is missing. Whether it should return as a skill is asked below (MI-UC-01).

## Tests

`tests/game3d-unreal-combos.test.mjs` covers:
- the table against the catalog;
- a segment built from a synthetic clip;
- the real Archer segments on a fused body: in place, with the pack's own travel;
- the real player controller on both bodies: the ground chain in order, one release cue a step, the body following
  the travel, and the air chain holding the hero up through four steps;
- dagger routing in the air;
- the world's wiring.

The Dagger segments' own clips are not in the repository, so the tests check their routing with stand-in clips. The
live check covers them.

## Live (2026-12-01)

On the dev server (WebGPU), with a new test character on Eve:
- **Bow on the ground:** four clicks played the ground chain in order. Each step loosed one arrow on its release (0.08
  to 0.22 s into the step, as measured), and the body followed an 11 m path of lunges and rolls.
- **Bow in the air,** after a plain jump: the air chain's steps with their arrows.
- **Daggers on the ground:** Phantom Blade's cuts on the pack's segments, in its order.
- **Daggers in the air:** the four air steps into the somersault, the hang holding the hero between 2.2 and 3.1 m.

Three things the live check found, fixed and tested:
- main now sends a basic bow press as `bowQuick`;
- a plain jump kept the air chains out;
- an air step kept a jump's rise, so the hero drifted up instead of hanging.

## Switching weapons mid-combo (slice 2, 2026-12-02)

The owner: "when you're doing hits with your dagger, you can switch to the bow, and ... continue with the combo".

- **A combo keeps a running count of its steps** across weapons (`weapons/weaponSwitchCombo.mjs`, the player
  controller's chain). A basic press with the other weapon (daggers to bow or back, Shift+1 / Shift+2), made while the
  chain is open, plays the next step in the count on the new weapon's chain instead of its first. Daggers 1, 2, then the
  bow: the bow's step 3. Back to the daggers: their step 4.
- **The window** is the chain's own grace (0.55 s after the step ends) plus 0.6 s for the key and the new weapon forming
  in the hand (`WEAPON_SWITCH_COMBO.graceSeconds`). Later, a press starts a new combo as before.
- **Daggers on the ground:** Phantom Blade takes the count as a carry. Its frontal cuts go on from the cut after it
  (wrapped to its frontal cuts), never as the passage; behind the enemy its rear cuts keep their order.
- **A press during a step waits for that step's cancel point,** as within one weapon. A bow step waiting behind a dagger
  cut still looses its arrow on its own release (the world reads the waiting step's kind).
- **The switch itself no longer ends the combo.** Phantom Blade turns itself off when the daggers are put away; it used
  to cut the swing on screen and clear the chain then. Now a weapon switch ends its combination but leaves the swing and
  the count to the next weapon. A phantom passing through an enemy is still cut, and every other end (a dodge, a duel,
  riding, swimming) is unchanged.
- **Scope:** bow and daggers (the packs' chains and Phantom Blade's cuts). Swords and skills are not part of it.

Tests: the rule, Phantom Blade's carry, the switch keeping the swing, and the real controller on both bodies (bow 1, 2
then daggers 3 then bow 4 on the ground; daggers 1, 2 then a bow press queued during the dagger step playing bow air 3).

Live (Adam, dev server, real mouse and key events on the game canvas, the cloud save blocked in the pane):
- bow 1, 2, Shift+1, daggers: Phantom Blade's third cut (`pbCutRising`), step 3;
- daggers 1, Shift+2 during the cut, bow: `bowGround2`, step 2, the dagger cut finishing first; the arrows flew (the
  practice counter).
- The live check found the Phantom Blade switch-off above; before the fix, daggers to bow restarted the bow at step 1.
- The pane was hidden for part of the check (1.5 frames a second), which garbles quick inputs; the sequences above were
  run at a normal frame rate.

## The bow's and daggers' skills (slice 3, 2026-12-02)

The owner chose "Rework first slots": the four skills already in the first slots of the bow's (Range) and daggers'
(Defense) skill trees take the sword's numbers and the packs' moves. Their ids, names and tree places stay, so learned
skills, skill points and hotbars carry over.

| Skill (id) | Weapon | Now (the sword's) | Before |
|---|---|---|---|
| Ranged Art 2 (`axe_ranged_skill_2`) | bow | 1 hit, 130-180%, 4 s, 10 levels | 120-160%, 5 s, 30 levels |
| Double Shot (`ranged_double_shot`) | bow | 3 hits 0.5 s apart, 90-120% each, 8 s | 2 arrows 0.2 s apart, 110-150%, 4 s |
| Crushing Blow (`guardian_crushing_blow`) | daggers | 1 hit, 130-180%, 4 s | 120-170% |
| Twin Fang Combo (`guardian_twin_fang`) | daggers | 3 hits 0.5 s apart, 90-120% each, 8 s | 4 hits at 0, 0.08, 0.5, 0.9 s, 90-110% |

- **Mastery** is kept as experience, so Ranged Art 2's move from 30 levels to 10 keeps each player's progress in
  proportion (level 15 of 30 is about level 5 of 10).
- **Moves:** one per mastery tier, levels 1-3, 4-6, 7-9 and 10, as the sword's (`weaponSkillComboKind`). They play only
  with that weapon in hand: a shield's Crushing Blow keeps its old move. Without the pack clips, the old moves play.
  - Bow, one hit: a planted power shot; a leaping shot; a lunge shot into a back flip; a leap into a diving shot.
  - Bow, three hits: one shot from each of three steps of the pack's combos 1, 2, 5 and 4.
  - Daggers, one hit: a planted double cut; a lunging flurry; a dive roll into a strike; the speed attack's finisher.
  - Daggers, three hits: the pack's slash waves, then three steps of its combos 3, 4 and 5.
  - The single-hit moves were chosen on contact sheets; all strike and release times were measured on both bodies (they
    agree within a frame). A 3-hit step cancels right after its strike, so the next hit (0.5 s later) cuts straight in.
  - Three long dashes hand out only part of their travel (`rootScale` 0.5-0.6), so the hero does not overshoot.
- **A bow skill's arrow** leaves on its move's release, as a basic shot's does, and at most 0.7 s after the cast: the hit
  always lands, even if its move is cut. A dagger skill's cut lands when cast, as the sword's does, so its moves start
  close to their strike.
- **Both 3-hit skills are "three-hit" skills now** (chargeable at full mastery like Triple Slash). Double Shot keeps its
  bow sound on each arrow.
- **Duels:** the server's skill rules (`base44/shared/duelComboPolicy.mjs`, `duelChargePolicy.mjs`) match the new
  numbers. Both the Base44 duel function and the private game server read them. **They take effect only when the owner
  deploys them;** until then a duel still times these four skills the old way.

Tests: the four skills against the sword's numbers; the duel profiles and charge families; the tier mapping; every skill
segment's place in its clip and its cancel before the next hit; the real controller on both bodies (Double Shot tier 2's
three steps on their casts with one release each, Ranged Art 2 tier 4's diving shot, Twin Fang tier 3, Crushing Blow's
heavy flag); the world's wiring.

Live (Adam, dev server, the cloud save blocked in the pane): all 16 skill moves loaded (the dagger ones from the media
host); casting Ranged Art 2 and Double Shot with the bow played `bowSingleTier1` and `bowTripleTier1Hit1-3`; Crushing
Blow and Twin Fang with the daggers played `daggerSingleTier1` and `daggerTripleTier1Hit1-3`. The pane was hidden (about
1.3 frames a second), so timing and the arrows were checked by the tests, not live. Tiers 2-4 were not seen live.

## Launch, juggle and slam (slice 4, 2026-12-02)

The owner chose "Back + click":
- **Launch:** hold S and left click on the ground (bow or daggers). The hero plays the pack's launcher, a rising shot or an
  uppercut (`Attack_Up_01`). On its strike the enemy goes up, about as high as the hero's own jump. The hero jumps after it.
- **Juggle:** any hit on an enemy that is up (the air chain, a skill, an arrow) gives it a small pop and a moment of lighter
  gravity, so a chain of air hits keeps it up.
- **Slam:** hold S and left click in the air. The hero dives (22 m/s) into the pack's air-to-floor impact
  (`Attack_Air_to_Floor_01_End`), whose strike comes about when the ground does. The enemy is driven into the ground,
  lies there and gets up. A slam on an enemy on its feet knocks it down where it stands.
- While up, lying or getting up, an enemy does nothing: no strike, step or turn. It leans back while up, and lies back
  when down.
- The bow's launcher and slam loose their arrows on their release frames; the daggers' land on their contact frames.
- **Who:** PvE enemies and, on the staging platform, the training dummy (which still takes no damage). Never bosses, bodies
  wider than 1.2 m, or anyone in a duel.
- **Damage is unchanged.** A launch, juggle or slam moves the enemy; its damage is the ordinary strike's.

Values (one place: `AIR_JUGGLE` in `combat/airJuggle.mjs`; defaults for this build):

| Value | Default |
|---|---|
| Launch height | 3.2 m (gravity 22 m/s²) |
| A hit while up | at least 3.2 m/s upward, gravity x0.3 for 0.4 s |
| Slam | 24 m/s down; the hero dives at 22 m/s |
| Lying after a slam / after a plain landing | 1.4 s / 0.7 s, then 0.35 s getting up |
| Longest float | 6 s, then the body falls without its float |

Tests: the rules on their own (the launch height, six hits holding a body above 1.5 m, the slam's speed, lying and getting
up, bosses and the dead); the real controller on both bodies (the bow's launcher with its release, the slam diving the
hero from about 2 m to the ground within 0.25 s and playing on through the landing; the daggers' launcher and slam); the
world's wiring.

Live (Adam, dev server, the staging platform's training dummy):
- S + left click with the daggers: `daggerLaunch`, and the dummy rose to 3.2 m, fell, lay down and got up.
- An air combo on it in the pane: `daggerAir2` with the hero at 2.5 m and the dummy juggled at 1.75 m, then `daggerSlam`.
  The hero dived to the ground, and the dummy went from 1.66 m to lying down in about 0.1 s.
- Not checked live: the bow's launcher and slam (they need the dummy under the reticle), and real enemies (the staging map
  has none). The enemies' pause while held is pinned by the tests, not seen.
- Known limits: a slam from the hover does not dive (the hover keeps its own fall). Whether other players see an enemy
  go up was not checked.

## Fast, fluid dodges (slice 5, first half, 2026-12-02)

Main already plays the packs' eight-way dodges on a double tap: the weapon in hand picks the pack, with ground or air
and combat variants, and the ink trail. Measured on both bodies, they were slow and slid:
- **Too long:** a ground dodge played its whole 1.68 s clip, and the hero was locked for up to 1.25 s. An air dodge played
  0.93 s.
- **Sliding:** the body travelled from 5% to 82% of the clip, but the roll itself travels from about 0.2 s to 0.95 s. So the
  hero kept sliding for about 0.4 s after the roll had visibly ended.
- **Guessed distances:** 3.0-3.6 m. The daggers' back and side rolls really travel 2.4 m, the rest 3.5 m.

Now each pack dodge has its own measured timing (`player/packDodgeTiming.mjs`, 97 clips: both packs, every direction,
ground, air and combat):
- It starts at its first motion (the wind-up before it is skipped).
- It plays so the hero is back in control after **0.6 s on the ground and 0.45 s in the air** (the game's own mobility
  timing was 0.50-0.52 s).
- The body travels only during the roll's measured window, and exactly its measured distance.
- The slow getting-up is cut: the stance or the run blends in from there, and another dodge, attack or jump can follow at
  once.
- Without a measured timing (any other clip), a dodge plays as before.

Tests: every pack dodge has its timing inside its clip; every plan returns control at 0.6 s (0.45 s in the air); on both
bodies, the bow's forward roll starts at its first motion, travels its measured 3.5 m inside its window, no further, hands
back to the stance at 0.6 s and lets a second dodge start at once.

Live (Adam, dev server, real key double taps):
- Ground, bow: the right dodge played for 0.56 s (it was 1.68 s), travelled 3.8 m (a little of it walking on the held key)
  by 0.39 s, then the bow stance.
- Air: in a jump at 3.1 m, the pack's air dodge played for 0.41 s (it was 0.93 s) and travelled 3.4 m, then the fall and
  the landing.
- Not used yet: the packs' dodge-into-run clips (`05_Dodge_to_Run`). The cut into the run covers that for now.

## Hybrid walk, jog and run (slice 5, second half, 2026-12-02)

The owner: "Use the new animation packs for slower movement and jogging, and retain the existing running animations at
full speed", blended by the actual velocity, with no foot sliding, leaning, snapping or interference.

**A correction first.** An earlier note here called the packs' run loops "jogs at 2.3 m/s". That 2.3 was in the clips'
own units; the game multiplies every gait by the body's world scale (about 1.56). Measured the same way (the planted feet
against the hips, clip units per second):

| Gait | Bow | Daggers |
|---|---|---|
| The pack's walk loop | 0.92 | 0.88 |
| The pack's run loop | 2.32 | 2.31 |
| Today's walk (Mixamo packs) | 0.62 | 0.59 |
| Today's run (Mixamo packs) | 1.87 | 2.14 |

The owner kept the layout as asked once told.

**What plays now** (bow and daggers, when the packs' loops are loaded; `player/packRunCycles.mjs`, controller
`packGaitFor`):

| Measured speed | Gait | Its feet keep pace up to |
|---|---|---|
| below about 2.3 m/s | the pack's walk loop | about 2.1 m/s |
| up to about 5.3 m/s (the 4 m/s move) | the pack's run loop, as the jog | about 5.3 m/s |
| above that (the 9 m/s Shift run) | today's run, as before | 4.3 m/s (bow), 4.9 m/s (daggers) |
| Ctrl sprint | the sprint, as before | |

- **Measured speed:** the controller measures how fast the body really moves over the ground each frame (smoothed, over the
  frame's real length; a teleport is ignored). The band and the stride's cadence both follow it, so the feet slow when the
  hero is held by a wall.
- **No flicker:** each band edge has 8% either side, and a band holds for at least 0.25 s.
- **No snap:** a band change crossfades over 0.16 s, and the new loop starts where the old one's stride was. Every loop
  starts on the left foot's touchdown.
- **Starting off:** from a standstill the band comes from the run key (the jog without it, today's run with it), so the
  first step is never a frame of the wrong gait. The measured speed takes over from there.
- **Unchanged:** the lean into turns (it follows the speed asked for), turning on the spot, the diagonal blends (now also
  for the packs' loops), the weapon grip (the packs hold the bow and daggers as their attacks do), and attacks and dodges
  (a band change waits for them).
- **Known limit:** at the 9 m/s Shift run, today's runs still glide (about 4-5 m/s), as before. The packs' run loop would
  glide less there.

Tests (`tests/game3d-unreal-combos.test.mjs`):
- **Bands,** on both bodies, with the bow and with the daggers: 1.2 m/s the pack's walk, 4 m/s the pack's jog, 9 m/s
  today's run.
- **Stride:** no slide at 1.2 or 4 m/s; the stride carried into the full-speed run (the phase jump under 0.08 of a cycle);
  no gait change over 2 s at a steady 4 m/s; back to the jog at 4 m/s.
- **Attacks:** a bow shot is not cut by a speed change.
- **Speed measurement:** right over 0.5 s frames, and a 30 m blink is not counted as speed.

Live (Adam, dev server; the pane was hidden, so the game ran at about 2 frames a second: the bands and speeds were
checked, smoothness was not judged by eye):
- **Daggers:** the 4 m/s move played the pack's jog, measured 4.0 m/s with its feet at 4.0 (no slide); Shift played today's
  dagger run (feet 4.9 m/s at 9).
- **Bow:** the 4 m/s move played the pack's jog (4.37 m/s and feet 4.37); Shift played today's bow run. A bow shot while
  jogging played the combo step and then the jog again. The lean stayed at 0 throughout.
- **On Codex's streamed map** (after merging main): the same jog with no slide. A run into a blocker dropped to the pack's
  walk as the measured speed fell.
- **Found and fixed live:** the speed was measured over the controller's clamped frame time, so a long frame looked like a
  teleport and read 0. A fresh start used the last speed the world had given (9 m/s from an earlier run).
- **Not seen live:** a double-tap dodge while moving (key taps fall between frames at 2 fps). The tests cover a shot, not
  a dodge.

**Coordination:** Codex's map integration (main 599a09ce, PR #629, and the terrain commit 99b5ae4e) is merged into this
branch with line endings normalized; there were no conflicts. Its `GameWorld3D.jsx` changes (the streamed world, spawn and
blockers) and this branch's (one block that loads the packs' loops next to the combo segments) touch different sections.
Main itself now fails `fallen-sky-temporary-platform` (it expects `FALLEN_SKY_PLATFORM_MODE`, which that integration
turned off).

## Restored on top of current main (2026-12-03)

The owner reported the bow and dagger combat animations (attacks and dodges) as gone. Current main loads its own bow
spirit shots, Phantom Blade and pack dodges; the pack combos of this branch (PR #632) were never merged. Asked which
ones were missing, the owner chose "The new pack combos". Main had meanwhile added an owner lock on the bow and dagger
systems (AGENTS.md, 2026-12-02) that names this PR; the owner's answer is the explicit request that lock asks for, and
it is recorded under the lock.

- **Merge:** main fb6341c7 (Fallen Sky 2 activation, vortex travel, the bow dispatch fix, the lock) merged in with line
  endings normalized. One file conflicted: `GameWorld3D.jsx`, at the two basic-attack dispatch lines.
- **Resolution:** this branch's pack moves (skill moves, the launcher and slam) kept, with main's fix: a basic bow press
  is `'bowCombo'` again, never `'bowQuick'`. The controller chains the Archer pack's combo for either kind when the
  body has it, and the authored spirit selector (shot and hops) plays otherwise.
- **Tests updated to the owner's choice:** `game3d-protected-weapon-animation` (the dispatch accepts the pack moves; a
  new check that the pack combos, dodges and gaits load), `game3d-weapon-combos` (the same dispatch pin), and this
  branch's own pins in `game3d-unreal-combos`.
- **Tests:** those three files 57/57. The wide set (135 files, 1193 tests): the same failing names as main itself, run
  the same way, plus one area-edge test that fails or passes by load on both.
- **Live (Adam, merged build, pane hidden):** every pack chain loaded (bow ground and air, dagger air, both launchers and
  slams, 16 gait loops, 151 dodges, the 8 Phantom Blade cuts). The bow's ground chain and the daggers' air chain played
  step after step. A double-tap dodge played the Dagger pack's combat dodge in 0.62 s.
- **Not checked live:** Eve in the merged build; a bow and a dagger press through the mouse (the controller was driven
  directly; the owner was playing in the same tab).

## Still to build (in order, one at a time)

1. ~~Switching weapons mid-combo~~ (slice 2, above).
2. ~~The four skills~~ (slice 3, above).
3. ~~Launch, juggle and slam~~ (slice 4, above).
4. ~~Dodges~~ (slice 5, first half, above). Runs: the packs' run cycles for the bow and daggers (start, loop and stop in
   eight directions, relaxed and combat), fast and fluid.
5. Duelist Adventure: long reverse-grip daggers, left and right swings, air combos and slams.

## Owner requests

- **MI-UC-01 The hop combo:** keep it off while the pack's bow combo runs, or bring it back as the bow's 3-hit skill?
- **MI-UC-02 The defaults above** (time scales, the hang): tune after playing.
- **MI-UC-10 The runs:** answered 2026-12-02: the packs for the slow walk and the jog, today's runs at full speed (built
  above). Corrected numbers: the packs' run loop has the longest stride of the three, so it would glide least at 9 m/s if
  the owner ever wants it there.
- **MI-UC-09 The dodge's feel:** 0.6 s on the ground, 0.45 s in the air (`PACK_DODGE_FEEL`). Tune after playing.
- **MI-UC-07 The juggle's values** (the table above): tune after playing.
- **MI-UC-08 Limits:** today a body can be juggled for as long as the hits keep coming (the float ends after 6 s), and
  slams deal ordinary damage. Add a juggle limit, or extra damage for a slam?
- **MI-UC-05 The skills' names:** Double Shot now looses three arrows, and "Ranged Art 2" is the ladder's generated
  name. Rename them (display names only; the ids stay)?
- **MI-UC-06 Deploy the duel rules** (`base44/shared/duelComboPolicy.mjs`, `duelChargePolicy.mjs`) with this branch, to
  the Base44 duel function and the private game server, so duels time the four skills the new way.
- **MI-UC-04 The switch window** (0.6 s on top of the chain's grace) and whether swords should join the switch.
- **MI-UC-03 Several releases in one step:** some Archer steps loose two or three arrows on screen. Today one arrow flies
  per click. Fire one per release?
