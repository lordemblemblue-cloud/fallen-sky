// The bow's attack side of the owner's priority fix (2026-11-28; docs/game3d/BOW_DIRECTIONAL_20261128.md): a basic
// arrow on its shot's release frame, shots that keep the legs' direction under them, and the hooks the spiritual
// manifestation sequence will plug into (the owner's combinations; its spec is still missing). The body's facing and
// the legs' direction are the animation studio's (claude/eight-way-locomotion-20261128).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  BOW_ARROW_ON_RELEASE_FRAME, BOW_RELEASE_CUE_KINDS, bowReleaseContactIndex,
} from '../src/components/game3d/combat/ArcheryChargeRules.mjs';
import {
  BOW_CINEMATIC, BOW_MANIFESTATION_SPEC, bowManifestationGaps, resolveBowCinematicConfig,
} from '../src/components/game3d/combat/BowCinematicRules.mjs';
import { createBowCinematic } from '../src/components/game3d/player/bowCinematicCamera.mjs';
import { BOW_SHOTS } from '../src/components/game3d/weapons/weaponComboClips.js';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { nativePlayerAnimationClips } from '../src/components/game3d/player/playerNativeAnimationClips.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const at = (x = 0, y = 0, z = 0) => ({ x, y, z });

test('a release cue looses the oldest waiting basic arrow pressed no later than its shot, one per release', () => {
  assert.equal(BOW_ARROW_ON_RELEASE_FRAME, true);
  // (the bow hop combo's shot in the air and its spin shot loose their arrows the same way: tests/game3d-bow-hop-clips)
  // (and the Archer pack's skill moves, one per mastery tier: unreal combos slice 3; its launcher and slam: slice 4)
  assert.deepEqual([...BOW_RELEASE_CUE_KINDS].sort(), ['bowAir', 'bowAirRelease', 'bowGround', 'bowQuick', 'bowRelease',
    ...[1, 2, 3, 4].flatMap((t) => ['bowSingleTier' + t, 'bowTripleTier' + t]), 'bowSpinShot', 'bowLaunch', 'bowSlam'].sort());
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

test('the world holds a basic arrow for its release frame, and the camera sequence starts there', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && \(comboKind === 'bowCombo' \|\| packBowShot \|\| packBowSkill\);/);
  assert.match(world, /if \(contactSerial\) pendingMeleeContacts\.push\(\{ serial: contactSerial, at: performance\.now\(\), land: landStrike, bow: bowShotWaits(, skill: packBowSkill)? \}\);/);
  assert.match(world, /const releasedArrow = bowReleaseContactIndex\(pendingMeleeContacts, cue\);\s*if \(releasedArrow >= 0\) pendingMeleeContacts\.splice\(releasedArrow, 1\)\[0\]\.land\(1\);/);
  // the camera's sequence window starts where the arrow really leaves (inside landStrike); a spirit's extra arrows
  // (the finisher's volley, 2026-11-28, and the one along each hop, 2026-11-29) do not count as steps
  const landStrike = world.slice(world.indexOf('const landStrike = (charge = 1'), world.indexOf('const bowShotWaits'));
  assert.match(landStrike, /if\(!isSkillStrike&&!spirit\)bowCinematic\.release\(performance\.now\(\),model\.position\)/);
});

test('the manifestation hooks: every sequence moment reaches a subscribed presenter, and the missing details are listed', () => {
  // the owner's answers of 2026-11-28 filled all but the aerial case; their direction of 2026-11-29 gave it (rising
  // hops) and who moves ("Me and my spirits"); nothing else is invented
  assert.ok(Object.isFrozen(BOW_MANIFESTATION_SPEC));
  assert.deepEqual({ ...BOW_MANIFESTATION_SPEC },
    { form: 'spirit-self', placements: 'around-target', aerial: 'rising-hops', finisher: 'volley', displaces: 'hero-and-spirits' });
  assert.deepEqual(bowManifestationGaps(), []);
  assert.deepEqual(bowManifestationGaps(BOW_MANIFESTATION_SPEC, resolveBowCinematicConfig({ sequence: { standardLength: null } })),
    ['standardLength'], 'a value taken away joins the list');
  assert.deepEqual(bowManifestationGaps({ ...BOW_MANIFESTATION_SPEC, aerial: null }), ['aerial'], 'a slot emptied joins it too');
  const cine = createBowCinematic();
  const seen = [];
  const stop = cine.onSequenceEvent((event, nowMs) => seen.push([event.type, Math.round(nowMs)]));
  cine.onSequenceEvent(() => { throw new Error('a broken presenter'); }); // never breaks the sequence
  cine.update(0, { dodgeSerial: 0, physical: at() });
  cine.release(10, at());
  cine.release(400, at());
  cine.update(1101, { dodgeSerial: 0, physical: at() });
  cine.update(1300, { dodgeSerial: 0, physical: at() });
  assert.deepEqual(seen.map(([type]) => type), ['begin', 'advance', 'dissolve', 'return', 'end']);
  assert.deepEqual(seen[0], ['begin', 10]);
  assert.deepEqual(cine.describe().manifestationGaps, bowManifestationGaps());
  assert.equal(stop(), true, 'the remover');
  cine.release(2000, at());
  assert.equal(seen.length, 5, 'removed: no more moments');
  assert.equal(BOW_CINEMATIC.timing.continuationWindowMs, 700);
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

test('a shot asked for while moving sideways keeps the strafe under it and never stops the player', async () => {
  const { anim, frame } = await archer();
  anim.updateActionState({ moving: true, running: false, direction: 'left', moveAngle: Math.PI / 2, aiming: false });
  for (let i = 0; i < 10; i++) frame();
  assert.equal(anim.HandleCombat('bowCombo', { speed: 1 }), true);
  frame();
  assert.equal(anim.getDebugState().direction, 'left', 'the movement the legs follow stays left during the shot');
  assert.equal(anim.isMovementOverridden(), false, 'the shot never stops the player moving');
});
