// The blink dodge (owner 2026-11-28): double-tap W / A / S / D and the hero vanishes and reappears about 3.5 m off,
// by the body's own facing, never the camera's. Rules and maths (player/game3dBlinkDodge.mjs), the controller's
// requestBlink on the real fused bodies, and GameWorld3D's wiring, checked in source like the sibling tests.
// The afterimage and the trail: tests/game3d-blink-dodge-vfx.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  BLINK_DODGE, BLINK_DODGE_ANIM, BLINK_DODGE_KEYS, GAME3D_ROLL_KEY_ENABLED, GAME3D_ROLL_DODGE_SETTING_SHOWN,
  blinkDirectionForKey, blinkDirectionVector, blinkTravelShare, createBlinkDodge, createBlinkTapTracker,
  createDirectionalDodgeTapTracker,
  createRemoteBlink, planBlinkDestination,
} from '../src/components/game3d/player/game3dBlinkDodge.mjs';
import { GAME3D_DOUBLE_TAP_MS, screenForwardFacingYaw } from '../src/components/game3d/player/game3dDodgeProfiles.mjs';
import { EIGHT_WAY_DODGE_IFRAMES_SECONDS, getEightWayDodgeMove } from '../src/components/game3d/player/game3dEightWayDodge.mjs';
import { getCharacterPlanarVectors, getInputDodge, getPlanarBasisFromYaw } from '../src/components/game3d/player/characterDodgeVector.js';
import { combatActionCost, COMBAT_RESOURCE_RULES } from '../src/components/game3d/combat/CombatResourceLedger.mjs';
import { PLATFORM_EDGE, clampPlatformPosition } from '../src/components/game3d/worlds/temporaryPlatform.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const UP = new THREE.Vector3(0, 1, 0);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// --------------------------------------------------------------------------------------------- the owner's rules

test('the blink keeps the dodge it replaces: 3.5 m, the dodge stamina, 0.45 s invulnerable, no cooldown of its own', () => {
  assert.equal(BLINK_DODGE.distance, 3.5, 'owner: "About 3.5 m"');
  assert.equal(combatActionCost('dodge').stamina, 22, 'the blink spends the dodge cost');
  assert.equal(COMBAT_RESOURCE_RULES.maxStamina, 100);
  assert.equal(EIGHT_WAY_DODGE_IFRAMES_SECONDS, 0.45);
  assert.equal(BLINK_DODGE.lockSeconds, getEightWayDodgeMove('left').duration, "the lock of the quickest dodge it replaces");
  assert.ok(BLINK_DODGE.vanishSeconds > 0 && BLINK_DODGE.vanishSeconds < EIGHT_WAY_DODGE_IFRAMES_SECONDS,
    'the hero is back in sight while still invulnerable');
  assert.ok(BLINK_DODGE.vanishSeconds < BLINK_DODGE.lockSeconds);
  assert.ok(BLINK_DODGE.signalSeconds >= 0.3, 'three 10 Hz guest packets carry the blink');
  assert.equal(GAME3D_ROLL_KEY_ENABLED, false, 'owner: the R roll is off for now');
  assert.equal(GAME3D_ROLL_DODGE_SETTING_SHOWN, false);
  assert.match(BLINK_DODGE_ANIM, /^[A-Za-z0-9_-]{1,48}$/, 'the guest presence transport accepts the name');
});

test('all four keys blink: W ahead, S behind, A left, D right', () => {
  assert.deepEqual({ ...BLINK_DODGE_KEYS }, { w: 'forward', s: 'backward', a: 'left', d: 'right' });
  assert.equal(blinkDirectionForKey('W'), 'forward');
  assert.equal(blinkDirectionForKey('d'), 'right', 'owner: D blinks right too');
  for (const key of ['r', ' ', 'shift', 'q', '', null, undefined]) assert.equal(blinkDirectionForKey(key), null);
});

// ------------------------------------------------------------------------------------- direction: body, not camera

test('a blink goes by the body: its own forward, back, left and right at every facing', () => {
  const body = new THREE.Object3D();
  for (const yaw of [0, 0.4, Math.PI / 2, 2.2, Math.PI, -1.3, -2.8]) {
    body.quaternion.setFromAxisAngle(UP, yaw);
    const { forward, right } = getCharacterPlanarVectors(body);
    const expected = {
      forward: [forward.x, forward.z], backward: [-forward.x, -forward.z],
      left: [-right.x, -right.z], right: [right.x, right.z],
    };
    for (const [direction, [x, z]] of Object.entries(expected)) {
      const v = blinkDirectionVector(yaw, direction);
      assert.ok(near(v.x, x) && near(v.z, z), `${direction} at body yaw ${yaw}`);
      assert.ok(near(Math.hypot(v.x, v.z), 1), 'a unit vector');
    }
  }
  assert.deepEqual(blinkDirectionVector(Number.NaN, 'forward'), { x: 0, z: 1 }, 'a broken yaw reads as the rest facing');
});

