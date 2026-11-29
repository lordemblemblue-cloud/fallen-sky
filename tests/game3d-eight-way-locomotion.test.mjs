// Eight-direction locomotion with the body facing forward (owner 2026-11-28, priority): "The character must maintain
// its forward-facing orientation during combat while independently moving in any of the eight directions." "Pressing S
// must NOT cause the character to turn sideways or rotate 180 degrees and walk forward."
//
// These checks hold the rules (player/strafeLocomotion.mjs), the world's wiring of them (GameWorld3D), the combat-ready
// clips for everything without its own locomotion (the owner's Pro Magic Pack: tools/avatar-motion/mobility-clips.mjs
// MAGIC_CLIPS), and drive the real player controller on both fused bodies as the world drives it: the eight key
// combinations, camera-relative, with the body facing the camera's forward.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { holdsFacing, travelAngle, createStrafeDirection, faceYaw, cameraForwardYaw, STRAFE_LOCOMOTION }
  from '../src/components/game3d/player/strafeLocomotion.mjs';
import { otsAimBasis } from '../src/components/game3d/player/otsAim.mjs';
import { getPlanarBasisFromYaw } from '../src/components/game3d/player/characterDodgeVector.js';
import { mobilityClipPackEntries, clipBindsToActor } from '../src/components/game3d/player/mobilityClipPack.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { LOCOMOTION_STATES, strideSlide } from '../src/components/game3d/player/fusedLocomotionSync.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { AXE_PLAYER_TRAVERSAL_CONFIG } from '../src/components/game3d/axe/player/AXEPlayerTraversalConfig.js';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const world = read('src/components/game3d/GameWorld3D.jsx');
const library = read('src/components/game3d/player/playerAnimationLibrary.jsx');
const controllerSource = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
const core = read('src/components/game3d/player/CoreAnimationController.jsx');
const manifest = JSON.parse(read('public/models/animations/mocap/manifest.json'));
const { walkSpeed: WALK, runSpeed: RUN } = AXE_PLAYER_TRAVERSAL_CONFIG.movement;
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
const DEG = 180 / Math.PI;

// ------------------------------------------------------------------------------------------------ the rules

test('the body keeps its facing with a weapon in hand, the bow, in combat, locked on or aiming; exploration turns it', () => {
  assert.equal(holdsFacing({}), false, 'empty hands, out of combat, not locked on: the body turns toward its travel');
  for (const key of ['lockedOn', 'aiming', 'bowEquipped', 'weaponInHand', 'inCombat']) {
    assert.equal(holdsFacing({ [key]: true }), true, `${key}: the body keeps its facing`);
  }
  // a bow equipped but put away (not in the hand) still holds the facing: the bow's camera facing turns it all the same
  assert.equal(holdsFacing({ bowEquipped: true, weaponInHand: false }), true, 'the bow put away: the facing held');
  for (const key of ['mounted', 'swimming', 'gliding', 'airTravel', 'approaching']) {
    assert.equal(holdsFacing({ weaponInHand: true, inCombat: true, [key]: true }), false, `${key}: the body turns toward its travel`);
  }
});

// The eight key combinations, camera-relative (GameWorld3D: W adds the camera's forward, A subtracts its right, ...).
const COMBOS = [
  ['W', ['w']], ['W+D', ['w', 'd']], ['D', ['d']], ['S+D', ['s', 'd']],
  ['S', ['s']], ['S+A', ['s', 'a']], ['A', ['a']], ['W+A', ['w', 'a']],
];
const moveFor = (keys, yaw) => {
  const { forward, right } = getPlanarBasisFromYaw(yaw);
  const move = new THREE.Vector3();
  if (keys.includes('w')) move.add(forward);
  if (keys.includes('s')) move.sub(forward);
  if (keys.includes('a')) move.sub(right);
  if (keys.includes('d')) move.add(right);
  return move.normalize();
};
const facingOf = (yaw) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
// what each combination is, from a body facing the camera's forward: [angle from the facing, direction, blended neighbour]
const EXPECTED = {
  W: [0, 'forward', null], 'W+D': [-45, 'forward', 'Right'], D: [-90, 'right', null], 'S+D': [-135, 'backward', 'Right'],
  S: [180, 'backward', null], 'S+A': [135, 'backward', 'Left'], A: [90, 'left', null], 'W+A': [45, 'forward', 'Left'],
};

