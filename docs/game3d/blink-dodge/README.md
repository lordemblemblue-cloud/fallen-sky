# Blink dodge (Game 3D)

Owner request, 2026-11-28. Double-tap **W / A / S / D**: the hero vanishes and reappears about 3.5 m away, leaving a
spirit afterimage where they stood and a light trail to where they arrive.

![The hero has vanished: the afterimage stands where they were](preview-vanish.jpg)
![The hero reappears at the far end of the trail](preview-side.jpg)
![The afterimage dissolves and the trail lets go from its start](preview-fading.jpg)

## Owner's decisions (2026-11-28)

| Question | Answer |
| --- | --- |
| Distance | About 3.5 m |
| Old double-tap dodges | Replaced by the blink. The R roll is switched off for now |
| D key | Blinks right, like the other three |
| Costs | Today's dodge values: 16.5 stamina (22 before the owner's 2026-12-08 cut), 0.45 s invulnerable, no cooldown of its own |
| Direction, once its consequences were shown | "Keep by the body" |
| Timing I proposed: unseen 0.14 s, next dodge after 0.44 s | "Keep it" |
| The look, from the three pictures above | "Keep the look" |

## How it behaves

- **Direction is by the body, never the camera.** W the way the hero faces, S behind, A their left, D their right.
  Walking turns the body toward the keys, so the first tap has already begun turning it: the blink uses the facing
  from before that tap and puts the body back on it.
- Two things follow from that rule. The owner saw both and decided to keep the rule ("Keep by the body"):
  - with the camera looking at the hero's face, A goes to screen-right (the hero's own left);
  - a hero who has been running to screen-left already faces that way, so double-tap A then goes toward the camera.
- **Landing spot.** A probe walks the line in 0.25 m steps through the hero's own collision and ground. The blink
  stops at a wall, at the ground's edge, or at a step taller than 1.1 m. Against a wall it happens in place. It
  passes through enemies, as walking does.
- **Timing.** Unseen for 0.14 s; the next dodge is allowed after 0.44 s, the lock of the quickest dodge it
  replaces. I proposed both values and the owner confirmed them.
- **Refused** where a dodge was: swimming, gliding, in a ledge fall, riding, dead, mid-strike, or without 16.5 stamina.
  - Mid-strike means before the strike's cancel point. From there on a dodge cuts its recovery (owner 2026-11-29:
    "Let a dodge cut an attack from its cancel point on the ground too").
  - In a jump, a hover or a bow hop it was refused too, until the owner asked for the dodge there (2026-11-29). It is
    now granted in that air: see [AIR_DODGE_20261129.md](../AIR_DODGE_20261129.md).