test('with the camera turned away the blink still follows the body, where the old screen pick mirrored', () => {
  const body = new THREE.Object3D();
  for (const cameraBehind of [0, 0.6, -2.3]) {
    // the hero stands the way a camera at yaw `cameraBehind` looks: that camera is behind them
    const bodyYaw = screenForwardFacingYaw(getPlanarBasisFromYaw(cameraBehind).forward);
    body.quaternion.setFromAxisAngle(UP, bodyYaw);
    const right = getCharacterPlanarVectors(body).right;
    const bodyLeft = new THREE.Vector3(-right.x, 0, -right.z);
    const blink = (direction) => { const v = blinkDirectionVector(bodyYaw, direction); return new THREE.Vector3(v.x, 0, v.z); };
    // camera behind the hero: A on screen and the body's own left agree
    assert.ok(getInputDodge(body, cameraBehind, { left: true }).vector.distanceTo(bodyLeft) < 1e-9);
    assert.ok(blink(blinkDirectionForKey('a')).distanceTo(bodyLeft) < 1e-9);
    // camera turned right round to face the hero: the old screen pick went the OTHER way; the blink does not
    const mirrored = getInputDodge(body, cameraBehind + Math.PI, { left: true }).vector;
    assert.ok(mirrored.distanceTo(bodyLeft.clone().negate()) < 1e-9, 'the screen pick mirrors');
    assert.ok(blink('left').distanceTo(bodyLeft) < 1e-9, "still the body's left");
    assert.ok(blink('right').distanceTo(bodyLeft.clone().negate()) < 1e-9);
    // W never follows the camera either: it is where the body faces, even with the camera at its side
    const side = getInputDodge(body, cameraBehind + Math.PI / 2, { forward: true }).vector;
    const bodyForward = getCharacterPlanarVectors(body).forward.clone();
    assert.ok(side.distanceTo(bodyForward) > 1.4, 'screen-forward is 90 degrees off the body there');
    assert.ok(blink('forward').distanceTo(bodyForward) < 1e-9);
  }
  assert.equal(blinkDirectionVector.length, 1, 'a facing yaw (and a direction): the blink takes no camera at all');
});

// ---------------------------------------------------------------------------------------------------- double taps

test('a double tap is two presses of one key inside the window, released in between', () => {
  const taps = createBlinkTapTracker();
  assert.equal(taps.windowMs, GAME3D_DOUBLE_TAP_MS);
  assert.equal(taps.keyDown('a', 1000, { facingYaw: 0 }), null, 'the first tap');
  taps.keyUp('a');
  assert.deepEqual(taps.keyDown('a', 1000 + GAME3D_DOUBLE_TAP_MS, { facingYaw: 0 }), { key: 'a', direction: 'left', facingYaw: 0 });
  taps.keyUp('a');
  assert.equal(taps.keyDown('a', 5000), null);
  assert.equal(taps.keyDown('a', 5100, { repeat: true }), null, 'auto-repeat never counts');
  assert.equal(taps.keyDown('a', 5150), null, 'a press without a release in between is a held key');
  taps.keyUp('a');
  assert.equal(taps.keyDown('a', 5000 + GAME3D_DOUBLE_TAP_MS + 1), null, 'outside the window: a new first tap');
  taps.keyUp('a');
  assert.equal(taps.keyDown('d', 5400), null, 'another movement key cancels the pending tap');
  taps.keyUp('d');
  assert.equal(taps.keyDown('a', 5450), null, 'A, D, A is not a double tap');
  taps.keyUp('a');
  assert.equal(taps.keyDown('A', 5600)?.direction, 'left', 'case-insensitive');
  taps.keyUp('a');
  for (const [key, direction] of Object.entries(BLINK_DODGE_KEYS)) {
    assert.equal(taps.keyDown(key, 7000), null);
    taps.keyUp(key);
    assert.equal(taps.keyDown(key, 7100)?.direction, direction);
    taps.keyUp(key);
  }
  assert.equal(taps.keyDown('r', 8000), null);
  assert.equal(taps.keyDown('r', 8050), null, 'only the movement keys');
  taps.keyDown('s', 9000); taps.reset();
  assert.equal(taps.pending(), null);
  assert.equal(taps.keyDown('s', 9050), null, 'reset forgets the half tap and the held state');
});

test('the blink reads the facing from before the first tap, not the turn that tap began', () => {
  const taps = createBlinkTapTracker();
  // free camera: the first tap of A starts turning the body toward screen-left; by the second it has turned
  assert.equal(taps.keyDown('a', 100, { facingYaw: 0.3 }), null);
  taps.keyUp('a');
  assert.deepEqual(taps.keyDown('a', 260, { facingYaw: 1.5 }), { key: 'a', direction: 'left', facingYaw: 0.3 });
  taps.keyUp('a');
  // a tap that came too late is a new first tap: its own facing is the one remembered
  assert.equal(taps.keyDown('w', 1000, { facingYaw: 0.1 }), null);
  taps.keyUp('w');
  assert.equal(taps.keyDown('w', 1000 + GAME3D_DOUBLE_TAP_MS + 50, { facingYaw: 0.9 }), null);
  taps.keyUp('w');
  assert.equal(taps.keyDown('w', 1000 + GAME3D_DOUBLE_TAP_MS + 150, { facingYaw: 2.0 })?.facingYaw, 0.9);
  taps.keyUp('w');
  // another key in between: the remembered facing is that key's
  assert.equal(taps.keyDown('a', 3000, { facingYaw: -1 }), null); taps.keyUp('a');
  assert.equal(taps.keyDown('d', 3050, { facingYaw: -0.5 }), null); taps.keyUp('d');
  assert.equal(taps.keyDown('d', 3100, { facingYaw: 0.7 })?.facingYaw, -0.5);
  taps.keyUp('d');
  // the touch DODGE button sends both taps in one tick: no turn in between, the facing is the present one
  assert.equal(taps.keyDown('s', 6000, { facingYaw: 2.4 }), null); taps.keyUp('s');
  assert.deepEqual(taps.keyDown('s', 6000, { facingYaw: 2.4 }), { key: 's', direction: 'backward', facingYaw: 2.4 });
  taps.keyUp('s');
  taps.keyDown('w', 8000, { facingYaw: 1 }); taps.reset();
  assert.equal(taps.keyDown('w', 8010, { facingYaw: 2 }), null, 'reset forgets the remembered facing too');
});

