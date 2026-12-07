# Nature sounds: the exploration music back, footsteps, plants, trees in the wind, and wind by altitude (2026-12-06)

Your request (21:19 EST): "The music still doesn't play on top of the actual natural music from the background. When
you walk on the plant, there should be a sound effect as well. ... The trees, when they blow, they should have a sound
effect too. When you walk on the ground, to grass, to sand, that should have a sound effect as well. And also the music
that's supposed to be playing, which is the [exploration] music, should be playing in the background as well,
alongside the wind blowing from natural weather, etc. When you're high up in the air, you should hear wind. When you're
above the clouds, you should really hear no wind at all because you're above the clouds. Please make it more natural
and fix this."

Hand-back record: [`docs/project-record/handoffs/20261206-claude-nature-audio.md`](../project-record/handoffs/20261206-claude-nature-audio.md).
Tests: `tests/game3d-nature-audio-20261206.test.mjs`.

**Listen:** [`nature-audio-20261206/nature-sounds-demo.mp3`](nature-audio-20261206/nature-sounds-demo.mp3) (57 s,
recorded from the game's own sound code in Chromium). In order:

| Time | What you hear |
|---|---|
| 0:00 | Walking on grass, forest floor, dirt, gravel, sand, snow, rock, stone, wood, then shallow water (about 3 s each) |
| 0:32 | Running on grass |
| 0:35 | Jumping and landing on gravel |
| 0:37 | Pushing through bushes |
| 0:40 | In a wood in a gentle breeze |
| 0:44 | In a wood in a strong wind (the deep sound of the boughs comes in) |
| 0:51 | Gliding, then diving fast |

## 1. The music was missing from the game

The exploration music (Moonlit Valleys, two versions) and the battle music (Moon Goddess Lullaby, two versions) were
wired into the game but their files had never been added, so nothing played. I found your originals in your Downloads
folder and added them:

- `public/audio/fallen-sky/exploration/moonlit-valleys-01.mp3` and `-02.mp3`;
- `public/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3` and `-02.mp3` (these match the checksums in the earlier
  hand-off).

The exploration music now plays out in the world, under the nature sounds and the weather. All four files were checked
to load and play in Chromium. "Moonlit Valhalla.mp3" in your Downloads was not added; nothing in the game asks for it.

## 2. Footsteps by ground

Each step is a heel then a toe, and sounds like what is under your feet. Ten grounds:

- **grass** (meadows, most open land);
- **forest** (leaf litter and twigs in the forests);
- **dirt** (the steppe);
- **gravel** (the roads, and the alpine scree);
- **sand** (the deserts, the desert roads, beaches near the sea, oases);
- **snow**;
- **rock** (steep slopes, Mossburn cave);
- **stone** (buildings, walls, plinths);
- **wood** (floors, steps, decks);
- **water** (wading in the shallows).

How it decides:

- **When a foot lands:** the steps follow the avatar's feet. When the feet can't be read, they follow the distance walked.
- **Pace:** running is quicker, louder and brighter than walking. A jump or fall ends with a landing thud.
- **Variety:** every ground has six versions of each step, and the same one is never played twice running.
- **Sky lands:** grass, snow, sand or stone, by island.
- **Silence:** no steps while swimming, riding, gliding or flying.

## 3. Plants and trees

- **Plants:** walking through bushes, ferns, flowers or tall grass gives a rustle that keeps pace with you. Pushing into
  a plant gives a brush of leaves.
- **Trees:** under trees, the canopy's leaves can be heard, and they swell with the gusts. In a strong wind (above about
  16 mph) the deeper sound of the boughs joins in. Out in the open the trees fall quiet.
- **Birds:** the outdoor nature bed (the birds and calm ambience you already had in Wolfveil) now plays across the
  atlas too. It is loudest in the forests and meadows, faint in the desert and snow, and silent above the clouds.

## 4. Wind by altitude

The weather's wind is now heard according to where you are:

| Where | Wind heard |
|---|---|
| On the ground in the open | as the weather has it |
| On the forest floor | softer (0.6×) |
| 100 m up | about 2.4× |
| Up at the cloud tops (about 240 m) | about 3.4×, the loudest |
| Above the clouds (285 m and up) | **none**: no wind, no rain and no birds |

- **Sky lands:** Cloudborne (about 590 m) is above the clouds, so it is still. Kazehana (about 270 m) sits where the
  wind is fading out. Aethelgard and Sirocco (about 125–130 m) are just under the clouds and get the full wind.
- **Peaks:** a summit high above the plains is windier than a valley.
- **Leaving the ground:** the birds fade once you are more than about 10–60 m up, and the trees' sound fades by about
  45 m.
- **Rain:** the clouds sit at about 135–225 m, so rain fades away as you climb into and above them.
- **Moving fast:** gliding or falling fast adds the rush of air past your ears. It grows with speed and fades as you
  slow.

## 5. Where the sounds come from

No recordings were used: every sound is synthesised in the game, the same way the weather's sounds are. The sound-effect
packs in your Downloads were not used. They are cut from a gameplay video, with the music under them, and the one woods
clip is 3.5 s long at low quality.

## With the volumetric clouds and water sounds (PR #757, open)

Another change in progress, PR #757, adds walkable volumetric clouds and recorded water sounds. The two merge cleanly,
and their tests pass together.

- **Clouds:** its cloud bases sit at 150–215 m, with the tallest storm tops near 283 m. That matches the "above the
  clouds" line here (silent from 285 m). Standing on a cloud top makes no footstep sound.
- **Wading:** #757 also plays recorded splashes when wading. Its recordings are not made yet; that needs the ElevenLabs
  key. Once both changes are in, the synthesised water steps here should give way to those splashes. That is a one-line
  follow-up.

## Not covered

- **Other worlds:** the classic Wolfveil map and the vortex dungeons get no footsteps. Everything here is on the owner
  atlas.
- **Mounts:** riding has no hoof sounds yet.
- **Live check:** I have not walked through the game in a browser with sound. The sound code was recorded in Chromium
  (the demo above), and the rest is checked by tests.
