# Nature sounds: the exploration music back, footsteps from your recordings, plants, trees, streams, thunder and wind by altitude (2026-12-06)

Your first request (21:19 EST): "The music still doesn't play on top of the actual natural music from the background.
When you walk on the plant, there should be a sound effect as well. ... The trees, when they blow, they should have a
sound effect too. When you walk on the ground, to grass, to sand, that should have a sound effect as well. And also
the music that's supposed to be playing, which is the [exploration] music, should be playing in the background as
well, alongside the wind blowing from natural weather, etc. When you're high up in the air, you should hear wind.
When you're above the clouds, you should really hear no wind at all because you're above the clouds."

Your follow-up (22:29 EST), with 29 Epidemic Sound recordings: "The water sound is fine. The walking on water sound
is fine. The wind sound is fine. The rest of them, they're horrible. Walking on dirt sound. Should be low. You should
also hear the person's boots or shoes. ... It should be based off the person's speed, 0 to 100%. That would be for the
grass, desert, and even the water sound. ... you can cut up and mix up together to make different sounds ... So if
I'm walking near a tree or we're walking on dirt near a tree and play that sound, and you will also hear my
footsteps."

Hand-back record: [`docs/project-record/handoffs/20261206-claude-nature-audio.md`](../project-record/handoffs/20261206-claude-nature-audio.md).
Tests: `tests/game3d-nature-audio-20261206.test.mjs`.

**Listen:** [`nature-audio-20261206/nature-sounds-demo.mp3`](nature-audio-20261206/nature-sounds-demo.mp3) (90 s,
recorded in Chromium from the game's own sound code, the files in the game and your exploration music at its in-game
level). In order:

| Time | What you hear |
|---|---|
| 0:01 | Grass at a slow walk (2 m/s), a walk (4 m/s), then a full run (9 m/s) |
| 0:13 | Dirt, walking then running |
| 0:20 | Sand, walking then running |
| 0:27 | Walking on gravel, snow, rock, stone, then wood (3 s each) |
| 0:42 | Walking on the forest floor under trees, in a light breeze |
| 0:47 | Pushing through bushes |
| 0:51 | Standing by trees in a strong wind (30 mph) |
| 0:59 | Walking along the river, then away from it |
| 1:08 | Wading in shallow water |
| 1:12 | A jump, landing on gravel |
| 1:14 | Thunder close by, then (1:21) far away |

## 1. The music was missing from the game

The exploration music (Moonlit Valleys, two versions) and the battle music (Moon Goddess Lullaby, two versions) were
wired into the game, but their files had never been added, so nothing played. I found your originals in your
Downloads folder and added them:

- `public/audio/fallen-sky/exploration/moonlit-valleys-01.mp3` and `-02.mp3`;
- `public/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3` and `-02.mp3` (these match the earlier hand-off's
  checksums).

The exploration music plays out in the world, under the nature sounds and the weather.

## 2. Footsteps, from your recordings

Every step is now cut from your recordings, not synthesised:

- **Your shoe:** the heel comes from your shoe-on-sand recording, so a shoe is heard on every ground.
- **The ground:** on top of the heel, the ground adds its own sound.

| Ground | What it is made of |
|---|---|
| Grass | the heel, soft, with a light swish of leaves (cut from your tree recording) |
| Forest floor | the heel, a dirt step and a crunch of leaf litter |
| Dirt | your slipper-on-dirt steps, pitched a little lower and kept soft: the quietest ground |
| Sand | the crunch of your shoe-on-sand steps with your barefoot-sand steps; running uses your sneaker sprint |
| Gravel | the heel with grains from your sand-slide recording |
| Snow | your sand steps, slowed and muffled into a soft crunch |
| Rock and stone | the heel and the sole's tap; stone has a short hard ring |
| Wood | the heel with the hollow ring of a board |