// ------------------------------------------------------------------------------------------- the landing spot

// A flat test world: obstacles stop the probe the way the game's collision does (it is pushed back out).
function world({ wallX = Infinity, groundAt = () => 0, slideAt = null, refuse = false } = {}) {
  const calls = [];
  return {
    calls,
    stepTo(from, to) {
      calls.push({ from, to });
      if (refuse) return null;
      let { x, z } = to;
      if (x > wallX) x = wallX; // a wall facing -x: the hero is held at its face
      if (slideAt && x > slideAt.x) { x = slideAt.x; z += slideAt.push; } // a slanted wall turns the hero aside
      return { x, z, y: groundAt(x, z) };
    },
  };
}

test('on open ground a blink lands exactly 3.5 m along the line, on the ground', () => {
  for (const yaw of [0, 0.9, -2.2, Math.PI]) {
    for (const direction of ['forward', 'backward', 'left', 'right']) {
      const dir = blinkDirectionVector(yaw, direction);
      const w = world({ groundAt: (x, z) => 2 + 0.05 * x - 0.02 * z });
      const from = { x: 1, y: 2 + 0.05 * 1 - 0.02 * -4, z: -4 };
      const landing = planBlinkDestination({ from, dir, stepTo: w.stepTo });
      assert.equal(landing.blocked, null);
      assert.ok(near(landing.travelled, 3.5, 1e-9));
      assert.ok(near(landing.x, 1 + dir.x * 3.5) && near(landing.z, -4 + dir.z * 3.5));
      assert.ok(near(landing.y, 2 + 0.05 * landing.x - 0.02 * landing.z), 'the height is the ground under the landing spot');
      assert.equal(w.calls.length, 14, '3.5 m in 0.25 m steps');
    }
  }
});

test('a wall cuts the blink short at its face, never beyond it', () => {
  const dir = { x: 1, z: 0 };
  for (const wallX of [0.1, 0.9, 1.3, 2.0, 3.3, 3.49]) {
    const w = world({ wallX });
    const landing = planBlinkDestination({ from: { x: 0, y: 0, z: 0 }, dir, stepTo: w.stepTo });
    assert.ok(landing.x <= wallX + 1e-9, `never past the wall at ${wallX}`);
    assert.ok(near(landing.x, wallX), 'and right up against it');
    assert.ok(near(landing.travelled, landing.x));
    // (a wall that only trims the last centimetre of the reach is no shortened blink)
    assert.equal(landing.blocked, wallX < 3.45 ? 'wall' : null);
  }
  // already pressed against the wall: the blink happens in place
  const stuck = planBlinkDestination({ from: { x: 5, y: 0, z: 0 }, dir, stepTo: world({ wallX: 5 }).stepTo });
  assert.deepEqual([stuck.x, stuck.z, stuck.travelled, stuck.blocked], [5, 0, 0, 'wall']);
  // a wall met at a slant would slide a walker along it: the blink stops instead of being turned aside
  const slanted = planBlinkDestination({ from: { x: 0, y: 0, z: 0 }, dir, stepTo: world({ slideAt: { x: 1.1, push: 0.2 } }).stepTo });
  assert.equal(slanted.blocked, 'wall');
  assert.ok(slanted.x <= 1.1 + 1e-9 && near(slanted.z, 0), 'still on its line');
  // a refused move (the collision put the probe back)
  const refused = planBlinkDestination({ from: { x: 2, y: 1, z: 3 }, dir, stepTo: world({ refuse: true }).stepTo });
  assert.deepEqual([refused.x, refused.y, refused.z, refused.travelled, refused.blocked], [2, 1, 3, 0, 'wall']);
});

