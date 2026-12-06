// The story dragon: the owner's Sumi-e Energy Dragon brought in as written, its three-stage fight, its damage
// paths and the dragon power. Run: node --test tests/game3d/story/
/* global URL, Buffer, EventTarget, Event */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { build } from 'esbuild';
import {
  OWNER_DRAGON_SOURCE, OWNER_DRAGON_MODULE, buildOwnerDragonModule, extractOwnerDragonSection, OWNER_DRAGON_SUBSTITUTIONS,
} from '../../../tools/fallen-sky-story/import-owner-dragon.mjs';
import {
  STORY_DRAGON, dragonStageForHp, hitVolumeContains, hitVolumeFor, moveFrameYaw, rebaseOwnerDragon,
  createStoryDragonEncounter, storyDragonMaxHp, storyDragonLevel,
} from '../../../src/components/game3d/story/threads/storyDragonEncounter.mjs';
import { STORY_DRAGONS } from '../../../src/components/game3d/story/threads/threadsStoryRuntime.mjs';
import { withPlayerDamageBonus } from '../../../src/components/game3d/combat/targetDamageBonus.mjs';
import { monsterLevelAt } from '../../../src/components/game3d/monsters/ownerMonsterRoster.mjs';
import { buildOwnerSumieDragon } from '../../../src/components/game3d/story/threads/ownerSumieDragon.mjs';
import {
  collectDragonPower, getDragonPowerDamagePct, hasDragonPower, resetDragonPowersForTests, bindDragonPowerCharacter,
  subscribeDragonPowers,
} from '../../../src/components/game3d/story/threads/dragonPowerStore.mjs';
import { pickForwardCombatTargets } from '../../../src/components/game3d/combat/FreeAimCombatTargets.mjs';
import { createCanvasStub } from './canvasStub.mjs';

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const STEP = 1 / 60;

test('the dragon module is the owner page as written (only the listed substitutions)', () => {
  const html = readFileSync(OWNER_DRAGON_SOURCE, 'utf8');
  assert.equal(readFileSync(OWNER_DRAGON_MODULE, 'utf8').replace(/\r\n/g, '\n'), buildOwnerDragonModule(html), 're-run the importer');
  const { text } = extractOwnerDragonSection(html);
  let generated = readFileSync(OWNER_DRAGON_MODULE, 'utf8').replace(/\r\n/g, '\n');
  for (const { from, to } of OWNER_DRAGON_SUBSTITUTIONS) generated = generated.split(to).join(from);
  assert.ok(generated.includes(text), 'every copied owner line is in the module, in order');
  for (const name of ['class LowPolySumieDragon', 'class ModernVFXManager', 'function updateChoreography', 'const PALETTES',
    'function requestSmoothModeTransition', 'const MOVE_SPECS']) {
    assert.ok(text.includes(name), name);
  }
});

test('stages follow M03: above 70 %, above 35 %, below', () => {
  assert.equal(dragonStageForHp(1000, 1000), 1);
  assert.equal(dragonStageForHp(701, 1000), 1);
  assert.equal(dragonStageForHp(700, 1000), 2);
  assert.equal(dragonStageForHp(351, 1000), 2);
  assert.equal(dragonStageForHp(350, 1000), 3);
  assert.equal(dragonStageForHp(1, 1000), 3);
  assert.deepEqual(STORY_DRAGON.stages.map((s) => s.moves.length), [1, 3, 4]);
  assert.ok(!STORY_DRAGON.stages.some((s) => s.moves.includes('grabcombo')), 'the grab carries its target: left out');
  assert.equal(storyDragonMaxHp(107), 1605, 'level 1: 15 ordinary enemies');
});

test('hit volumes: circles, the dash lines, the ram box, the beam seal', () => {
  const s = STORY_DRAGON.scale;
  assert.ok(hitVolumeContains(STORY_DRAGON.hits.norm_r, 0, 0));
  assert.ok(!hitVolumeContains(STORY_DRAGON.hits.norm_r, 3.5 / s, 0), 'out of a 3 m claw');
  assert.ok(hitVolumeContains(STORY_DRAGON.hits.d2_1, 12, 9.5));
  assert.ok(!hitVolumeContains(STORY_DRAGON.hits.d2_1, 12, -9.5));
  assert.ok(hitVolumeContains(STORY_DRAGON.hits.charge_ram, 0, 3 / s));
  assert.ok(!hitVolumeContains(STORY_DRAGON.hits.charge_ram, 3 / s, 0));
  const beam = hitVolumeFor('groundblast', '');
  assert.ok(hitVolumeContains(beam, 9 / 1, 0), 'the beam reaches the seal\'s drawn ring');
  assert.ok(!hitVolumeContains(beam, 11, 0));
  assert.ok(Math.abs(moveFrameYaw([0, 1], { x: 1, z: 0 }) - Math.PI / 2) < 1e-9);
});

