// The dungeon and raid bosses and the way out by the entrance (owner, 2026-12-05: "Each boss should have their own
// attack patterns as well. They should be able to attack you, so make sure that works, and make sure that you're able
// to exit the dungeon as well. The same way you came in, it should be the same way you'll be able to leave").
// src/components/game3d/encounters/; docs/game3d/ENCOUNTERS_20261205.md
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { atlasCanvasDocument } from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import { createCanvasStub } from './game3d/story/canvasStub.mjs';
import { createRaidDungeon } from '../src/components/game3d/worlds/raids/raidDungeons.mjs';
import { createFS2NativeDungeon } from '../src/components/game3d/worlds/fallenSky2/nativeDungeon.mjs';
import { RAID_ABYSSAL, RAID_GOLDEN_DRAGON } from '../src/components/game3d/worlds/raids/raidRegions.mjs';
import { FS2_SAND, FS2_WATER } from '../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs';
import { getAXEEnemyStats } from '../src/components/game3d/axe/balance/AXEPowerBudget.js';
import { pickForwardCombatTargets } from '../src/components/game3d/combat/FreeAimCombatTargets.mjs';
import {
  DEG, attackFits, bossStrikeDamage, createBossBrain, phaseFor, planAttack, seededRandom, shapeContains, yawToward,
} from '../src/components/game3d/encounters/bossAttackPatterns.mjs';
import {
  DUNGEON_BOSSES, DUNGEON_ENTRANCE_EXITS, GOLDEN_DRAGON, LEVIATHAN_WYRM, SAND_BASILISK, SHADOW_LYCANTHROPE,
  dungeonBossFor, entranceExitFor, mossburnGuardianDef,
} from '../src/components/game3d/encounters/dungeonBossRoster.mjs';
import { createBossTelegraphs, createDungeonBossEncounter } from '../src/components/game3d/encounters/dungeonBossEncounter.mjs';
import { createDungeonEntranceExit, createEntranceExitFor } from '../src/components/game3d/encounters/dungeonEntranceExit.mjs';
import { OWNER_GIANT_BOSSES, OWNER_MINI_BOSSES } from '../src/components/game3d/monsters/ownerMiniBosses.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const STEP = 1 / 30;
const REGIONS = [FS2_SAND, FS2_WATER, RAID_GOLDEN_DRAGON, RAID_ABYSSAL];

// the four dungeons, built once (the sanctum takes a few seconds)
const scenes = new Map();
function dungeon(region) {
  if (!scenes.has(region)) {
    const prior = globalThis.document;
    globalThis.document = atlasCanvasDocument;
    try {
      const scene = new THREE.Scene();
      const d = region === FS2_SAND || region === FS2_WATER ? createFS2NativeDungeon(THREE, scene, region) : createRaidDungeon(THREE, scene, region);
      scenes.set(region, { scene, d });
    } finally { if (prior === undefined) delete globalThis.document; else globalThis.document = prior; }
  }
  return scenes.get(region);
}
// a walk as the game's movement does it: half-metre steps, a floor 1.45 m up at most, no blocker
function walk(d, start, path) {
  let p = { x: start.x, z: start.z, y: d.groundAt(start.x, start.z, start.y ?? 999) };
  for (const [tx, tz] of path) {
    for (let guard = 0; guard < 4000; guard++) {
      const dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
      if (dist < 0.3) break;
      const nx = p.x + dx / dist * Math.min(0.5, dist), nz = p.z + dz / dist * Math.min(0.5, dist), g = d.groundAt(nx, nz, p.y);
      if (g === null || g > p.y + 1.45 || d.blocked({ x: nx, y: g, z: nz }, 0.55)) return { ok: false, at: p };
      p = { x: nx, z: nz, y: g };
    }
  }
  return { ok: true, at: p };
}
function fight(region, { player: start, level = 20, seed = 3, def = null } = {}) {
  const { scene, d } = dungeon(region);
  const enemies = [], bosses = [], hits = [], notes = [];
  const player = { alive: true, maxHp: 1000, level, ...start };
  const enc = createDungeonBossEncounter({
    THREE, scene, region, def, dungeon: d, enemies, bossEntities: bosses, setBosses: () => {},
    enemyStatsFor: getAXEEnemyStats, createCanvas: createCanvasStub, getPlayer: () => player,
    applyPlayerDamage: (amount, info) => hits.push({ amount, ...info }), notify: (t) => notes.push(t), rng: seededRandom(seed),
  });
  return { enc, enemies, bosses, hits, notes, player, d, scene };
}
const run = (enc, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += STEP) { each(t); enc.update(STEP); } };

