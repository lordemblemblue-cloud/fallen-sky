# Fallen Sky story on the atlas map: Threads intro M01–M03 and the dragon fights (2026-12-03)

Branch `claude/fallen-sky-story-20261203`, built on the map session's branch `claude/modular-map-20261202`
(b162ecd0, not merged). It runs only on the owner's atlas map (`ownerAtlasMap` in GameWorld3D), so the
draft map (`?fallenSkyMap=draft`) is unchanged. **Not merged; the owner merges.** The map branch has to go
in first, or with it.

Commits: 69fabb27 (dragon encounter) · fb47c917 (intro, voices, NPCs, overlay, wiring) · d178d2a2 (dais
layout, progress per character, tuning, live fixes).

## Owner decisions this follows (2026-12-03)

| Question | Owner's answer |
|---|---|
| Which story, which intro | The Threads of Our Pain; intro = M01–M03, M03 "The Fractured Beast" is the dragon fight |
| NPC models | Meshy, low poly; intro cast first (~40 credits) |
| Dragon model | `sumi_e_energy_dragon_3d_viewer (2).html`: "use this as the dragon" |
| Dragon power | Damage boost, +5 % per dragon (stacks) |
| Variants | One at a story site, 1 or 2 on the floating islands |
| Earlier dragon copy | "Yes, lighter copy" (superseded by the HTML dragon; the quarry dragon is untouched) |

## What is built

### The dragon (`story/threads/storyDragonEncounter.mjs`, `ownerSumieDragon.mjs`)
- `ownerSumieDragon.mjs` is generated from the owner's HTML by `tools/fallen-sky-story/import-owner-dragon.mjs`
  (the page's own geometry, ink look and move animations; the HTML file is read, never changed). Palettes:
  black (M03), sand, white, sumi-e.
- A real boss entry in GameWorld3D's boss list, so everything that targets bosses hits it. **Live-checked:**
  left-click melee (25 per hit at level 1), skill keys (22 per hit), and the bow's camera picker selecting the
  dragon's body. The tests check the melee picker reaching it from its body's edge (`hitRadius`), the bow's
  hit body, and that every GameWorld3D target list that names enemies (`getEnemies` for build effects and
  summons, the melee / combo picker, the bow picker) also names the boss list. Magic and the pack combos were not
  played live one by one.
- HP = 15 ordinary enemies of the player's level × the variant's scale (1605 for the level-1 test hero),
  10 tanks in `BossHeadHPTank` with the stage shown, and in M03 the fragment's barrier (3 segments).
- Three stages from M03's thresholds (A 100–70 %, B 70–35 %, C below 35 %): 1 = the owner's Normal Attack
  combo; 2 adds Fly & Ground Blast (aimed at the fragment in M03; hitting it during its charge interrupts it)
  and Dash-Two; 3 adds the Charge ram, faster with shorter rests. It flies the owner's patrol figure-8 between
  moves. Leaving the arena (40 m) for 5 s resets the fight. Damage = a share of the player's max HP (halved
  after the live run: 5–9 % per hit, beam 2.5 % per tick).
- Defeat → `collectDragonPower(id)` (`dragonPowerStore.mjs`, saved per character) → +5 % damage per dragon
  through `AXEBuildEffects`, shown as a notice.

### The story (`threadsIntroScript.mjs`, `threadsStoryRuntime.mjs`, `threadsDialogue.mjs`, `ThreadsStoryOverlay.jsx`)
- Only the lines written in `docs/game3d/threads-of-our-pain` M01–M03 (68 lines, beats and choices as authored;
  "Woman in the Light" stays her label). Nothing new was written.
