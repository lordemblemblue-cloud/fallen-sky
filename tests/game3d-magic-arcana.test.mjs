/* global URL */ // node global (eslint.config.js gives node globals to .js/.jsx only)
// Fallen Sky Arcana (owner 2026-12-04): 76 weapon-independent spells and abilities in eleven schools, Skyrim-style
// school levels, Arcane Points, ranks and perks, the live cost path, the ward, the recorded-only spell audio and
// the save rule. Pure modules only; the React page and the world loop have their own structural checks below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  MAGIC_SCHOOLS, MAGIC_SPELL_IDS, MAGIC_TIERS, MAGIC_PERKS, MAGIC_RANK_MAX, magicSchoolLevel, magicSchoolXpForLevel,
  arcanePointBudget, blankMagicArcana, checkMagicSpellAdvance, advanceMagicSpell, checkMagicPerkPurchase,
  buyMagicPerk, checkMagicArcana, magicSpellRank, arcanePointsSpent, magicArcanaState,
} from '../base44/shared/magicArcana.mjs';
import { MAGIC_SPELLS, MAGIC_RANGED_REACH, getMagicSpell } from '../src/components/game3d/skills/magic/magicSpellCatalog.mjs';
import { pickMagicPrimary, magicAimDistance, MAGIC_AIM } from '../src/components/game3d/skills/magic/magicAim.mjs';
import { computeSpellStats, describeSpellStats, OVERCHARGE } from '../src/components/game3d/skills/magic/magicSpellMath.mjs';
import { combatActionCost } from '../src/components/game3d/combat/CombatResourceLedger.mjs';
import { setMagicWard, absorbMagicWard, getMagicWard, clearMagicWard } from '../src/components/game3d/skills/magic/magicWardStore.mjs';
import { SPELL_SOUND_NAMES, spellSoundLayers, spellSoundFiles, SPELL_SOUND_LIBRARY } from '../src/components/game3d/skills/magic/vfx/spellAudio.mjs';
import { checkCharacterSave } from '../base44/shared/characterSaveRules.ts';
import { buildSkillConstellation } from '../src/components/game3d/skills/magic/magicSkillTreeModel.mjs';
import { magicCastGesture, MAGIC_CAST_GESTURE_SECONDS, MAGIC_CAST_GESTURE_RECIPES } from '../src/components/game3d/skills/magic/magicCastGestures.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const HERO = { maxHP: 2000, damage: 300, spellDamagePct: 0 };
const masteryFor = (ids, xp) => Object.fromEntries(ids.map((id) => [id, xp]));

test('at least 50 skills across eleven schools, every id registered once in the shared index', () => {
  assert.ok(MAGIC_SPELLS.length >= 50, `${MAGIC_SPELLS.length} skills`);
  assert.equal(MAGIC_SPELLS.length, 76);
  assert.equal(new Set(MAGIC_SPELLS.map((s) => s.skill_id)).size, MAGIC_SPELLS.length);
  assert.deepEqual([...MAGIC_SPELL_IDS].sort(), MAGIC_SPELLS.map((s) => s.skill_id).sort());
  assert.equal(MAGIC_SCHOOLS.length, 11);
  for (const school of MAGIC_SCHOOLS) assert.ok(MAGIC_SPELLS.some((s) => s.magic.school === school.id), school.id);
  for (const spell of MAGIC_SPELLS) {
    assert.equal(spell.weapon_type, null, spell.skill_id);
    assert.match(spell.skill_id, /^[a-z][a-z0-9_]{1,63}$/);
    assert.ok(MAGIC_TIERS.some((t) => t.id === spell.magic.tier), spell.skill_id);
    assert.ok(['attack', 'support', 'summon', 'passive', 'channel'].includes(spell.magic.kind), spell.skill_id);
    assert.ok(spell.description && spell.skill_name, spell.skill_id);
    assert.ok(spell.magic.vfx?.recipe, spell.skill_id);
  }
});