// ------------------------------------------------------------------------------------------------ the shapes
test('a strike reaches the player only inside its shape (their body counts): circle, ring, cone, line', () => {
  const circle = { kind: 'circle', x: 0, z: 0, r: 4 };
  assert.ok(shapeContains(circle, 4.2, 0) && !shapeContains(circle, 4.5, 0));
  const ring = { kind: 'ring', x: 0, z: 0, inner: 4, outer: 10 };
  assert.ok(!shapeContains(ring, 0, 2), 'inside the eye: safe');
  assert.ok(shapeContains(ring, 0, 7) && !shapeContains(ring, 0, 10.5));
  const cone = { kind: 'cone', x: 0, z: 0, yaw: 0, range: 6, arc: 90 * DEG }; // facing +Z
  assert.ok(shapeContains(cone, 0, 5) && shapeContains(cone, 3, 3.2));
  assert.ok(!shapeContains(cone, 0, -3), 'behind it');
  assert.ok(!shapeContains(cone, 5, 1), 'beside it');
  const line = { kind: 'line', x: 0, z: 0, yaw: Math.PI / 2, length: 10, width: 2 }; // toward +X
  assert.ok(shapeContains(line, 9, 0.9) && !shapeContains(line, 9, 1.6) && !shapeContains(line, -1, 0));
  assert.equal(yawToward({ x: 0, z: 0 }, { x: 1, z: 0 }), Math.PI / 2);
});

test('the warning painted on the floor is the shape that strikes (cones and strips face the way they hit)', () => {
  const scene = new THREE.Scene();
  const t = createBossTelegraphs(THREE, scene, { groundAt: () => 0 });
  const plan = { windup: 1, shapes: [
    { kind: 'cone', x: 2, z: -1, yaw: 0.7, range: 6, arc: 80 * DEG, delay: 0 },
    { kind: 'line', x: -3, z: 4, yaw: -2.1, length: 12, width: 2.4, delay: 0 },
    { kind: 'circle', x: 5, z: 5, r: 3, delay: 0.5 },
    { kind: 'ring', x: 0, z: 0, inner: 3, outer: 7, delay: 0 },
  ] };
  t.show(plan, 0);
  t.update(1, plan); // full
  scene.updateMatrixWorld(true);
  assert.equal(t.count, 4);
  const v = new THREE.Vector3();
  t.root.children.forEach((group, i) => {
    const shape = plan.shapes[i];
    let inside = 0, total = 0;
    group.traverse((m) => {
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
        total++;
        if (shapeContains(shape, v.x, v.z, 0.05)) inside++;
        assert.ok(Math.abs(v.y - 0.07) < 1e-6, 'on the floor');
      }
    });
    assert.equal(inside, total, `${shape.kind}: every painted point is inside the shape`);
  });
  // and the far tip of the cone and the strip is painted where it strikes
  const tip = (s, d) => ({ x: s.x + Math.sin(s.yaw) * d, z: s.z + Math.cos(s.yaw) * d });
  const [cone, line] = plan.shapes;
  for (const [s, d, group] of [[cone, cone.range - 0.2, t.root.children[0]], [line, line.length - 0.2, t.root.children[1]]]) {
    const at = tip(s, d);
    const ray = new THREE.Raycaster(new THREE.Vector3(at.x, 5, at.z), new THREE.Vector3(0, -1, 0));
    const meshes = [];
    group.traverse((m) => { if (m.isMesh) { const c = m.clone(); c.raycast = THREE.Mesh.prototype.raycast; meshes.push(c); } });
    meshes.forEach((m) => { m.matrixWorld.copy(group.children[meshes.indexOf(m)].matrixWorld); });
    assert.ok(ray.intersectObjects(meshes, false).length > 0, `${s.kind}: painted at its far end`);
  }
  // the circle that lands later is still filling; it flashes when it lands, then goes
  t.flash([plan.shapes[2]], 1.5);
  t.update(1.8, plan);
  assert.equal(t.count, 3);
  t.update(2, null);
  assert.equal(t.count, 0);
  t.dispose();
  assert.equal(scene.children.length, 0);
});

