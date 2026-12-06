// Dagger and sword swings hit everything in front of the hero, out past an arm's length, from the feet to the head
// (owner, 2026-12-06 14:07). docs/game3d/MELEE_SWING_VOLUME_20261206.md
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MELEE_SWING_VOLUME, meleeSwingReaches, meleeSwingVolume, meleeSwingWeapon, pickMeleeSwingTargets,
} from '../src/components/game3d/combat/meleeSwingVolume.mjs';
import { pickForwardCombatTargets } from '../src/components/game3d/combat/FreeAimCombatTargets.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// gameWorldConfig.jsx is JSX (not loadable here): its melee reach, read from the source
const ENEMY_ATTACK_RANGE = Number(read('src/components/game3d/gameWorldConfig.jsx').match(/export const ENEMY_ATTACK_RANGE = ([\d.]+);/)[1]);
const hero = { x: 0, y: 0, z: 0 };
const NORTH = 0; // yaw 0 faces +z
const enemy = (id, x, z, extra = {}) => ({
  id, alive: true, dying: false, group: { visible: true, position: { x, y: extra.y ?? 0, z }, scale: { y: extra.scale ?? 1 } },
  hitRadius: extra.hitRadius ?? 0.4, ...extra,
});
const ids = (list) => list.map((c) => c.target.id).sort();

test('the volume: past an arm\'s length, longer for a sword, from the soles to the top of the head', () => {
  const dagger = meleeSwingVolume({ origin: hero, yaw: NORTH, heroHeight: 1.7, weapon: 'dagger' });
  const sword = meleeSwingVolume({ origin: hero, yaw: NORTH, heroHeight: 1.7, weapon: 'sword' });
  const long = meleeSwingVolume({ origin: hero, yaw: NORTH, heroHeight: 1.7, weapon: 'longBlade' });
  assert.ok(Math.abs(dagger.armLength - 0.748) < 1e-9);
  assert.ok(dagger.radius > dagger.armLength + MELEE_SWING_VOLUME.bodyRadius, 'more than an arm\'s length in front of the body');
  assert.ok(dagger.radius > ENEMY_ATTACK_RANGE, 'bigger than the old 2 m reach');
  assert.ok(Math.abs(dagger.radius - 2.448) < 1e-9 && Math.abs(sword.radius - 3.048) < 1e-9 && Math.abs(long.radius - 3.298) < 1e-9);
  assert.equal(dagger.bottom, -MELEE_SWING_VOLUME.footGrace);
  assert.ok(Math.abs(dagger.top - (1.7 + MELEE_SWING_VOLUME.headGrace)) < 1e-9);
  // a taller hero reaches further and higher
  const tall = meleeSwingVolume({ origin: hero, heroHeight: 2.04, weapon: 'dagger' });
  assert.ok(tall.radius > dagger.radius && tall.top > dagger.top);
  assert.equal(meleeSwingWeapon('dual_blades'), 'dagger');
  assert.equal(meleeSwingWeapon('sword'), 'sword');
  assert.equal(meleeSwingWeapon('sword', { longBlade: true }), 'longBlade');
  for (const family of [null, 'bow', 'staff', 'spear', undefined]) assert.equal(meleeSwingWeapon(family), null);
});

test('one swing hits every enemy in front, side to side, that the old pick missed', () => {
  const ahead = enemy('ahead', 0, 2.6);
  const left = enemy('left', -2.2, 0.2);
  const right = enemy('right', 2.3, -0.1); // its body reaches past the shoulder line
  const near = enemy('near', 0.5, 1.0);
  const behind = enemy('behind', 0, -1.5);
  const far = enemy('far', 0, 3.4);
  const enemies = [ahead, left, right, near, behind, far];
  const hit = pickMeleeSwingTargets({ enemies, origin: hero, yaw: NORTH, heroHeight: 1.7, weapon: 'dagger' });
  assert.deepEqual(ids(hit), ['ahead', 'left', 'near', 'right']);
  assert.equal(hit[0].target.id, 'near', 'nearest first');
  // the old pick: one target only, and not the one 2.6 m away
  const old = pickForwardCombatTargets({ enemies, origin: hero, yaw: NORTH, maxRange: ENEMY_ATTACK_RANGE });
  assert.equal(old.length, 1);
  assert.equal(pickForwardCombatTargets({ enemies: [ahead], origin: hero, yaw: NORTH, maxRange: ENEMY_ATTACK_RANGE }).length, 0);
  // a sword reaches the one at 3.4 m (its body's surface 3.0 m away), a dagger not
  assert.deepEqual(ids(pickMeleeSwingTargets({ enemies, origin: hero, yaw: NORTH, heroHeight: 1.7, weapon: 'sword' })),
    ['ahead', 'far', 'left', 'near', 'right']);
  // turned round, the one behind is in front
  assert.ok(ids(pickMeleeSwingTargets({ enemies, origin: hero, yaw: Math.PI, weapon: 'dagger' })).includes('behind'));
});