test('facing the camera, the eight key combinations travel at their own angle from the facing, all at one speed', () => {
  for (const cameraYaw of [0, 0.7, -2.4]) {
    const facing = facingOf(cameraForwardYaw(cameraYaw));
    const camForward = otsAimBasis(cameraYaw).forward;
    assert.ok(Math.abs(facing.x - camForward.x) < 1e-9 && Math.abs(facing.z - camForward.z) < 1e-9, 'the body faces the camera\'s forward');
    for (const [name, keys] of COMBOS) {
      const move = moveFor(keys, cameraYaw);
      assert.ok(Math.abs(move.length() - 1) < 1e-9, `${name}: normalised, a diagonal is no faster`);
      const angle = travelAngle(move, facing) * DEG;
      const want = EXPECTED[name][0];
      const off = Math.abs(((angle - want + 540) % 360) - 180);
      assert.ok(off < 1e-6, `${name}: ${angle.toFixed(1)} deg from the facing, wanted ${want}`);
    }
  }
});

test('the legs take the nearest of four directions, held a little past the 45 deg line', () => {
  for (const [name, [angle, direction]] of Object.entries(EXPECTED)) {
    assert.equal(createStrafeDirection().next(angle / DEG), direction, `${name} from standing`);
  }
  const d = createStrafeDirection();
  const hold = STRAFE_LOCOMOTION.directionHoldRadians * DEG;
  assert.equal(d.next(0), 'forward');
  assert.equal(d.next((45 + hold - 1) / DEG), 'forward', 'just past the diagonal: still forward');
  assert.equal(d.next((45 + hold + 1) / DEG), 'left', 'further: the left strafe');
  assert.equal(d.next((45 - hold + 1) / DEG), 'left', 'back over the line: still left, no flicker');
  assert.equal(d.next(10 / DEG), 'forward');
  assert.equal(d.next(Math.PI), 'backward', 'S at once: backward, never a turn');
  d.reset(); assert.equal(d.current, 'forward');
});

test('the facing turns at the same rate whatever the frame rate, toward the camera\'s forward', () => {
  const yawAfter = (fps, seconds) => {
    const model = new THREE.Object3D();
    for (let i = 0; i < fps * seconds; i++) faceYaw(model, 1.5, 1 / fps);
    return new THREE.Euler().setFromQuaternion(model.quaternion, 'YXZ').y;
  };
  const a = yawAfter(30, 0.2), b = yawAfter(120, 0.2); // 6 and 24 frames: the same 0.2 s
  assert.ok(Math.abs(a - b) < 0.02, `30 fps ${a.toFixed(3)} vs 120 fps ${b.toFixed(3)}`);
  assert.ok(Math.abs(yawAfter(60, 0.6) - 1.5) < 0.01, 'settled within 0.6 s');
  assert.ok(Math.abs(cameraForwardYaw(0.3) - (0.3 + Math.PI)) < 1e-12);
});

// --------------------------------------------------------------------------------------- the world's wiring

