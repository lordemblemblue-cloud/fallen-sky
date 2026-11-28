# Blink dodge (Game 3D)

Owner request, 2026-11-28. Double-tap **W / A / S / D**: the hero vanishes and reappears about 3.5 m away, leaving a
spirit afterimage where they stood and a light trail to where they arrive.

## Owner's decisions (2026-11-28)

| Question | Answer |
| --- | --- |
| Distance | About 3.5 m |
| Old double-tap dodges | Replaced by the blink. The R roll is switched off for now |
| D key | Blinks right, like the other three |
| Costs | Today's dodge values: 22 stamina, 0.45 s invulnerable, no cooldown of its own |

## How it behaves

- **Direction is by the body, never the camera.** W the way the hero faces, S behind, A their left, D their right.
  Walking turns the body toward the keys, so the first tap has already begun turning it: the blink uses the facing
  from before that tap and puts the body back on it. With the camera looking at the hero's face, A therefore goes
  to screen-right (the hero's own left).
- **Landing spot.** A probe walks the line in 0.25 m steps through the hero's own collision and ground. The blink
  stops at a wall, at the ground's edge, or at a step taller than 1.1 m. Against a wall it happens in place.
- **Timing (my values, not the owner's: please confirm).** Unseen for 0.14 s; the next dodge is allowed after
  0.44 s, the lock of the quickest dodge it replaces.
- **Other players** see it: the packets' `anim` says `blinkDodge` for 0.3 s; their avatar hides, leaves its
  afterimage and reappears at the far end of the trail.
- The eight-way moves and the R roll stay in the code. `GAME3D_ROLL_KEY_ENABLED` in
  `src/components/game3d/player/game3dBlinkDodge.mjs` brings the roll back.

## Files

- `src/components/game3d/player/game3dBlinkDodge.mjs`: rules and maths.
- `src/components/game3d/vfx/Game3DBlinkDodgeVfx.mjs` and `Game3DBlinkDodgeVfxNodes.mjs`: the effect (GLSL for
  classic WebGL, node twins for WebGPU).
- `tools/game3d-blink-dodge/build_blink_dodge_fx.py`: the assets, built headless:
  `blender -b --factory-startup -P tools/game3d-blink-dodge/build_blink_dodge_fx.py -- public/game3d/vfx/blink-dodge docs/game3d/blink-dodge`
- Tests: `tests/game3d-blink-dodge.test.mjs`, `tests/game3d-blink-dodge-vfx.test.mjs`.

## Checked live (dev server, 2026-11-28)

| | WebGPU | Classic WebGL (`?renderer=webgl`) |
| --- | --- | --- |
| Adam | checked | checked |
| Eve | not finished | checked |

Each checked cell: W/A/S/D blink 3.5 m by the body with the camera behind, in front and at the side; 22 stamina each;
unseen 0.12 to 0.13 s. Also checked: the platform edge holds the blink at 11.2 m, a fifth blink in a row is refused
for stamina, R does nothing, no object, texture, shader or light is left behind after repeated blinks, and a
simulated second player's blink shows on both renderers.

## Pictures

Taken in the game. They predate the last colour change (the dissolving edge is now a cleaner cinnabar line).

- `preview-adam-webgpu-side.jpg`, `preview-adam-webgpu-fading.jpg`
- `preview-eve-webgl-side.jpg`, `preview-eve-webgl-behind.jpg`
- `preview-other-player-webgpu.jpg`
- `blink_trail_blender.png`: the trail mesh with the baked ink, rendered in Blender as an asset check.

## Not done yet

- The full test suite has not been compared with main by failing-test name on this branch.
- Eve on WebGPU was not checked.
- The flag-gated network remotes pipeline (`enableNetworkRemotes`, off by default) does not show the blink.
- The mobile ROLL button sends R, so it does nothing while the roll is off. DODGE blinks.
