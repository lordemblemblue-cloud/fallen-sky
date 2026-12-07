# Hand-back: exploration music restored; footsteps, plants, trees, streams and thunder from the owner's recordings; wind by altitude (Claude, 2026-12-06)

## Project / feature
Fallen Sky Game 3D, owner atlas. The owner's request, 2026-12-06 21:19 EST:
- the music doesn't play over the nature background, and the exploration music should play alongside the weather;
- sounds for walking through plants;
- trees blowing in the wind;
- footsteps on grass, sand and other ground;
- wind when high up, and none above the clouds.

"Use the like alarms" was read as natural plant and foliage sounds. Board claim: OWNER-20261206-NATURE-AUDIO. Owner
page: `docs/game3d/NATURE_AUDIO_20261206.md` (with a 90 s demo recording).

## Update, 22:29 EST: the owner's recordings
The owner heard the first demo. The wading, the wading steps and the wind were "fine"; "the rest of them, they're
horrible". The owner asked for:
- dirt "should be low";
- "you should also hear the person's boots or shoes";
- loudness "based off the person's speed, 0 to 100%" (grass, desert, water);
- the 29 Epidemic Sound files to be "cut up and mix[ed] up together", "very gentle".

What changed:
- **`tools/game3d/nature-sounds/build_nature_sounds.py`** (new). It takes the folder of the owner's ES_*.mp3 files
  (the files themselves stay out of the public repository) and is deterministic: the run here reproduced the
  committed JSON exactly.
  - It finds the footfalls itself (onsets) and cuts them, dropping slipper slaps and outliers by crest, peak and
    centroid.
  - The heel layer is the deep thumps of "Footsteps Human Sand". Each ground's own layer comes from the barefoot sand,
    sand crunch, sneaker sprint, slipper dirt, sand-slide debris and tree-leaf recordings.
  - Recipes per surface are listed in the owner page.
  - Loudness is normalised per surface (dirt is the lowest), with one global scale so the loudest clip peaks at
    −1 dBFS. Spectrograms were checked: one step per clip, no double slaps.
  - Output:
    - `public/audio/fallen-sky/nature/footsteps.mp3` (mono, 52 s) and `footsteps.json`: 9 surfaces × (6 walk, 6 run,
      3 land), plus 12 leaf brushes;
    - leaves, boughs and rustle beds, and stream near and far, with `beds.json` (RMS for levelling);
    - `public/audio/fallen-sky/weather/thunder-{near,far}-{1,2}.mp3`;
    - `public/game3d/audio/water/*.mp3` and `water.json`: PR #757's swim, splash and underwater keys, with no
      `water_step*` keys, so its wading never doubles ours.
  - Total size: 3.5 MB.
- **`audio/natureSoundscape.mjs`** (rewritten). It plays the recordings:
  - Clips come from the sprite (`start(t, offset, length)`). Chromium's MP3 decode was checked to be sample-exact, and
    no clip plays twice running.
  - Beds are scheduled end to start with equal-power `setValueCurveAtTime` crossfades of 2.5 s. A random first
    offset is used, and a bed stops scheduling after 4 s of silence.
  - Only wading and the rush of air remain synthesised.
  - `NATURE_STEP_GAIN` is 1.8. Bed gains are referenced to −30 dBFS RMS.
- **`audio/atlasNatureSounds.mjs`.**
  - `stepIntensity(speed)` = speed / 9 m/s (the run speed), clamped to 0.12–1. Running starts above 6 m/s
    (walk 4, run 9: `AXEPlayerTraversalConfig`).
  - `atlasStreamLevels(x, z, riverX)` gives near and far levels from the world's `getRiverCenterX` (south of z 480)
    and the falls (−215, −245). The director passes `streamNear` and `streamFar`, fading 8–70 m above the ground.
- **`weather/weatherAudio.mjs`.** Thunder uses the recordings once loaded: a crack when `near` > 0.5 (within about
  200 m), otherwise a roll. A low-pass filter by distance makes far thunder duller. The synthesised thunder remains as
  the fallback.
- **`GameWorld3D.jsx`.** It passes `stream: atlasStreamLevels(p.x, p.z, world.getRiverCenterX)`.
- **Levels in the 90 s Chromium recording**, measured with no music; the music at its 0.35 gain has a 50 ms median of
  −26 dB:

  | What | Level (50 ms p95) |
  |---|---|
  | Walking steps | −25 to −29 dB (dirt −29) |
  | A slow walk | −33 dB |
  | Running | −19 to −22 dB |
  | Trees in a strong wind | −31 dB (median) |
  | The river bank | −33 dB (median) |
  | Close thunder | −15.5 dB |

  Nothing clips.
