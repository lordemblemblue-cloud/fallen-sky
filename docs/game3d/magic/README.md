# Fallen Sky Arcana: Universal spells, abilities and the Skill Tree page (2026-12-04)

Owner request (2026-12-04, Claude chat): work on the Falling Sky ability system only (skills, magic, physical
abilities, passives), in the visual-effects style of the six AetherForge preview files; revamp the Universal skills
section with the skills and filters on the left and a 3D viewer, description and upgrade on the right; at least 50
skills inspired by Fable and Skyrim (fire, lightning, a vampire skill, an Alteration self-heal), and Skyrim-like
efficiency gains. Later in the same chat: **no 8-bit, 32-bit or 64-bit sound**, and the page should look like the
owner's Fable × Skyrim "Skill Progression" mockup, with a button that switches the right side between the star tree
and the 3D view.

Status: merged (PR #702). **Finished 2026-12-05** (owner: "finish the skill system ... I think it's in beta right
now. ... I have a character that's actually level 55, and there was some skills I couldn't learn"): casting is on
for everyone, the hero level opens the school gates, and the beta limits are closed (see 6).

## 1. What exists

| Part | Where |
|---|---|
| Shared rules (client + Character Vault): schools, tiers, school levels, Arcane Points, ranks, perks, the usage gate, save check | `base44/shared/magicArcana.mjs` |
| 76 spells and abilities in 11 schools, as registry skills with a `magic` block | `src/components/game3d/skills/magic/magicSpellCatalog.mjs` (pushed into `skillRegistry.jsx`) |
| Live numbers (cost, damage, heals, shields, auras, summons, efficiency, overcharge) | `skills/magic/magicSpellMath.mjs` |
| Character-scoped store (ranks, perks, live stats, overcharge counter, beta flag) | `skills/magic/magicArcanaStore.jsx` |
| Star tree model (pure) | `skills/magic/magicSkillTreeModel.mjs` |
| The Universal page | `axe/services/AXEUniversalSkillHub.jsx` + `.css`, filters in `AXEUniversalSkillModel.mjs` |
| 3D viewer (React) and its stage | `skills/magic/SkillVfxViewer.jsx` + `.css`, `skills/magic/vfx/spellPreviewStage.mjs` |
| Effects: 29 core recipes + 11 AetherForge ports, shared kit, spell space | `skills/magic/vfx/spellVfxRecipes.mjs`, `spellVfxForged.mjs`, `spellVfxKit.mjs`, `spellVfx.mjs` |
| Spell sound (recordings only) | `skills/magic/vfx/spellAudio.mjs`, optional recorder `tools/game3d-magic/record-spell-sounds.mjs`, list `public/audio/magic/sfx/sfx.json` |
| In-world casting (beta) | `skills/magic/magicSpellCaster.mjs`, `magicWorldRuntime.mjs`, `magicWardStore.mjs` |
| Hero cast gestures (owner, 2026-12-05) | `skills/magic/magicCastGestures.mjs` (which gesture per spell) → `player/playerMomentGestures.mjs` (six new additive poses) |
| Spell sound in the world (owner, 2026-12-05) | `skills/magic/magicWorldAudio.mjs` (the same recordings-only mixer as the viewer) |

Shared files touched (one line or one small block each): `skillRegistry.jsx` (push the catalog),
`skillExecutor.jsx` (one early branch for `skill.magic`), `CombatResourceLedger.mjs` (honour an explicit
`will_cost` / `stamina_cost`), `buffCompat.jsx` (the Arcana ward drains after Aegis and the Ascension shield),
`companionAbilityHandler.jsx` (`handleEnemyKill` exported), `GameWorld3D.jsx` (one import, one per-frame call, and two
lines in `handlePlayerSkillCastStart` that play a named spell gesture; CRLF kept), `player/playerMomentGestures.mjs`
(six new gesture kinds; `skillCast` and `levelUp` unchanged),
`AXESkillBookModel.mjs` (Universal includes `magic` skills), `base44/shared/characterSaveRules.ts` (Arcana check).
No bow, dagger, combo or animation file is touched.

## 2. Schools and skills

| School | Resource | Skills (novice → master) |
|---|---|---|
| Pyromancy (fire) | Will | Flames*, Firebolt, Flame Cloak, Fireball, Fire Rune, Inferno, Falling Star |
| Cryomancy (frost) | Will | Frostbite, Ice Spike, Frost Cloak, Frost Nova, Glacial Lance, Blizzard |
| Stormcalling | Will | Sparks, Lightning Bolt, Chain Lightning, Ball Lightning, Storm Cloak, Thunderstorm |
| Restoration | Will | Healing*, Ward, Sun Lance, Recovery (passive), Aura of Dawn, Grand Healing, Sanctuary |
| Alteration | Will | Barkskin, **Mending Flesh (self-heal, novice)**, Pulse of Life, Stoneskin, Telekinetic Barrage, Paralyze, Adamant Hide |
| Conjuration | Will | Bound Blade, Spirit Familiar, Soul Snare, Bound Volley, Ember Sentinel, Frost Golem, Storm Colossus |
| Illusion | Will | Dazzle, Dread, Pacify, Mirror Host, Veil of Shadows, Mind Twist |
| Hemomancy (the vampire school) | Will | Vampiric Drain, Blood Lance, Blood Thirst (passive), Night Swarm, Crimson Mist, Sanguine Feast |
| Strength | stamina | War Cry, Berserk, Earthshatter, Whirlwind, Iron Will, Titan's Fall |
| Swiftness | stamina | Shadow Step, Shadow Rush, Keen Edge (passive), Multi-Strike, Slow Time, Tempest Dance |
| Spirit Arts | Will | the 11 AetherForge techniques (Speed Blitz, Twin Dagger X-Slash, Five Seeking Arrows, Wolf Ranged Slash, Magical Swords, Charged Giant Arrow, Shadow Wolf Summon, Wolf Triple Barrage, Sumi-e Reality Vortex, Spiritual Lightning Dragon, Aerial Dagger Energy Wolf) + Judgment Cut |

`*` starters (rank 1 for free). The AetherForge techniques keep their authored fixed damage from
`skills/aetherforge/aetherforgeUniversalCatalog.mjs`.

## 3. Progression: the dual loop

- **By use (Skyrim).** Every cast trains the skill's own mastery (the existing `skillMasteryStore`, 1–30). A school's
  level (1–100) comes from the summed mastery XP of its skills: `1 + floor(99 · (xp / 90 000)^(1/1.8))`.
- **By points (Fable).** Arcane Points = `3 + (hero level − 1) + Σ floor(school level / 5)`. They buy stars on the
  skill's tree: learning (tier cost 1–5), ranks 2–5 (cost 1, 2, 3, 4) and the school's five perks (1 each).
- **They depend on each other.** Learning a tier needs the school level (novice 1, apprentice 15, adept 30,
  expert 50, master 75) **or the same hero level** (2026-12-05, `magicGateLevel`: a level-55 hero learns up to
  Expert; master spells at hero level 75). With casting off until then, a high-level hero could not raise a school
  and so could not learn past Novice. The hero level opens gates only: Arcane Points and school efficiency still come
  from practice; ranks 4 and 5 also need the skill's own mastery level 5 and 10 (`MAGIC_RANK_USAGE_LEVEL`);
  perks need school levels (Thrift 1/25/50, Empower 20/50, Overcharge 30, Signature 60, Capstone 85).
- **Efficiency (Skyrim).** School level cuts its spells' cost by up to 25 %; Thrift perks by 15/30/45 %; the capstone
  halves expert and master costs; floor 15 % of the base cost. Ranks add power ×1.12/1.26/1.42/1.6 and unlock each
  spell's rank-3 and rank-5 effects. Overcharge makes every 4th cast (3rd for Spirit Arts) +60 % power, +25 % area.

## 4. The Universal page (owner's mockup)

- **Left, Fable:** SKILL title and an Unspent Points badge; icon tabs All, Magic, Buffs, Healing, Combat, with arrows to
  Summons and Passives; search, school, Learned and the "Cast in world (beta)" toggle; gold-framed parchment cards
  with level (mastery), blue EXP bar, "EXP: n% to next level", rank, lock or "Not learned", and a pulsing
  **Evolution Available** tag when a star can be bought. Double-click or right-click equips (the Skill Book's
  canonical `onEquip`); the selected card has an Equip button. Arcana skills must be learned first.
- **Right, Skyrim:** SKILL TREE plaque and the **View Preview / View Tree** toggle. The tree: A Base (learn), B and C
  the rank branches (C waits for the skill's mastery level: "Use in battle"), D–H the school's perks rising to the
  capstone; fiery paths between bought stars, stardust otherwise; hover pulses the paths and previews the star in
  the info card. View Preview swaps in the live 3D viewer inside a rune portal (replay, 1× / 0.4× / 0.15×, sound,
  camera reset; drag to orbit). Footer: Unspent Skill Points orb, **Upgrade Selected Node** (with the next cost or
  the missing requirement in red), and the parchment **Info & Level Stats** card (numbers now → next, XP to the next
  level by usage and the uses that takes).
- Registry buffs and passives without a `magic` block show a one-star tree: they grow by use only.

## 5. Effects and sound

- Recipes play in a **spell space**: a group anchored at the caster and scaled (viewer 0.78; world 0.62 for the
  1.7 m hero), because the AetherForge previews were authored around a 2.8 m dummy. Only `MeshBasicMaterial` /
  `MeshStandardMaterial`, instanced billboards, canvas textures and ribbons (no custom GLSL: the world may run
  WebGPU). All 76 skills render without errors in the harness (section 8).
- **Sound is recordings only** (owner: no 8-bit, 32-bit or 64-bit sound). No oscillators, no generated noise. Each
  of the ~50 cues layers, re-pitches and filters the owner's recordings (`public/game3d/audio`) and the ElevenLabs
  Duelist effects (`public/audio/duelist/sfx`), with a small room reverb. A missing file plays nothing, never a
  stand-in tone. Spell-specific recordings can be made with `tools/game3d-magic/record-spell-sounds.mjs` (the
  owner's ElevenLabs key; `--dry` lists the 42 prompts and sends nothing); a recording named for a cue replaces its
  mix. The viewer's sound is off until the player turns it on.
- **In the world** the same mixer plays every effect's sound cue (`magicWorldAudio.mjs`, one shared audio context,
  preloaded when "Cast in world" is switched on or on the first cast; level 0.6, close to the game's hit sounds,
  which have no volume setting yet). Hits and kills keep the game's own hit and death sounds.

## 6. In-world casting (on for everyone)

Since 2026-12-05 equipped spells cast from their slot keys for every player; the page's beta toggle is gone. `?magic=0`
switches casting off on a developer machine for testing.

- Refusals cost nothing and come first: not learned, beta off, duels (PvP refused), summon command without the
  summon, not enough health for blood costs; then Will/stamina through the world's own ledger.
- **Aiming** (owner 2026-12-05, "make sure each skill if it is range can be cast and aimed at the target"),
  `magicAim.mjs` + `magicWorldRuntime.resolveMagicAim`: the primary target is the locked target (lock-on or a clicked
  enemy), else the enemy under the screen's centre dot (the bow's own trace, `BowCameraAim.selectCameraBowTarget`,
  walls block it), else the nearest within 30° of where the camera looks, else the nearest within 75° of the hero's
  facing. A directional spell never turns round to an enemy behind the hero. With nothing to hit, the spell flies
  where the centre dot meets the world, up to its full range, and lands on the ground there (it used to stop 8.7 m
  ahead). The spell leaves toward the target or the camera's aim, not wherever the body happens to face.
- **Reach**: every ranged spell reaches 40 m, the bow's PvE range (`MAGIC_RANGED_REACH`); 30 spells were 20–36 m.
  Cones, dashes, flurries and slams keep their short reach; Vampiric Drain goes 12 → 20 m.
- **Projectiles land**: bolts, Fireball, the bound weapons, Telekinesis, the Ember Sentinel's orbs, Charged Giant
  Arrow, Five Seeking Arrows and Magical Swords follow a moving target; long shots fly faster (a bolt is at most
  0.85 s in the air, a lance 0.7 s) and the effect stays until the last one lands, so no hit is cut off.
- **The training dummy** (the immortal one by the Fallen Sky start and on the flat platform) can be aimed at like
  the bow's practice arrows: lock-on, the centre dot or the camera's 30° (after any real enemy, never by facing). A
  hit shows its number and changes nothing: no HP, mastery, XP, kill, burn, control or lifesteal.
- Direct hits land on the effect's own impact events, so damage matches the visuals; an attack whose effect never
  reports a hit falls back to one hit per hit count on the primary target.
- Burns, heals over time, damage auras, summons (strike the nearest enemy within 14 m) and control are timed by the
  runtime. Kills use the companion abilities' kill path (XP, score, quests, death animation).
- Shields fill one Arcana ward, drained by `absorbShield()` after Aegis and the Ascension shield.
- **The hero gestures** with every paid cast: the caster sends the usual `playerSkillCastStart` event with a gesture
  name, and the world plays it on the existing additive moment-gesture layer instead of the weapon beam and burst.
  Six poses: `spellThrow` (bolts, orbs, lightning, runes), `spellChannel` (streams, beams, drains), `spellRaise`
  (summons, storms, meteors, Pacify, Dread, the war cry), `spellSelf` (heals, wards, cloaks, veils), `spellSlam`
  (novas, ground slams), `spellSlash` (dashes, flurries, slashes). They layer over whatever the hero is doing, never
  lock input or cancel an attack montage, and the bow, dagger and combo systems are untouched. They are poses on
  the arm, spine and head bones, not new animation clips.
- **Control** stops new attacks and now also the walk (`MAGIC_CONTROL_MOVE`, read by the world's enemy walk):
  frozen, paralysed, stunned, staggered and calmed enemies stand still, slowed ones walk at 45 %, Slow Time 35 %,
  fear 60 %, confusion 50 %.
- **Kills** go through the hero's own kill path (`defeatEnemyByPlayer`, source `magic`): XP, loot, quest credit and
  the death animation, like a weapon kill, without weapon mastery or a kill-flow chain.
- **Slot cooldowns** are each spell's live cooldown (rank and perks, e.g. the -20 % perks), through
  `loadoutStore.registerSkillCooldownResolver`.
- **Summon visuals** last the summon's full time (up to 120 s).
- Mending Flesh's rank 5 promised a cleanse the game has nothing for (no player debuffs exist); it now heals 50 % more
  and its toughened skin absorbs twice as much.
- Still not in duels: PvP casting is refused before any spend (duels are server-checked; Arcana has no server rules
  for them yet).

## 7. Balance proposals (owner approval needed)

Every number here is a proposal: Will costs per tier (8/14/22/32/46; stamina 16–42), damage ranges, rank power,
school-level curve (90 000 XP to 100), Arcane Point formula, tier school levels, perk levels and effects, the usage
gate (mastery 5 and 10 for ranks 4 and 5), overcharge (+60 % / +25 %), ward and heal sizes, summon damage and reach,
the 40 m ranged reach (bow parity), the 30°/75° aim assist and Vampiric Drain's 20 m.

## 8. Verification (2026-12-04/05, this session)

- `node --test tests/game3d-magic-arcana.test.mjs`: 14/14 pass. The two Universal layout tests and the 95-2
  isolation test were updated to the new page; full suite (`node --test tests/*.test.mjs tests/game3d/*.test.mjs`)
  2498 tests, 2211 pass, 269 fail, 18 skipped, against base `0b561e4` 2483 / 2194 / 271 / 18: **no new failures**,
  two old Universal failures now pass.
- Lint: ESLint 9 with an emulation of `eslint.config.js` (recommended core rules; the repo's plugins are not
  installed here) on every touched file: 0 errors. `npm run lint` and `npm run build`: **NOT RUN** (no
  `node_modules`; installs blocked).
- Effects: headless Chrome (SwiftShader) captured all 76 skills; 0 page errors.
- Audio: every cue rendered offline with the real files: 60/60 files decode, all cues audible, none clip.
- Page: the real hub bundled with esbuild (lucide and other uninstalled packages stubbed): learn, equip, tabs,
  arrows, hover info, node upgrade and the preview toggle exercised; screenshots in this folder.
- World: a headless check drives `castSkill` → queue → `processMagicCasts` → effects with fake enemies: the
  refusals, Firebolt hit + burn, Chain Lightning on 3 targets, Healing, Mending Flesh (heal over time + ward
  absorbing a hit), Frost Nova holding attacks, a summon striking, Flame Cloak aura, Vampiric Drain life drain and
  kills; every effect disposed after.
- Follow-up (2026-12-05): gestures checked on a Mixamo-named test rig (hand positions printed and drawn, see
  `cast-gestures-rig.jpg`: the throwing hand ends forward at shoulder height, the raise ends overhead, the slash
  crosses from right to left); the headless world check now shows every paid cast sending its gesture and 22 sound
  cues playing with audio (60/60 recordings loaded). Full suite against the current main `2c03a48` (2484 / 2194 /
  272 / 18): branch 2500 / 2212 / 270 / 18, **no new failures**. `tests/game3d-dodge-flight-moments.test.mjs`
  (which poses a real hero body with the existing gestures) cannot run here (no three/esbuild packages): NOT RUN.
  The new poses have not been seen on the real hero bodies.
- Ranged aiming (2026-12-05): a headless check with a real perspective camera, the bow's trace and the world
  runtime (`castSkill` → `processMagicCasts` → effects). The same scenes on main `77e0001` and on this branch:

  | Scene | main | this branch |
  |---|---|---|
  | Firebolt, nothing targeted: how far it flies | 8.7 m | 40 m |
  | Enemy 35 m away under the centre dot, a nearer one 52° to the side | hits the side one | hits the aimed one |
  | Hero faces east, camera aims north at an enemy 28 m away | hits the one it faces | hits the aimed one |
  | Only an enemy 3 m behind the hero | turns round and hits it | flies ahead, no hit |
  | Every ranged spell (28) at an enemy 38 m away under the dot | 6 hit | 28 hit |
  | Wolf slashes at 36 m; Vampiric Drain at 18 m | no hit | hit |
  | Firebolt at an enemy 32 m away moving 5 m/s sideways | no hit | hit |
  | Training dummy 5 m ahead | ignored | numbers shown, its health and rewards unchanged |

  `node --test tests/game3d-magic-arcana.test.mjs`: 16/16 (the new test checks every ranged reach, the target order
  with a dummy, and the aim distance). Full suite against main `77e0001` (2500 / 2212 / 270 / 18): branch 2501 /
  2213 / 270 / 18, **the same failures, none new**. All 76 effects still render in the viewer, 0 page errors; the
  earlier world check gives the same results. Lint (emulated config) on every touched file: 0 errors (GameWorld3D's
  two `no-useless-assignment` errors at line 3820 are on main too).
- **Live `/gameview` check: NOT RUN.** Nothing here has been seen in the running game.

![Universal page: the star tree](skill-tree-page.jpg)
![Universal page: View Preview](skill-preview-page.jpg)
![Spell cast gestures on a test rig](cast-gestures-rig.jpg)