test('the owner\'s examples exist: fire, lightning, a vampire skill and an Alteration self-heal from the start', () => {
  assert.ok(MAGIC_SPELLS.filter((s) => s.magic.school === 'fire').length >= 5);
  assert.ok(MAGIC_SPELLS.filter((s) => s.magic.school === 'storm').some((s) => /lightning/i.test(s.skill_name)));
  const drain = getMagicSpell('magic_blood_vampiric_drain');
  assert.equal(drain.magic.school, 'blood');
  assert.ok(computeSpellStats(drain, { rank: 1, hero: HERO }).lifesteal > 0);
  const mend = getMagicSpell('magic_alt_mending_flesh');
  assert.equal(mend.magic.school, 'alteration');
  assert.equal(mend.magic.tier, 'novice');
  const stats = computeSpellStats(mend, { rank: 1, hero: HERO });
  assert.ok(stats.hot?.perTick > 0 && stats.hot.ticks > 0, 'Mending Flesh heals the caster over time');
  assert.equal(checkMagicSpellAdvance(blankMagicArcana(), mend.skill_id, { heroLevel: 1, masteryXp: {} }).ok, true);
});

test('every effect recipe a spell names exists', () => {
  const recipes = new Set();
  for (const file of ['spellVfxRecipes.mjs', 'spellVfxForged.mjs']) {
    const text = read('src/components/game3d/skills/magic/vfx/' + file);
    const block = text.slice(text.lastIndexOf('Object.freeze({'));
    for (const m of block.matchAll(/([a-z_]+):\s*[A-Za-z]+Recipe\b/g)) recipes.add(m[1]);
  }
  for (const spell of MAGIC_SPELLS) assert.ok(recipes.has(spell.magic.vfx.recipe), `${spell.skill_id} → ${spell.magic.vfx.recipe}`);
});

test('school level follows summed mastery XP; Arcane Points come from hero level and school levels', () => {
  assert.equal(magicSchoolLevel(0), 1);
  assert.equal(magicSchoolLevel(90_000), 100);
  for (const level of [2, 15, 30, 50, 75, 99]) assert.equal(magicSchoolLevel(magicSchoolXpForLevel(level)), level);
  assert.equal(arcanePointBudget({ heroLevel: 1 }), 3);
  assert.equal(arcanePointBudget({ heroLevel: 10, schoolLevels: { fire: 30, frost: 9 } }), 3 + 9 + 6 + 1);
});

test('learning is gated by school level and points; starters are free; ranks stop at 5', () => {
  const ctx = { heroLevel: 1, masteryXp: {} };
  let save = blankMagicArcana();
  assert.equal(magicSpellRank(save, 'magic_fire_flames'), 1, 'Flames is a starter');
  assert.equal(arcanePointsSpent(save), 0);
  assert.deepEqual(checkMagicSpellAdvance(save, 'magic_fire_fireball', ctx).reason, 'SCHOOL_LEVEL');
  const fire30 = { heroLevel: 1, masteryXp: masteryFor(['magic_fire_firebolt'], magicSchoolXpForLevel(30)) };
  assert.equal(checkMagicSpellAdvance(save, 'magic_fire_fireball', fire30).ok, true);
  // 3 points at level 1 (+6 from fire 30): learn Firebolt (1), upgrade Flames 1→2 (1), 2→3 (2)
  save = advanceMagicSpell(save, 'magic_fire_firebolt', ctx).save;
  save = advanceMagicSpell(save, 'magic_fire_flames', ctx).save;
  assert.equal(checkMagicSpellAdvance(save, 'magic_fire_flames', ctx).reason, 'NOT_ENOUGH_POINTS');
  const rich = { heroLevel: 155, masteryXp: {} };
  save = advanceMagicSpell(save, 'magic_fire_flames', rich).save;
  // the dual loop: rank 4 and 5 also need the spell's own mastery level, earned by using it
  assert.deepEqual(checkMagicSpellAdvance(save, 'magic_fire_flames', rich).reason, 'USAGE_LEVEL');
  const used = { heroLevel: 155, masteryXp: { magic_fire_flames: 72_000 } };
  for (let r = magicSpellRank(save, 'magic_fire_flames'); r < MAGIC_RANK_MAX; r++) save = advanceMagicSpell(save, 'magic_fire_flames', used).save;
  assert.ok(checkMagicArcana(save, rich).some((e) => /needs mastery level/.test(e)));
  assert.deepEqual(checkMagicArcana(save, used), []);
  assert.equal(magicSpellRank(save, 'magic_fire_flames'), 5);
  assert.equal(checkMagicSpellAdvance(save, 'magic_fire_flames', used).reason, 'MAX_RANK');
  assert.equal(checkMagicSpellAdvance(save, 'nope', rich).reason, 'UNKNOWN_SPELL');
});

