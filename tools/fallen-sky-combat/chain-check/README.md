# Weapon chain check

Plays weapon switches mid-combo on both fused bodies in a headless browser and looks at them frame by frame.
It exists because the Node tests reach the controller's states, weights and timing, but not what is drawn:
whether the body snaps into the next weapon's swing or moves into it.

What is real: the player controller, the weapon combo binder, the weapon runtime (the sword, the bow and the
dagger pair in the hands, with their grips), the weapon clips edited in Blender, the Archer pack's segments,
Phantom Blade's own planner for the dagger cuts, and both fused bodies. The page runs on its own clock, one
frame of 1/60 s at a time, so a run is the same every time.

What is not there: the game world, enemies, the camera, the summon's effect (the weapon is in the hand at
once here; in the game the old one melts and the new one forms over about a second), the game's frame rate,
and the Dagger pack's own clips. Those clips are on the media host, not in the repository, so Phantom Blade
plays the weapon pack's cuts here; in the game it plays the Dagger pack's when they have loaded. A check in
the game on both bodies is still needed for those.

## Run

```
node tools/fallen-sky-combat/chain-check/build.mjs
python3 tools/fallen-sky-combat/chain-check/check.py
```

`build.mjs` writes `dist/` here (ignored by git). `check.py` serves it together with the game's `public/`
folder, runs the checks on both bodies, writes the pictures to `shots/` and exits 1 if a check fails. It
needs Python Playwright with Chromium, and Pillow.

To compare with another checkout (main, for instance), build a second page from it and pass `--before`:

```
node tools/fallen-sky-combat/chain-check/build.mjs --root ../fallen-sky-main --label before
python3 tools/fallen-sky-combat/chain-check/check.py --before
```

Each picture then shows the same cut-in twice, the other checkout above. On a machine without
`npm install`, add `--modules <a node_modules folder with esbuild and three>` to the build.

## What it checks

| Part | Checked |
|---|---|
| Loading | The body, the sword, the bow and the dagger pair, and the clips of the five chains load. |
| The count | Three rotations of basic clicks at the cancel points (sword, sword, bow, daggers, sword; one click each, twice round; two clicks each): every click swings, with the weapon in hand, and the count goes on through every change of weapon. With `--before`: the other checkout counted differently. |
| Each cut-in | Ten pairs (the sword into the bow and back, the sword into a dagger cut and back, the bow into a dagger cut and back, a dagger hook into the sword, and the roughest pair measured): the contact comes; the swing is at least 78% in at its contact; the blend lasts more than the 0.06 s cut and at most 0.16 s. With `--before`: the contact is on the same frame as on the other checkout, and the hands' speed changes less from one frame to the next. |
| The page | No script errors. |

The pictures: `<body>-count-….png` shows each click of a rotation at its contact frame, with the step the
game played; `<body>-<swing>-<swing>.png` shows a cut-in from the click on, one frame every 1/60 s, with
how far the new swing is blended in and how fast the faster hand moves.

## Every cut-in, in numbers

`measure.mjs` needs no browser. It plays every cut-in between the sword's swings, the bow's ground steps,
Phantom Blade's cuts and the daggers' hooks at the outgoing swing's cancel point (136 per body, and 15 inside
one weapon for comparison) and records, for the 0.2 s after the click, the largest change of a hand's speed
from one frame to the next, the fastest a hand moves, and when the contact comes.

```
node tools/fallen-sky-combat/chain-check/measure.mjs --out after.json
node tools/fallen-sky-combat/chain-check/measure.mjs --root ../fallen-sky-main --out before.json
node tools/fallen-sky-combat/chain-check/measure.mjs --compare before.json after.json
```

`--compare` prints both runs and exits 1 when a contact moved to another frame or a same-weapon cut-in
changed at all.

## The page's functions

`check.py` calls these; they can be called from the browser console too (open
`/__check/index.html?build=after` while `check.py`'s server runs, or serve `dist/` and `public/` yourself).

- `__chain.load('Male' | 'Female')` loads a body.
- `__chain.transition({ from, i, to, j, frames })` plays `from`'s step `i` (from 0) to its cancel point,
  puts the other weapon in the hand and plays `to`'s step `j`. Kinds: `swordCombo`, `swordTwoHand`,
  `bowGround`, `daggerPhantom`, `daggerLight`.
- `__chain.sequence(['sword', 'bow', 'daggers', ...])` clicks once per entry with that weapon, each at the
  cancel point of the swing before it, and leaves the step to the game.