test('re-aiming a move moves the frame, never the dragon', () => {
  const scene = new THREE.Scene();
  const container = new THREE.Group();
  container.scale.setScalar(STORY_DRAGON.scale);
  scene.add(container);
  const h = buildOwnerSumieDragon(THREE, { scene: container, createCanvas: createCanvasStub });
  for (let t = 0; t < 2; t += STEP) h.step(STEP, t);
  h.setMode('normal'); // a bridge under way, as when a fight resets mid-flight
  for (let t = 0; t < 0.3; t += STEP) h.step(STEP, 2 + t);
  const world = (list) => list.map((p) => container.localToWorld(p.clone()));
  const before = [...world(h.dragon.spinePos), ...world(h.dragon.spineBasePos), ...world(h.animState.transCurve.points)];
  rebaseOwnerDragon(THREE, h, container, new THREE.Vector3(30, 4, -12), 1.1);
  const after = [...world(h.dragon.spinePos), ...world(h.dragon.spineBasePos), ...world(h.animState.transCurve.points)];
  before.forEach((p, i) => assert.ok(p.distanceTo(after[i]) < 1e-6, `point ${i}`));
  // and the next frame carries on from there (the drawn chain and the follow chain are one body)
  const head = container.localToWorld(h.dragon.spinePos[0].clone());
  h.step(STEP, 2.4);
  assert.ok(container.localToWorld(h.dragon.spinePos[0].clone()).distanceTo(head) < 1.5);
});

test('the owner\'s seamless page: every move is flown into, never jumped to (a whole fight, all three stages)', () => {
  const { fight, bosses } = makeFight({ barrier: false, player: { x: 3, y: 0, z: 2, alive: true, maxHp: 500, level: 1 } });
  fight.start();
  const head = new THREE.Vector3(), last = new THREE.Vector3();
  const moves = new Set();
  let worst = 0;
  for (let t = 0; t < 60; t += STEP) {
    if (Math.abs(t - 15) < STEP / 2) bosses[0].hp = bosses[0].maxHp * 0.6;
    if (Math.abs(t - 35) < STEP / 2) bosses[0].hp = bosses[0].maxHp * 0.2;
    fight.update(STEP);
    moves.add(fight.getState().move);
    fight.container.localToWorld(head.copy(fight.handle.dragon.spinePos[0]));
    if (t > 0) worst = Math.max(worst, head.distanceTo(last));
    last.copy(head);
  }
  for (const m of ['flight', 'normal', 'dashtwo', 'groundblast', 'charge']) assert.ok(moves.has(m), m);
  // the 2026-12-03 page jumped up to 4 m in one frame between moves; the fastest blitz is under 1 m a frame
  assert.ok(worst < 1.5, `largest head move in one frame: ${worst.toFixed(2)} m`);
});

test('the wingtip trails and the fire beam are drawn on the dragon, in its game frame', () => {
  const scene = new THREE.Scene();
  const container = new THREE.Group();
  container.scale.setScalar(STORY_DRAGON.scale);
  container.position.set(-75, 3, -330); // the M03 clearing
  scene.add(container);
  const h = buildOwnerSumieDragon(THREE, { scene: container, createCanvas: createCanvasStub });
  for (let t = 0; t < 1; t += STEP) h.step(STEP, t);
  const d = h.dragon;
  const tip = container.worldToLocal(d.wings[0].fingerTips[0].getWorldPosition(new THREE.Vector3()));
  assert.ok(d.wingTrails[0].points[0].distanceTo(tip) < 1e-6, 'the trail starts at the wingtip');
  const mouth = d.getMouthWorldPosition(new THREE.Vector3());
  assert.ok(mouth.distanceTo(d.headPos) < 8, 'the beam leaves from the mouth, in the frame the beam is drawn in');
});

