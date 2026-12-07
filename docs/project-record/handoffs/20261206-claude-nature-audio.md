# Hand-back: exploration music restored, footsteps by surface, plants, trees in the wind, wind by altitude (Claude, 2026-12-06)

## Project / feature
Fallen Sky Game 3D, owner atlas. The owner's request, 2026-12-06 21:19 EST:
- the music doesn't play over the nature background, and the exploration music should play alongside the weather;
- sounds for walking through plants;
- trees blowing in the wind;
- footsteps on grass, sand and other ground;
- wind when high up, and none above the clouds.

"Use the like alarms" was read as natural plant and foliage sounds. Board claim: OWNER-20261206-NATURE-AUDIO. Owner
page: `docs/game3d/NATURE_AUDIO_20261206.md` (with a 57 s demo recording).

## Completed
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
  and the woods clip is 3.5 s at 24 kHz.

## Evidence
- `tests/game3d-nature-audio-20261206.test.mjs`: 12/12. It covers the music files, the synthesis, altitude, the weather
  exposure, surfaces, indexes, the foot detector, the director, the soundscape with a fake context, the wiring, and the
  built atlas.
  - On the built atlas, the surfaces sampled include forest 2548, snow 1804, grass 1430, sand 1171, water 893,
    gravel 872, dirt 839, rock 602, stone 33 and wood 9.
- Related suites (28 files: weather, music, entry audio, death and respawn, flora, and the atlas suites): 173/177. The
  same 4 fail on main 7dd31f1:
  - death-respawn: "the built atlas still accepts every landing" (`atlas-wayshrine-1`: the ground moved);
  - landscapeGeometry: "mounds blend smoothly ...";
  - ownerAtlasRuntime: "the owner's atlas is built as written ...";
  - ownerAtlasRuntime: "solid pieces ...".
- Headless Chromium: the soundscape was recorded through MediaRecorder (`docs/game3d/nature-audio-20261206/`). Steps
  peak at about −7 dBFS, a landing at −4.4. The breeze in a wood is −39 dB RMS and a strong wind −31. Nothing clips.
- ESLint, with the repository rules emulated, is clean on the new files. In the edited files, the only remaining
  findings were already there before this change (the `CustomEvent` global in `weatherSystem.mjs`; GameWorld3D has 22
  before and 22 after).
- NOT played live in the full game; it cannot run here.

## With PR #757 (volumetric clouds, water sounds; open draft, claim OWNER-20261205-WATER-CAVE-PERF)
- A trial merge of the two branches is clean. `game3d-nature-audio-20261206`, `game3d-clouds-water-20261206` and
  `game3d-weather-system-20261206` pass together: 26/26.
- **Cloud tops.** The `surfaceAt` in `updateNatureAudio` asks `worldWeather?.cloudFloorAt?.(x,z,p.y)`. That is a no-op
  on main; with #757 a cloud top is 'cloud', a `SILENT_SURFACES` entry, so there are no footfalls or landing thud.
- **Altitude.** #757's cloud field has bases at 150–215 m (storms −12) and tops up to about 283 m. That is consistent
  with `ATLAS_CLOUD_LAYER` (top 240, quiet 285).
- **Overlap left to resolve after both merge.** #757's wading splashes (`waterSoundDirector.wading`, ElevenLabs
  recordings not yet generated) and the 'water' footsteps here would both play. The fix: skip the nature step when
  `waterSoundDirector.wading` is set (or pass `mode:'wade'`).

## Finding (not fixed here)
#756 re-sculpted the terrain after the respawn points were planned. The stored ground for `atlas-wayshrine-1` (and maybe
others) no longer matches. In game, `atlasRespawnLanding` retests the spot and falls back to `findSafeNearbyRespawn`. To
refresh the points: `node scripts/plan-atlas-respawn-points.mjs`, then rerun `game3d-death-respawn-20261206`.

## Next step
Owner: walk the meadow, a forest, the desert and a road, then climb the new mountain. Glide off it and fly up to
Cloudborne. Check the step levels against the music.

Possible follow-ups:
- hoof sounds when mounted;
- footsteps in classic Wolfveil and the vortex dungeons;
- other players' footsteps.

## Files
New:
- `src/components/game3d/audio/natureSynth.mjs`, `atlasNatureSounds.mjs`, `natureSoundscape.mjs`
- `public/audio/fallen-sky/exploration/moonlit-valleys-01.mp3`, `-02.mp3`
- `public/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3`, `-02.mp3`
- `tests/game3d-nature-audio-20261206.test.mjs`
- `docs/game3d/NATURE_AUDIO_20261206.md`, `docs/game3d/nature-audio-20261206/nature-sounds-demo.mp3`, and this file

Changed (shared):
- `src/components/game3d/weather/weatherAudio.mjs`, `weather/weatherSystem.mjs`
- `src/components/game3d/GameWorld3D.jsx`
- `docs/project-record/FALLEN_SKY_RECORD.md`
