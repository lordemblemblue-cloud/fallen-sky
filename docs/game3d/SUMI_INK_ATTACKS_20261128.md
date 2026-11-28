# Sumi-e ink on every weapon attack (2026-11-28)

The owner asked for sumi-e "splash paint" effects on every weapon attack in Fallen Sky, made in Blender and run on
WebGPU. The owner answered these design questions on 2026-11-28:

| Question | Owner's answer |
| --- | --- |
| When does the ink appear for the sword and daggers? | On the swing (a brush stroke along the blade) and on the hit (a splash on the one struck) |
| When does the ink appear for arrows? | On release (a flick of ink at the bow) and on impact (a splash on the one hit); no trail in flight |
| Colours | One colour per weapon: daggers azure, sword **crimson** `#DC143C`, bow **jade green** `#00A86B`. The owner's later dagger spec ("Fallen Sky — Phantom Blade", section 12: deep black and charcoal ink, *vibrant crimson cutting effects*, celestial blue spiritual energy) supersedes the daggers' azure: their cutting ink is now **crimson** too, and the azure `#007FFF` is kept as their spirit blue (`SUMI_INK_SPIRIT_BLUE`) for the Phantom Blade's spirit effects |
| Ink base | Black sumi ink, with the weapon's colour bleeding through the edges and a glass sheen |
| Who gets splashed | Enemies (monsters, bosses, rogues) and other players hit in PvP |

