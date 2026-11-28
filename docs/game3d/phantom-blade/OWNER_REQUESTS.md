# Phantom Blade: what the owner's spec leaves open

Written 2026-11-28 by the Phantom Blade session (branch `claude/phantom-blade-20261128`), in the format of
[docs/project-record/MISSING_INFORMATION.md](../../project-record/MISSING_INFORMATION.md). Nothing below was filled by
guessing. Where the game needs a value to run, the provisional one is named, sits in one place
(`src/components/game3d/combat/phantomBlade/phantomBladeConfig.mjs`, marked PENDING) and changes with the answer.
All of these were put to the owner in the Phantom Blade session on 2026-11-28.

| Request | Blocks | Provisional meanwhile |
| --- | --- | --- |
| PB-1 Aerial and spin inputs | The aerial downward attack (§6) and the circular spin (§7) | Not built: no input starts them |
| PB-2 Frontal cut count | §3 "four to five" | 4 |
| PB-3 Rear combination | §5: its length and what follows | 4 (one of each named kind); then the combination ends where the hero stands |
| PB-4 Directional variations | §8: which input picks which move and cut | Only "behind the enemy"; the cuts in the spec's order |
| PB-5 Aerial height, spin arc | §6, §7 geometry | Not built |
| PB-6 After a dodge-cancel | §9 step 5: continue or start over | A new combination (`dodgeKeepsCombination: false`) |
| PB-7 Rear attacks' facing | §5: face the enemy, or strike backward | The hero turns to face the enemy as the phantom emerges |

## PB-1 What starts the aerial attack and the spin

- **Project:** Fallen Sky, Game 3D.
- **Feature or section:** Phantom Blade §6 (aerial downward attack), §7 (circular spin), §8.
- **What has already been completed:** The frontal cuts, the passage, the rear cuts, the 700 ms window, dodge-cancel and
  the position rules. The animation studio has proposed the clips `pbAerialSlash` (0.30 s) and `pbSpin` (0.40 s).
- **What information is missing:** The input for each. Today a left click chains the dagger cuts, a right click stabs,
  and a held left click charges a strike.
- **Why this information is required:** The spec says the player transitions into them, not how. An invented input
  could clash with the charge, the stab or the movement keys.
- **Specific questions that must be answered:**
  1. Is it an attack pressed while in the air, an attack with a movement key held, a right click at a certain point in
     the string, or something else?
  2. Can each one start from any stage (frontal, rear, idle near an enemy), or only from some?
- **Required files or assets:** None (the clips are proposed).
- **Other systems affected:** Jumping and the glide (Space), the charge hold, the stab.
- **Work that can continue without this information:** Everything else in this list; the geometry can be written once
  PB-5 is answered.

## PB-2 How many frontal cuts

- **Project / section:** Fallen Sky, Game 3D; Phantom Blade §3.
- **What has already been completed:** The frontal string runs for `frontalCuts` cuts; both 4 and 5 are tested.
- **What information is missing:** Four, five, or a number that varies (and on what).
- **Why this information is required:** It decides when the next press passes through the enemy.
- **Specific questions that must be answered:** Always 4, always 5, or does it vary?
- **Required files or assets:** None. **Other systems affected:** None.
- **Work that can continue without this information:** All of it, on 4.

## PB-3 The rear combination

- **Project / section:** Fallen Sky, Game 3D; Phantom Blade §5.
- **What has already been completed:** After emerging behind the enemy each press plays the next rear attack, in the
  order §5 lists them; the last one ends the combination and the hero materializes where they stand.
- **What information is missing:** How many rear attacks make the combination, and what follows the last one.
- **Why this information is required:** §2 says completing "the entire combination" keeps the final position, but not
  where it ends.
- **Specific questions that must be answered:**
  1. How many rear attacks?
  2. After the last one, does the combination end, loop, or lead somewhere (the aerial, the spin)?
- **Required files or assets:** None. **Other systems affected:** PB-1.
- **Work that can continue without this information:** All of it, on 4 and ending there.

## PB-4 Directional variations

- **Project / section:** Fallen Sky, Game 3D; Phantom Blade §3, §8.
- **What has already been completed:** The passage behind the enemy. Movement keys keep walking under every cut, as
  they always did.
- **What information is missing:** Which input sends a phantom move left, right, forward, back or diagonally, and
  which of the six directional cuts a press plays.
- **Why this information is required:** §8 says movement input and the aim "influence" the variations, without the
  mapping.
- **Specific questions that must be answered:**
  1. With a movement key held during an attack, does the phantom displace that way (relative to the camera, the body,
     or the enemy)? How far?
  2. Do the keys or the aim choose the directional cut, or is the cut order fixed?
- **Required files or assets:** None. **Other systems affected:** The blink dodge's double-tap (W / A / S / D).
- **Work that can continue without this information:** All of it.

## PB-5 Aerial height and spin arc

- **Project / section:** Fallen Sky, Game 3D; Phantom Blade §6, §7.
- **What has already been completed:** The positioning code that validates any displacement through the world's
  collision.
- **What information is missing:** How high above (or diagonally above) the enemy the aerial manifestation forms, and
  how far round the enemy the spin travels.
- **Why this information is required:** They are the two moves' geometry.
- **Specific questions that must be answered:**
  1. The aerial height (for example 2 m, 3 m)?
  2. The spin's arc (for example a quarter, a half or a full circle)?
- **Required files or assets:** None. **Other systems affected:** The camera (§11).
- **Work that can continue without this information:** Everything but these two moves.

## PB-6 After a dodge-cancel

- **Project / section:** Fallen Sky, Game 3D; Phantom Blade §9 step 5, §8.
- **What has already been completed:** A dodge cancels any stage, the hero materializes where they are, the dodge starts
  from there, and the next attack works as soon as the dodge allows it.
- **What information is missing:** Whether that next attack carries on the combination where it was, or starts a new one.
- **Why this information is required:** §8 asks for combinations built from attacks and dodges; §9 does not say which.
- **Specific questions that must be answered:** Continue, or start over?
- **Required files or assets:** None. **Other systems affected:** None.
- **Work that can continue without this information:** All of it; one setting flips it.

## PB-7 Which way the rear attacks face

- **Project / section:** Fallen Sky, Game 3D; Phantom Blade §5, §11.
- **What has already been completed:** As the phantom emerges, the hero turns to face the enemy (the camera does not
  turn with them), and the rear attacks strike forward at its back with the game's normal melee check.
- **What information is missing:** Whether that is meant, or whether the hero keeps facing away and strikes backward
  (the reverse grip points the blades back), as the animation studio first assumed.
- **Why this information is required:** It changes the four rear clips and the direction the melee check looks.
- **Specific questions that must be answered:** Face the enemy, or strike backward without turning round?
- **Required files or assets:** The rear clips wait on this.
- **Other systems affected:** The melee check's facing arc during rear attacks.
- **Work that can continue without this information:** All of it, facing the enemy.
