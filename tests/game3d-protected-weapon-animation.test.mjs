// Owner-protected authored animation routing. No dependency on Three.js or a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const world = read('src/components/game3d/GameWorld3D.jsx');
const controller = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
const manifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));

test('both the recovered Archer chains and approved bow spirit selector remain reachable', () => {
  assert.match(world, /loadWeaponClipPack\(fbx\)\.then/);
  assert.match(world, /loadUnrealComboSegments\(fbx\)\.then/);
  assert.match(world, /const all = \{ \.\.\.originalClips, \.\.\.recoveredSegments \}/);
  assert.match(world, /launchSlam \|\| \(forceBowSpirit \? 'bowCombo' : 'bowQuick'\)/);
  assert.match(world, /const bowSpiritShot = forceBowSpirit\s*\? bowSpirit\.planShot/);
  assert.match(controller, /const packKind = !config\.combo && !config\.forceBowSpirit \? packComboKind\(kind\) : null/);
  assert.match(controller, /if \(kind === 'bowCombo' && hasAction\('bowRelease'\) && hasAction\('bowQuick'\)\)/);
  assert.match(controller, /const hop = config\.bowHop;/);
  assert.match(world, /bowHop: bowSpiritShot\.clip, releaseAt: bowSpiritShot\.releaseAt/);
  assert.match(world, /const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && \(comboKind === 'bowCombo' \|\| packBowShot \|\| packBowSkill\)/);
  assert.match(world, /\['spiritCombo','Bow combo style'/);
  assert.match(world, /const practiceBow=practiceAvailable\(\)&&\(flatPlatform\|\|practiceLocked\(\)\)/);
  assert.match(world, /stepFS2Vortex\(actor,delta/);
});

test('Phantom Blade remains in the combat dispatch and its own clips remain registered for both rigs', () => {
  assert.match(world, /basicMeleeKind === 'daggerLight' && !isMountedRef\.current[\s\S]{0,400}\? phantomBlade\.press/);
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