// ------------------------------------------------------------------------------------------------ the moves
test('a move made concrete: aimed at the player, fanned, dropped in turn, a second swipe, a charge and a leap', () => {
  const rng = seededRandom(1);
  const boss = { x: 0, z: 0 }, player = { x: 0, z: 10 };
  const barrage = planAttack(LEVIATHAN_WYRM.attacks.find((a) => a.id === 'sword_barrage'), boss, player, rng);
  assert.equal(barrage.shapes.length, 3);
  assert.deepEqual(barrage.shapes.map((s) => Math.round(s.yaw / DEG)), [-20, 0, 20]);
  assert.equal(barrage.strikes.length, 1);
  assert.equal(barrage.strikes[0].t, barrage.windup);
  const spit = planAttack(SAND_BASILISK.attacks.find((a) => a.id === 'sand_spit'), boss, player, rng);
  assert.equal(spit.shapes.length, 3);
  assert.deepEqual([spit.shapes[0].x, spit.shapes[0].z], [0, 10], 'the first drop on the player');
  assert.deepEqual(spit.strikes.map((s) => s.t), [1.3, 1.65, 2]);
  const claws = planAttack(SHADOW_LYCANTHROPE.attacks.find((a) => a.id === 'rending_claws'), boss, player, rng);
  assert.deepEqual(claws.strikes.map((s) => s.t), [0.65, 1.1], 'two swipes');
  const charge = planAttack(SAND_BASILISK.attacks.find((a) => a.id === 'burrow_charge'), boss, player, rng);
  assert.equal(charge.motion.kind, 'dash');
  assert.ok(Math.abs(charge.motion.to.z - 12) < 1e-9 && Math.abs(charge.motion.to.x) < 1e-9, 'runs through the player');
  const pounce = planAttack(SHADOW_LYCANTHROPE.attacks.find((a) => a.id === 'shadow_pounce'), boss, player, rng);
  assert.equal(pounce.motion.kind, 'leap');
  const stopShort = SHADOW_LYCANTHROPE.attacks.find((a) => a.id === 'shadow_pounce').leap.stopShort;
  assert.ok(Math.abs(Math.hypot(pounce.motion.to.x, pounce.motion.to.z - 10) - stopShort) < 1e-9, 'lands beside the player');
  assert.ok(Math.abs(pounce.motion.start + pounce.motion.duration - pounce.windup) < 1e-9, 'lands as it strikes');
  const maelstrom = planAttack(LEVIATHAN_WYRM.attacks.find((a) => a.id === 'maelstrom'), boss, player, rng);
  assert.deepEqual(maelstrom.strikes.map((s) => [s.t, s.shapes.length]), [[1.4, 1], [2.3, 1]], 'the eye, then the outer wave');
  assert.equal(attackFits({ use: { minDist: 5, maxDist: 10 } }, 4), false);
  assert.equal(phaseFor(SAND_BASILISK.phases, 60, 100), 0);
  assert.equal(phaseFor(SAND_BASILISK.phases, 50, 100), 1);
  // a share of max HP, times the level gap
  assert.equal(bossStrikeDamage({ maxHp: 1000, share: 0.1 }), 100);
  assert.equal(bossStrikeDamage({ maxHp: 1000, share: 0.1, gapMultiplier: 0.5 }), 50);
  assert.equal(bossStrikeDamage({ maxHp: 10, share: 0.01 }), 1, 'never nothing');
});

