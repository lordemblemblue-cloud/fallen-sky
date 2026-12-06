# Hand-back: the action camera (Claude, 2026-12-05)

## Project / feature
Fallen Sky: the third-person and lock-on camera. Owner request 2026-12-05 18:57 EST, with a 10 s screen recording of
the Fractured Beast fight: "The camera seems to jump everywhere. I want you to use a camera system that's similar to
like Elden Ring and maybe Devil May Cry 5. It has to be an action camera."

## What was wrong (from the recording and the code)
- The lock-on aimed at the boss's `group`. For the story dragons that is the invisible hit body, which
  `storyDragonEncounter.mjs` `placeProxy` moves every frame to whichever body part is nearest the hero (a wing tip,
  a leg, the tail). The bearing to it swung around, and flipped when the dragon flew over the hero.
- The lock-on then copied the camera straight to its pose whenever the eye was not already behind the hero
  (`camera.position.copy(tmpCamera)`): every swing became a teleport, often into the dragon's body or out to the sky.
- It looked at the midpoint of the hero's and the target's FEET (+1.35 m): wrong for a 21 m dragon or a 12 m boss.
- Locking and unlocking cut between two unrelated poses (the follow target was thrown away while locked).
- The follow camera's "eased" wall recovery never eased: `manorGame2EaseCameraClip` reads a `distance` the clip test
  does not return, so pillars popped the camera in and out.

## Completed
- `player/actionCamera.mjs` (new, pure math): damped, frame-rate independent smoothing; capped-speed turning; the
  lock-on focus (a boss's `hudAnchor`, else the middle of its body volumes, else its model's measured centre); the
  lock framing (the turn fades out while the target is overhead or underfoot; the camera drops and tilts up for a
  raised target, keeping the hero on screen; distance grows with the target's size); the look point between hero and
  target; a spring arm that pulls in at once, holds 0.2 s, then eases out. Tunables in `ACTION_CAMERA`.
- `player/PlayerCameraSystem.jsx`: one camera pipeline for follow and lock-on, blended in and out; zoom, sprint
  pullback and lock distance eased; no snap-to-pose. Unchanged: the auto-lock rules, aim and bow rules (a bow in hand
  still ignores the lock unless it is the practice dummy; aiming still overrides the lock; the bow cinematic pivot,
  pullback and over-the-shoulder aim are untouched), `clipAgainstTerrain`, water line, FOV.
- `middleClickHandler.jsx`: a middle-click lock now carries `sourceEnemy` (the auto-lock already did), so the camera
  can find the body.

## Evidence
- Simulation of a Fractured Beast style fight (21 m wingspan, proxy on the nearest part, hover, fly-over, circling;
  12 s at 60 fps), old camera vs new: largest turn in one frame 149.6° vs 3.6°; largest move in one frame 12.4 m vs
  0.48 m; frames with a > 1 m jump 21 vs 0; frames with the hero off screen 43 vs 0; dragon off screen 93 vs 0.
  Running past a colonnade: outward pops 9 vs 0 (the inward pull is kept: never shows the inside of a wall).
- `tests/game3d-action-camera.test.mjs` 8/8. Its two real-system tests fail on the old camera (38.5° in a frame;
  a 9.5 m lock shot instead of 4.4 m).
- `tests/game3d-bow-cinematic-camera.test.mjs` 9/9, `game3d-bow-practice-lock` 2/2, `game3d-auto-lock-opt-in` and
  `game3d-bow-centre-mouse-aim`: the same single failure each as on main (stale patterns, not this change).
- Whole `tests/**/*.test.mjs`: the same 519 failing tests before and after (by name; none new), 8 more passing.
- The sandbox had no npm access: three.js was a local stand-in outside the repo; `npm run lint` NOT RUN (no
  ESLint); TypeScript's unused-locals check on the changed files is clean. NOT played live.

## Left incomplete / next step
Owner: play a lock-on fight (the Fractured Beast, an ordinary enemy) and free movement past pillars; tune
`ACTION_CAMERA` if wanted (`lockYawMaxSpeed` for swing speed, `lockSizeShare`/`lockSizeMax` for how far a dragon
pushes the camera back, `lockLookShare` for how centred the target sits). Not done: lock target switching with a
mouse flick (Elden Ring), and fading a boss's body when the free camera ends up inside it.

## Files changed
- New: `src/components/game3d/player/actionCamera.mjs`, `tests/game3d-action-camera.test.mjs`, this note.
- Edited: `src/components/game3d/player/PlayerCameraSystem.jsx`, `src/components/game3d/middleClickHandler.jsx`
  (one field), `tests/game3d-swimming.test.mjs` (one pattern: the lock-on now shares the final water-line step),
  `docs/project-record/FALLEN_SKY_RECORD.md` (one B1 row).
- Not edited: the protected bow and dagger animation/combo files, `bowCinematicCamera.mjs`, `GameWorld3D.jsx`.

## Decisions to preserve
- The lock-on never frames a hit-body proxy when the target names a body (`hudAnchor` or `getBodyVolumes`).
- No camera write may snap to a new pose except a teleport (follow target > 18 m away).