test('perks: five per school, each rank needs a school level and one point', () => {
  assert.equal(MAGIC_PERKS.length, 55);
  const save = blankMagicArcana();
  assert.equal(checkMagicPerkPurchase(save, 'fire_efficiency', { heroLevel: 5, masteryXp: {} }).ok, true);
  assert.equal(checkMagicPerkPurchase(save, 'fire_capstone', { heroLevel: 5, masteryXp: {} }).reason, 'SCHOOL_LEVEL');
  const bought = buyMagicPerk(save, 'fire_efficiency', { heroLevel: 5, masteryXp: {} });
  assert.equal(bought.save.perks.fire_efficiency, 1);
  assert.equal(checkMagicPerkPurchase(bought.save, 'fire_efficiency', { heroLevel: 5, masteryXp: {} }).reason, 'SCHOOL_LEVEL');
});

test('stored saves are checked against the earned budget and school levels', () => {
  assert.deepEqual(checkMagicArcana({ v: 1, ranks: { magic_fire_firebolt: 2 }, perks: {} }, { heroLevel: 3, masteryXp: {} }), []);
  assert.ok(checkMagicArcana({ v: 1, ranks: { magic_fire_inferno: 1 }, perks: {} }, { heroLevel: 40, masteryXp: {} }).length);
  // the hero level opens a school's gates too (owner 2026-12-05): a level-100 hero may know a master spell
  assert.deepEqual(checkMagicArcana({ v: 1, ranks: { magic_fire_falling_star: 1 }, perks: {} }, { heroLevel: 100, masteryXp: {} }), []);
  const usedBoth = masteryFor(['magic_fire_firebolt', 'magic_frost_frostbite'], 6_000); // mastery level 10, schools only ~21
  assert.ok(checkMagicArcana({ v: 1, ranks: { magic_fire_firebolt: 5, magic_frost_frostbite: 5 }, perks: {} }, { heroLevel: 1, masteryXp: usedBoth })
    .some((e) => /Arcane Points spent/.test(e)));
  assert.ok(checkMagicArcana({ v: 2, ranks: {}, perks: {} }).length);
  assert.ok(checkMagicArcana({ v: 1, ranks: { magic_fire_firebolt: 9 }, perks: {} }, { heroLevel: 155 }).length);
  const state = magicArcanaState(blankMagicArcana(), { heroLevel: 20, masteryXp: {} });
  assert.equal(state.available, state.budget);
});

test('efficiency: school level and Thrift perks cut the cost (never below 15%); ranks, perks and overcharge add power', () => {
  const firebolt = getMagicSpell('magic_fire_firebolt');
  const base = computeSpellStats(firebolt, { rank: 1, schoolLevel: 1, hero: HERO });
  const trained = computeSpellStats(firebolt, { rank: 1, schoolLevel: 100, hero: HERO });
  const thrift = computeSpellStats(firebolt, { rank: 1, schoolLevel: 100, perkRanks: { fire_efficiency: 3 }, hero: HERO });
  assert.ok(trained.cost < base.cost && thrift.cost < trained.cost);
  assert.ok(thrift.costMult >= 0.15);
  const r5 = computeSpellStats(firebolt, { rank: 5, hero: HERO });
  assert.ok(r5.damagePerHit > base.damagePerHit);
  const empowered = computeSpellStats(firebolt, { rank: 1, perkRanks: { fire_empower: 2 }, hero: HERO });
  assert.ok(empowered.damagePerHit > base.damagePerHit);
  const over = computeSpellStats(firebolt, { rank: 1, overcharged: true, hero: HERO });
  assert.ok(Math.abs(over.damagePerHit / base.damagePerHit - OVERCHARGE.power) < 0.05);
  const rows = describeSpellStats(base, r5);
  assert.ok(rows.some(([label]) => label === 'Will cost'));
  assert.ok(rows.some(([label, now, next]) => label === 'Damage per hit' && next && next !== now));
  const shout = computeSpellStats(getMagicSpell('magic_str_war_cry'), { rank: 1, hero: HERO });
  assert.equal(shout.resource, 'stamina');
});

