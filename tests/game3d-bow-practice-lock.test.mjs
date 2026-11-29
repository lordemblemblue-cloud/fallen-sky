import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldReleaseWorldTarget } from '../src/components/game3d/combat/lockedTargetLifecycle.mjs';

const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const world=read('src/components/game3d/GameWorld3D.jsx');
const camera=read('src/components/game3d/player/PlayerCameraSystem.jsx');
test('immortal dummy lock survives live validation and clears when unavailable',()=>{
  const dummy={id:'local-bow-practice-dummy',alive:true,hp:100,group:{visible:true}};
  const lock={id:dummy.id,practiceDummy:true};
  assert.equal(shouldReleaseWorldTarget(lock,[dummy]),false);
  assert.equal(shouldReleaseWorldTarget(lock,[]),true);
  assert.equal(shouldReleaseWorldTarget(lock,[{...dummy,group:{visible:false}}]),true);
});
test('dummy participates in explicit click selection, lifecycle and HUD, not ordinary enemy arrays',()=>{
  assert.match(world,/handleMiddleClick\(\{ event: e, renderer, camera, enemies:\[\.\.\.enemies,\.\.\.practiceTargets\(\)\]/);
  assert.match(world,/if\(practiceLocked\(\)\)\{\s*lockOnTargetRef\.current=null;pendingAbilityApproach=null;clearTarget\(\);return;/);
  assert.match(world,/shouldReleaseWorldTarget\(lockOnTargetRef\.current,\s*\[\.\.\.enemies,\.\.\.bossEntities,\.\.\.\(window\.__gw3dRogues\|\|\[\]\),\.\.\.practiceTargets\(\)\]/);
  assert.match(world,/const te = \[\.\.\.enemies,\.\.\.practiceTargets\(\)\]\.find/);
  assert.match(world,/if\(practiceBow\)picked=resolvePracticeBowLock\(from,picked\)/);
  assert.match(world,/selectLockedBowAbilityTarget\(\{origin,target:bowPracticeDummy,groundMeshes:otsCameraColliders\(\),maxRange:BOW_PVE_RANGE\}\)/);
  assert.match(camera,/!this\.aim\?\.bowEquipped\|\|lockedTarget\.practiceDummy===true/);
  assert.doesNotMatch(world,/enemies\.push\(bowPracticeDummy\)/);
});