- **Weapon recordings** (bow, crossbow, knife, sword, fireball): not used. The owner was asked whether they should
  replace the weapon sounds. That touches the shared weapon sound files (`public/game3d/audio/`, the claim
  OWNER-20261205-CAMERA-DESERT-SOUNDS), not the protected bow and dagger timing.

## Completed (first pass, 21:19 request)
- **Music.** The exploration tracks (`EXPLORATION_TRACKS`) and battle tracks (`BATTLE_TRACKS`) were wired, but their
  MP3s were never committed, so nothing played. This was the cause of "the music still doesn't play".
  - The owner's originals were staged from their Downloads (device bridge) and added under `public/audio/fallen-sky/`:
    `exploration/moonlit-valleys-01|02.mp3` and `battle/moon-goddess-lullaby-01|02.mp3`.
  - The battle files match the SHA256 values in the earlier hand-off.
  - All four, and `ambience-nature-loop.mp3`, load and play in Chromium.
- **`audio/natureSynth.mjs`** (new, pure). Sample synthesis into Float32Array:
  - Footsteps for 10 surfaces: grass, forest, dirt, gravel, sand, snow, rock, stone, wood and water. Each is a heel plus
    a toe, with walk, run and landing variants.
  - A leaf brush, and seamless white, pink and brown noise loops.
  - Helpers: a seeded RNG, RBJ biquads and a spectral centroid (FFT).
  - Every component has a raised-cosine tail, so nothing ends in a click.
  - Measured centroids order the surfaces from wood (1.3 kHz) up to rock (7.3 kHz).
- **`audio/atlasNatureSounds.mjs`** (new, pure).
  - `altitudeHearing`: wind exposure is 1.0 on the ground and 0.6 on the forest floor, peaks at about 3.4 at the cloud
    tops (240 m), and is 0 from 285 m. Rain fades from 135 m to 240 m. Birds fade 8–60 m above the ground.
  - `atlasSurfaceAt`, in priority order:
    - water over the feet;
    - sky land keys;
    - roadforge roads (desert → sand, others → gravel);
    - named floors → wood; other named objects → stone;
    - terrain by biome and slope, with sea beaches → sand.
  - `createPointIndex` (plants and trees), and `createFootPlantDetector` (foot bones).
  - `createNatureDirector`: it decides the steps (by foot plant, else by stride), landings, leaf brushes and the four
    beds (rustle, leaves, boughs, rush). There are no steps when swimming, riding, gliding or dead, and teleports are
    ignored.
  - `buildAtlasNatureIndex` covers bushes, studio and botanical flowers, ferns and grass tufts, plus the forest and
    botanical trees.
- **`audio/natureSoundscape.mjs`** (new, Web Audio).
  - The context starts on the first key or click.
  - It holds 6 variants per sound, made in idle moments, and never picks the same variant twice running.
  - Four looped beds; the leaves and boughs wander in pan. A compressor sits on the master.
  - It is muted while in the entry menus.
- **Weather audio.** `weatherAudio.update()` takes `exposure` and `precipHeard`. `weatherSystem` passes
  `player.hearing` (exposure, mph scale, rain heard). Without `hearing`, the result is unchanged.
- **`GameWorld3D.jsx`** (atlas only).
  - It creates the soundscape, the director and the index.
  - It computes `atlasHearing` each frame for the weather.
  - `groundHitAt` returns the floor probe's hit.
  - `updateNatureAudio` reads the foot bones; Mossburn reads as rock and sky lands are handled by name.
  - The `ambience_nature` bed now plays on the atlas, scaled by `BIOME_BIRDS` and `atlasHearing.birds`.
  - It disposes everything on unmount.
- **Sound packs.** The SFX zips in the owner's Downloads were not used: they are music-reduced rips of a gameplay video,
  and the woods clip is 3.5 s at 24 kHz. The synthesised steps of this first pass were replaced at 22:29 by the
  owner's own recordings (above).

## Evidence
- `tests/game3d-nature-audio-20261206.test.mjs`: 15/15. It covers:
  - the music files, the synthesis (still used for wading), altitude and the weather exposure;
  - surfaces, indexes, the foot detector and the director;
  - the recorded assets: every surface with walk, run and land; the clips fit the file; beds levelled; thunder; the
    swim clips for #757 with no wading keys;
  - the soundscape playing the real files with a fake context: clip by ground and pace, gain by speed, no repeats,
    crossfaded beds, muted in menus;
  - speed to loudness, streams, recorded thunder near and far;
  - the wiring, and the built atlas (including the river line).
  - On the built atlas, the surfaces sampled include forest 2548, snow 1804, grass 1430, sand 1171, water 893,
    gravel 872, dirt 839, rock 602, stone 33 and wood 9.