test('the combat ledger charges a spell\'s live cost and leaves every other skill as it was', () => {
  assert.deepEqual(combatActionCost('skill', { skill_type: 'ACTIVE_ATTACK', will_cost: 12 }), { stamina: 0, will: 12 });
  assert.deepEqual(combatActionCost('skill', { skill_type: 'ACTIVE_ATTACK', stamina_cost: 20 }), { stamina: 20, will: 0 });
  assert.deepEqual(combatActionCost('skill', { will_cost: -50 }), { stamina: 0, will: 0 });
  assert.deepEqual(combatActionCost('skill', { will_cost: 1e9 }), { stamina: 0, will: 200 });
  const legacy = combatActionCost('skill', { skill_type: 'ACTIVE_ATTACK', hit_count: 3 });
  assert.ok(legacy.will > 0 && legacy.stamina >= 0);
  assert.deepEqual(combatActionCost('skill', { skill_type: 'ACTIVE_BUFF' }), combatActionCost('skill', { skill_type: 'ACTIVE_BUFF', will_cost: undefined }));
});

test('the ward absorbs once, never stacks, and expires', () => {
  clearMagicWard();
  assert.equal(absorbMagicWard(50), 0);
  setMagicWard(100, 10);
  setMagicWard(60, 10);
  assert.equal(getMagicWard().amount, 100, 'a weaker cast does not lower or stack');
  assert.equal(absorbMagicWard(30), 30);
  assert.equal(absorbMagicWard(500), 70);
  assert.equal(getMagicWard().amount, 0);
  setMagicWard(0, 10);
  assert.equal(getMagicWard().amount, 0);
  clearMagicWard();
  const shim = read('src/components/game3d/skills/buffCompat.jsx');
  assert.match(shim, /absorbMagicWard\(left\)/);
});