![The sword's crimson ink: splash frames, the bow flick, drops](sumi-ink/sumi_ink_splash_sword.jpg)
![Brush strokes in crimson (sword and daggers)](sumi-ink/sumi_ink_brush_crimson.jpg)

## What happens in the game

- **Sword and dagger swings.** When a swing's cutting arc starts, a brush stroke follows the blade from 30 % of its
  length to just past its tip. The stroke starts on a point, widens where the brush presses, and breaks into dry
  streaks at its end. It stays whole for 0.1 s after the blade passes, then dries away over 0.5 s, the thinnest ink
  first. With a dagger in each hand, the stroke stays with the blade that cuts (both, when both do).
- **A landed melee hit** splashes ink on the target's body, on the side facing the attacker. The spray flies away
  from the attacker and along the blade's last cut, and a few drops fly off and fall. The splash follows the target
  while it plays (about 1 s). Crits splash bigger.
- **A bow shot** flicks ink off the bow at the moment the bow's clip releases the string.
- **An arrow that hits** splashes ink where the arrow lands, sprayed along its flight.
- **PvP:** the splash on another player appears only when the duel server confirms that the strike hurt them; the
  outgoing swing alone never splashes.

Only a confirmed hit splashes. A miss, a dodge or a block shows the stroke or flick but no splash.

## Timing comes from the clips

No move's timing is written in the ink code. The player controller sends a cue when a swing's cutting arc starts
(`sweep`) and when a shot releases (`hit`), read from each clip's own data: `clip.userData.sweep` / `hit` from
`weapons/weaponComboClips.js` or, for Blender clips, `public/models/animations/weapons/manifest.json`. A stroke measures
its progress in the clip's own time over that clip's sweep window, so a held charge that slows the clip slows the
stroke, and the new dagger and sword clips the animation studio is making will move the ink with them.

## How it is built

| Part | File |
| --- | --- |
| Colours, black ink, glass sheen, which weapon leaves ink | `src/components/game3d/vfx/sumiInk/sumiInkPalette.mjs` (plain data; the blink-dodge effect can read it) |
| Which cue starts which ink, stroke progress, lifetimes, pool sizes | `vfx/sumiInk/sumiInkTiming.mjs` |
| Atlas layout (kept equal to the bake's manifest by a test) | `vfx/sumiInk/sumiInkAtlas.mjs` |
| The two pooled meshes, strokes recorded from the blade anchors, splashes, drops | `vfx/sumiInk/sumiInkEffects.js` |
| GLSL (WebGL fallback) | `vfx/sumiInk/sumiInkMaterials.js` |
| TSL node twins (WebGPU) | `vfx/sumiInk/sumiInkNodes.mjs` |
| Rogue and PvP hits | `vfx/sumiInk/sumiInkWorldHits.js` |

**WebGPU.** Each material is a classic `ShaderMaterial` with a TSL node twin (`lib/webgpuMaterialTwins.js`), the same
pattern as the ink-wash pass: WebGPURenderer draws the twin, the WebGL fallback draws the GLSL, both from the same
uniforms and the same formulas. Nothing is lit, nothing writes depth, no light is added (the effect light pool is
not needed: ink does not glow). Both meshes are added to the scene when the world is created, before the WebGPU
precompile at load, so their pipelines are built with everything else. A test builds both twins' WGSL in Node and
checks that the vertex stages use no fragment-only built-ins (the cause of earlier invalid pipelines).

**Cost.** Two draw calls while ink is on screen, none otherwise: an idle mesh draws zero instances, which three.js
skips. Nothing is allocated per attack: a ring of 192 instanced quads (splashes, flicks, drops) animated on the GPU
from their birth time, eight stroke ribbons of 32 samples, and fixed slots. Splashes, flicks and drops share one
texture and one draw; strokes the other. Everything is disposed with the world (meshes, geometry, both materials,
their twins, both textures, event listeners).

**Hooks in shared files** (small, so the animation studio and blink-dodge sessions keep their files):

- `GameWorld3D.jsx`: the ink is created next to the bow visuals, fed the controller's cues in the existing cue loop,
  splashes a landed PvE melee hit next to `impactFeedback.hit`, updates after the character pose, and is disposed
  with the world.
- `vfx/Game3DBowSpiritBird.mjs`: `onArrowImpact(point, direction)` when an arrow confirmed as a hit reaches its end;
  `markHit()` for a hit confirmed later (a duel server's answer). `fire()` and the HIT / MISS readout are unchanged.
- `social/DuelSystem.jsx`: `axeDuelStrikeConfirmed` when the duel server says the local player's strike hurt the
  opponent (both the dedicated and the classic duel path).
- `EnemyPlayerSpawner.jsx`: its confirmed rogue hit now names the rogue (`rogueId`).

## The assets (made in Blender)

`tools/game3d-sumi-ink/bake_sumi_ink.py` runs headless in its own Blender process (`node tools/game3d-sumi-ink/build.mjs`,
about 11 s). It builds the ink as geometry and renders it top-down with Cycles as data, not as a lit picture:

- splashes: metaball pools with beaded tendrils, teardrop ends and flying drops, 8 frames of growth, thrown towards +x;
- the bow's flick: a fan of tapered streaks thrown along +x from the left of the cell, 4 frames;
- drops: a round drop, a streak, a small splatter, specks;
- brush strokes: about 70 bristle curves per stroke, each with its own ink load, so the stroke is solid where the
  brush presses and breaks into dry streaks ("flying white") where it runs out; four strokes.

Each pixel stores R = how deep the ink lies, G = the bleed past its edge (where the weapon's colour soaks out), B = the
wet glass highlight from the ink's own surface, A = coverage. The game turns that into black ink, the weapon's colour
and the sheen, so one texture serves all three weapons. Output: `public/game3d/vfx/sumi-ink/sumi_ink_splash.png`
(1024 x 1024, 4 x 4 cells), `sumi_ink_brush.png` (1024 x 512) and `manifest.json` (source script, Blender version,
seed, layout, sha256). The ink is original: generated shapes, nothing taken from another game.

## Tests

- `tests/game3d-sumi-ink-timing.test.mjs`: colours, cues, stroke progress, every baked sword and dagger move has a
  sweep and every bow shot a release, and the Blender clip pack's timings for both bodies.
- `tests/game3d-sumi-ink-effects.test.mjs`: pools (a thousand hits allocate nothing new), following, drying, idle,
  dispose, dual daggers, both twins' WGSL, and the real player controller on both fused bodies starting the stroke
  at the clip's sweep and the flick at the clip's release.
- `tests/game3d-sumi-ink-hooks.test.mjs`: the bow's arrow-impact callback, rogue and PvP glue, the hook sites.
- `tests/game3d-sumi-ink-assets.test.mjs`: the manifest matches the files (size, sha256) and the shaders' layout.

## Live check (2026-11-28, own Vite port)

Real attacks through the game's own input and strike resolution, on Adam and on Eve:

| | Adam (WebGPU) | Eve (WebGPU) | `?renderer=webgl` (Eve) |
| --- | --- | --- | --- |
| Sword: stroke, splash on a landed hit | yes | yes | yes |
| Daggers: stroke, splash | yes | yes | not run |
| Bow: release flick, splash where the arrow lands | yes (33 damage) | yes (32 damage) | not run |

- WebGPU: both ink pipelines were already compiled at their first real draw (no late compile, no missing first
  splash), and no pipeline validation or shader compile error was raised in any run.
- WebGL fallback: the classic renderer compiled both ink programs (`SumiInkSplash`, `SumiInkStroke`) without errors
  and draws the same look; the game runs.
- The main world is currently the flat test platform with no enemies: the hits used a stand-in target added to the
  game's boss list in the test tab only (it shows the older blue hit ring as well).

![Sword, Adam, WebGPU](sumi-ink/live_adam_sword.jpg)
![Daggers, Adam, WebGPU](sumi-ink/live_adam_dagger.jpg)
![Bow release flick, Adam, WebGPU](sumi-ink/live_adam_bow_flick.jpg)
![Arrow impact, Adam, WebGPU](sumi-ink/live_adam_bow_impact.jpg)
![Daggers, Eve, WebGPU](sumi-ink/live_eve_dagger.jpg)
![Sword, Eve, WebGL fallback](sumi-ink/live_webgl_fallback_eve_sword.jpg)

Found and fixed live: a round target hid most of a splash that cut into it (splashes are now pulled toward the
camera), and a fast swing's stroke showed corners (two curve samples are now laid between frames).

## Known limits and questions for the owner

- The older light-blue effects step aside for the ink: a sword or dagger swing that draws an ink stroke no longer draws
  the blade ribbon, and a hit by an ink weapon (sword, daggers, bow) no longer draws the blue hit ring (owner,
  2026-11-28: "Remove the ring"). The enemy's flinch stays; unarmed hits keep their ring. Live-checked: sword and
  dagger hits splash and flinch with no ring.
- Other players' swings (seen from your screen) do not leave ink yet, and the player who is hit in a duel does not
  see the splash on themselves; only the attacker sees it on the opponent.
- The ink is painted over by the world's ink-wash look like everything else in the scene (its tones and paper).
- The dagger's other spec effects (white wind, silver trails, spirit-blue phantom outlines, the phantom dissolve) belong
  to the Phantom Blade work, which will ask for them through the hub; `vfx/sumiInk` stays the one ink system.