- **Phantom Blade.** A blink during a dagger combination ends the attack first, exactly as the other dodges do
  (the controller's dodge hook), and then starts from where the hero is.
- **Other players** see it: the packets' `anim` says `blinkDodge` for 0.3 s; their avatar hides, leaves its
  afterimage and reappears at the far end of the trail.
- The eight-way moves and the R roll stay in the code. `GAME3D_ROLL_KEY_ENABLED` in
  `src/components/game3d/player/game3dBlinkDodge.mjs` brings the roll back. The pause menu hides the "Roll dodges"
  switch and marks the R binding "(off for now)".

## The effect

- **Afterimage**: the body exactly as it stands when the blink starts. Each of its meshes gets a ghost mesh that shares the
  geometry and is bound to a frozen copy of the bone matrices, so nothing is copied or baked. Drawn as an ink
  contour round glass pigment (azurite at the feet to jade at the head), a pale brushed wash inside, glass glints,
  and a thin cinnabar line where it dissolves. It dissolves toward where the hero went, in 0.55 s.
- **Trail**: one Blender-made mesh (696 triangles) stretched between the two spots: a dry-brushed stroke pressed
  down at its start and lifted to a thread, two threads winding round it, a few flying dashes, a cinnabar tip.
  Laid while the hero travels, gone 0.5 s later. Strength 0.5: it is meant to be light.
- **Cost**: one extra draw per body mesh for half a second, one draw for the trail, no lights. Three trails are
  pooled. Every shader is built at load (ghosts and trails get a few unseen draws), so the first blink builds none.
- **Renderers**: GLSL for the classic WebGLRenderer, node twins for WebGPURenderer (WebGPU and its WebGL2 backend).
- **Assets** (headless Blender, deterministic): the trail mesh and a 512 px tiling ink mask
  (R dry-brush streaks, G wash, B spatter).
  `blender -b --factory-startup -P tools/game3d-blink-dodge/build_blink_dodge_fx.py -- public/game3d/vfx/blink-dodge docs/game3d/blink-dodge`

## Files

- `src/components/game3d/player/game3dBlinkDodge.mjs`: rules and maths.
- `src/components/game3d/vfx/Game3DBlinkDodgeVfx.mjs`, `Game3DBlinkDodgeVfxNodes.mjs`: the effect.
- `src/components/game3d/GameWorld3D.jsx`: the double-tap handler, `startBlinkDodge`, the blink in flight.
- `src/components/game3d/player/LunaDashboardPlayerController.jsx`: `requestBlink` (next to the roll; nothing else).
  Like the other requests it takes over from a run stop at once (main's bow locomotion, 788ba18a) and asks the
  Phantom Blade's dodge hook before its busy check (main's PR #489).
- `src/components/game3d/RemotePlayersManager.jsx`: other players' blinks.
- `src/components/game3d/PauseMenu.jsx`: the hidden switch and the R label.
- Tests: `tests/game3d-blink-dodge.test.mjs` (20), `tests/game3d-blink-dodge-vfx.test.mjs` (13).

## Checked (2026-11-28)

Live, on the dev server, with two test characters:

| | WebGPU | WebGPURenderer on WebGL2 (`?renderer=webgl2`) | Classic WebGL (`?renderer=webgl`) |
| --- | --- | --- | --- |
| Adam | checked | checked (W and A) | checked |
| Eve | checked | not run | checked |

- W / A / S / D each blink 3.5 m by the body with the camera behind, in front of and beside the hero; 22 stamina
  each; unseen 0.10 to 0.14 s; the facing is unchanged afterwards.
- The platform edge holds a blink at 11.2 m; the next one happens in place.
- A fifth blink in a row is refused ("Not enough stamina to dodge"). R does nothing.
- The first blink after a load builds no shader: classic WebGL kept 25 programs, and on WebGPU the effect's five
  pipelines all existed before it.
- Repeated blinks and two in-place body swaps left the same number of objects, lights, geometries, textures and
  shaders as before.
- A simulated second player (the real remote-avatar code, fed packets): the avatar hides, the afterimage stays,
  it reappears 3.5 m away with the trail, and its ghosts are released when it leaves. Not tested with two real
  clients.
- After the rebase onto main 788ba18a (the bow locomotion), on WebGPU with Adam: a blink 2 s after entering the
  world, a blink straight after a run, and five blinks with the bow in hand (the afterimage then carries the bow)
  all travelled 3.5 m by the body, and the effect ended each time. A double tap during the bow's equip moment was
  refused, as any dodge is while the hero is busy.
- After the rebase onto main 2485cc3b (the Phantom Blade), on WebGPU with Adam and the daggers: a blink in the
  middle of a frontal cut and one between cuts were both granted, travelled 3.5 m by the body, and ended the
  combination; the next attack opened a new one. A blink out of the passage through an enemy was not run live
  (it needs a target on the platform): the hook and the afterimage's placement for that case are covered by tests.

Tests: the full suite (`node --test --test-reporter=tap tests/ server/game3d/tests/`) compared by failing-test name
with main 2485cc3b: the same 210 tests fail on both, by name. Main has 5090 tests; the branch 5123 (33 new, all
passing). An earlier comparison, on main 7790c11e, found one real regression of mine (the effect's teardown line
sat inside a sequence `tests/game3d-active-effects-dispose.test.mjs` pins) and it is fixed. ESLint is clean on
every changed file.

## For other sessions

- `playerDodgeSequence` still goes up by one per granted blink.
- `planBlinkDestination` (pure) and the world's `blinkStepTo` are meant to be reused to validate a spot or a line.
- **Phantom Blade** (in main since PR #489): `requestBlink` asks the controller's `dodgeCancel` hook before its
  busy check, the line that branch's doc asked for. The world's hook ends the attack, places the hero at the
  resolved spot and shows them; `startBlinkDodge` reads `model.position` after that, and the afterimage is frozen
  from the body's refreshed world matrices, so both start from the resolved spot.
- **The bow's manifestations**: the same hook serves them (place the hero inside it). A general "origin provider"
  registry was discussed and is not built: nothing needs it now.
- Merges cleanly with `claude/sumi-ink-attacks-20261128` (checked with `git merge-tree`).

## Limits

- The flag-gated network remotes pipeline (`enableNetworkRemotes`, off by default) does not show the blink.
- The mobile ROLL button sends R, so it does nothing while the roll is off. DODGE blinks.
- A blink into deep water lands on the bed for a frame before the swim takes over, as walking in does.

## More pictures

- `preview-adam-webgpu.jpg`: Adam on WebGPU, the final head.
- `preview-adam-webgl2.jpg`: Adam on the WebGL2 backend, final look.
- `preview-eve-classic-webgl.jpg`, `preview-other-player-webgpu.jpg`: taken one colour pass earlier (the trail a
  little stronger, the dissolving edge wider).
- `blink_trail_blender.png`: the trail mesh with the baked ink, rendered in Blender as an asset check.