- **Loudness by speed:** the share of a full run (9 m/s), from 0 to 100%.
  - A slow walk (2 m/s) is about 22%.
  - A walk (4 m/s) is about 44%.
  - A full run is 100%.
  - The same applies to grass, sand, dirt, every other ground, and the wading in water.
- **Step type:** above 6 m/s the steps change to running ones.
- **Variety:** each ground has six walking and six running steps, plus three landings. The same one never plays
  twice running.
- **Wading:** kept as it was, since you said it's fine. It now follows your speed too.

Against the music:

| Where | Level |
|---|---|
| Walking | just under the music |
| Dirt | the quietest |
| A full run | a little over the music |

## 3. Plants, trees and streams

- **Plants:** walking through bushes, ferns, flowers or tall grass plays a rustle from your tree-shaking recording.
  It keeps pace with you, with a brush of leaves as you push in. Both are kept soft.
- **Trees:**
  - Under trees you hear your tree recording, which swells with the gusts.
  - In a strong wind (above about 16 mph) a heavier, lower version joins in for the boughs.
  - The sound plays alongside your footsteps, so walking on dirt near a tree gives you both.
- **Streams:**
  - Your mountain-stream recordings play near the river and the waterfall west of the town.
  - Close up (within about 30 m) you hear the "very close" recording, and the distant one carries out to about 110 m.
  - They fade as you climb or fly away.
- **Birds:** the outdoor nature bed (birds and calm ambience) plays across the atlas. It is loudest in forests and
  meadows, and silent high up and above the clouds.

## 4. Thunder

Thunder now uses your recordings:

| Strike | What you hear |
|---|---|
| Within about 200 m | a sharp crack: your "Thunder Clap, Heavy Impact" and "Loud Clap" |
| Further off | a long muffled roll: your two "Interior Perspective" strikes |
| The further away | the duller and softer |

It still arrives after the flash, as before.

## 5. Wind by altitude (unchanged; you said the wind is fine)

| Where | Wind heard |
|---|---|
| On the ground in the open | as the weather has it |
| On the forest floor | softer (0.6×) |
| 100 m up | about 2.4× |
| Up at the cloud tops (about 240 m) | about 3.4×, the loudest |
| Above the clouds (285 m and up) | **none**: no wind, no rain and no birds |

- **Sky lands:** Cloudborne (about 590 m) is above the clouds and still.
- **Moving fast:** gliding or falling fast adds the rush of air.

## 6. Swimming: clips for the other change in progress (PR #757)

PR #757 adds swimming sounds: strokes, kicks, splashes in and out, and the hush underwater. It has no recordings yet
(they wait on an ElevenLabs key).

- **The clips:** I cut your butterfly-stroke, paddling-splash and underwater recordings into the clips it asks for, in
  the folder and list it reads (`public/game3d/audio/water/`).
- **When they play:** once #757 is merged, the swimming plays them.
- **Wading:** I left out its wading steps, so the wading you liked stays, and you won't hear two at once.
- **Tested together:** the two changes merge cleanly, and their tests pass together.

## Where the sounds come from

- **Your recordings:** footsteps, plants, trees, streams, thunder and swimming, cut and mixed by
  `tools/game3d/nature-sounds/build_nature_sounds.py`. Running it again on your folder rebuilds the same clips.
- **Still synthesised:** the wind, the rush of air and the wading, which you said were fine.
- **What's in the repository:**
  - Only the short cut clips the game plays (3.5 MB) are in it, not your original files: the repository is public.
  - Epidemic Sound's personal plans cover videos and social media, so check that your plan covers a game.
- **Weapon sounds:** the bow, crossbow, knife, sword and fireball recordings are not used yet. That waits on your
  answer.

## Not covered

- **Other worlds:** the classic Wolfveil map and the vortex dungeons get no footsteps. Everything here is on the owner
  atlas.
- **Mounts:** riding has no hoof sounds yet.
- **Lake:** the lake has no lapping.
- **Live check:** I have not walked through the full game with sound. The demo uses the game's own sound code and the
  real files in Chromium, and the rest is checked by tests.