test('GameWorld3D: weapon-ready and combat movement never turn the body toward the travel; the legs walk its direction', () => {
  // one rule for every way the body could hold its facing, shared with the blink dodge
  assert.match(world, /const holdFacing = holdsFacing\(\{ lockedOn: !!combatAxes, aiming: bowDrawAiming \|\| !!otsAim\.current\.aiming,\s*bowEquipped: getActiveWeaponPath\(\)==='ranged', weaponInHand: weaponInHandNow, inCombat: isInCombat\(\),\s*mounted, swimming: swimmingNow, gliding: glidingNow, airTravel, approaching: skillApproaching \}\);/);
  assert.match(world, /weaponInHandNow = !!equippedForAnimation && \(!weaponSummon \|\| !weaponSummon\.getVisual\(\) \|\| weaponSummon\.isOut\(\)\);/);
  assert.match(world, /equipped: weaponInHandNow, twoHand: swordStanceActive/);
  assert.match(world, /const keysTurnBody = !playerHoldsFacing;/);
  // the only turn toward the travel is behind the rule
  const turns = world.match(/setFromAxisAngle\(new THREE\.Vector3\(0, 1, 0\), angle\)/g) || [];
  assert.equal(turns.length, 1);
  assert.match(world, /if \(!holdFacing\) \{\s*const angle = Math\.atan2\(move\.x, move\.z\);/);
  // the movement vector is normalised before it moves the hero: diagonals are no faster
  assert.match(world, /if \(canMove\) \{\s*move\.normalize\(\);/);
  // the facing, one a frame: the bow's camera facing first, so an archer never turns to the lock-on target (the reticle
  // decides where the arrow goes); else the lock-on target; else the camera's forward; never during a dodge, Phantom
  // Blade's passage or a move that holds the body
  assert.match(world, /const aimFaced = applyOTSAimFacing\(model, orbit\.current\.yaw, otsAim\.current, delta\);\s*if \(!aimFaced\) updateLockOnRotation\(delta\);/);
  assert.equal((world.match(/updateLockOnRotation\(delta\)/g) || []).length, 1, 'the lock-on turns the body in one place only');
  assert.match(world, /if \(holdFacing && !combatAxes && !aimFaced && !blinkDodge\.isActive\(\) && !phantomBlade\.isActive\(\) &&\s*!playerAnim\?\.isMovementOverridden\?\.\(\)\) \{\s*faceYaw\(model, cameraForwardYaw\(orbit\.current\.yaw\), delta\);/);
  // the legs: the travel's angle from the facing now, its nearest direction, both to the controller with the rule
  assert.match(world, /if \(isMoving && holdFacing\) \{\s*moveAngle = travelAngle\(move, model\.getWorldDirection\(moveFacing\)\);\s*animationDirection = strafeDirection\.next\(moveAngle\);\s*\} else strafeDirection\.reset\(\);/);
  assert.match(world, /direction: animationDirection,\s*moveAngle,\s*strafe: holdFacing,/);
  assert.match(core, /strafe: !!movementIntent\.strafe,/);
  // the old key-priority direction (S, then A, then D) and its lock-on / drawn-bow-only use are gone
  assert.doesNotMatch(world, /keys\.current\['s'\] \? 'backward'/);
  assert.doesNotMatch(world, /combatLocked \|\| bowDrawAiming/);
});

// ------------------------------------------------------------------------------- the combat-ready clips

const SETS = { Bow: 'bow', Dagger: 'dagger', Ready: 'ready' };
const SLOTS = {};
for (const [Set, prefix] of Object.entries(SETS)) {
  for (const Gait of ['Walk', 'Run']) for (const suffix of ['', 'Back', 'Left', 'Right']) {
    SLOTS[`${Set}_${Gait}${suffix ? `_${suffix}` : ''}`] = `${prefix}${Gait}${suffix}`;
  }
  SLOTS[`${Set}_Turn_Left`] = `${prefix}TurnLeft`; SLOTS[`${Set}_Turn_Right`] = `${prefix}TurnRight`;
  if (Set !== 'Ready') SLOTS[`${Set}_Idle`] = `${prefix}Idle`;
}
const READY = Object.entries(SLOTS).filter(([name]) => name.startsWith('Ready_'));
const READY_SOURCE = (name) => (/Turn_(Left|Right)/.test(name) ? `Standing Turn ${/Left/.test(name) ? 'Left' : 'Right'} 90.fbx`
  : `Standing ${/_Run/.test(name) ? 'Run' : 'Walk'} ${/_Back/.test(name) ? 'Back' : /_Left/.test(name) ? 'Left' : /_Right/.test(name) ? 'Right' : 'Forward'}.fbx`);

const loader = new GLTFLoader();
loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
const parse = (path) => { const b = readFileSync(path); return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
async function loadBody(bodyName, rigId) {
  const gltf = await parse(`public/models/characters/fused/${bodyName}_Fused_v2.glb`);
  const model = gltf.scene;
  model.animations = gltf.animations;
  model.userData.rigId = rigId;
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((n) => { if (n.isSkinnedMesh) box.expandByObject(n); });
  model.scale.multiplyScalar(1.7 / (box.max.y - box.min.y));
  model.updateMatrixWorld(true);
  return model;
}
const packCache = {};
async function packClips(rigId) {
  if (packCache[rigId]) return packCache[rigId];
  const entries = mobilityClipPackEntries(manifest, rigId);
  const out = {};
  for (const [name, slot] of Object.entries(SLOTS)) {
    const entry = entries.find((e) => e.name === name);
    assert.ok(entry, `${name} listed for ${rigId}`);
    const gltf = await parse(`public/${entry.url.replace(/^\//, '')}`);
    const clip = gltf.animations[0];
    clip.userData = { ...(gltf.parser.json.animations[0].extras || {}) };
    out[name] = { clip, slot };
  }
  return (packCache[rigId] = out);
}
const slotted = (clips) => Object.fromEntries(Object.values(clips).map(({ clip, slot }) => {
  const bound = clip.clone(); bound.name = slot; bound.userData = clip.userData; return [slot, bound];
}));
const quatDeg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;

test('the combat-ready walks, runs and turns are on their own states, loop, and step at the ground speed', () => {
  for (const [name, slot] of READY) assert.match(library, new RegExp(`${name}: '${slot}'`), `${name} -> ${slot}`);
  assert.match(controllerSource, /export const READY_LOCOMOTION = 'ready';/);
  assert.match(controllerSource, /\.\.\.DAGGER_LOCOMOTION_STATES, \.\.\.READY_LOCOMOTION_STATES,/, 'the ready gaits loop');
  for (const [, slot] of READY.filter(([n]) => /Walk|Run/.test(n))) assert.ok(LOCOMOTION_STATES.has(slot), `${slot} steps at the ground speed`);
  assert.match(controllerSource, /readyRun\|readyWalk\)/, 'the stride carries over between the ready gaits');
  assert.match(controllerSource, /export const STRAFE_GAITS = Object\.freeze\(\{ sword: 'dagger' \}\);/, 'the swords strafe with the sword-and-shield gaits');
  assert.match(controllerSource, /\^\(bowRun\|bowWalk\|daggerRun\|daggerWalk\|readyRun\|readyWalk\|run\|walk\)\(Back\|Left\|Right\)\?\$/, 'the ready diagonals blend');
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the combat-ready clips bind, stay in place, loop, start on the left touchdown and record the magic pack`, async () => {
    const model = await loadBody(bodyName, rigId);
    const clips = await packClips(rigId);
    const leftFoot = model.getObjectByName('mixamorigLeftFoot');
    for (const [name] of READY) {
      const { clip } = clips[name];
      const x = clip.userData;
      assert.ok(clipBindsToActor(clip, model), `${name} binds to ${bodyName}`);
      assert.equal(x.inPlace, true, `${name} is in place`);
      assert.equal(x.sourcePack, 'Mixamo Pro Magic Pack (owner)');
      assert.equal(x.sourceFile, READY_SOURCE(name), `${name}: source file recorded`);
      assert.match(x.licence || '', /Mixamo/);
      const hips = clip.tracks.find((t) => t.name.endsWith('Hips.position'));
      for (let i = 0; i < hips.times.length; i++) assert.ok(Math.hypot(hips.values[i * 3] - hips.values[0], hips.values[i * 3 + 2] - hips.values[2]) < 1e-6, `${name}: no horizontal hips travel`);
      if (/Turn/.test(name)) {
        assert.equal(x.hipsTurnRemoved, true, `${name}: the game turns the body`);
        assert.ok(Math.abs(Math.abs(x.turnDegrees) - 90) < 25 && Math.sign(x.turnDegrees) === (/Left/.test(name) ? 1 : -1), `${name}: the take turns ${x.turnDegrees} deg`);
        continue;
      }
      assert.equal(x.loop, true, `${name} loops`);
      for (const track of clip.tracks.filter((t) => t.name.endsWith('.quaternion'))) {
        const n = track.values.length;
        assert.ok(quatDeg(track.values.slice(0, 4), track.values.slice(n - 4)) < 0.5, `${name}: ${track.name} closes its loop`);
      }
      assert.equal(x.axis, /_Back/.test(name) ? 'back' : /_Left/.test(name) ? 'left' : /_Right/.test(name) ? 'right' : 'forward');
      assert.ok(x.speed > 0.3, `${name}: travels along its own direction (${x.speed})`);
      assert.equal(x.phaseZero, 'left foot touchdown');
      const mixer = new THREE.AnimationMixer(model);
      const action = mixer.clipAction(clip); action.play();
      const heightAt = (t) => { action.time = t; mixer.update(0); model.updateMatrixWorld(true); return leftFoot.getWorldPosition(new THREE.Vector3()).y; };
      const samples = Array.from({ length: 48 }, (_, i) => heightAt((i / 48) * clip.duration));
      const low = Math.min(...samples), high = Math.max(...samples);
      // down: the builder counts a foot planted within 3 cm of its lowest on its own rig, about 4.6 cm on this 1.7 m body;
      // at the touchdown the heel strikes and the ankle is lowest later, with the foot flat
      assert.ok(samples[0] - low < Math.max(0.05, 0.2 * (high - low)), `${name}: left foot down at phase 0 (${((samples[0] - low) * 100).toFixed(1)} cm above its lowest)`);
      mixer.stopAllAction(); mixer.uncacheRoot(model);
    }
    // the stride against the game's speeds, for the record (the controller walks by default and runs on Shift)
    const scale = model.getWorldScale(new THREE.Vector3()).y;
    const report = ['', '_Back', '_Left', '_Right'].map((s) => {
      const walk = clips[`Ready_Walk${s}`].clip.userData.speed, run = clips[`Ready_Run${s}`].clip.userData.speed;
      return `${s || '_Forward'}: walk at ${WALK} m/s slides ${strideSlide(walk, scale, WALK).toFixed(2)}, run at ${RUN} m/s slides ${strideSlide(run, scale, RUN).toFixed(2)}`;
    });
    console.log(`${bodyName} ready set (m/s of foot slide): ${report.join('; ')}`);
  });
}

// ------------------------------------------------------ the real controller, driven as the world drives it

const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
async function liveController(rigId, bodyName) {
  const clock = { seconds: 0 };
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', 'performance', built[0].text)(
    runtime, runtime.exports, createRequire(import.meta.url), { now: () => clock.seconds * 1000 },
  );
  const model = await loadBody(bodyName, rigId);
  const holder = new THREE.Group(); holder.add(model); // the world turns the holder, as GameWorld3D turns the hero
  const mixer = new THREE.AnimationMixer(model);
  const ctl = runtime.exports.createLunaDashboardPlayerController({ mixer });
  const native = (name) => model.animations.find((c) => c.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run'),
    ...slotted(await packClips(rigId)) });
  createWeaponComboBinder({ model, controller: ctl });
  const scale = model.getWorldScale(new THREE.Vector3()).y;
  let intent = { moving: false, running: false, direction: 'forward', moveAngle: null, strafe: false };
  let speed = 0, yawRate = 0;
  const step = (seconds, each = null) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      holder.rotation.y += yawRate / 60; holder.updateMatrixWorld(true);
      ctl.updateAnimation?.(1 / 60);
      ctl.updateMotion(holder, 1 / 60, 0);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      model.updateMatrixWorld(true);
      if (intent.moving && speed > 0) ctl.setGroundSpeed(speed, scale);
      ctl.updateActionState({ ...intent, aiming: ctl.getIsAiming() });
      each?.();
    }
  };
  // As GameWorld3D: the keys camera-relative, the body facing the camera's forward when it holds its facing, the
  // travel's angle from that facing and its nearest direction (with the hold), the rule itself as `strafe`.
  const direction = createStrafeDirection();
  const cameraYaw = 0.7;
  holder.rotation.y = cameraForwardYaw(cameraYaw); holder.updateMatrixWorld(true);
  const keys = (pressed, { running = false, strafe = true } = {}) => {
    if (!pressed.length) { direction.reset(); intent = { moving: false, running, direction: 'forward', moveAngle: null, strafe }; speed = 0; }
    else {
      const angle = strafe ? travelAngle(moveFor(pressed, cameraYaw), facingOf(holder.rotation.y)) : null;
      intent = { moving: true, running, direction: strafe ? direction.next(angle) : 'forward', moveAngle: angle, strafe };
      speed = running ? RUN : WALK; ctl.setGroundSpeed(speed, scale);
    }
    ctl.updateActionState({ ...intent, aiming: ctl.getIsAiming() });
  };
  return { ctl, model, holder, step, keys, turn: (rate) => { yawRate = rate; } };
}

const SUFFIX = { forward: '', backward: 'Back', left: 'Left', right: 'Right' };
const FAMILIES = [
  ['empty hands in combat', { weaponType: 'unarmed', equipped: false }, 'ready'],
  ['the sword drawn', { weaponType: 'sword', equipped: true, summon: true }, 'dagger'], // the sword-and-shield gaits
  ['the bow equipped', { weaponType: 'bow', equipped: true, summon: true }, 'bow'],
  ['the daggers drawn', { weaponType: 'dual_blades', equipped: true, summon: true }, 'dagger'],
];
// the chest's yaw from the body's facing, from the shoulder line (forward = up x (right shoulder - left shoulder)): the
// hips and spine of a strafe turn a little toward their side, never round
const UP = new THREE.Vector3(0, 1, 0);
const chestYawFromFacing = (model, holder) => {
  const l = model.getObjectByName('mixamorigLeftArm').getWorldPosition(new THREE.Vector3());
  const r = model.getObjectByName('mixamorigRightArm').getWorldPosition(new THREE.Vector3());
  const f = new THREE.Vector3().crossVectors(UP, r.sub(l)); f.y = 0;
  const h = facingOf(holder.rotation.y);
  return Math.abs(Math.atan2(f.x * h.z - f.z * h.x, f.x * h.x + f.z * h.z)) * DEG;
};

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: all eight directions, walking and running, empty hands in combat, sword, bow and daggers: the gait of the direction, never a turn`, async () => {
    const report = [];
    for (const [label, equipment, prefix] of FAMILIES) {
      const { ctl, model, holder, step, keys } = await liveController(rigId, bodyName);
      ctl.setEquipmentContext(equipment);
      step(0.4);
      for (const running of [false, true]) {
        const Gait = running ? 'Run' : 'Walk';
        // the chest's mean yaw in each direction, against its set's own forward stance (the packs' stances are
        // bladed: the archer side-on, the shield shoulder or the casting hand forward)
        const chest = {};
        for (const [name, pressed] of COMBOS) {
          keys([]); step(0.3);
          const facing = holder.rotation.y;
          keys(pressed, { running }); step(0.3);
          let sum = 0, n = 0;
          step(0.4, () => { sum += chestYawFromFacing(model, holder); n += 1; });
          chest[name] = sum / n;
          const [, dir, neighbour] = EXPECTED[name];
          const want = `${prefix}${Gait}${SUFFIX[dir]}`;
          assert.equal(ctl.getCurrent(), want, `${bodyName}, ${label}, ${name}${running ? ' running' : ''}: ${want}`);
          const diagonal = ctl.getDiagonal();
          if (neighbour) {
            assert.equal(diagonal.state, `${prefix}${Gait}${neighbour}`, `${name}: the ${neighbour} gait blended in`);
            assert.ok(Math.abs(diagonal.weight - 0.5) < 1e-6, `${name}: half and half (${diagonal.weight})`);
          } else assert.ok(diagonal.weight < 1e-3, `${name}: one gait alone (${diagonal.weight})`);
          assert.equal(holder.rotation.y, facing, `${name}: the controller never turns the body`);
        }
        const turned = Object.entries(chest).map(([name, yaw]) => [name, Math.abs(yaw - chest.W)]).sort((a, b) => b[1] - a[1]);
        report.push(`${label} ${Gait.toLowerCase()}: stance ${chest.W.toFixed(0)} deg, the most another direction turns from it ${turned[0][1].toFixed(0)} deg (${turned[0][0]})`);
        // the combat-ready set made here: every direction keeps close to its forward stance; the bow's and the daggers'
        // own sets (merged before) are measured and reported
        if (prefix === 'ready') assert.ok(turned[0][1] < 45, `${bodyName}, ${label}, ${Gait}: ${turned[0][0]} turns the chest ${turned[0][1].toFixed(1)} deg from the forward stance`);
      }
      // standing with the weapon: its own stance, not a combat-ready walk
      keys([]); step(0.8);
      assert.doesNotMatch(ctl.getCurrent(), /^ready/, `${label}: standing keeps its own stance (${ctl.getCurrent()})`);
    }
    console.log(`${bodyName}: ${report.join('; ')}`);
  });

  test(`${bodyName}: rapid changes between the eight directions keep the stride (no reset, no pop)`, async () => {
    const { ctl, model, step, keys } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
    const foot = model.getObjectByName('mixamorigLeftFoot');
    const at = () => foot.getWorldPosition(new THREE.Vector3());
    let last = null;
    const track = (into) => () => { const p = at(); if (last) into.worst = Math.max(into.worst, p.distanceTo(last)); last = p; };
    // the reference: how fast the foot itself moves in a steady walk and a steady run, every direction
    const steady = { worst: 0 };
    for (const running of [false, true]) for (const [, pressed] of COMBOS) { keys([]); last = null; keys(pressed, { running }); step(0.5); step(0.8, track(steady)); }
    const order = ['W', 'S', 'A', 'D', 'W+A', 'S+D', 'W+D', 'S+A', 'S', 'W', 'D', 'A', 'W+A', 'S+D'];
    const worstAt = {};
    for (const running of [false, true]) {
      keys([]); step(0.4); keys(['w'], { running }); step(0.6); last = null;
      let previous = 'W';
      for (const name of order) {
        const before = ctl.actions[ctl.getCurrent()];
        const phase = before.time / before.getClip().duration;
        const here = { worst: 0 };
        keys(COMBOS.find(([n]) => n === name)[1], { running });
        step(1 / 60, track(here)); // every frame is measured, the first after the change too
        const after = ctl.actions[ctl.getCurrent()];
        const newPhase = after.time / after.getClip().duration;
        const gap = Math.min(Math.abs(newPhase - phase), 1 - Math.abs(newPhase - phase));
        assert.ok(gap < 0.08, `${name}: the stride carries on (phase ${phase.toFixed(2)} -> ${newPhase.toFixed(2)})`);
        step(0.12, track(here));
        worstAt[`${running ? 'running' : 'walking'} ${previous} to ${name}`] = here.worst;
        previous = name;
      }
    }
    const [where, rapidWorst] = Object.entries(worstAt).sort((a, b) => b[1] - a[1])[0];
    console.log(`${bodyName}: the left foot moves at most ${(steady.worst * 100).toFixed(1)} cm a frame in steady walks and runs, ${(rapidWorst * 100).toFixed(1)} cm changing direction every 0.12 s (${where})`);
    // a change of direction moves the foot from one gait's pose to the other's over the crossfade (longer into the
    // opposite direction: GAIT_FADE); a pop (a pose swapped at once, as the diagonal's neighbour was before it faded
    // out first) moved it about three times as far in one frame
    assert.match(controllerSource, /GAIT_FADE = Object\.freeze\(\{ seconds: 0\.16, reversalSeconds: 0\.24 \}\)/);
    assert.ok(rapidWorst <= steady.worst * 2, `no pop: ${(rapidWorst * 100).toFixed(1)} cm (${where}) against ${(steady.worst * 100).toFixed(1)} cm`);
  });

  test(`${bodyName}: the bow drawn, held and loosed, and a dagger cut, while moving: the legs keep the direction`, async () => {
    const { ctl, step, keys } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    step(0.4);
    for (const [name, pressed] of COMBOS) {
      keys([]); ctl.setAiming(false); step(0.6);
      keys(pressed); ctl.setAiming(true); step(1.4);
      const [, dir, neighbour] = EXPECTED[name];
      assert.equal(ctl.getCurrent(), 'bowHold', `${name}: held at full draw`);
      assert.equal(ctl.getGait(), `bowWalk${SUFFIX[dir]}`, `${name}: the legs walk ${dir} under the hold`);
      if (neighbour) assert.ok(Math.abs(ctl.getDiagonal().weight - 0.5) < 1e-6, `${name}: the diagonal under the hold`);
      assert.ok(ctl.HandleCombat('bowCombo'), `${name}: the shot looses`);
      step(0.2);
      assert.equal(ctl.getGait(), `bowWalk${SUFFIX[dir]}`, `${name}: the legs keep walking ${dir} through the shot`);
    }
    const daggers = await liveController(rigId, bodyName);
    daggers.ctl.setEquipmentContext({ weaponType: 'dual_blades', equipped: true, summon: true });
    daggers.step(0.4);
    daggers.keys(['s']); daggers.step(0.5);
    assert.equal(daggers.ctl.getCurrent(), 'daggerWalkBack', 'S with the daggers: walking backward');
    assert.ok(daggers.ctl.HandleCombat('daggerLight', { speed: 1 }), 'a cut while walking backward');
    daggers.step(0.1);
    assert.equal(daggers.ctl.getGait(), 'daggerWalkBack', 'the legs keep walking backward under the cut');
  });

  test(`${bodyName}: exploration with empty hands walks ahead (the world turns the body); standing with a weapon or in combat, turning steps the legs`, async () => {
    const { ctl, step, keys, turn } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'unarmed', equipped: false });
    for (const [name, pressed] of COMBOS) {
      keys(pressed, { strafe: false }); step(0.3);
      assert.equal(ctl.getCurrent(), 'walk', `${name}, exploring: the walk ahead`);
      keys(pressed, { strafe: false, running: true }); step(0.3);
      assert.equal(ctl.getCurrent(), 'run', `${name}, exploring: the run ahead`);
    }
    keys([], { strafe: false }); step(0.6);
    turn(2); step(0.5);
    assert.equal(ctl.getTurnStep().state, null, 'exploring, the body only turns while moving: no turn step');
    turn(0); step(0.6);
    // empty hands in combat (the body keeps its facing): the ready set's turns
    keys([]); step(0.6);
    turn(2); step(0.5);
    assert.equal(ctl.getTurnStep().state, 'readyTurnLeft', 'in combat, the camera turning the body to its left: the legs step left');
    turn(0); step(0.8);
    assert.equal(ctl.getTurnStep().state, null, 'still again: the legs settle');
    // the sword drawn: the sword-and-shield set's turns
    ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
    keys([]); step(0.6);
    turn(2); step(0.5);
    assert.equal(ctl.getTurnStep().state, 'daggerTurnLeft', 'the sword drawn, turning left: the legs step left');
    turn(-2); step(0.5);
    assert.equal(ctl.getTurnStep().state, 'daggerTurnRight');
    turn(0); step(0.8);
    assert.equal(ctl.getTurnStep().state, null, 'still again: the legs settle');
  });
}

// ---- the game's own swords in the hand while strafing ----
// The weapon runtime holds the real sword models (as tests/game3d-equipable-weapons.test.mjs builds it); in the swords'
// strafing gaits (the sword-and-shield set) every point of the blade stays outside the head, torso, thighs, shins and
// the left arm, in the carry and the combat grip. (In the magic pack's gaits the raised casting hand put the blades 5
// to 10 cm into the head.) The odachi, 1.45 m, is measured and reported.
const { ConvexHull } = await import('three/examples/jsm/math/ConvexHull.js');
const weaponRuntime = await import('../src/components/game3d/weapons/playerWeaponRuntime.js');
const weaponManifest = JSON.parse(read('public/game3d/weapons/manifest.json'));
const SWORD_GAITS = ['Dagger_Walk', 'Dagger_Walk_Back', 'Dagger_Walk_Left', 'Dagger_Walk_Right', 'Dagger_Run', 'Dagger_Run_Back', 'Dagger_Run_Left', 'Dagger_Run_Right'];
const BODY_PART = { Head: 'head', Neck: 'head', Hips: 'torso', Spine: 'torso', Spine1: 'torso', Spine2: 'torso', LeftUpLeg: 'left thigh',
  RightUpLeg: 'right thigh', LeftLeg: 'left shin', RightLeg: 'right shin', LeftForeArm: 'left forearm', LeftArm: 'left upper arm' };
for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the game's swords stay clear of the body in the swords' strafing gaits`, async () => {
    const model = await loadBody(bodyName, rigId);
    const scene = new THREE.Scene(); scene.add(model);
    const runtime = weaponRuntime.createPlayerWeaponRuntime({ model, scene, manifest: weaponManifest, bodyHeight: 1.7,
      loader: { loadAsync: (url) => parse('public' + url) }, onError: () => {} });
    const groups = {};
    model.traverse((mesh) => {
      if (!mesh.isSkinnedMesh || /^hair/i.test(mesh.name)) return;
      const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i += 2) {
        let best = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
        const part = BODY_PART[mesh.skeleton.bones[skinIndex.getComponent(i, best)].name.replace(/^mixamorig:?/, '')];
        if (part) (groups[part] ||= []).push([mesh, i]);
      }
    });
    const v = new THREE.Vector3();
    const skin = ([mesh, i]) => mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone();
    const depthIn = (hull, p) => -Math.max(...hull.faces.map((f) => f.distanceToPoint(p)));
    const clips = await packClips(rigId);
    const report = [];
    for (const weapon of ['fantasy_sword', 'energy_sword', 'odachi']) {
      assert.equal(await runtime.equip(weapon), true, `${weapon} equips`);
      const { base, tip } = runtime.getBladeAnchors();
      const worst = {};
      for (const name of SWORD_GAITS) {
        const mixer = new THREE.AnimationMixer(model);
        const action = mixer.clipAction(clips[name].clip); action.play();
        for (let t = 0; t <= action.getClip().duration + 1e-9; t += 1 / 15) for (const grip of [0, 1]) {
          action.time = Math.min(t, action.getClip().duration - 1e-4); mixer.update(0);
          runtime.update(0, { state: 'daggerWalk' }); runtime.setStanceWeight(grip); model.updateMatrixWorld(true);
          const a = base.getWorldPosition(new THREE.Vector3()), b = tip.getWorldPosition(new THREE.Vector3());
          const hulls = Object.entries(groups).map(([part, g]) => [part, new ConvexHull().setFromPoints(g.map(skin))]);
          for (let i = 0; i <= 11; i++) for (const [part, hull] of hulls) {
            const d = depthIn(hull, a.clone().lerp(b, i / 11));
            if (!worst[part] || d > worst[part].depth) worst[part] = { depth: d, at: `${name} ${t.toFixed(2)} s ${grip ? 'combat' : 'carry'}` };
          }
        }
        action.stop(); mixer.uncacheRoot(model);
      }
      const [part, x] = Object.entries(worst).sort((p, q) => q[1].depth - p[1].depth)[0];
      report.push(`${weapon}: closest the ${part} ${(x.depth * 100).toFixed(1)} cm (${x.at})`);
      if (weapon !== 'odachi') for (const [k, y] of Object.entries(worst)) assert.ok(y.depth <= 0, `${bodyName}, ${weapon}: ${(y.depth * 100).toFixed(1)} cm into the ${k} at ${y.at}`);
    }
    console.log(`${bodyName}, the blades in the swords' strafing gaits (negative = clear): ${report.join('; ')}`);
  });
}
