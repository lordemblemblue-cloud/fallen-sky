# Hand-back: Fallen Sky Arcana, Universal skills and the Skill Tree page (2026-12-04)

Feature write-up: `docs/game3d/magic/README.md`. This note is the hand-back record (AGENT_HANDOFF_PROTOCOL §5).

## 0. Who did this, with what

| | |
|---|---|
| Agent | Claude (Anthropic), Claude Code tools in a claude.ai cloud session |
| Model | Claude Opus 5.5, model ID `claude-opus-5-5` |
| Session | https://claude.ai/code/session_01TnNVGgQwDE1tNUS4kcNa77 |
| Board claim | `OWNER-20261204-MAGIC-SKILLS`, agentSessionId `claude-magic-skills-20261204`, on `coordination/fallen-sky-workboard` |
| Branch | `claude/magic-skills-20261204`, started from main `0b561e43`, rebased on the main of hand-back time (see the PR) |
| Session tools | Node v22 (`node --test`), esbuild, vendored three r171, Python Playwright + headless Chrome (SwiftShader WebGL), ffprobe/numpy for the sound files. npm installs were blocked: no `node_modules`. |

## Hand-back record

**Project / feature:** Fallen Sky, Game 3D ability system. Universal skills (Arcana spells, physical abilities,
buffs, passives), their effects, sound, progression and the Universal page. Owner request in the claude.ai chat of
2026-12-04 (no backlog or work-package ID was given).

**Branch / head commit / PR:** `claude/magic-skills-20261204`; head and draft PR number are in the PR body (the PR
is opened after this file is committed).

**Completed:**
- 76 weapon-independent skills in 11 schools (`skills/magic/magicSpellCatalog.mjs`), registered in
  `skillRegistry.jsx`; shared rules in `base44/shared/magicArcana.mjs` (school levels from mastery XP, Arcane
  Points, learning by tier, ranks 1–5, the usage gate for ranks 4–5, 55 perks, save check).
- Efficiency like Skyrim: school level and Thrift perks cut cost; ranks and perks add power; overcharge
  (`magicSpellMath.mjs`). The Alteration self-heal (Mending Flesh) is a novice spell, available from the start.
- The Universal page after the owner's Fable × Skyrim mockup (`AXEUniversalSkillHub.jsx` + `.css`,
  `magicSkillTreeModel.mjs`), with the View Preview / View Tree toggle to the 3D viewer (`SkillVfxViewer.jsx`).
- 40 effect recipes in the AetherForge style, the spell space adapter, viewer stage (`skills/magic/vfx/`).
- Spell sound from recordings only, plus an optional ElevenLabs recorder (`tools/game3d-magic/`).
- In-world casting behind an opt-in beta flag (`magicSpellCaster.mjs`, `magicWorldRuntime.mjs`,
  `magicWardStore.mjs`), wired through one early branch in `skillExecutor.castSkill` and one per-frame call in
  `GameWorld3D.jsx`.
- Character Vault check for `fs_magic_arcana_v1` in `base44/shared/characterSaveRules.ts`.

