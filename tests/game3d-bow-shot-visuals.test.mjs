// The owner's 2026-11-29 bow cleanup (vfx/Game3DBowSpiritBird.mjs BOW_SHOT_VISUALS): a player's bow shot no longer
// draws "that line that shoots from the actual bow ... a red line" (the shot trace and its shaft, red on a miss) or
// the "white animation ... by the bow itself" (vfx/CombatWeaponTrails' ranged release streak at the hand).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import * as THREE from 'three';
import { createGame3DBowAimVisuals, BOW_SHOT_VISUALS } from '../src/components/game3d/vfx/Game3DBowSpiritBird.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('both are off, in one frozen table', () => {
  assert.deepEqual({ ...BOW_SHOT_VISUALS }, { trace: false, releaseStreak: false });
  assert.ok(Object.isFrozen(BOW_SHOT_VISUALS));
});

test('a shot draws its arrow (the spirit falcon) and no line or shaft, on a hit or a miss', () => {
  const scene = new THREE.Scene();
  const impacts = [];
  const visuals = createGame3DBowAimVisuals({ scene, container: {}, showDot: false, onArrowImpact: (p) => impacts.push(p) });
  const shot = { origin: { x: 0, y: 0, z: 5 }, target: { x: 0, y: 1.3, z: -6 } };
  assert.equal(visuals.fire(shot), true);
  const root = scene.children[0];
  const drawn = [];
  root.traverse((o) => { if (o !== root) drawn.push(o); });
  assert.equal(drawn.some((o) => o.isLine), false, 'no trace line');
  assert.equal(drawn.some((o) => o.geometry?.type === 'CylinderGeometry'), false, 'no shaft');
  assert.ok(drawn.some((o) => o.isGroup), 'the arrow itself still flies');
  visuals.confirmMiss('MISS'); // nothing to turn red
  visuals.fire(shot);
  visuals.confirmHit(30);
  for (let i = 0; i < 30; i++) visuals.update(0.05, { active: true });
  assert.equal(impacts.length, 1, 'a hit still lands its impact (the ink splash) when the arrow arrives');
  const stats = visuals.stats();
  assert.equal(stats.fired, 2); assert.equal(stats.hits, 1); assert.equal(stats.misses, 1);
  visuals.dispose();
  assert.equal(scene.children.length, 0);
});

test('the world: a bow shot asks BOW_SHOT_VISUALS before drawing the release streak, on both attack paths', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /import \{ createGame3DBowAimVisuals, BOW_SHOT_VISUALS \} from '\.\/vfx\/Game3DBowSpiritBird\.mjs';/);
  const gated = world.match(/if \(\(activeWeaponPath !== 'ranged' \|\| BOW_SHOT_VISUALS\.releaseStreak\)\s*&& !\(\/\^\(sword\|dagger\)\/\.test\(comboKind \|\| ''\) && playerAnim\?\.getComboState\?\.\(\)\)\) weaponTrails\.emit\(\{/g) || [];
  assert.equal(gated.length, 2, 'both attack paths');
  assert.equal((world.match(/weaponTrails\.emit\(\{\s*actor: model, weaponPath: activeWeaponPath,/g) || []).length, 2,
    'no other emit for the held weapon');
});