test('each boss has its own attack patterns: its own moves, readable windups, phases from its own list', () => {
  assert.deepEqual(REGIONS.map((r) => dungeonBossFor(r)?.id),
    ['dungeon_sand_basilisk', 'dungeon_leviathan_wyrm', 'raid_golden_dragon', 'raid_shadow_lycanthrope']);
  assert.deepEqual(Object.keys(DUNGEON_BOSSES).sort(), [...REGIONS].sort());
  const patternBosses = [SAND_BASILISK, LEVIATHAN_WYRM, SHADOW_LYCANTHROPE];
  const seen = new Set();
  for (const def of patternBosses) {
    assert.ok(def.attacks.length >= 4, `${def.name}: several moves`);
    for (const a of def.attacks) {
      assert.ok(!seen.has(a.id), `${a.id}: one boss's move only`);
      seen.add(a.id);
      assert.ok(a.windup >= 0.6, `${a.id}: a warning long enough to read and dodge`);
      assert.ok(a.damage > 0 && a.damage <= 0.15, `${a.id}: a share of max HP, never a one-shot`);
      assert.ok(a.shapes.length && a.shapes.every((s) => ['circle', 'ring', 'cone', 'line'].includes(s.kind)));
    }
    const kinds = new Set(def.attacks.flatMap((a) => a.shapes.map((s) => s.kind)));
    assert.ok(kinds.size >= 3, `${def.name}: different shapes to read`);
    assert.equal(def.phases.length, 2);
    for (const phase of def.phases) for (const id of phase.attacks) assert.ok(def.attacks.some((a) => a.id === id), id);
    assert.ok(def.phases[1].attacks.some((id) => !def.phases[0].attacks.includes(id)), `${def.name}: a new move below half HP`);
    assert.ok(def.phases[1].line && def.intro && def.defeat);
  }
  // the owner's tiers: dungeons at 20, raids at 30
  assert.deepEqual([SAND_BASILISK.level, LEVIATHAN_WYRM.level, GOLDEN_DRAGON.level, SHADOW_LYCANTHROPE.level], [20, 20, 30, 30]);
  assert.equal(GOLDEN_DRAGON.kind, 'dragon');
  // the Basilisk is a boss-only giant; the mini-boss list the quests use is as it was
  assert.deepEqual(Object.keys(OWNER_MINI_BOSSES), ['lycanthrope', 'wyrm', 'golem']);
  assert.equal(OWNER_GIANT_BOSSES.basilisk.name, 'Sirocco Sand Basilisk');
  // the Mossburn cave's guardian fights with the Lycanthrope's moves, in a circle round its spot
  const g = mossburnGuardianDef({ x: -120, y: 922, z: -300 }, 17);
  assert.deepEqual([g.kind, g.level, g.arena.x, g.arena.z, g.arena.y, g.defeat], ['lycanthrope', 17, -120, -300, 922, null]);
  assert.equal(g.attacks, SHADOW_LYCANTHROPE.attacks);
});

test('the brain: wakes when the player walks in, opens with its move, never the same move twice running', () => {
  const def = SAND_BASILISK;
  const brain = createBossBrain(def, { rng: seededRandom(5) });
  const boss = { x: def.home.x, z: def.home.z, y: def.arena.y, hp: 100, maxHp: 100 };
  const player = { x: 0, z: 0, y: def.arena.y, alive: true };
  assert.equal(brain.tick(STEP, { boss, player }).state, 'dormant', 'outside the court');
  player.x = 0; player.z = -38;
  const woke = brain.tick(STEP, { boss, player });
  assert.equal(woke.engaged, true);
  const moves = [];
  for (let t = 0; t < 60; t += STEP) {
    const out = brain.tick(STEP, { boss, player });
    if (out.step) { boss.x += out.step.dx; boss.z += out.step.dz; }
    if (out.place) { boss.x = out.place.x; boss.z = out.place.z; }
    if (out.started) moves.push(out.started.id);
    assert.ok(Math.hypot(boss.x - def.arena.x, boss.z - def.arena.z) <= def.arena.bossRadius + 1e-6, 'it stays in its arena');
  }
  assert.equal(moves[0], def.opening);
  assert.ok(moves.length >= 10, `${moves.length} moves in a minute`);
  for (let i = 1; i < moves.length; i++) assert.notEqual(moves[i], moves[i - 1]);
  assert.ok(moves.every((m) => def.phases[0].attacks.includes(m)), 'first phase only');
  // below half HP: the new phase, opened by its own move
  boss.hp = 45;
  let phase = null; const after = [];
  for (let t = 0; t < 20; t += STEP) {
    const out = brain.tick(STEP, { boss, player });
    if (out.phase !== null) phase = out.phase;
    if (out.started) after.push(out.started.id);
  }
  assert.equal(phase, 1);
  assert.equal(after[0], 'burrow_charge');
  assert.ok(after.some((m) => !def.phases[0].attacks.includes(m)));
});