**Approved:** the request itself (owner, chat 2026-12-04: the skills, the page layout, the mockup, "you can touch the
weapon system", no 8/32/64-bit sound). Nothing here has been reviewed or approved by the owner yet.

**Follow-up (owner, 2026-12-05: "can you do the rest of it"):** hero cast gestures (`skills/magic/magicCastGestures.mjs`,
six new additive poses in `player/playerMomentGestures.mjs`, +2 lines in `GameWorld3D.jsx` `handlePlayerSkillCastStart`)
and spell sound in the world (`skills/magic/magicWorldAudio.mjs`, the same recordings-only mixer).

**Follow-up 2 (owner, 2026-12-05: "make sure each skill if it is range can be cast and aimed at the target … it seem
like the skill doesnt hit the target and or doesnt go far enough"):** branch `claude/magic-ranged-aim-20261205` from
main `77e0001`. Ranged spells are aimed like the bow (lock-on, else the centre dot via `BowCameraAim`, else 30° of the
camera, else 75° of the facing; never behind) in the new pure `skills/magic/magicAim.mjs`; a miss flies to where the dot
meets the world at full range instead of stopping 8.7 m ahead; every ranged spell reaches the bow's 40 m
(`MAGIC_RANGED_REACH`, Vampiric Drain 12 → 20 m); projectiles follow moving targets, long shots are capped in flight
time and effects stay until their last hit lands (`vfx/spellVfxRecipes.mjs`, `vfx/spellVfxForged.mjs`); the immortal
training dummy can be aimed at and shows numbers only. `GameWorld3D.jsx`: the `processMagicCasts` call gains
`getAimColliders`, `getGroundY`, `getPracticeTargets`, and the float lookup also finds the dummy (CRLF kept).
Measured on main vs branch with the same headless scenes: 6 of 28 ranged spells hit an enemy 38 m away vs 28 of 28
(table in `docs/game3d/magic/README.md` §8).

**Left incomplete:**
- Live `/gameview` check (not available in this session); the new poses have not been seen on the real hero bodies;
  the aiming has not been tried with the real camera, lock-on and colliders.
- Bosses (`bossEntities`, the quarry dragon) and rogues are not Arcana targets yet: their encounters have their own
  damage paths. The hero's body is not turned toward the spell (the spell leaves toward the aim from the hero's chest).
- Enemy movement slow for control spells (no enemy speed field exists; control only stops new attacks).
- Per-perk cooldown changes on the slot cooldown; cleanse.
- Spell-specific recordings (needs the owner's ElevenLabs key; the recorder is ready, `--dry` lists 42 prompts).

**Next step:** owner review of the page and the balance proposals; a live `/gameview` pass with "Cast in world" on
(learn Healing/Flames, equip, cast against training enemies, watch Will, heals, ward, kills, cooldowns); then decide
whether casting leaves beta.

**Files changed:** new — `base44/shared/magicArcana.mjs`, `src/components/game3d/skills/magic/**` (catalog, math,
store, tree model, caster, world runtime, ward store, viewer, `vfx/*`), `axe/services/AXEUniversalSkillHub.css`,
`public/audio/magic/sfx/sfx.json`, `tools/game3d-magic/record-spell-sounds.mjs`, `tests/game3d-magic-arcana.test.mjs`,
`docs/game3d/magic/*`, this file. Changed — `axe/services/AXEUniversalSkillHub.jsx` (rewritten),
`AXEUniversalSkillModel.mjs`, `AXESkillBookModel.mjs` (one condition), `skills/skillRegistry.jsx` (one push),
`skills/skillExecutor.jsx` (one import, one branch), `combat/CombatResourceLedger.mjs` (explicit cost),
`skills/buffCompat.jsx` (ward in `absorbShield`), `companionAbilityHandler.jsx` (export), `GameWorld3D.jsx` (one
import, one call, two lines in `handlePlayerSkillCastStart`), `player/playerMomentGestures.mjs` (six new gestures), `base44/shared/characterSaveRules.ts` (one check), three tests updated to the new page
(`game3d-universal-skill-layout`, `game3d-clone-universal-split-skillbook`, `game3d-clone-skillbook-companion-95-2-isolation`).

**Decisions to preserve:**
- Recordings only for spell sound (owner, 2026-12-04). Do not add oscillator or noise synthesis back.
- The Universal page layout follows the owner's mockup (2026-12-04); its three updated tests pin it.
- Casting stays opt-in until a live check: refusals before any spend; PvP refused; one ledger.
- Effects use only basic/standard materials (WebGPU renderer); recipes play in the spell space (0.78 viewer, 0.62 world).
- Spell cast animation is the additive moment-gesture layer (no new clips): it must never lock input or cancel a montage.
- Owner-protected bow/dagger/combo systems were not touched (AGENTS.md); Arcana only reads the bow's aim helpers
  (`BowCameraAim.mjs`) and the training dummy, never their code.
- Ranged spells use the bow's reticle trace and range (40 m); the training dummy only ever shows numbers.

**Assets required:** none new. Sound mixes reuse `public/game3d/audio` (owner recordings, see its manifest) and
`public/audio/duelist/sfx` (made with ElevenLabs by `tools/duelist/record-ability-sounds.mjs`, owner-requested
2026-11-22). Optional new recordings would come from the same ElevenLabs account.

**Unresolved dependencies:** none blocking. Balance values need owner approval.

**Tests performed:**
- `node --test tests/game3d-magic-arcana.test.mjs` — 14 pass, 0 fail (first hand-back).
- `node --test tests/game3d-universal-skill-layout.test.mjs` — 6/6; `tests/game3d-clone-universal-split-skillbook.test.mjs` — 5/5;
  `tests/game3d-clone-skillbook-companion-95-2-isolation.test.mjs` — 3 pass, 1 fail (the same test fails on base).
- Full suite `node --test tests/*.test.mjs tests/game3d/*.test.mjs` (Node 22, no `node_modules`): after the follow-up,
  branch 2500 tests, 2212 pass, 270 fail, 18 skipped; current main `2c03a48` 2484 / 2194 / 272 / 18. Failing-name diff:
  no new failures; two old Universal layout failures now pass. (First hand-back: 2498 / 2211 / 269 / 18 vs base `0b561e4`.)
- `node --test tests/game3d-magic-arcana.test.mjs` after the follow-up: 15 pass, 0 fail.
- Follow-up 2: `node --test tests/game3d-magic-arcana.test.mjs` 16 pass, 0 fail; full suite against main `77e0001`
  (2500 / 2212 / 270 / 18): branch 2501 / 2213 / 270 / 18, failing-name diff empty. Headless aiming check (real
  camera, the bow's trace, the world runtime) on main and branch: see the README table. 76/76 effects still render.
- `tests/game3d-dodge-flight-moments.test.mjs` (poses a real hero with the existing gestures): NOT RUN here (no three/esbuild).
- ESLint 9 with an emulation of `eslint.config.js` on every touched file: 0 errors. `npm run lint`, `npm run build`: NOT RUN.
- Harness checks (headless Chrome, SwiftShader): 76/76 effects render without page errors; 60/60 sound files decode
  and every cue renders audibly without clipping (offline); the real page bundle exercised (tabs, arrows, search,
  learn, equip, node upgrade, hover info, preview toggle); a headless world check of casting (refusals, hits, burns,
  chain, heals, heal over time, ward, control hold, summon, aura, life drain, kills, disposal).

**Live / visual checks:** harness screenshots only (in `docs/game3d/magic/`, including `cast-gestures-rig.jpg`: the six
gestures on a Mixamo-named test rig). Live `/gameview`: NOT RUN.

**Remaining problems:** see "Left incomplete". Risks: the world kill path is the companion one (no loot or
kill-flow extras); new combat code is unproven live; Will costs may feel high with the default 77 Will.

**Missing information filed:** none.