test('the dragon meets the player halfway in level (owner: a level-15 dragon fought at level 35 is level 25)', () => {
  assert.equal(storyDragonLevel({ level: 15 }, 35), 25);
  assert.equal(storyDragonLevel({ level: 15 }, 15), 15);
  assert.equal(storyDragonLevel({ level: 15 }, 5), 10, 'below it: halfway down too');
  assert.equal(storyDragonLevel({ level: 15, levelOffset: 4 }, 35), 25, 'its own level wins over the old offset');
  assert.equal(storyDragonLevel({ levelOffset: 4 }, 10), 14, 'no level of its own: the player\'s + offset, as before');
  assert.equal(storyDragonLevel({ level: null, levelOffset: 0 }, 0), 1);
  const byId = Object.fromEntries(STORY_DRAGONS.map(({ def }) => [def.id, def]));
  assert.equal(byId.m03_fractured_beast.level, 3, 'M03: a new character is level 3 when it begins');
  // MAP37's monster level at the dragon's site + the 2 it had over the player: a moved site needs a new level
  const sand = STORY_DRAGONS.find(({ def }) => def.id === 'sand_dragon_map37');
  assert.equal(sand.def.level, monsterLevelAt(sand.site.x, sand.site.z) + 2, 'the Sand Dragon\'s level follows its site');
  assert.equal(byId.white_dragon_island.level, null);
  assert.equal(byId.sumie_dragon_island.level, null);

  // in a fight: its HP and defence follow the halfway level, and so do its hits on the player
  const fightAt = (playerLevel) => {
    const scene = new THREE.Scene();
    const bosses = [];
    const hits = [];
    const player = { x: 0, y: 0, z: 0, alive: true, maxHp: 1000, level: playerLevel };
    const fight = createStoryDragonEncounter({
      THREE, scene, createCanvas: createCanvasStub,
      def: { id: 'level_dragon', name: 'Level Dragon', palette: 'sand', barrier: false, level: 15 },
      arenaCenter: { x: 0, z: 0 }, sampleGroundY: () => 0, getPlayer: () => player,
      applyPlayerDamage: (n, info) => hits.push([n, info.attack]), bossEntities: bosses, setBosses: () => {},
      enemyStatsFor: (level, tier) => ({ maxHP: tier === 'normal' ? 100 * level : 500 * level, defense: level, level }),
    });
    fight.start();
    for (let t = 0; t < 10 && !hits.length; t += STEP) fight.update(STEP);
    return { boss: bosses[0], first: hits[0] };
  };
  const even = fightAt(15), high = fightAt(35), low = fightAt(5);
  assert.equal(high.boss.level, 25);
  assert.equal(high.boss.derived.level, 25);
  assert.equal(high.boss.maxHp, 15 * 100 * 25, 'not the level-35 HP');
  assert.equal(even.first[0], 50, 'even levels: 5 % of max HP');
  assert.equal(high.first[0], 25, 'ten levels above it: half (the game\'s level-gap rule, at its floor)');
  assert.equal(low.boss.level, 10);
  assert.equal(low.first[0], 70, 'five levels below it: 40 % more');
});

test('the first dragon takes 15 % more from the player, wherever a hit lands', async () => {
  assert.equal(withPlayerDamageBonus({ playerDamageBonusPct: 15 }, 100), 115);
  assert.equal(withPlayerDamageBonus({}, 100), 100);
  assert.equal(withPlayerDamageBonus(null, 37), 37);
  assert.equal(withPlayerDamageBonus({ playerDamageBonusPct: -20 }, 100), 100, 'never less');
  // the boss entry carries it from the dragon's definition
  const { fight, bosses } = makeFight();
  fight.start();
  assert.equal(bosses[0].playerDamageBonusPct, 0, 'a dragon without it');
  const m03 = STORY_DRAGONS.find(({ def }) => def.id === 'm03_fractured_beast').def;
  const scene = new THREE.Scene();
  const list = [];
  createStoryDragonEncounter({
    THREE, scene, createCanvas: createCanvasStub, def: m03, arenaCenter: { x: 0, z: 0 }, sampleGroundY: () => 0,
    getPlayer: () => ({ x: 0, y: 0, z: 0, alive: true, maxHp: 500, level: 3 }), applyPlayerDamage: () => {},
    bossEntities: list, setBosses: () => {}, enemyStatsFor: (level) => ({ maxHP: 309, level }),
  }).start();
  assert.equal(list[0].playerDamageBonusPct, 15);
  assert.equal(list[0].maxHp, Math.round(309 * 15 * 0.25), 'a quarter of the original 15 ordinary enemies');
  // the strike path: the number shown is the number taken
  register('./plainJsxHooks.mjs', import.meta.url);
  const { CombatSystem } = await import(new URL('../../../src/components/game3d/combat/CombatSystem.jsx', import.meta.url).href);
  const floats = [];
  const combat = new CombatSystem({ spawnDamageFloat: (id, n) => floats.push(n), playActionSound: () => {} });
  const dragon = { id: 'd', hp: 1000, alive: true, playerDamageBonusPct: 15 };
  const wolf = { id: 'w', hp: 1000, alive: true };
  assert.equal(combat.applyDamage(dragon, 100), 115);
  assert.equal(dragon.hp, 885);
  assert.equal(combat.applyDamage(wolf, 100), 100, 'everything else as before');
  assert.deepEqual(floats, [115, 100]);
  // every other place the player's damage lands on a boss applies it once
  for (const [file, needle] of [
    ['rogueAttackBridge.jsx', 'withPlayerDamageBonus(boss, Number(amount))'], // bow shots at bosses
    ['skills/magic/magicWorldRuntime.mjs', 'withPlayerDamageBonus(enemy, amount)'], // spells
    ['companionAbilityHandler.jsx', 'withPlayerDamageBonus(enemy, damage)'], // companion abilities
    ['legacyTargetedAbilities.jsx', 'withPlayerDamageBonus(enemy,'], // frost tornado, lightning
  ]) assert.ok(read(`../../../src/components/game3d/${file}`).includes(needle), file);
});