test('the brain lets go: a player who leaves the arena or falls sends it home, where it is whole again', () => {
  const def = SHADOW_LYCANTHROPE;
  const brain = createBossBrain(def, { rng: seededRandom(2) });
  const boss = { x: def.home.x, z: def.home.z, y: def.arena.y, hp: 40, maxHp: 100 };
  const player = { x: def.arena.x, z: def.arena.z, y: def.arena.y, alive: true };
  brain.tick(STEP, { boss, player });
  assert.equal(brain.engaged, true);
  player.x = def.arena.x + 200; // gone
  let reset = false, left = false;
  for (let t = 0; t < 40 && !reset; t += STEP) {
    const out = brain.tick(STEP, { boss, player });
    if (out.engaged === false) left = true;
    if (out.step) { boss.x += out.step.dx; boss.z += out.step.dz; }
    if (out.place) { boss.x = out.place.x; boss.z = out.place.z; }
    // a move already under way may finish, but nothing reaches a player who left, and no new move starts
    assert.equal(out.started, null, 'no new move once the player is gone');
    for (const s of out.strikes) assert.ok(!s.shapes.some((sh) => shapeContains(sh, player.x, player.z)));
    reset = out.reset;
  }
  assert.ok(left && reset, 'let go, walked home, whole again');
  assert.equal(brain.state, 'dormant');
  // a fallen player too
  player.x = def.arena.x; player.alive = true;
  brain.tick(STEP, { boss, player });
  assert.equal(brain.engaged, true);
  player.alive = false;
  assert.equal(brain.tick(STEP, { boss, player }).engaged, false);
  // a dead boss does nothing more
  boss.hp = 0;
  assert.equal(brain.tick(STEP, { boss, player: { ...player, alive: true } }).state, 'dead');
});