test('spell sound is recordings only: no oscillators, no generated noise, every file present, every cue mixed', () => {
  const audio = read('src/components/game3d/skills/magic/vfx/spellAudio.mjs');
  assert.doesNotMatch(audio, /createOscillator|OscillatorNode|PeriodicWave|square|sawtooth|bitcrush/i);
  assert.doesNotMatch(audio, /createBufferSource\(\);\s*src\.buffer = buffers\[(?:'|")?(white|pink|brown)/);
  for (const file of spellSoundFiles()) assert.ok(existsSync(new URL('public/' + file, root)), file);
  const cues = new Set();
  for (const file of ['spellVfxRecipes.mjs', 'spellVfxForged.mjs']) {
    for (const m of read('src/components/game3d/skills/magic/vfx/' + file).matchAll(/sfx\('([a-z]+)'/g)) cues.add(m[1]);
  }
  for (const extra of ['wind', 'drain', 'charge', 'chime', 'dread', 'zap', 'thunder', 'shout', 'slam', 'whoosh']) cues.add(extra);
  for (const cue of cues) {
    assert.ok(SPELL_SOUND_NAMES.includes(cue), `no mix for ${cue}`);
    for (const opts of [{}, { element: 'fire' }, { element: 'frost' }, { element: 'shock' }, { seconds: 2 }]) {
      for (const [group] of spellSoundLayers(cue, opts)) assert.ok(SPELL_SOUND_LIBRARY[group], `${cue}: unknown group ${group}`);
    }
  }
  const list = JSON.parse(read('public/audio/magic/sfx/sfx.json'));
  assert.ok(list.sounds && typeof list.sounds === 'object');
});

test('the Character Vault rejects an Arcana save the hero has not earned', () => {
  const hero = JSON.stringify({ level: 12, xp: 0, baseStats: { strength: 5, dexterity: 5, constitution: 5, focus: 5 }, unspentPoints: 0 });
  const ok = checkCharacterSave({ wwm_player_progression_v1: hero, fs_magic_arcana_v1: JSON.stringify({ v: 1, ranks: { magic_fire_firebolt: 2 }, perks: {} }) });
  assert.equal(ok.ok, true, ok.errors.join('; '));
  const bad = checkCharacterSave({ wwm_player_progression_v1: hero, fs_magic_arcana_v1: JSON.stringify({ v: 1, ranks: { magic_fire_falling_star: 1 }, perks: {} }) });
  assert.equal(bad.ok, false);
});

test('casting: refusals come before any spend; PvP, unlearned and switched-off casts cost nothing', () => {
  const caster = read('src/components/game3d/skills/magic/magicSpellCaster.mjs');
  const order = ['rank < 1', 'isMagicLiveCastingEnabled()', 'ctx.isPvp', 'm.requiresSummon', 'not_enough_health',
    "canSpendCombatResource?.('skill', costed)", "spendCombatResource?.('skill', costed)", 'queueMagicCast('];
  let at = -1;
  for (const marker of order) { const i = caster.indexOf(marker, at + 1); assert.ok(i > at, marker); at = i; }
  const executor = read('src/components/game3d/skills/skillExecutor.jsx');
  assert.match(executor, /if \(skill\.magic\) return castMagicSkill\(skill, ctx, \{ toast, markCasting \}\);/);
  assert.ok(executor.indexOf('if (skill.magic)') < executor.indexOf('const supportedCast'));
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.equal(world.match(/processMagicCasts\(/g)?.length, 1);
  assert.match(world, /import \{ processMagicCasts, magicMoveScaleOf \} from '\.\/skills\/magic\/magicWorldRuntime\.mjs';/);
  const runtime = read('src/components/game3d/skills/magic/magicWorldRuntime.mjs');
  assert.match(runtime, /handleEnemyKill\(\{ \.\.\.ctx, en: enemy \}\)/);
  assert.match(runtime, /if \(hp <= 0 \|\| !\(amount > 0\)/, 'heals never revive a defeated hero');
});

test('the star tree: learn, two rank branches (the upper one usage-gated) and the school\'s five perks', () => {
  const fireball = getMagicSpell('magic_fire_fireball');
  const fresh = buildSkillConstellation({ spell: fireball, rank: 0, masteryLevel: 1, schoolLevel: 10, schoolLabel: 'Pyromancy',
    advance: { ok: false, reason: 'SCHOOL_LEVEL', needed: 30, cost: 3 }, perkCheck: () => ({ ok: false, reason: 'SCHOOL_LEVEL' }) });
  assert.deepEqual(fresh.nodes.map((n) => n.letter), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  const byId = Object.fromEntries(fresh.nodes.map((n) => [n.id, n]));
  assert.equal(byId.base.state, 'locked');
  assert.match(byId.base.status, /Pyromancy 30/);
  assert.equal(byId.potency.state, 'locked');
  assert.ok(fresh.links.every(([, , tone]) => tone === 'dust'));
  // rank 3, but the spell has hardly been used: the upper branch waits for its mastery level
  const used = buildSkillConstellation({ spell: fireball, rank: 3, masteryLevel: 2, schoolLevel: 40, schoolLabel: 'Pyromancy',
    perkRanks: { fire_efficiency: 1 }, advance: { ok: false, reason: 'USAGE_LEVEL', needed: 5, level: 2, cost: 3 }, perkCheck: () => ({ ok: true }) });
  const u = Object.fromEntries(used.nodes.map((n) => [n.id, n]));
  assert.equal(u.base.state, 'maxed');
  assert.equal(u.potency.level, 2);
  assert.equal(u.mastery.state, 'locked');
  assert.match(u.mastery.requirement, /mastery level 5 \(now 2\)/);
  assert.equal(u.efficiency.level, 1);
  assert.equal(u.efficiency.action, 'perk');
  assert.ok(used.links.some(([a, b, tone]) => a === 'base' && b === 'potency' && tone === 'lit'));
  // registry buffs and passives grow by use only
  const legacy = buildSkillConstellation({ spell: { skill_id: 'x', skill_name: 'Guard', skill_type: 'ACTIVE_BUFF', weapon_type: null } });
  assert.equal(legacy.nodes.length, 1);
  assert.equal(legacy.magic, false);
});

test('every spell has a hero cast gesture on the additive moment-gesture layer, and its effect plays sound in the world', () => {
  const gestureFile = read('src/components/game3d/player/playerMomentGestures.mjs');
  const declared = new Set([...gestureFile.slice(0, gestureFile.indexOf('const key')).matchAll(/^\s+([a-zA-Z]+): Object\.freeze\(\{ seconds/gm)].map((m) => m[1]));
  assert.ok(declared.has('skillCast') && declared.has('levelUp'), 'the existing gestures stay');
  for (const kind of Object.keys(MAGIC_CAST_GESTURE_SECONDS)) {
    assert.ok(declared.has(kind), `gesture ${kind} declared`);
    assert.match(gestureFile, new RegExp(`active\\.kind === '${kind}'`), `gesture ${kind} posed`);
  }
  for (const spell of MAGIC_SPELLS) {
    assert.ok(MAGIC_CAST_GESTURE_RECIPES.includes(spell.magic.vfx.recipe), `${spell.skill_id}: recipe ${spell.magic.vfx.recipe} has a gesture`);
    const { gesture, seconds } = magicCastGesture(spell);
    assert.ok(MAGIC_CAST_GESTURE_SECONDS[gesture] === seconds && seconds > 0, spell.skill_id);
  }
  assert.equal(magicCastGesture(getMagicSpell('magic_fire_firebolt')).gesture, 'spellThrow');
  assert.equal(magicCastGesture(getMagicSpell('magic_resto_healing')).gesture, 'spellSelf');
  assert.equal(magicCastGesture(getMagicSpell('magic_conj_familiar')).gesture, 'spellRaise');
  const caster = read('src/components/game3d/skills/magic/magicSpellCaster.mjs');
  assert.ok(caster.indexOf("new CustomEvent('playerSkillCastStart'") > caster.indexOf('queueMagicCast('), 'the gesture is sent only for a paid, queued cast');
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /if \(e\.detail\?\.gesture && momentGestures\.play\(e\.detail\.gesture, \{ seconds: duration \}\)\) return;/);
  assert.equal((world.match(/\r\n/g) || []).length, world.split('\n').length - 1, 'GameWorld3D keeps its CRLF line endings');
  const runtime = read('src/components/game3d/skills/magic/magicWorldRuntime.mjs');
  assert.match(runtime, /sfx: \(name, opts\) => playWorldSpellSound\(name, opts\)/);
  const worldAudio = read('src/components/game3d/skills/magic/magicWorldAudio.mjs');
  assert.match(worldAudio, /import \{ createSpellAudio \} from '\.\/vfx\/spellAudio\.mjs';/);
  assert.doesNotMatch(worldAudio, /createOscillator|OscillatorNode/);
});

test('ranged spells reach as far as the bow and go where the player aims (owner 2026-12-05)', () => {
  // reach: every ranged attack (not a dash, flurry, slam or drain) reaches the bow's 40 m
  assert.equal(MAGIC_RANGED_REACH, 40);
  assert.match(read('src/components/game3d/combat/BowCameraAim.mjs'), /export const BOW_PVE_RANGE = 40;/);
  const SHORT_BY_DESIGN = new Set(['dash', 'flurry', 'slam', 'drain']);
  const ranged = MAGIC_SPELLS.filter((s) => s.magic.kind === 'attack' && ['single', 'area', 'line', 'chain'].includes(s.magic.target) &&
    !SHORT_BY_DESIGN.has(s.magic.vfx.recipe));
  assert.ok(ranged.length >= 25, `${ranged.length} ranged attacks`);
  for (const spell of ranged) {
    assert.ok(spell.magic.range >= MAGIC_RANGED_REACH, `${spell.skill_id}: ${spell.magic.range} m`);
    const stats = computeSpellStats(spell, { rank: 1, masteryLevel: 1, schoolLevel: 1, hero: HERO });
    assert.ok(stats.range >= MAGIC_RANGED_REACH, `${spell.skill_id}: live range ${stats.range}`);
  }
  assert.equal(getMagicSpell('magic_blood_vampiric_drain').magic.range, 20);

  // who: locked, then the centre dot, then 30° of the camera, then 75° of the facing; never behind, never out of reach
  const at = (id, x, z, extra = {}) => ({ id, group: { position: { x, y: 0, z } }, ...extra });
  const origin = { x: 0, y: 0, z: 0 };
  const north = { x: 0, z: 1 }, west = { x: -1, z: 0 }, east = { x: 1, z: 0 };
  const base = { origin, reach: 41, cameraDir: north, facingDir: north };
  const far = at('far', 0, 35), side = at('side', 9, 7);
  const pick = (args) => pickMagicPrimary({ ...base, ...args });
  assert.deepEqual(pick({ enemies: [far, side], lockedId: 'side', reticleTarget: () => far }), { primary: side, how: 'locked' });
  assert.deepEqual(pick({ enemies: [far, side], reticleTarget: () => far }), { primary: far, how: 'reticle' });
  let traced = 0;
  pick({ enemies: [far], lockedId: 'far', reticleTarget: () => { traced += 1; return far; } });
  assert.equal(traced, 0, 'the camera trace only runs when no lock decides');
  const aimed = at('aimed', 0, 28), faced = at('faced', 12, 0);
  assert.deepEqual(pick({ enemies: [aimed, faced], facingDir: east }), { primary: aimed, how: 'assist' }, 'the camera beats the body');
  const left = at('left', -12, 3);
  assert.deepEqual(pick({ enemies: [left], facingDir: west }), { primary: left, how: 'facing' });
  assert.equal(pick({ enemies: [left] }).primary, null, `${MAGIC_AIM.facingDeg}° of the facing, not more`);
  const behind = at('behind', 0.5, -3);
  assert.equal(pick({ enemies: [behind] }).primary, null, 'a directional spell never turns round');
  assert.equal(pick({ enemies: [behind], selfCentred: true, reach: 8 }).primary, behind, 'a self-centred spell takes any direction');
  assert.equal(pick({ enemies: [at('beyond', 0, 45)] }).primary, null);
  assert.equal(pick({ enemies: [at('big', 0, 45, { hitRadius: 5 })] }).how, 'assist', 'reach counts to the edge of a big enemy');
  assert.equal(pick({ enemies: [far], reticleTarget: () => at('stranger', 0, 10) }).how, 'assist', 'the dot only picks a known target');
  // the training dummy: only where the player aims, after any real enemy, never by facing
  const dummy = at('dummy', 1.5, 9, { practiceDummy: true }), real = at('real', -3.5, 18);
  assert.deepEqual(pick({ practice: [dummy] }), { primary: dummy, how: 'assist' });
  assert.deepEqual(pick({ enemies: [real], practice: [dummy] }), { primary: real, how: 'assist' });
  assert.deepEqual(pick({ enemies: [real], practice: [dummy], reticleTarget: () => dummy }), { primary: dummy, how: 'reticle' });
  assert.equal(pick({ practice: [dummy], cameraDir: null }).primary, null);
  // where, with nothing to hit: where the dot meets the world, between 2 m and the spell's range
  assert.equal(magicAimDistance(origin, north, { x: 0.4, z: 15 }, 40), 15);
  assert.equal(magicAimDistance(origin, north, { x: 0, z: 80 }, 40), 40);
  assert.equal(magicAimDistance(origin, north, { x: 0, z: -6 }, 40), 2);
  assert.equal(magicAimDistance(origin, north, null, 40), 40);

  // the world path uses it: the bow's centre-dot trace, the aim point, the aim direction, the dummy shows numbers only
  const runtime = read('src/components/game3d/skills/magic/magicWorldRuntime.mjs');
  for (const needle of ['pickMagicPrimary({', 'selectCameraBowTarget({', 'cameraBowImpactPoint(', 'forward: aim.dir.clone()',
    'aimPoint: aim.aimPoint ? () => space.toLocal(aim.aimPoint) : null', 'if (enemy.practiceDummy) { practiceHit(ctx, enemy, amount); return; }']) {
    assert.ok(runtime.includes(needle), needle);
  }
  const practiceHit = runtime.slice(runtime.indexOf('function practiceHit'), runtime.indexOf('function applyControl'));
  assert.doesNotMatch(practiceHit, /\.hp\s*=|handleEnemyKill|noteHitLanded|healPlayer|updateTargetHP/, 'a dummy hit changes nothing');
  // the effects fly there: misses land on the aim point, projectiles follow a moving target, no hit is cut off
  const recipes = read('src/components/game3d/skills/magic/vfx/spellVfxRecipes.mjs');
  assert.match(recipes, /fallbackPoint\(\) \{\n\s+const aimed = this\.ctx\.aimPoint\?\.\(\);/);
  assert.match(recipes, /function flyer\(effect, \{ from, to, follow = null, time, maxTime = Infinity,/);
  assert.match(recipes, /const hitsPending = this\.events\.some\(ev => !ev\.done\)/);
  assert.doesNotMatch(recipes + read('src/components/game3d/skills/magic/vfx/spellVfxForged.mjs'), /fallbackPoint\(\)\.setY\(/,
    'the aim point keeps its own ground height');
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /getAimColliders: otsCameraColliders, getGroundY: sampleGroundY, getPracticeTargets: practiceTargets \}\);/);
  assert.match(world, /enemies\.find\(\(e\) => e\.id === f\.enemyId\) \|\| practiceTargets\(\)\.find\(\(e\) => e\.id === f\.enemyId\)/);
  assert.equal((world.match(/\r\n/g) || []).length, world.split('\n').length - 1, 'GameWorld3D keeps its CRLF line endings');
});

test('a level-55 hero can learn every tier up to Expert without first practising the school (owner 2026-12-05)', () => {
  const ctx = { heroLevel: 55, masteryXp: {} };
  const save = blankMagicArcana();
  for (const id of ['magic_fire_firebolt', 'magic_fire_flame_cloak', 'magic_fire_fireball', 'magic_fire_inferno']) {
    assert.equal(checkMagicSpellAdvance(save, id, ctx).ok, true, id);
  }
  // master spells (75) wait for hero level 75 or Pyromancy 75
  assert.equal(checkMagicSpellAdvance(save, 'magic_fire_falling_star', ctx).reason, 'SCHOOL_LEVEL');
  assert.equal(checkMagicSpellAdvance(save, 'magic_fire_falling_star', { heroLevel: 75, masteryXp: {} }).ok, true);
  // perks up to school level 50 open at hero level 55
  assert.equal(checkMagicPerkPurchase(save, 'fire_empower', ctx).ok, true);
  assert.equal(checkMagicPerkPurchase(save, 'fire_signature', ctx).reason, 'SCHOOL_LEVEL');
  // the hero level opens gates only: efficiency and Arcane Points still come from practice
  const state = magicArcanaState(save, ctx);
  assert.equal(state.schoolLevels.fire, 1);
  assert.equal(state.gateLevels.fire, 55);
  assert.equal(state.budget, 3 + 54);
});

test('casting is on for everyone; the slot cooldown is the live one; control slows; kills use the hero\'s path', () => {
  const store = read('src/components/game3d/skills/magic/magicArcanaStore.jsx');
  assert.match(store, /get\('magic'\) === '0'\) return false;/);
  assert.match(store, /return true;\n\}/);
  assert.match(store, /registerSkillCooldownResolver\(skill => \(skill\?\.magic \? getSpellStats\(skill\.skill_id\)\?\.cooldown/);
  const hub = read('src/components/game3d/axe/services/AXEUniversalSkillHub.jsx');
  assert.doesNotMatch(hub, /beta/i);
  const loadout = read('src/components/game3d/skills/loadoutStore.jsx');
  assert.match(loadout, /cooldownResolver \? cooldownResolver\(skill\)/);
  const runtime = read('src/components/game3d/skills/magic/magicWorldRuntime.mjs');
  assert.match(runtime, /if \(typeof ctx\.defeatEnemy === 'function'\) ctx\.defeatEnemy\(enemy\);/);
  assert.match(runtime, /freeze: 0, paralyze: 0, stun: 0, stagger: 0, calm: 0, slow: 0\.45/);
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /profile\.speed \* magicMoveScaleOf\(enemy\)/);
  assert.match(world, /defeatEnemy: \(enemy\) => defeatEnemyByPlayer\(enemy, \{ killFlowEligible: false, source: 'magic' \}\)/);
  assert.match(world, /source !== 'magic'\)\r?\n\s*reportWeaponKill/);
  const catalog = read('src/components/game3d/skills/magic/magicSpellCatalog.mjs');
  assert.doesNotMatch(catalog, /cleanse/, 'no promise of a cleanse the game has nothing for');
});