- Places: road start (15, -158) on MAP02 → Aldren (FS_NPC_001's spot, 19, -204) → the Lunar Clearing (-75, -330),
  where the woman and the fragment stand on the atlas's Moon Goddess dais (found when it streams in) and the
  twig, the wolf and the lookout lie around it.
- Triggers, choices, walk-away, objective, journal, captions and fades as in the script; progress is saved per
  character in `localStorage` `fallenSky.threadsStory.v1` (M01 → M02 → M03 → done). A player who left before the
  sky event is put back on the road.
- Voices: ElevenLabs, 68 clips in `public/audio/fallen-sky/story` + `voices.json` (1.3 MB), made by
  `tools/fallen-sky-story/record-story-voices.mjs` (Hero = Liam, Aldren = Bill, Woman = Alice, the creature =
  Clyde + Lily at 0.8 speed). The key is read from the doorways worktree's `.env.local` through `--env-file`.
- NPCs: Aldren and the woman are Meshy low-poly models, rigged with the walk clip (`public/game3d/story/npc`,
  1.78 m / 1.8 m). Meshy tasks: previews 01a23c1c-e823…, 01a23c1c-ef24…; refines 01a23c1e-d52c…, 01a23c1e-f573…;
  rigs 01a23c20-6672…, 01a23c20-915f… (40 credits, as approved). The wolf is the existing base44 armored wolf,
  darkened.

### Variants (`STORY_DRAGONS`)
- Sand Dragon at MAP37 (640, -300) after the intro: HP × 1.6, damage × 1.25, +2 levels. **Live-checked:** spawns
  and starts its fight.
- White Dragon and Ink Dragon for the floating islands: defined (HP × 2.2, damage × 1.5, +4 levels), **no site
  yet**: the islands come from the map session.

## Checked

- `node --test tests/game3d/story/` → 14 pass, 0 fail (quest flow M01→done, choices, walk-away, the three stages,
  barrier interrupt, damage paths, power +5 %, leash reset, voice files present).
- `npx eslint --quiet` on the story files → clean.
- Live play-through in the browser pane (WebGL, test character, 2026-12-03): M01 (opening, Aldren, his choices,
  the sky fall, the glow) → M02 (the meeting, the twig, the wolf, the caption, readiness, the safe ring) → M03
  (rise, fight start, the creature's line, stage 1 → 2 at 766 HP → 3 at 518 HP → defeated) → "Dragon power
  collected: +5 % damage (Fractured Beast)" → the aftermath choices ("Your hands are shaking.") → fade → quest
  done, journal "The creature spoke; the woman kept the fragment suspended." The live hero was kept alive and
  turned toward the dragon by a test script; the fight itself was played with real canvas clicks.

## Not done / owner questions

1. **HP and damage tuning.** The M03 fight is about 65 basic hits at level 1; the Sand Dragon is 7416 HP (about
   300 hits). Keep, or scale down?
2. **The owner's dragon flies** (patrol figure-8, about 12 m up between moves), while M03's notes say "no
   flying chase". Melee still reaches it (reach is measured on the ground plane). Keep the flight?
3. **Grab & Fireblast left out:** it lifts its target, and the game cannot lift the player. Build a lift, or leave it?
4. **MAP37's area is a safe zone** in the HUD ("Combat protected"), yet the Sand Dragon fights there. Move the
   site, or change the zone?
5. **Island dragons:** which islands, once the map session has them.
6. **The other 26 NPCs** (Meshy batches, about 20 credits each) and a wounded-wolf model; idle and kneeling
   poses (`meshy_animate`, 3 credits each). Nothing generated beyond the approved 40 credits.
7. **M04 onward** isn't built; it needs its approved material. The moon seam is not built either.
8. **Palettes:** black for M03, sand / white / sumi-e for the variants. Are these right?
9. M03's retry rules (temporary training kit, tutorial XP, the 'assist' option) aren't built. A lost fight
   restarts it at the clearing with ordinary health.

## Known limitations

- In the desktop app's browser pane, WebGPU gives black frames, so the live run used `?renderer=webgl`.
  This was not checked in a normal browser.
- Progress is browser-local (`localStorage`); it isn't on the server.
- `window.__threadsStory` (teleport, jumpTo, state) is a test hook and is on in all builds.