// ------------------------------------------------------------------------------------------------ in the dungeons
for (const region of [FS2_SAND, FS2_WATER, RAID_ABYSSAL]) {
  const def = dungeonBossFor(region);
  test(`${def.name}: stands in its arena, attacks a player who stays put, takes the game's kill, never comes back`, () => {
    const arenaY = def.arena.y;
    // a player a few metres in front of the boss
    const { enc, enemies, hits, notes, player, d } = fight(region, { player: { x: def.home.x, z: def.home.z + (def.homeYaw === Math.PI ? -5 : 5) } });
    player.y = d.groundAt(player.x, player.z, arenaY + 1);
    const e = enc.entry;
    assert.equal(enemies.length, 1);
    assert.equal(enemies[0], e);
    assert.ok(e.isBoss && e.dungeonBoss && e.encounterDriven && e.isQuestSpawn, 'a boss of the game, no respawn, its own fight');
    assert.equal(e.tier, 'miniBoss');
    assert.equal(e.level, def.level);
    assert.equal(e.name, def.name);
    assert.equal(e.xpReward, def.xp);
    assert.equal(e.maxHp, Math.round(getAXEEnemyStats(def.level, 'miniBoss').maxHP * def.hpScale));
    const floor = d.groundAt(def.home.x, def.home.z, arenaY + 1);
    assert.ok(Math.abs(e.group.position.y - floor) < 1e-6 && Math.abs(floor - arenaY) < 1.6, 'on its arena floor');
    assert.ok(!d.blocked({ x: def.home.x, y: floor, z: def.home.z }, def.radius), 'clear of walls and pillars');
    run(enc, 30);
    assert.equal(notes[0], def.intro);
    assert.ok(hits.length >= 4, `${def.name} hit the player ${hits.length} times in 30 s`);
    const ids = new Set(def.attacks.map((a) => a.id));
    assert.ok(hits.every((h) => ids.has(h.attack) && h.bossId === def.id && h.amount > 0), 'with its own moves');
    assert.ok(new Set(hits.map((h) => h.attack)).size >= 2, 'more than one move landed');
    // the whole body is the target of the player's swing
    const vols = e.getBodyVolumes();
    assert.ok(vols.length >= 10);
    const v = vols[0];
    assert.equal(pickForwardCombatTargets({ enemies, origin: { x: v.x + v.r + 1, z: v.z }, yaw: -Math.PI / 2, maxRange: 2.5 })[0]?.target, e);
    // the game's kill (defeatEnemyByPlayer): dying, then its fade finishes it (isQuestSpawn: alive false, no respawn)
    e.hp = 0; e.dying = true; e.respawnAt = null;
    const before = hits.length;
    run(enc, 1.5);
    assert.equal(enc.state, 'dying');
    assert.equal(hits.length, before, 'no more strikes from a dying boss');
    assert.equal(enc.telegraphs.count, 0, 'its warnings gone');
    assert.equal(notes.at(-1), def.defeat);
    e.alive = false; e.dying = false;
    enc.update(STEP);
    assert.equal(enc.state, 'defeated');
    assert.equal(enemies.length, 0, 'out of the enemy list');
    run(enc, 5);
    assert.equal(enemies.length, 0, 'and it does not come back');
    enc.dispose();
  });
}

test('a player above the boss\'s level takes less from each move, one below takes more (the level-gap rule)', () => {
  const at = (level) => {
    const def = SHADOW_LYCANTHROPE;
    const { enc, hits, player, d } = fight(RAID_ABYSSAL, { level, seed: 9, player: { x: def.home.x, z: def.home.z - 3 } });
    player.y = d.groundAt(player.x, player.z, def.arena.y + 1);
    run(enc, 12);
    enc.dispose();
    const first = hits.find((h) => h.attack === 'rending_claws');
    assert.ok(first, `level ${level}: clawed`);
    return first.amount;
  };
  const even = at(30), high = at(40), low = at(20);
  assert.equal(even, 70, '7 % of 1000 at even levels');
  assert.ok(high < even && low > even, `${low} > ${even} > ${high}`);
});

test('a player who keeps out of the arena is never struck', () => {
  const def = SAND_BASILISK;
  const { enc, hits, player, d } = fight(FS2_SAND, { player: { x: 0, z: 40 } }); // near the sand-fall, far from the court
  player.y = d.groundAt(0, 40, 999);
  run(enc, 15);
  assert.equal(hits.length, 0);
  assert.equal(enc.brain.state, 'dormant');
  const p = enc.entry.group.position;
  assert.deepEqual([p.x, p.z], [def.home.x, def.home.z], 'it waits at home');
  enc.dispose();
});

test('the golden dragon wakes when the player walks into the dome, strikes a player who stands still, and falls', () => {
  const { enc, bosses, hits, notes, player, d } = fight(RAID_GOLDEN_DRAGON, { level: 30, player: { x: 0, y: 0, z: 100 } });
  assert.equal(enc.kind, 'dragon');
  run(enc, 3);
  assert.equal(bosses.length, 0, 'outside the gate: asleep');
  player.z = 160;
  run(enc, 16);
  assert.equal(notes[0], GOLDEN_DRAGON.intro);
  assert.equal(d.app.sealState, 'awakened');
  const boss = bosses[0];
  assert.ok(boss?.isBoss && boss.dungeonBoss && boss.xpReward === GOLDEN_DRAGON.xp, 'the game\'s boss, with its XP');
  assert.ok(hits.length >= 2, `${hits.length} hits`);
  assert.ok(hits.every((h) => ['norm_r', 'norm_l', 'norm_bite', 'ground_blast', 'd2_1', 'd2_2', 'charge_ram'].includes(h.attack)));
  assert.equal(enc.interact({ x: 0, z: 152 }).message, 'The Golden Dragon is upon you!');
  // the game's kill and its death handling (boss/updateBossMovement.js)
  boss.hp = 0; boss.dying = true;
  run(enc, 0.5);
  boss.dying = false; boss.defeated = true;
  run(enc, 0.2);
  assert.equal(enc.state, 'defeated');
  assert.equal(notes.at(-1), GOLDEN_DRAGON.defeat);
  assert.equal(d.app.sealState, 'restored');
  enc.dispose();
  assert.equal(bosses.length, 0);
});