test('feet to head: not over the head (a ledge), not under the feet (below a bridge); slopes and big bodies count', () => {
  const onLedge = enemy('ledge', 0, 1.5, { y: 2.2 });
  const belowBridge = enemy('below', 0, 1.5, { y: -2.4 });
  const downSlope = enemy('slope', 0, 1.5, { y: -0.6 }); // its body still overlaps the hero's height
  const tallOne = enemy('tall', 0.4, 1.8, { y: -2.2, scale: 2.4 }); // a big body standing lower, up to the hero's waist
  const hit = pickMeleeSwingTargets({ enemies: [onLedge, belowBridge, downSlope, tallOne], origin: hero, yaw: NORTH, weapon: 'dagger' });
  assert.deepEqual(ids(hit), ['slope', 'tall']);
  // in the air the volume goes up with the hero
  const flying = enemy('air', 0, 1.2, { y: 2.6 });
  assert.equal(pickMeleeSwingTargets({ enemies: [flying], origin: { x: 0, y: 2.4, z: 0 }, yaw: NORTH }).length, 1);
  assert.equal(pickMeleeSwingTargets({ enemies: [flying], origin: hero, yaw: NORTH }).length, 0);
});

test('large bodies by their parts; the locked enemy first; the dead, dying, hidden and doubles left out; a cap', () => {
  const dragon = {
    id: 'dragon', alive: true, group: { visible: true, position: { x: 0, y: 0, z: 9 } },
    getBodyVolumes: () => [
      { x: 0, y: 1.2, z: 3.6, r: 1.2, part: 'leg' }, // its leg's surface 2.4 m away, low
      { x: 0, y: 6, z: 2.4, r: 1, part: 'head' }, // its head close but far over the hero
    ],
  };
  assert.ok(Math.abs(meleeSwingReaches(meleeSwingVolume({ origin: hero, yaw: NORTH, weapon: 'dagger' }), dragon).distance - 2.4) < 1e-9);
  const headOnly = { ...dragon, getBodyVolumes: () => [{ x: 0, y: 6, z: 2.4, r: 1 }] };
  assert.equal(meleeSwingReaches(meleeSwingVolume({ origin: hero, yaw: NORTH, weapon: 'dagger' }), headOnly), null);
  const a = enemy('a', 0, 1), b = enemy('b', 0, 2.2);
  const out = [enemy('dead', 0, 1, { alive: false }), enemy('dying', 0, 1, { dying: true }), enemy('gone', 0, 1, { defeated: true }),
    { ...enemy('hidden', 0, 1), group: { visible: false, position: { x: 0, y: 0, z: 1 } } }];
  const hit = pickMeleeSwingTargets({ enemies: [a, b, ...out, a], bosses: [dragon], origin: hero, yaw: NORTH, weapon: 'dagger', lockedEnemyId: 'b' });
  assert.deepEqual(hit.map((c) => c.target.id), ['b', 'a', 'dragon']);
  assert.equal(hit[0].locked, true);
  const crowd = Array.from({ length: 20 }, (_, i) => enemy('c' + i, Math.cos(i) * 1.2, Math.abs(Math.sin(i)) * 1.2 + 0.3));
  assert.equal(pickMeleeSwingTargets({ enemies: crowd, origin: hero, yaw: NORTH }).length, MELEE_SWING_VOLUME.maxTargets);
  assert.deepEqual(pickMeleeSwingTargets({ enemies: [a] }), []);
});

test('the game swings dagger and sword strikes through the volume; the rest of melee and the Phantom Blade as before', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /import \{ meleeSwingWeapon, pickMeleeSwingTargets \} from '\.\/combat\/meleeSwingVolume\.mjs';/);
  assert.match(world, /const meleeSwing = activeWeaponPath!=='ranged' && !isRangedClickAttack && aoeRadius===0 && !activeDuel\r?\n\s+&& pendingSkillStrike\?\.weaponType!=='ranged'\r?\n\s+\? meleeSwingWeapon\(styleFamily, \{ longBlade: isLongBlade\(weaponRuntime\?\.getCurrent\?\.\(\)\) \}\) : null;/);
  assert.match(world, /:meleeSwing\?pickMeleeSwingTargets\(\{ enemies, bosses: bossEntities, origin: model\.position,\r?\n\s+yaw: heroFacingYaw\(model\), heroHeight: window\.__gw3dPlayerHeight \|\| 1\.7, weapon: meleeSwing,/);
  // the protected dagger's passage pick and every other pick keep the old rule
  assert.match(world, /yaw: heroFacingYaw\(actor\), maxRange: ENEMY_ATTACK_RANGE, lockedEnemyId: lockOnTargetRef\.current\?\.id \|\| null \}\)\[0\]\?\.target \|\| null,/);
  assert.equal((world.match(/pickMeleeSwingTargets\(/g) || []).length, 1);
  assert.equal((world.match(/pickForwardCombatTargets\(\{/g) || []).length, 3);
});
