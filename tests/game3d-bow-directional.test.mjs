// The bow in every movement direction and its arrow on the release frame (owner priority 2026-11-28;
// docs/game3d/BOW_DIRECTIONAL_20261128.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { bowKeepsCameraFacing, shouldUseBowAimingLocomotion } from '../src/components/game3d/player/BowMovementRules.mjs';
import {
  BOW_ARROW_ON_RELEASE_FRAME, BOW_RELEASE_CUE_KINDS, bowReleaseContactIndex,
} from '../src/components/game3d/combat/ArcheryChargeRules.mjs';
import { BOW_SHOTS } from '../src/components/game3d/weapons/weaponComboClips.js';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { nativePlayerAnimationClips } from '../src/components/game3d/player/playerNativeAnimationClips.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('a bow in hand on foot keeps the camera facing, drawn or not; riding, swimming and gliding do not', () => {
  assert.equal(bowKeepsCameraFacing({ bowEquipped: true }), true, 'not drawn: the shot, its recovery, plain movement');
  assert.equal(bowKeepsCameraFacing({ bowEquipped: false }), false, 'no bow: free movement turns toward travel');
  assert.equal(bowKeepsCameraFacing({ bowEquipped: true, mounted: true }), false);
  assert.equal(bowKeepsCameraFacing({ bowEquipped: true, swimming: true }), false);
  assert.equal(bowKeepsCameraFacing({ bowEquipped: true, gliding: true }), false);
  // the drawn-bow rule it widens is unchanged: a held draw or the right-button aim
  assert.equal(shouldUseBowAimingLocomotion({ drawn: true, bowEquipped: true }), true);
  assert.equal(shouldUseBowAimingLocomotion({ drawn: false, bowEquipped: true }), false);
});

test('a release cue looses the oldest waiting basic arrow pressed no later than its shot, one per release', () => {
  assert.equal(BOW_ARROW_ON_RELEASE_FRAME, true);
  assert.deepEqual([...BOW_RELEASE_CUE_KINDS].sort(), ['bowQuick', 'bowRelease']);
  const melee = { serial: 3, bow: false };
  const pending = [melee, { serial: 4, bow: true }, { serial: 5, bow: true }];
  assert.equal(bowReleaseContactIndex(pending, { type: 'hit', kind: 'bowQuick', serial: 5 }), 1, 'the oldest bow arrow first');
  assert.equal(bowReleaseContactIndex(pending, { type: 'hit', kind: 'bowRelease', serial: 4 }), 1);
  assert.equal(bowReleaseContactIndex(pending, { type: 'hit', kind: 'bowQuick', serial: 3 }), -1, 'never an arrow pressed after the shot');
  assert.equal(bowReleaseContactIndex(pending, { type: 'sweep', kind: 'bowQuick', serial: 9 }), -1, 'only the release (hit) cue');
  assert.equal(bowReleaseContactIndex(pending, { type: 'hit', kind: 'swordCombo', serial: 9 }), -1, 'a melee cue looses no arrow');
  assert.equal(bowReleaseContactIndex([melee], { type: 'hit', kind: 'bowQuick', serial: 9 }), -1, 'a melee contact is not an arrow');
  assert.equal(bowReleaseContactIndex(null, { type: 'hit', kind: 'bowQuick', serial: 9 }), -1);
});

test('the world gives the bow-facing rule to the legs, the turn, the lock-on and the move angle, and waits for the release', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const bowFacing = bowKeepsCameraFacing\(\{ bowEquipped: getActiveWeaponPath\(\)==='ranged', mounted,\s*swimming: swimmingNow, gliding: glidingNow \}\);/);
  assert.match(world, /const animationDirection = combatLocked \|\| bowDrawAiming \|\| bowFacing \? moveDirection : 'forward';/);
  assert.match(world, /if \(!combatAxes && !otsAim\.current\.aiming && !heldBow\.active && !bowFacing\) \{\s*const angle = Math\.atan2\(move\.x, move\.z\);/);
  assert.match(world, /if \(!bowFacing\) updateLockOnRotation\(delta\);\s*applyOTSAimFacing\(model, orbit\.current\.yaw, otsAim\.current, delta\);/);
  assert.match(world, /if \(isMoving && \(combatLocked \|\| bowDrawAiming \|\| bowFacing\)\) \{/);
  assert.match(world, /const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && comboKind === 'bowCombo';/);
  assert.match(world, /const releasedArrow = bowReleaseContactIndex\(pendingMeleeContacts, cue\);\s*if \(releasedArrow >= 0\) pendingMeleeContacts\.splice\(releasedArrow, 1\)\[0\]\.land\(1\);/);
  // the camera's sequence window starts where the arrow really leaves (inside landStrike)
  const landStrike = world.slice(world.indexOf('const landStrike = (charge = 1) => {'), world.indexOf('const bowShotWaits'));
  assert.match(landStrike, /if\(!isSkillStrike\)bowCinematic\.release\(performance\.now\(\),model\.position\)/);
});

