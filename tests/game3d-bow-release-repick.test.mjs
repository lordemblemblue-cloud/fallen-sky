// A delayed bow arrow re-picks its target when it leaves (docs/game3d/BOW_SPIRIT_20261128.md). A basic arrow leaves
// on its shot clip's release frame (PR 604), and a spirit's arrow leaves from the spirit. The target picked at the
// press can die in between, for example to the previous arrow. The world's kill block runs on `hp <= 0` after the hit,
// with no check that this arrow did the killing, and nothing before it skips a dying target. So striking the stale
// target credited a second kill, with its XP. The arrow now asks the reticle again from where and when it leaves, and
// the reticle never offers a dead target.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import * as THREE from 'three';
import { selectCameraBowTarget } from '../src/components/game3d/combat/BowCameraAim.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const enemy = (id, z) => {
  const group = new THREE.Group();
  group.position.set(0, 0, z);
  group.updateMatrixWorld(true);
  return { id, group, hp: 40, alive: true, dying: false, defeated: false, xpReward: 25 };
};
// the archer at the origin; the shoulder camera behind, its reticle (the centre) straight down -Z through both enemies
const scene = () => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 200);
  camera.position.set(0.3, 1.4, 3.2);
  camera.lookAt(0.3, 1.2, -20);
  camera.updateMatrixWorld(true);
  return { camera, origin: new THREE.Vector3(0, 0, 0), near: enemy('wolf-near', -6), far: enemy('wolf-far', -14) };
};
// what the world does when its kill block runs for a target (GameWorld3D: `closestEnemy.dying = true; ... hp = 0`)
const killed = (target) => { target.dying = true; target.hp = 0; };

test('a target that died between the press and the release frame is not struck again: no second kill, no XP', () => {
  const { camera, origin, near, far } = scene();
  const atPress = selectCameraBowTarget({ camera, origin, enemies: [near, far] });
  assert.equal(atPress?.target, near, 'at the press the reticle picks the nearer enemy');
  killed(near); // the previous arrow lands first and kills it
  // the stale pick still names it, and the world's kill block would fire for it again (it only checks hp <= 0)
  assert.equal(atPress.target.hp <= 0, true);
  const atRelease = selectCameraBowTarget({ camera, origin, enemies: [near, far] });
  assert.equal(atRelease?.target, far, 'the arrow flies on to the next live enemy under the reticle');
  assert.equal(selectCameraBowTarget({ camera, origin, enemies: [near] }), null,
    'with nobody else there it strikes nothing, so no kill block runs and no XP is awarded');
});

test('a target still alive at the release frame keeps the hit (the re-pick drops no honest arrow)', () => {
  const { camera, origin, near, far } = scene();
  const atPress = selectCameraBowTarget({ camera, origin, enemies: [near, far] });
  const atRelease = selectCameraBowTarget({ camera, origin, enemies: [near, far] });
  assert.equal(atPress.target, near);
  assert.equal(atRelease.target, near);
  // a defeated or despawned enemy is refused the same way as a dying one
  near.defeated = true;
  assert.equal(selectCameraBowTarget({ camera, origin, enemies: [near] }), null);
});

test('the world: every delayed or spirit arrow re-picks before its strike, and the strike hits only that pick', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  const strike = world.slice(world.indexOf('const landStrike = (charge = 1'), world.indexOf('if (closestEnemy.hp <= 0) {'));
  assert.ok(strike.length > 0, 'the strike runs before its kill block');
  // delayed basic arrows (the release frame), the combo's arrows and every spirit's arrow all ask again
  // (the retargeted packs' combo steps and skill moves wait for their own releases too: unreal combos slices 1 and 3)
  assert.match(world, /const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && \(comboKind === 'bowCombo' \|\| packBowShot \|\| packBowSkill\);/);
  assert.match(strike, /if\(!isSkillStrike && \(spirit \|\| bowSpiritShot \|\| bowShotWaits\)\) bowAimTarget = aimBowFrom\(arrowFrom, spirit\);/);
  assert.match(world, /const aimBowFrom = \(from, uncharged\) => \{\s*const picked = selectCameraBowTarget\(\{ camera, origin: from,/);
  // a single bow arrow strikes exactly the re-picked target (nothing when it found none)
  assert.match(strike, /activeWeaponPath==='ranged' && aoeRadius===0\s*\?\(bowAimTarget\?\[\{target:bowAimTarget\.target,/);
  assert.match(strike, /for \(const chosen of targetChoices\) \{\s*const closestEnemy = chosen\.target;/);
  // the re-pick comes before the target list is built
  assert.ok(strike.indexOf('bowAimTarget = aimBowFrom(') < strike.indexOf('const targetChoices ='));
});