test("the test platform's own edge holds a blink: it lands on the edge, never past it", () => {
  const stepTo = (from, to) => ({ ...clampPlatformPosition(to.x, to.z), y: 0 });
  for (const [dir, axis] of [[{ x: 1, z: 0 }, 'x'], [{ x: -1, z: 0 }, 'x'], [{ x: 0, z: 1 }, 'z'], [{ x: 0, z: -1 }, 'z']]) {
    const from = { x: dir.x * (PLATFORM_EDGE - 1.2), y: 0, z: dir.z * (PLATFORM_EDGE - 1.2) };
    const landing = planBlinkDestination({ from, dir, stepTo });
    assert.equal(landing.blocked, 'wall');
    assert.ok(near(Math.abs(landing[axis]), PLATFORM_EDGE, 1e-9), 'on the edge');
    assert.ok(near(landing.travelled, 1.2, 1e-9));
  }
  // from the middle the whole 3.5 m fits
  const free = planBlinkDestination({ from: { x: 0, y: 0, z: 0 }, dir: { x: 0, z: 1 }, stepTo });
  assert.deepEqual([free.blocked, free.z], [null, 3.5]);
  // at a slant into the edge the clamp turns the probe aside: the blink stops there
  const slanted = planBlinkDestination({ from: { x: PLATFORM_EDGE - 0.6, y: 0, z: 0 }, dir: { x: Math.SQRT1_2, z: Math.SQRT1_2 }, stepTo });
  assert.equal(slanted.blocked, 'wall');
  assert.ok(slanted.x <= PLATFORM_EDGE + 1e-9 && slanted.travelled < 1.2);
});

test('no ground, a cliff up or a drop ends the blink on the last firm step', () => {
  const dir = { x: 1, z: 0 };
  const from = { x: 0, y: 0, z: 0 };
  // the ground ends at x = 1.3 (the map's edge, a hole): never into empty air
  const hole = planBlinkDestination({ from, dir, stepTo: world({ groundAt: (x) => (x <= 1.3 ? 0 : null) }).stepTo });
  assert.equal(hole.blocked, 'no-ground');
  assert.ok(near(hole.x, 1.25) && hole.y === 0);
  // a 3 m cliff face ahead, and a 5 m drop: never onto the top, never over the edge
  const cliff = planBlinkDestination({ from, dir, stepTo: world({ groundAt: (x) => (x <= 2.1 ? 0 : 3) }).stepTo });
  assert.deepEqual([cliff.blocked, cliff.x, cliff.y], ['ledge', 2, 0]);
  const drop = planBlinkDestination({ from, dir, stepTo: world({ groundAt: (x) => (x <= 0.6 ? 0 : -5) }).stepTo });
  assert.deepEqual([drop.blocked, drop.x, drop.y], ['ledge', 0.5, 0]);
  // a stair or a deck end the feet would step onto is no obstacle, nor is a steep slope
  const stair = planBlinkDestination({ from, dir, stepTo: world({ groundAt: (x) => (x <= 1 ? 0 : 1.0) }).stepTo });
  assert.deepEqual([stair.blocked, stair.x, stair.y], [null, 3.5, 1.0]);
  const slope = planBlinkDestination({ from, dir, stepTo: world({ groundAt: (x) => x * 1.2 }).stepTo });
  assert.equal(slope.blocked, null);
  assert.ok(near(slope.y, 3.5 * 1.2));
  assert.ok(near(slope.travelled, 3.5), 'the reach is measured on the map, not along the slope');
});

test('nothing to plan: no direction, no reach or no world keeps the hero where they are', () => {
  const from = { x: 3, y: 1, z: -2 };
  const stepTo = world().stepTo;
  for (const bad of [{ dir: { x: 0, z: 0 } }, { dir: { x: 1, z: 0 }, distance: 0 }, { dir: { x: 1, z: 0 }, stepTo: null },
    { dir: null }, { dir: { x: 1, z: 0 }, step: 0 }]) {
    const landing = planBlinkDestination({ from, stepTo, ...bad });
    assert.deepEqual([landing.x, landing.y, landing.z, landing.travelled], [3, 1, -2, 0]);
  }
  // a shorter reach and an unnormalised direction
  const short = planBlinkDestination({ from, dir: { x: 0, z: -7 }, distance: 1.1, stepTo });
  assert.ok(near(short.z, -3.1) && near(short.travelled, 1.1) && short.blocked === null);
});

// ---------------------------------------------------------------------------------------------- the blink in flight

test('a blink carries the unseen hero along the line and puts them down once, at the landing spot', () => {
  const blink = createBlinkDodge();
  assert.equal(blink.isActive(), false);
  assert.equal(blink.update(1 / 60), null, 'idle');
  const from = { x: 0, y: 0, z: 0 }, to = { x: 3.5, y: 0.4, z: 0 };
  blink.start({ from, to });
  assert.ok(blink.isActive() && blink.isSignalling());
  let last = 0, frames = 0, done = null;
  for (let i = 0; i < 60 && !done; i++) {
    const step = blink.update(1 / 60);
    frames++;
    assert.ok(step.x >= last - 1e-12 && step.x <= 3.5 + 1e-12, 'only ever forward along the line');
    assert.ok(near(step.z, 0) && step.y >= -1e-12 && step.y <= 0.4 + 1e-12);
    last = step.x;
    if (step.done) done = step;
  }
  assert.deepEqual([done.x, done.y, done.z], [3.5, 0.4, 0], 'exactly the landing spot');
  assert.equal(frames, Math.ceil(BLINK_DODGE.vanishSeconds * 60 - 1e-9), 'unseen for vanishSeconds');
  assert.equal(blink.isActive(), false);
  assert.equal(blink.update(1 / 60), null, 'the hero reappears once');
  // the packets go on naming the blink for signalSeconds, then stop
  assert.equal(blink.isSignalling(), true);
  for (let t = frames / 60; t < BLINK_DODGE.signalSeconds + 1e-9; t += 1 / 60) blink.update(1 / 60);
  assert.equal(blink.isSignalling(), false);
  // one long frame still ends on the landing spot
  blink.start({ from, to });
  assert.deepEqual(blink.update(0.5), { x: 3.5, y: 0.4, z: 0, done: true });
  // a death or a teardown mid-blink
  blink.start({ from, to });
  blink.update(0.05);
  assert.deepEqual(blink.cancel(), to);
  assert.equal(blink.isActive(), false);
  assert.equal(blink.isSignalling(), false);
  assert.equal(blink.cancel(), null);
  assert.equal(blinkTravelShare(0), 0);
  assert.equal(blinkTravelShare(BLINK_DODGE.vanishSeconds), 1);
  assert.ok(near(blinkTravelShare(BLINK_DODGE.vanishSeconds / 2), 0.5));
  assert.equal(blinkTravelShare(1, 0), 1);
});

