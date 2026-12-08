// Owner, 2026-12-07: "We have paths for everything but bow. So I need to get access to the Ascension path with the
// bow itself. That way players can pick between damage, range, defense, and balance." Taurus Chosen Ascension has a
// fourth Nature, the Path of the Marksman: with a bow in hand, shots and bow skills hit harder and reach farther.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AXE_ASCENSION_NATURES, AXE_ASCENSION_NATURE_ORDER, applyAXEAscensionToDerived, axeAscensionBowModifiers, isAXEAscensionNature,
} from '../src/components/game3d/axe/progression/AXEAscensionSystem.js';
import { BOW_PVE_RANGE } from '../src/components/game3d/combat/BowCameraAim.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('four Natures, in the order damage, range, defense, balance', () => {
  assert.deepEqual(AXE_ASCENSION_NATURE_ORDER, ['destroyer', 'marksman', 'defensive', 'balanced']);
  for (const id of AXE_ASCENSION_NATURE_ORDER) assert.ok(isAXEAscensionNature(id), id);
  const m = AXE_ASCENSION_NATURES.marksman;
  assert.equal(m.label, 'Path of the Marksman');
  assert.match(m.summary, /bow/);
});

test('the Marksman: the bow only, and only once ascended on that path', () => {
  assert.deepEqual(axeAscensionBowModifiers({ ascended: true, nature: 'marksman' }), { damageMult: 1.25, rangeMult: 1.25 });
  for (const profile of [null, { ascended: false, nature: 'marksman' }, { ascended: true, nature: 'destroyer' },
    { ascended: true, nature: 'balanced' }, { ascended: true, nature: 'defensive' }, { ascended: true, nature: null }]) {
    assert.deepEqual(axeAscensionBowModifiers(profile), { damageMult: 1, rangeMult: 1 });
  }
  assert.equal(BOW_PVE_RANGE * axeAscensionBowModifiers({ ascended: true, nature: 'marksman' }).rangeMult, 50);
  // it does not touch the stat sheet: its power is on the bow (no multiplier for other weapons)
  const sheet = { damage: 100, defense: 50, maxHP: 1000 };
  const out = applyAXEAscensionToDerived(sheet, { ascended: true, nature: 'marksman' });
  assert.equal(out.damage, 100); assert.equal(out.defense, 50); assert.equal(out.maxHP, 1000);
  assert.deepEqual(out.ascension, { ascended: true, nature: 'marksman' });
  assert.equal(AXE_ASCENSION_NATURES.marksman.skillDamageMult, undefined, 'no skill multiplier for other weapons');
});

test('the world: bow damage and reach follow the Nature in PvE; duels and the practice dummy are unchanged', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const marksmanMultiplier = window\.__activeDuel \|\| getActiveWeaponPath\(\) !== 'ranged' \? 1 : getAXEAscensionBowDamageMult\(\);/);
  assert.match(world, /const strikeMultiplier = \(isSkillStrike \? pendingSkillStrike\.multiplier : 1\) \* styleMultiplier \* marksmanMultiplier;/);
  assert.match(world, /const bowPveReach=\(\)=>BOW_PVE_RANGE\*getAXEAscensionBowRangeMult\(\);/);
  assert.match(world, /const attackRange = activeWeaponPath === 'ranged' \? bowPveReach\(\) :/);
  assert.equal((world.match(/maxRange: ?bowPveReach\(\)/g) || []).length, 3, 'locked skill shots, camera shots and the world shot');
  assert.match(world, /target:bowPracticeDummy,groundMeshes:otsCameraColliders\(\),maxRange:BOW_PVE_RANGE/);
  const bridge = read('src/components/game3d/rogueAttackBridge.jsx');
  assert.match(bridge, /maxRange:BOW_PVE_RANGE\*getAXEAscensionBowRangeMult\(\)/);
  const store = read('src/components/game3d/axe/progression/AXEAscensionStore.js');
  assert.match(store, /export function getAXEAscensionBowDamageMult\(\)/);
  const hub = read('src/components/game3d/progression/hub/AscensionSubTab.jsx');
  assert.match(hub, /xl:grid-cols-4/);
});