// The real controller, bundled as the game ships it, on Adam's fused body with bow shots carrying the owner's
// 2026-11-19 timings (BOW_SHOTS): when does a shot's release cue come after the shot is asked for?
const require = createRequire(import.meta.url);
const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'], logLevel: 'error',
}).outputFiles[0].text;
globalThis.self ??= globalThis;
async function maleBody() {
  const bytes = readFileSync('public/models/characters/fused/Male_Fused_v2.glb');
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const asset = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  asset.scene.animations = asset.animations;
  asset.scene.userData.rigId = asset.parser.json.extras.rigId;
  asset.scene.userData.fusedCharacter = true;
  return asset.scene;
}
const shotClip = (name) => {
  const shot = BOW_SHOTS.find((s) => s.name === name);
  const end = shot.keys[shot.keys.length - 1].t;
  const clip = new THREE.AnimationClip(name, name === 'bowDraw' ? shot.full : end, []);
  clip.userData = { combo: shot.combo, index: shot.index ?? 0, hit: shot.hit, cancel: shot.cancel, nock: shot.nock, full: shot.full };
  return clip;
};
async function archer() {
  const root = await maleBody();
  const clock = { ms: 0 };
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', 'performance', built)(runtime, runtime.exports, require, { now: () => clock.ms });
  const mixer = new THREE.AnimationMixer(root);
  const anim = runtime.exports.createLunaDashboardPlayerController({ mixer });
  anim.bindClips({ ...createPlayerMovementFallbackClips(root), ...nativePlayerAnimationClips(root) });
  anim.setEquipmentContext({ weaponType: 'bow', equipped: true });
  anim.setWeaponComboClips(Object.fromEntries(['bowDraw', 'bowHold', 'bowRelease', 'bowQuick'].map((n) => [n, shotClip(n)])));
  // one game frame: the controller, the mixer, the post-mixer pass, then the cues (GameWorld3D's order)
  const frame = (ms = 16) => {
    clock.ms += ms;
    anim.updateAnimation(ms / 1000);
    mixer.update(ms / 1000);
    anim.lateUpdate(ms / 1000);
    return anim.pollComboEvents();
  };
  return { anim, frame, clock };
}
const releaseAfter = (frame, serial, limitMs = 1500) => {
  for (let t = 16; t <= limitMs; t += 16) {
    const cue = frame().find((c) => c.type === 'hit' && c.serial === serial);
    if (cue) return { t, cue };
  }
  return null;
};

test('a tap: the quick shot draws first, so its release cue (the arrow) comes about 0.17 s after the mouse-up', async () => {
  const { anim, frame } = await archer();
  anim.setAiming(true); // the press: the draw starts
  anim.updateActionState({ moving: false, aiming: true });
  for (let i = 0; i < 4; i++) frame(); // a 64 ms tap
  anim.setAiming(false); // the mouse-up
  assert.equal(anim.HandleCombat('bowCombo', { speed: 1 }), true, 'the shot is accepted');
  const state = anim.getComboState();
  assert.equal(state?.kind, 'bowQuick');
  const serial = anim.getLastSwingSerial();
  const released = releaseAfter(frame, serial);
  assert.ok(released, 'the release cue comes, carrying the press number');
  assert.equal(released.cue.kind, 'bowQuick');
  const quick = BOW_SHOTS.find((s) => s.name === 'bowQuick');
  const expected = (quick.hit - state.time) * 1000;
  assert.ok(expected > 120, `a tap's release is well after the press (${expected.toFixed(0)} ms)`);
  assert.ok(Math.abs(released.t - expected) <= 17, `the cue at the clip's release frame: ${released.t} ms vs ${expected.toFixed(0)} ms`);
});

test('a full draw: the release shot looses at once, so its arrow is not held back', async () => {
  const { anim, frame } = await archer();
  anim.setAiming(true);
  anim.updateActionState({ moving: false, aiming: true });
  for (let i = 0; i < 90; i++) frame(); // 1.44 s: the draw reaches full with the 1.2 s charge, then holds
  assert.equal(anim.getCurrent(), 'bowHold');
  anim.setAiming(false);
  assert.equal(anim.HandleCombat('bowCombo', { speed: 1 }), true);
  assert.equal(anim.getComboState()?.kind, 'bowRelease');
  const released = releaseAfter(frame, anim.getLastSwingSerial());
  assert.ok(released && released.t <= 16, 'the release cue on the first frame');
});

test('a shot asked for while moving sideways keeps the strafe under it (the controller is told the direction)', async () => {
  const { anim, frame } = await archer();
  anim.updateActionState({ moving: true, running: false, direction: 'left', moveAngle: Math.PI / 2, aiming: false });
  for (let i = 0; i < 10; i++) frame();
  assert.equal(anim.HandleCombat('bowCombo', { speed: 1 }), true);
  frame();
  assert.equal(anim.getDebugState().direction, 'left', 'the movement the legs follow stays left during the shot');
  assert.equal(anim.isMovementOverridden(), false, 'the shot never stops the player moving');
});
