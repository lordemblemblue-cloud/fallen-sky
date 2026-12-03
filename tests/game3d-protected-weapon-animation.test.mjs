// Owner-protected authored animation routing. No dependency on Three.js or a browser.
// Owner decision 2026-12-03 ("The new pack combos"): the Unreal pack combos of PR #632 are restored on top of these
// systems. A basic bow press chains the Archer pack's combo when the body has it, and the authored bow selector (spirit
// shot and hops) otherwise; on the ground the daggers' left click stays Phantom Blade, playing the Dagger pack's cuts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const world = read('src/components/game3d/GameWorld3D.jsx');
const controller = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
const manifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));

test('ranged dispatch sends a basic press as bowCombo (never bowQuick), so the authored bow selector stays reachable', () => {
  const dispatch = /const comboKind = !isMountedRef\.current \? \(activeWeaponPath === 'ranged' \? \(isSkillStrike \? \(packSkillKind \|\| 'bowCombo'\) : (?:\(launchSlam \|\| 'bowCombo'\)|'bowCombo')\)/g;
  assert.equal([...world.matchAll(dispatch)].length, 2, 'both ranged attack branches');
  assert.doesNotMatch(world, /activeWeaponPath === 'ranged' \? \(isSkillStrike \? [^:]*: [^\n]*'bowQuick'\)/);
  // with the Archer pack's chain on the body a basic press chains it; without it, the authored selector below
  assert.match(controller, /const pick = kind === 'bowCombo' \|\| kind === 'bowQuick' \? \(air \? 'bowAir' : 'bowGround'\)/);
  assert.match(controller, /if \(kind === 'bowCombo' && hasAction\('bowRelease'\) && hasAction\('bowQuick'\)\)/);
  assert.match(controller, /const hop = config\.bowHop;/);
  assert.match(world, /bowHop: bowSpiritShot\.clip, releaseAt: bowSpiritShot\.releaseAt/);
  assert.match(world, /const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && \(comboKind === 'bowCombo'/);
});

test('Phantom Blade remains in the combat dispatch and its own clips remain registered for both rigs', () => {
  assert.match(world, /basicMeleeKind === 'daggerLight' && !isMountedRef\.current[\s\S]{0,400}?\? phantomBlade\.press/);
  assert.match(world, /playerAnim\.HandleCombat\(phantomCut\?\.kind \|\| montage/);
  assert.match(world, /phantomBlade\.started\(phantomCut, playerAnim\.getLastSwingSerial\?\.\(\)\)/);
  assert.match(world, /phantomBlade\.cancelForDodge\(\) \|\| bowSpirit\.cancelForDodge\(\)/);
  const protectedClips = ['pbCutLeftToRight', 'pbCutRightToLeft', 'pbCutRising', 'pbCutFalling',
    'pbCrossStrike', 'pbThrustsAlternating', 'pbAerialSlash', 'pbSpin',
    'bowHopBack', 'bowHopUpRight', 'bowHopUpLeft', 'bowAirRelease', 'bowSpinShot'];
  for (const rig of ['fused-male-v1', 'fused-female-v1']) {
    for (const clip of protectedClips) assert.ok(manifest.bodies[rig].clips[clip]?.file, rig + ': ' + clip);
  }
});

test('the restored pack combos, dodges and gaits load with the avatar (owner 2026-12-03)', () => {
  assert.match(world, /loadUnrealComboSegments\(fbx\)/);
  assert.match(world, /loadPackRunCycles\(fbx\)/);
  assert.match(world, /packDodgePlan\(/);
  assert.match(controller, /const packComboKind = \(kind\) =>/);
});