function makeFight({ barrier = true, player = { x: 0, y: 0, z: 0, alive: true, maxHp: 500, level: 1 } } = {}) {
  const scene = new THREE.Scene();
  const bosses = [];
  const log = { damage: [], stages: [], barrier: [], interrupts: 0, resets: [], defeated: 0 };
  const fight = createStoryDragonEncounter({
    THREE, scene, createCanvas: createCanvasStub,
    def: { id: 'test_dragon', name: 'Test Dragon', palette: 'black', barrier },
    arenaCenter: { x: 0, z: 0 }, sampleGroundY: () => 0,
    getPlayer: () => player,
    applyPlayerDamage: (n, info) => log.damage.push([n, info.attack]),
    bossEntities: bosses, setBosses: () => {},
    enemyStatsFor: (level, tier) => ({ maxHP: tier === 'normal' ? 107 : 498, defense: 12, level }),
    getBarrierTarget: () => ({ x: 6, z: 2 }),
    onStage: (s) => log.stages.push(s), onBarrierHit: (n) => log.barrier.push(n),
    onInterrupt: () => { log.interrupts++; }, onReset: (r) => log.resets.push(r), onDefeat: () => { log.defeated++; },
  });
  return { fight, bosses, log, scene, player };
}

test('the fight: the boss entry, the owner\'s moves hit a player who stands still, the stages change with HP', () => {
  const { fight, bosses, log } = makeFight();
  fight.start();
  assert.equal(bosses.length, 1);
  const boss = bosses[0];
  assert.ok(boss.isBoss && boss.customMovement && boss.hp === 1605 && boss.hpTanks === 10);
  for (let t = 0; t < 14; t += STEP) fight.update(STEP);
  const attacks = new Set(log.damage.map(([, a]) => a));
  for (const a of ['norm_r', 'norm_l', 'norm_bite']) assert.ok(attacks.has(a), a); // the page's talon, wing and bite
  assert.ok(log.damage.every(([n]) => n > 0 && n <= 500 * 0.09), 'a beginner boss: no hit over 9 % of max HP');
  boss.hp = boss.maxHp * 0.6;
  fight.update(STEP);
  boss.hp = boss.maxHp * 0.2;
  fight.update(STEP);
  assert.deepEqual(log.stages, [1, 2, 3]);
  assert.equal(boss.stage, 3);
});

test('M03 stage 2: the blast at the fragment breaks a barrier segment, damage in its charge interrupts it', () => {
  const { fight, bosses, log } = makeFight({ player: { x: -14, y: 0, z: -10, alive: true, maxHp: 500, level: 1 } });
  fight.start();
  const boss = bosses[0];
  boss.hp = boss.maxHp * 0.6;
  for (let t = 0; t < 12 && log.barrier.length === 0; t += STEP) fight.update(STEP);
  assert.deepEqual(log.barrier, [2], 'one segment lost');
  assert.equal(boss.barrierIntegrity, 2);
  // next blast: strike it during its charge
  for (let t = 0; t < 40 && log.interrupts === 0; t += STEP) {
    const st = fight.getState();
    // the page's charge: u 0.44-0.60 of its 7.6 s cycle = 3.3-4.6 s
    if (st.move === 'groundblast' && st.moveTime > 3.4 && st.moveTime < 4.5 && log.barrier.length === 1) boss.hp -= 0.002 * boss.maxHp;
    fight.update(STEP);
  }
  assert.equal(log.interrupts, 1);
  assert.equal(boss.barrierIntegrity, 2, 'an interrupted blast costs nothing');
});