- Related suites (28 files: weather, music, entry audio, death and respawn, flora, and the atlas suites): 176/180. The
  same 4 fail on main 7dd31f1:
  - death-respawn: "the built atlas still accepts every landing" (`atlas-wayshrine-1`: the ground moved);
  - landscapeGeometry: "mounds blend smoothly ...";
  - ownerAtlasRuntime: "the owner's atlas is built as written ...";
  - ownerAtlasRuntime: "solid pieces ...".
- Headless Chromium: the real modules and files, with the exploration music at 0.35, were recorded through
  MediaRecorder (`docs/game3d/nature-audio-20261206/nature-sounds-demo.mp3`, 90 s). All the files load with no console
  errors; the levels are in the update above. The MP3 sprite offsets decode sample-exactly in Chromium (checked with a
  click file).
- ESLint, with the repository rules emulated, is clean on the new files. In the edited files, the only remaining
  findings were already there before this change (the `CustomEvent` global in `weatherSystem.mjs`; GameWorld3D has 22
  before and 22 after).
- NOT played live in the full game; it cannot run here.

## With PR #757 (volumetric clouds, water sounds; open draft, claim OWNER-20261205-WATER-CAVE-PERF)
- A trial merge of the two branches (with the recordings) is clean. `game3d-nature-audio-20261206`,
  `game3d-clouds-water-20261206` and `game3d-weather-system-20261206` pass together: 29/29.
- **Swim clips.** `public/game3d/audio/water/` and `water.json` (the folder and format #757's `createWaterSoundPlayer`
  and `record-water-sounds.mjs` use) hold the owner's swim, splash and underwater clips. #757 plays them once merged.
  The recorder skips existing files unless `--force`.
- **Cloud tops.** The `surfaceAt` in `updateNatureAudio` asks `worldWeather?.cloudFloorAt?.(x,z,p.y)`. That is a no-op
  on main; with #757 a cloud top is 'cloud', a `SILENT_SURFACES` entry, so there are no footfalls or landing thud.
- **Altitude.** #757's cloud field has bases at 150–215 m (storms −12) and tops up to about 283 m. That is consistent
  with `ATLAS_CLOUD_LAYER` (top 240, quiet 285).
- **Wading.** `water.json` has no `water_step*` keys, so #757's wading plays nothing and the wading here (which the
  owner liked) is the only one. If #757 ever records `water_step*`, skip the nature step while
  `waterSoundDirector.wading` is set.

## Finding (not fixed here)
#756 re-sculpted the terrain after the respawn points were planned. The stored ground for `atlas-wayshrine-1` (and maybe
others) no longer matches. In game, `atlasRespawnLanding` retests the spot and falls back to `findSafeNearbyRespawn`. To
refresh the points: `node scripts/plan-atlas-respawn-points.mjs`, then rerun `game3d-death-respawn-20261206`.

## Next step
Owner:
- Walk, then run, on a meadow, a forest floor, dirt, the desert and a road, and walk along the river.
- Climb the new mountain, glide off it and fly up to Cloudborne.
- Check the step levels against the music, and answer whether the weapon recordings should replace the weapon
  sounds.

Possible follow-ups:
- hoof sounds when mounted;
- footsteps in classic Wolfveil and the vortex dungeons;
- other players' footsteps.

## Files
New:
- `src/components/game3d/audio/natureSynth.mjs`, `atlasNatureSounds.mjs`, `natureSoundscape.mjs`
- `tools/game3d/nature-sounds/build_nature_sounds.py`
- `public/audio/fallen-sky/nature/` (footsteps.mp3 and .json, beds.json, leaves, boughs and rustle beds, stream near
  and far)
- `public/audio/fallen-sky/weather/thunder-near-1|2.mp3`, `thunder-far-1|2.mp3`
- `public/game3d/audio/water/` (23 clips and water.json, for #757)
- `public/audio/fallen-sky/exploration/moonlit-valleys-01.mp3`, `-02.mp3`
- `public/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3`, `-02.mp3`
- `tests/game3d-nature-audio-20261206.test.mjs`
- `docs/game3d/NATURE_AUDIO_20261206.md`, `docs/game3d/nature-audio-20261206/nature-sounds-demo.mp3`, and this file

Changed (shared):
- `src/components/game3d/weather/weatherAudio.mjs`, `weather/weatherSystem.mjs`
- `src/components/game3d/GameWorld3D.jsx`
- `docs/project-record/FALLEN_SKY_RECORD.md`