test("another player's blink: hidden at the first packet that names it, back once after the blink's time", () => {
  const remote = createRemoteBlink();
  assert.equal(remote.note('idle'), false);
  assert.equal(remote.note(BLINK_DODGE_ANIM), true, 'the first packet starts it');
  assert.equal(remote.isHidden(), true);
  assert.equal(remote.note(BLINK_DODGE_ANIM), false, 'the packets that follow do not restart it');
  let reappeared = 0, seconds = 0;
  for (let i = 0; i < 60; i++) { if (remote.update(1 / 60)) { reappeared++; seconds = (i + 1) / 60; } }
  assert.equal(reappeared, 1);
  assert.ok(seconds >= BLINK_DODGE.vanishSeconds && seconds <= BLINK_DODGE.signalSeconds, 'while the packets still name it');
  assert.equal(remote.isHidden(), false);
  assert.equal(remote.note(BLINK_DODGE_ANIM), false, 'a late packet of the same blink');
  assert.equal(remote.note('walk'), false);
  assert.equal(remote.note(BLINK_DODGE_ANIM), true, 'the next blink');
  remote.reset();
  assert.equal(remote.isHidden(), false);
  assert.equal(remote.update(1), false);
});

// ----------------------------------------------------------------------------------- the controller, on real bodies

globalThis.self ??= globalThis;
const RIGS = { Eve: 'public/models/characters/fused/Female_Fused_v2.glb', Adam: 'public/models/characters/fused/Male_Fused_v2.glb' };
const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
async function liveController(body) {
  const clock = { seconds: 0 };
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', 'performance', built[0].text)(
    runtime, runtime.exports, createRequire(import.meta.url), { now: () => clock.seconds * 1000 });
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const bytes = readFileSync(RIGS[body]);
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const model = gltf.scene;
  model.animations = gltf.animations;
  const mixer = new THREE.AnimationMixer(model);
  const ctl = runtime.exports.createLunaDashboardPlayerController({ mixer });
  const clip = (name) => model.animations.find((c) => c.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: clip('Stand'), walk: clip('Walk'), run: clip('Run'),
    runStop: clip('Stand').clone() });
  createWeaponComboBinder({ model, controller: ctl });
  let moving = { moving: false, running: false };
  const cues = [];
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      ctl.updateMotion(model, 1 / 60, 0, () => 0);
      ctl.updateActionState({ ...moving, direction: 'forward', aiming: ctl.getIsAiming() });
      cues.push(...ctl.pollComboEvents());
    }
  };
  return { ctl, model, step, cues,
    move: (m) => { moving = m; ctl.updateActionState({ ...m, direction: 'forward', aiming: ctl.getIsAiming() }); } };
}

for (const body of Object.keys(RIGS)) {
  test(`${body}: a blink plays no clip, holds the hero for its moment and hands the stance or stride back`, async () => {
    const { ctl, step, move } = await liveController(body);
    step(0.3);
    assert.equal(ctl.getCurrent(), 'idle');
    assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), true);
    assert.equal(ctl.getCurrent(), 'idle', 'no dodge clip: the hero is unseen');
    assert.equal(ctl.isMovementOverridden(), true, 'the keys do not walk the unseen hero');
    assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), false, 'not twice at once');
    assert.equal(ctl.requestJump(), false, 'nothing else starts');
    step(BLINK_DODGE.vanishSeconds + 1 / 60);
    assert.equal(ctl.isMovementOverridden(), false);
    assert.equal(ctl.getDebugState().isBusy, false);
    assert.equal(ctl.getCurrent(), 'idle');
    // on the move: the stride is there again when the hero reappears
    move({ moving: true, running: false });
    step(0.4);
    assert.equal(ctl.getCurrent(), 'walk');
    assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), true);
    step(BLINK_DODGE.vanishSeconds + 1 / 60);
    assert.equal(ctl.getCurrent(), 'walk');
    assert.equal(ctl.isMovementOverridden(), false);
  });
}

