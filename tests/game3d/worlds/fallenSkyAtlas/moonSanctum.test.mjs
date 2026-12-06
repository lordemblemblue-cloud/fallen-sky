import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildOwnerMoonSanctum, MOON_SANCTUM_SITE } from '../../../../src/components/game3d/story/threads/ownerMoonSanctumDragonFree.mjs';
import { STORY_DRAGONS, STORY_NPC_MODELS } from '../../../../src/components/game3d/story/threads/threadsStoryRuntime.mjs';
import { storyDragonMaxHp } from '../../../../src/components/game3d/story/threads/storyDragonEncounter.mjs';

test('intro boss HP is halved again (owner 2026-12-05) without changing damage or regional dragon HP', () => {
  const intro = STORY_DRAGONS.find(({ def }) => def.id === 'm03_fractured_beast').def;
  assert.equal(intro.hpScale, 0.25, 'half of the 2026-12-03 half');
  assert.equal(intro.damageScale, 1);
  assert.equal(intro.playerDamageBonusPct, 15, 'the player deals it 15 % more');
  assert.equal(storyDragonMaxHp(100, intro.hpScale), 375);
  assert.equal(storyDragonMaxHp(200, intro.hpScale), 750);
  assert.deepEqual(STORY_DRAGONS.slice(1).map(({ def }) => def.hpScale), [1.6, 2.2, 2.2]);
  assert.match(STORY_NPC_MODELS.goddess.url, /moon_goddess_walk\.glb$/);
});

test('sanctum supplies a real three-level walkable platform and isolated solid pillars', () => {
  const scene = new THREE.Scene();
  const site = { ...MOON_SANCTUM_SITE, y: 2.5 };
  const sanctum = buildOwnerMoonSanctum(THREE, scene, site);
  scene.updateMatrixWorld(true);
  const { x, y, z, radius } = site;
  assert.deepEqual({ x, z }, { x: -75, z: -330 });
  assert.equal(radius, 34);
  assert.equal(sanctum.root.name, 'Sacred Lunar Sanctum');
  assert.equal(sanctum.floors.length, 3);
  assert.equal(sanctum.colliders.length, 21);
  assert.ok(sanctum.fragmentGroup);
  assert.equal(sanctum.fragmentGroup.parent, sanctum.root);
  assert.ok(sanctum.cameraRoot);
  sanctum.setFragmentQuestVisible(false);
  assert.equal(sanctum.fragmentGroup.visible, false);
  sanctum.setFragmentQuestVisible(true);
  assert.equal(sanctum.fragmentGroup.visible, true);
  const floorY = (dx, dz) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x + dx, y + 100, z + dz), new THREE.Vector3(0,-1,0));
    return ray.intersectObjects(sanctum.floors, false)[0]?.point.y;
  };
  const close = (a,b) => assert.ok(Math.abs(a-b) < 0.01, `${a} != ${b}`);
  close(floorY(0,12), y+0.2);
  close(floorY(0,7), y+0.7);
  close(floorY(0,0), y+1.3);
  assert.equal(floorY(0,40), undefined);
  assert.doesNotThrow(() => sanctum.update(1/60, 1));
});
