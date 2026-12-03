// The story dragon: the owner's Sumi-e Energy Dragon brought in as written, its three-stage fight, its damage
// paths and the dragon power. Run: node --test tests/game3d/story/
/* global URL, Buffer, EventTarget, Event */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { build } from 'esbuild';
import {
  OWNER_DRAGON_SOURCE, OWNER_DRAGON_MODULE, buildOwnerDragonModule, extractOwnerDragonSection, OWNER_DRAGON_SUBSTITUTIONS,
} from '../../../tools/fallen-sky-story/import-owner-dragon.mjs';
import {
  STORY_DRAGON, dragonStageForHp, hitVolumeContains, hitVolumeFor, moveFrameYaw, rebaseOwnerDragon,
  createStoryDragonEncounter, storyDragonMaxHp,
} from '../../../src/components/game3d/story/threads/storyDragonEncounter.mjs';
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
  for (const name of ['class LowPolySumieDragon', 'class ModernVFXManager', 'function updateChoreography', 'const PALETTES']) {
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
  assert.ok(hitVolumeContains(STORY_DRAGON.hits.norm_b1, 0, 0));
  assert.ok(!hitVolumeContains(STORY_DRAGON.hits.norm_b1, 3.5 / s, 0), 'out of a 3 m claw');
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
  const before = h.dragon.spinePos.map((p) => container.localToWorld(p.clone()));
  rebaseOwnerDragon(THREE, h, container, new THREE.Vector3(30, 4, -12), 1.1);
  const after = h.dragon.spinePos.map((p) => container.localToWorld(p.clone()));
  before.forEach((p, i) => assert.ok(p.distanceTo(after[i]) < 1e-6, `node ${i}`));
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
  for (const a of ['norm_b1', 'norm_b2', 'norm_bite', 'norm_tail']) assert.ok(attacks.has(a), a);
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
    if (st.move === 'groundblast' && st.moveTime > 2 && st.moveTime < 3.3 && log.barrier.length === 1) boss.hp -= 0.002 * boss.maxHp;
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