test('a blink is refused where a dodge is: striking, swimming, gliding, falling, riding, dead', async () => {
  const { ctl, step } = await liveController('Eve');
  ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
  step(0.3);
  // a strike under way is not cut short
  assert.equal(ctl.HandleCombat('swordCombo', { speed: 1 }), true);
  step(0.1);
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), false, 'not during the strike');
  step(2);
  for (const [name, on, off] of [
    ['swimming', () => ctl.setSwimming(true), () => ctl.setSwimming(false)],
    ['gliding', () => ctl.setGliding('glide'), () => ctl.setGliding(null)],
    ['falling', () => ctl.setGliding('fall'), () => ctl.setGliding(null)],
    ['riding', () => ctl.setMounted(true), () => ctl.setMounted(false)],
  ]) {
    on();
    step(0.1);
    assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), false, name);
    off();
    step(1.2);
  }
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), true, 'standing again');
  step(0.3);
  ctl.HandleDeath();
  step(0.2);
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), false, 'dead');
});

test('a run stop is only the legs settling: a blink takes over from it at once, like every other request', async () => {
  const { ctl, step, move } = await liveController('Eve');
  move({ moving: true, running: true });
  step(0.5);
  assert.equal(ctl.getCurrent(), 'run');
  move({ moving: false, running: false });
  assert.equal(ctl.getCurrent(), 'runStop');
  assert.equal(ctl.getDebugState().isBusy, true, 'the settle holds the input');
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), true, 'but not against a blink');
  step(BLINK_DODGE.vanishSeconds + 1 / 60);
  assert.equal(ctl.getDebugState().isBusy, false);
  assert.equal(ctl.isMovementOverridden(), false);
});

test('the Phantom Blade hook: every blink request asks it first, so an attack it ends yields to the blink', async () => {
  const { ctl, step } = await liveController('Adam');
  ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
  step(0.3);
  // the world's hook ends a Phantom Blade attack and says so; with none under way it does nothing (tests of that
  // runtime: tests/game3d-phantom-blade.test.mjs). Here any swing stands in for the attack.
  let asked = 0;
  let attackUnderWay = true;
  ctl.setDodgeCancel(() => { asked += 1; return attackUnderWay ? !!ctl.interruptWeaponCombo() : false; });
  // standing, nothing to end: still asked (a phantom may stand between cuts), and the blink is granted
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), true);
  assert.equal(asked, 1);
  step(BLINK_DODGE.vanishSeconds + 1 / 60);
  // mid-strike: the hook ends the attack, and the blink starts
  assert.equal(ctl.HandleCombat('swordCombo', { speed: 1 }), true);
  step(0.1);
  assert.equal(ctl.getDebugState().isBusy, true);
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), true, 'the attack is ended first');
  assert.equal(asked, 2);
  assert.equal(ctl.isMovementOverridden(), true, 'and the blink holds the hero for its moment');
  step(BLINK_DODGE.vanishSeconds + 1 / 60);
  assert.equal(ctl.getDebugState().isBusy, false);
  // a strike that is no Phantom Blade attack: the hook ends nothing and the blink is refused, as before
  attackUnderWay = false;
  step(1.5);
  assert.equal(ctl.HandleCombat('swordCombo', { speed: 1 }), true);
  step(0.1);
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), false);
  assert.equal(asked, 3);
  step(2);
  // riding or dead: never asked
  ctl.setMounted(true);
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), false);
  ctl.setMounted(false);
  step(1.2);
  ctl.HandleDeath();
  step(0.2);
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), false);
  assert.equal(asked, 3);
  // no hook set: unchanged
  const plain = await liveController('Eve');
  plain.step(0.3);
  assert.equal(plain.ctl.requestBlink(BLINK_DODGE.vanishSeconds), true);
  const source = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
  assert.match(source, /if \(dodgeCancel && !isDead && !isMounted\) dodgeCancel\(\);\s*if \(isDead \|\| isMounted \|\| isSwimming \|\| isGliding \|\| isFalling \|\| isBusy\) return false;/,
    'asked before the busy check');
});

test('a blink cuts a held charge like a dodge does: the swing lands nothing', async () => {
  const { ctl, step, cues } = await liveController('Adam');
  ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
  step(0.3);
  assert.equal(ctl.HandleCombat('swordCombo', { speed: 1, hold: true, pressedAt: 0.3 }), true);
  step(0.6);
  assert.equal(ctl.getCurrent(), 'swordCharge');
  assert.equal(ctl.requestBlink(BLINK_DODGE.vanishSeconds), true, 'the held swing is cut');
  assert.equal(ctl.getHoldCharge(), null);
  assert.notEqual(ctl.getCurrent(), 'swordCharge', 'out of the swing before the hero is seen again');
  ctl.releaseCharge();
  step(1);
  assert.equal(cues.filter((c) => c.type === 'hit').length, 0, 'a cancelled charge lands nothing');
});

// ------------------------------------------------------------------------------------------------ the world's wiring