test('player down or leaving the arena resets the fight to full HP, once', () => {
  const { fight, bosses, log, player } = makeFight();
  fight.start();
  bosses[0].hp = 100;
  player.alive = false;
  for (let i = 0; i < 30; i++) fight.update(STEP);
  assert.deepEqual(log.resets, ['player-down']);
  assert.equal(bosses[0].hp, bosses[0].maxHp);
  player.alive = true;
  player.x = 80;
  for (let t = 0; t < 6; t += STEP) fight.update(STEP);
  assert.deepEqual(log.resets, ['player-down', 'left-arena']);
});

test('every attack path that strikes bosses reaches it: melee at its body\'s edge, and the game\'s target lists', () => {
  const { fight, bosses } = makeFight();
  fight.start();
  for (let t = 0; t < 1; t += STEP) fight.update(STEP);
  const boss = bosses[0];
  const p = boss.group.position;
  const origin = { x: p.x + boss.hitRadius + 1.5, z: p.z };
  const yaw = Math.atan2(p.x - origin.x, p.z - origin.z);
  const picked = pickForwardCombatTargets({ enemies: [], bosses, origin, yaw, maxRange: 2 });
  assert.equal(picked[0]?.target, boss, 'a 2 m swing reaches a big body from its edge');
  const box = new THREE.Box3().setFromObject(boss.group);
  assert.ok(!box.isEmpty() && box.getSize(new THREE.Vector3()).x > 1, 'the bow sees a hit body');
  // GameWorld3D: every hero attack list that names enemies also names the boss list
  const world = read('../../../src/components/game3d/GameWorld3D.jsx');
  for (const needle of ['getEnemies: () => [...enemies, ...bossEntities]', 'bosses: bossEntities',
    'enemies, bosses: bossEntities, origin: model.position']) assert.ok(world.includes(needle), needle);
});

test('defeat goes through the game\'s own boss death; the dragon fades and reports once', async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('../../../src/components/game3d/boss/updateBossMovement.js', import.meta.url))],
    bundle: true, write: false, format: 'esm', platform: 'node',
    resolveExtensions: ['.js', '.jsx', '.mjs'], loader: { '.js': 'jsx' }, logLevel: 'silent',
  });
  const url = 'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64');
  globalThis.window ??= new EventTarget();
  globalThis.CustomEvent ??= class extends Event { constructor(n, o) { super(n); this.detail = o?.detail; } };
  const { updateBossMovement, projectBossHead } = await import(url);
  const { fight, bosses, log } = makeFight();
  fight.start();
  fight.update(STEP);
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  cam.position.set(0, 10, 40); cam.lookAt(bosses[0].hudAnchor); cam.updateMatrixWorld();
  const head = projectBossHead(bosses[0], cam, 800, 600);
  assert.equal(head?.stage, 1);
  assert.equal(head?.barrierSegments, 3);
  bosses[0].hp = 0;
  for (let t = 0; t < 5; t += STEP) {
    updateBossMovement(STEP, bosses, null, false, () => 0);
    fight.update(STEP);
  }
  assert.equal(bosses[0].defeated, true);
  assert.equal(log.defeated, 1);
  assert.equal(fight.container.visible, false);
});

test('dragon power: +5 % damage per dragon, once each, per character', () => {
  resetDragonPowersForTests();
  let pings = 0;
  const off = subscribeDragonPowers(() => { pings++; });
  bindDragonPowerCharacter(() => 'hero-a');
  assert.equal(getDragonPowerDamagePct(), 0);
  assert.equal(collectDragonPower('m03_fractured_beast'), true);
  assert.equal(collectDragonPower('m03_fractured_beast'), false, 'once');
  assert.equal(collectDragonPower('sand_dragon'), true);
  assert.equal(getDragonPowerDamagePct(), 10);
  assert.ok(hasDragonPower('sand_dragon'));
  bindDragonPowerCharacter(() => 'hero-b');
  assert.equal(getDragonPowerDamagePct(), 0, 'another character has none');
  assert.ok(pings >= 3);
  off();
  resetDragonPowersForTests();
  const effects = read('../../../src/components/game3d/axe/balance/AXEBuildEffects.js');
  assert.ok(effects.includes('+ n(getDragonPowerDamagePct())'), 'the sheet\'s damage % carries it');
  assert.ok(read('../../../src/components/game3d/playerHUDStore.jsx').includes('subscribeDragonPowers(recomputeFromBonuses)'));
});