test('the sanctum\'s "Challenge the Golden Dragon" stone starts the real fight', () => {
  const { enc, bosses, player } = fight(RAID_GOLDEN_DRAGON, { level: 30, player: { x: 0, y: 0, z: 100 } });
  assert.equal(enc.useLabel({ x: 0, z: 150 }), 'Challenge the Golden Dragon');
  assert.equal(enc.useLabel({ x: 0, z: 100 }), null);
  player.z = 150; // in the gate's hall, by the stone
  assert.equal(enc.interact(player).message, GOLDEN_DRAGON.intro);
  assert.equal(bosses.length, 1);
  enc.dispose();
});

// ------------------------------------------------------------------------------------------------ the way out
for (const region of REGIONS) {
  test(`${region}: leave the way you came in, back into the light where you arrived`, () => {
    const { scene, d } = dungeon(region);
    const spec = entranceExitFor(region);
    const exit = createEntranceExitFor(THREE, scene, region, d);
    // where the player arrives (a vortex dungeon drops them to its floor)
    const arrive = { x: d.entry.x, z: d.entry.z };
    arrive.y = Number.isFinite(d.waterLevel) ? Math.max(d.waterLevel, d.groundAt(arrive.x, arrive.z, d.entry.y) ?? -Infinity)
      : d.groundAt(arrive.x, arrive.z, d.entry.y + 1);
    assert.ok(Math.hypot(exit.at.x - arrive.x, exit.at.z - arrive.z) <= 7, 'by the arrival');
    assert.ok(Math.abs(exit.at.y - arrive.y) < 1.5, `on the arrival's floor (${exit.at.y} vs ${arrive.y})`);
    exit.update(STEP, arrive);
    assert.equal(exit.canExit(arrive), false, 'arriving never sends the player straight back');
    // walk away from it, into the dungeon (a raid puts the player facing +Z; a vortex drop faces -Z), then back
    const inward = region === RAID_GOLDEN_DRAGON || region === RAID_ABYSSAL ? 1 : -1;
    const away = { x: exit.at.x, z: exit.at.z + inward * (spec.arm + 1) };
    if (!Number.isFinite(d.waterLevel)) {
      const out = walk(d, arrive, [[away.x, away.z]]);
      assert.ok(out.ok, `walked away from the light to ${away.x.toFixed(1)}, ${away.z.toFixed(1)}`);
      const back = walk(d, out.at, [[exit.at.x, exit.at.z]]);
      assert.ok(back.ok, 'and back to it on foot');
      exit.update(STEP, out.at);
      assert.equal(exit.armed, true);
      assert.equal(exit.canExit(back.at), true);
    } else {
      exit.update(STEP, { ...away, y: exit.at.y });
      assert.equal(exit.armed, true);
      assert.equal(exit.canExit({ x: exit.at.x, y: exit.at.y - 0.6, z: exit.at.z }), true, 'swimming in the pool');
    }
    assert.equal(exit.near({ ...exit.at }), true, 'E works beside it');
    assert.equal(exit.canExit({ x: exit.at.x, y: exit.at.y + 20, z: exit.at.z }), false, 'not from a floor far above');
    exit.dispose();
  });
}