test('directional double-tap chords cover all eight dodge directions', () => {
  const expected = [
    [['w'], 'forward'], [['s'], 'backward'], [['a'], 'left'], [['d'], 'right'],
    [['w','d'], 'forwardRight'], [['w','a'], 'forwardLeft'],
    [['s','d'], 'backwardRight'], [['s','a'], 'backwardLeft'],
  ];
  for (const [keys, direction] of expected) {
    const tracker = createDirectionalDodgeTapTracker();
    const press = (at) => {
      let result = null;
      keys.forEach((key, index) => {
        result ||= tracker.keyDown(key, at + index * 10, { vector: { x: 1, y: 0, z: 0 } });
      });
      return result;
    };
    const release = (at) => keys.forEach((key, index) => tracker.keyUp(key, at + index * 10));
    press(0);
    release(30);
    assert.equal(press(100)?.direction, direction, direction);
  }
});

test('GameWorld3D: double taps select Bow/Dagger dodge clips, air variants, collision travel and Sumi-E', () => {
  const world3d = read('src/components/game3d/GameWorld3D.jsx');
  const library = read('src/components/game3d/player/playerAnimationLibrary.jsx');
  assert.match(world3d, /const dodgeTaps = createDirectionalDodgeTapTracker\(\);/);
  assert.match(world3d, /const dodgeTap = dodgeTaps\.keyDown\(k, performance\.now\(\), \{\s*repeat: e\.repeat, vector:/);
  assert.match(world3d, /dodgeTaps\.keyUp\(k, performance\.now\(\)\)/);
  assert.match(world3d, /const startDirectionalDodge = \(tap\) => \{/);
  assert.match(world3d, /const findWeaponDodgeAction = \(pack, direction, airborne, combat\) =>/);
  assert.match(world3d, /data\.weaponDodge && data\.dodgePack === pack &&\s*data\.dodgeDirection === direction && !data\.dodgeTransition/);
  assert.match(world3d, /const airborne = !!airState\.airborne;/);
  assert.match(world3d, /const pack = getActiveWeaponPath\(\) === 'ranged' \? 'Archer' : 'Dagger';/);
  assert.match(world3d, /animationKey: selected\?\.key \|\| null, duration, distance, airborne/);
  assert.match(world3d, /playerAnim\?\.requestDodge\?\.\(vector, direction,/);
  assert.match(world3d, /const landing = airborne\s*\? planAirBlink\(\{ from, dir: directionXZ,[\s\S]*?\}\)\s*: planBlinkDestination\(\{/);
  assert.match(world3d, /moveWorldActor\(blinkProbe, to\.x - from\.x, to\.z - from\.z, false\)/);
  assert.match(world3d, /startDodgeVanish\(\{ hideModel: false \}\)/);
  assert.match(world3d, /blinkDodgeVfx\.play\(\{ source: model, from, to: landing, seconds: duration \|\| BLINK_DODGE\.vanishSeconds \}\)/);
  assert.match(world3d, /landing\?\.travelled \|\| 0\) >= 0\.0762/);
  assert.doesNotMatch(world3d, /const startBlinkDodge = \(tap\) =>/);
  assert.doesNotMatch(world3d, /model\.visible = false;\s*blinkDodge\.start\(\{ from, to: landing \}\)/);
  assert.match(library, /listUnrealMontageClips\(target, \{ category: 'dodge' \}\)/);
  assert.match(library, /keyPart\(entry\.name\)/, 'same-direction variants keep distinct keys');
  assert.match(library, /dodgeAirborne: airborne/);
  assert.match(library, /dodgePack: entry\.pack/);
  assert.match(world3d, /canSpendCombatResource\('dodge'\)/);
  assert.match(world3d, /spendCombatResource\('dodge'\)/);
  assert.match(world3d, /playerDodgeSequence \+= 1/);
  assert.match(world3d, /const canMove = isMoving && airMode!=='dash' && !blinkDodge\.isActive\(\) &&/);
  assert.match(world3d, /if\(GAME3D_ROLL_KEY_ENABLED && !e\.repeat && !isMountedRef\.current && playerStateMachine\.canStart\('dodge'\)\)\{/);
});, () => {
  const world3d = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world3d, /const dodgeTaps = createBlinkTapTracker\(\);/);
  assert.match(world3d, /const blinkTap = dodgeTaps\.keyDown\(k, performance\.now\(\), \{ repeat: e\.repeat, facingYaw: bodyFacingYaw\(\) \}\);\s*if \(blinkTap\) \{\s*startBlinkDodge\(blinkTap\);/);
  assert.match(world3d, /dodgeTaps\.keyUp\(k\)/);
  assert.match(world3d, /dodgeTaps\.reset\(\)/);
  // the old double-tap moves and their camera square-up are gone from the key handler
  assert.doesNotMatch(world3d, /screenForwardFacingYaw|isAXEDodgeRollVariantEnabled|requestDodge\?\.\(/);
  // direction: the body's facing (from before the first tap where the keys turn the body), never the camera yaw
  const start = world3d.slice(world3d.indexOf('const startBlinkDodge = (tap) => {'), world3d.indexOf('// Click-to-move: a Settings option'));
  assert.ok(start.length > 500);
  // where walking turns the body toward the keys: the movement code's own rule (player/strafeLocomotion.mjs holdsFacing)
  assert.match(start, /const keysTurnBody = !playerHoldsFacing;/);
  assert.match(world3d, /playerHoldsFacing = holdFacing;/);
  assert.match(start, /const facingYaw = keysTurnBody \? tap\.facingYaw : bodyFacingYaw\(\);/);
  assert.match(start, /dir: blinkDirectionVector\(facingYaw, tap\.direction\)/);
  assert.doesNotMatch(start, /orbit\.current|camera/, 'no camera in the blink');
  assert.match(start, /if \(keysTurnBody\) model\.quaternion\.setFromAxisAngle\(DODGE_FACING_AXIS, facingYaw\);/);
  // the dodge's own gates and costs
  assert.match(start, /if \(!canSpendCombatResource\('dodge'\)\.ok\) \{ showCombatNotice\('Not enough stamina to dodge'\); return false; \}/);
  assert.match(start, /playerStateMachine\.canStart\('dodge'\) \|\| !playerAnim\?\.requestBlink\?\.\(BLINK_DODGE\.vanishSeconds\) \|\|\s*!playerStateMachine\.startCombat\('dodge', \{ lock: BLINK_DODGE\.lockSeconds, cancel: 0\.18 \}\)/);
  assert.match(start, /spendCombatResource\('dodge'\);/);
  assert.match(start, /startDodgeVanish\(\);/);
  assert.match(start, /playerDodgeSequence \+= 1;/);
  assert.match(world3d, /const dodgeVanish = \{ active: false, timer: 0, duration: 0\.45 \};/, 'the invulnerability window is unchanged');
  // the landing spot: the hero's own collision and ground, a probe step at a time
  assert.match(world3d, /const blinkStepTo = \(from, to\) => \{\s*blinkProbe\.position\.set\(from\.x, from\.y, from\.z\);\s*moveWorldActor\(blinkProbe, to\.x - from\.x, to\.z - from\.z, false\);/);
  assert.match(world3d, /\?\? sampleGroundY\(position\.x, position\.z, position\.y\);/);
  assert.match(start, /planBlinkDestination\(\{ from, dir: [^;]*stepTo: blinkStepTo \}\);/s);
  assert.match(start, /maxStepUp: WOLFVEIL_FLOOR_STEP_UP, maxStepDown: WOLFVEIL_FLOOR_STEP_UP/);
  assert.match(start, /distance: blinkTravelLocked \? 0 : BLINK_DODGE\.distance/);
  // vanish, afterimage and trail, travel, reappear
  assert.match(start, /blinkDodgeVfx\.play\(\{ source: model, from, to: landing, seconds: BLINK_DODGE\.vanishSeconds \}\);[\s\S]*model\.visible = false;\s*blinkDodge\.start\(\{ from, to: landing \}\);/);
  assert.match(world3d, /const blinkStep = blinkDodge\.update\(delta\);\s*if \(blinkStep\) \{\s*model\.position\.set\(blinkStep\.x, blinkStep\.y, blinkStep\.z\);\s*if \(blinkStep\.done\) model\.visible = true;/);
  assert.match(world3d, /const canMove = isMoving && airMode!=='dash' && !blinkDodge\.isActive\(\) &&/);
  assert.match(world3d, /if \(mounted\) blinkDodge\.cancel\(\);[^\n]*\n\s*const blinkStep = blinkDodge\.update\(delta\);/, 'a blink never carries a rider');
  assert.match(world3d, /blinkDodge\.cancel\(\);\s*model\.visible = true;\s*playerAnim\?\.HandleDeath\?\.\(\);/);
  // other players: the packets name the blink; the effect is shared with their avatars
  assert.match(world3d, /\.\.\.\(blinkDodge\.isSignalling\(\) \? \{ anim: BLINK_DODGE_ANIM \} : null\),/);
  assert.match(world3d, /const blinkDodgeVfx = createBlinkDodgeVfx\(\{ scene \}\);/);
  assert.match(world3d, /remoteManagerRef\.current\.setBlinkDodgeVfx\(blinkDodgeVfx\);/);
  // the effect lives with the world and the body
  assert.match(world3d, /blinkDodgeVfx\.bind\(fbx\);/);
  assert.match(world3d, /blinkDodge\.cancel\(\);\s*blinkDodgeVfx\.release\(old\);/);
  // the effect's frames tick in the dodge's own block (other effects add their lines next to weaponTrails)
  assert.match(world3d, /dodgeVanish\.active = false;\s*\}\s*\}\s*blinkDodgeVfx\.update\(delta\);/);
  assert.doesNotMatch(world3d, /weaponTrails\.update\(delta\);[^\n]*\n\s*blinkDodgeVfx/);
  assert.match(world3d, /blinkDodgeVfx\.dispose\(\);/);
  // R: the roll's code stays, switched off
  assert.match(world3d, /if\(GAME3D_ROLL_KEY_ENABLED && !e\.repeat && !isMountedRef\.current && playerStateMachine\.canStart\('dodge'\)\)\{\s*const roll=getDodgeVectorAndName\('r'\);/);
  const menu = read('src/components/game3d/PauseMenu.jsx');
  assert.match(menu, /\{GAME3D_ROLL_DODGE_SETTING_SHOWN && <Switch label="Roll dodges"/);
  assert.match(menu, /def\.id==='roll'&&!GAME3D_ROLL_KEY_ENABLED\?' \(off for now\)':''/);
});