test('the light itself: ignored by rays, arms only after walking away, gone on dispose', () => {
  const scene = new THREE.Scene();
  const exit = createDungeonEntranceExit(THREE, scene, { x: 3, z: 4, radius: 2, arm: 5, label: 'Out' }, { groundAt: () => 1 });
  assert.deepEqual(exit.at, { x: 3, y: 1, z: 4 });
  const ray = new THREE.Raycaster(new THREE.Vector3(3, 10, 4), new THREE.Vector3(0, -1, 0));
  scene.updateMatrixWorld(true);
  assert.equal(ray.intersectObjects(scene.children, true).length, 0, 'never a floor, wall or aim target');
  exit.update(STEP, { x: 3, y: 1, z: 4 });
  exit.update(STEP, { x: 6, y: 1, z: 4 });
  assert.equal(exit.armed, false);
  exit.update(STEP, { x: 8.5, y: 1, z: 4 });
  assert.equal(exit.armed, true);
  assert.equal(exit.canExit({ x: 4, y: 1, z: 4 }), true);
  assert.equal(exit.label, 'Out');
  exit.dispose();
  assert.equal(scene.children.length, 0);
  assert.deepEqual(Object.keys(DUNGEON_ENTRANCE_EXITS).sort(), [...REGIONS].sort());
});

// ------------------------------------------------------------------------------------------------ the game
test('the game runs each dungeon\'s boss and its way out, and the generic AI leaves the boss alone', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /import \{createDungeonBossEncounter\} from '\.\/encounters\/dungeonBossEncounter\.mjs';/);
  assert.match(world, /const dungeonEntrance=fs2Dungeon\?createEntranceExitFor\(THREE,scene,region,fs2Dungeon\):null;/);
  assert.match(world, /dungeonBoss=createDungeonBossEncounter\(\{THREE,scene,region,dungeon:fs2Dungeon,enemies,bossEntities,setBosses,/);
  assert.match(world, /getPlayer:dungeonBossPlayer,applyPlayerDamage:dungeonBossHitsPlayer,/);
  // its hits honour the blink dodge, executions and shields, and show as hits taken
  const hits = world.slice(world.indexOf('const dungeonBossHitsPlayer='), world.indexOf('const dungeonBossHitsPlayer=') + 600);
  assert.match(hits, /dodgeVanish\.active\|\|execution\.isActive\(\)/);
  assert.match(hits, /absorbShield\(incoming\)/);
  assert.match(hits, /recordGame3DCombatEvent\('taken',dmg/);
  assert.match(world, /dungeonBoss\?\.update\(delta\);\r?\n\s+dungeonEntrance\?\.update\(delta,model\.position\);/);
  assert.match(world, /if\(fs2Dungeon\.canExit\(actor\)\|\|dungeonEntrance\?\.canExit\(actor\)\)leaveDungeon\(\);/);
  assert.match(world, /if\(dungeonEntrance\?\.near\(model\.position\)&&!fs2Dungeon\?\.nearestUse\(model\.position\)&&leaveDungeon\(\)\)/);
  assert.match(world, /dungeonBoss\?\.dispose\(\);/);
  assert.match(world, /dungeonEntrance\?\.dispose\(\);/);
  // the boss's own runtime, after the generic death handling and before the generic strike
  const death = world.indexOf('if (enemy.isQuestSpawn) {');
  const skip = world.indexOf('if (enemy.encounterDriven) {');
  const generic = world.indexOf('Combat Foundation 2.4: live, single-loop PvE enemy intelligence');
  assert.ok(death > 0 && skip > death && generic > skip, 'death fade first, then the boss is left to its runtime');
  // the owner's monsters (always drawn) fight and show their HP whether or not '=' shows the old stand-ins
  assert.match(world, /if \(\(!npcsVisible && !enemy\.ownerMonster\) \|\| !enemy\.group\.visible\) \{/);
  assert.match(world, /if \(!npcsVisible && !enemy\.isBoss && !enemy\.practiceDummy && !enemy\.ownerMonster\) return;/);
  // the Mossburn cave's guardian is on the same runtime
  assert.match(world, /def:mossburnGuardianDef\(position,getPlayerHUD\(\)\.level\|\|1\),/);
});
