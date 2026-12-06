// The action camera (owner 2026-12-05: "the camera seems to jump everywhere", wanted an Elden Ring / Devil May Cry 5
// style action camera): player/actionCamera.mjs and the real PlayerCameraSystem in a Fractured Beast style fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { buildSync } from 'esbuild';
import {
  ACTION_CAMERA, damp, dampAngle, wrapAngle, yawToward, lockFocusOf, lockOnFraming, lockOnLookPoint,
  createSpringArm, stepSpringArm,
} from '../src/components/game3d/player/actionCamera.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const near = (a, b, eps, message) => assert.ok(Math.abs(a - b) <= eps, `${message || ''} ${a} vs ${b}`);
const angleBetween = (eye, a, b) => {
  const u = { x: a.x - eye.x, y: a.y - eye.y, z: a.z - eye.z }, v = { x: b.x - eye.x, y: b.y - eye.y, z: b.z - eye.z };
  const d = (u.x * v.x + u.y * v.y + u.z * v.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z));
  return Math.acos(Math.max(-1, Math.min(1, d)));
};

test('damping is frame-rate independent and turning takes the short way at a capped speed', () => {
  let a = 0, b = 0;
  for (let i = 0; i < 60; i++) a = damp(a, 10, 5, 1 / 60);
  for (let i = 0; i < 30; i++) b = damp(b, 10, 5, 1 / 30);
  near(a, b, 1e-9, 'same result at 60 and 30 fps');
  // 350 degrees away is 10 degrees the other way
  const turned = dampAngle(0, 350 * Math.PI / 180, { rate: 100, dt: 1 / 60 });
  assert.ok(turned < 0, 'turns the short way');
  // a target directly behind: never more than maxSpeed * dt in one frame
  const step = dampAngle(0, Math.PI - 1e-3, { rate: 1000, dt: 1 / 60, maxSpeed: ACTION_CAMERA.lockYawMaxSpeed });
  near(Math.abs(step), ACTION_CAMERA.lockYawMaxSpeed / 60, 1e-12, 'capped');
  assert.equal(dampAngle(1, 2, { rate: 10, dt: 1 / 60, weight: 0 }), 1, 'weight 0 holds still');
  near(wrapAngle(3 * Math.PI), Math.PI, 1e-12);
  near(yawToward({ x: 0, z: 0 }, { x: 0, z: -5 }), 0, 1e-12, 'yaw 0 looks down -Z');
});

test('lock-on frames the body, not the hit-body proxy that jumps to the part nearest the hero', () => {
  const proxy = { position: { x: 9, y: 0.5, z: -1 } }; // a wing tip near the hero
  const dragon = { hudAnchor: { x: 0, y: 6, z: -12 }, getBodyVolumes: () => [
    { x: -10, y: 6, z: -12, r: 1 }, { x: 10, y: 6, z: -12, r: 1 }, { x: 0, y: 6, z: -4, r: 1.2 }, { x: 0, y: 6, z: -20, r: 0.6 },
  ] };
  const s = lockFocusOf({ group: proxy, sourceEnemy: dragon });
  assert.deepEqual(s.focus, { x: 0, y: 6, z: -12 }, 'the body centre');
  near(s.radius, Math.hypot(11, 8.9), 1e-9, 'its flat size from the body volumes (x -11..11, z -20.6..-2.8)');
  // a mini-boss with volumes but no named anchor: the middle of its volumes
  const mini = lockFocusOf({ group: proxy, sourceEnemy: { getBodyVolumes: () => [{ x: 2, y: 1, z: 0, r: 1 }, { x: 4, y: 3, z: 0, r: 1 }] } });
  assert.deepEqual(mini.focus, { x: 3, y: 2, z: 0 });
  // an ordinary enemy: its position raised to the measured body centre
  const plain = lockFocusOf({ group: { position: { x: 1, y: 0, z: 2 } } }, { height: 5.5, radius: 3 });
  assert.deepEqual(plain.focus, { x: 1, y: 5.5, z: 2 });
  assert.equal(plain.radius, 3);
  assert.equal(lockFocusOf({ group: { position: { x: NaN, y: 0, z: 0 } } }), null);
});

test('framing: holds its turn while the target is overhead, tilts up for a raised one, backs off for a big one', () => {
  const hero = { x: 0, y: 1.45, z: 0 };
  const overhead = lockOnFraming({ hero, focus: { x: 0.3, y: 8, z: 0.2 }, yaw: 1.2 });
  assert.equal(overhead.yawWeight, 0, 'no bearing to follow straight overhead');
  const ahead = lockOnFraming({ hero, focus: { x: 0, y: 1.45, z: -8 } });
  assert.equal(ahead.yawWeight, 1);
  near(ahead.yaw, 0, 1e-12);
  near(ahead.pitch, ACTION_CAMERA.lockPitch, 1e-12, 'level target: the default lock pitch');
  const raised = lockOnFraming({ hero, focus: { x: 0, y: 7, z: -8 } });
  assert.ok(raised.pitch < ahead.pitch, 'a flying target drops the camera to look up');
  // never below the eye floor (the eye stays above the hero's feet)
  const sky = lockOnFraming({ hero, focus: { x: 0, y: 60, z: -3 } });
  assert.ok(Math.sin(sky.pitch) * sky.distance >= -(1.45 - ACTION_CAMERA.lockEyeFloor) - 1e-9);
  const small = lockOnFraming({ hero, focus: { x: 0, y: 1.45, z: -4 }, radius: 0.6 });
  const huge = lockOnFraming({ hero, focus: { x: 0, y: 1.45, z: -4 }, radius: 11 });
  near(small.distance, ACTION_CAMERA.lockDistanceMin, 1e-12, 'a man-sized foe: a close Elden Ring shot');
  assert.ok(huge.distance > small.distance + 3 && huge.distance <= ACTION_CAMERA.lockMaxDistance, 'a dragon: pulled back');
});

test('the look point keeps the hero on screen however high the target is', () => {
  const eye = { x: 0, y: 1, z: 6 }, hero = { x: 0, y: 1.45, z: 0 };
  const maxHero = 0.3;
  for (const focus of [{ x: 0, y: 3, z: -8 }, { x: 0, y: 30, z: -2 }, { x: 4, y: 2, z: 12 }]) {
    const look = lockOnLookPoint({ eye, hero, focus, share: 0.55, maxHeroAngle: maxHero });
    assert.ok(angleBetween(eye, look, hero) <= maxHero + 1e-9, 'hero within the margin');
    assert.ok(angleBetween(eye, look, focus) < angleBetween(eye, hero, focus) + 1e-9, 'turned toward the target');
  }
});

test('spring arm: pulls in at once, waits, eases out, then lets go', () => {
  const arm = createSpringArm();
  const dt = 1 / 60;
  assert.equal(stepSpringArm(arm, { desired: 4, limit: 4, dt }), null, 'free');
  assert.equal(stepSpringArm(arm, { desired: 4, limit: 1.5, dt }), 1.5, 'a pillar: in at once');
  let len = stepSpringArm(arm, { desired: 4, limit: 4, dt });
  assert.equal(len, 1.5, 'cleared: holds first');
  let frames = 1, prev = len, maxStep = 0;
  while (len !== null && frames < 600) {
    len = stepSpringArm(arm, { desired: 4, limit: 4, dt });
    if (len !== null) { maxStep = Math.max(maxStep, len - prev); prev = len; }
    frames++;
  }
  assert.equal(len, null, 'free again');
  assert.ok(frames * dt > ACTION_CAMERA.armReturnDelay, 'not before the hold');
  assert.ok(maxStep < 0.2, `eased out, no pop (largest step ${maxStep})`);
});

// ---- the real camera system, bundled as the game ships it (as in game3d-bow-cinematic-camera.test.mjs) ----
const require = createRequire(import.meta.url);
const THREE = require('three');
const cameraBundle = buildSync({
  entryPoints: ['src/components/game3d/player/PlayerCameraSystem.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
  resolveExtensions: ['.jsx', '.js', '.mjs', '.json'], define: { 'import.meta.env': '{}' }, logLevel: 'error',
}).outputFiles[0].text;
function cameraSystem({ colliders = [] } = {}) {
  if (!globalThis.window) globalThis.window = new globalThis.EventTarget();
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', cameraBundle)(runtime, runtime.exports, require);
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 2000);
  const model = new THREE.Object3D();
  const orbit = { current: { yaw: 0, pitch: 0.18, distance: 3.45 } };
  const lockOnTargetRef = { current: null };
  const system = new runtime.exports.PlayerCameraSystem({ camera, orbit, modelRef: { current: model },
    lockOnTargetRef, groundMeshes: [], aim: null, cameraColliders: () => colliders });
  return { system, camera, model, orbit, lockOnTargetRef };
}

// A ~21 m dragon: hovers ahead, flies over the hero, circles. Its lock "group" is the hit-body proxy placed on the
// body part nearest the hero every frame (story/threads/storyDragonEncounter.mjs placeProxy).
function dragonAt(t) {
  let cx, cy, cz, heading;
  if (t < 3) { cx = Math.sin(t * 1.3) * 3; cy = 4; cz = -9; heading = 0; }
  else if (t < 5.5) { const u = (t - 3) / 2.5; cx = 1; cy = 6.5 - Math.sin(u * Math.PI) * 1.5; cz = -9 + u * 20; heading = Math.PI; }
  else { const a = (t - 5.5) * 1.1; cx = Math.sin(a) * 9; cy = 5; cz = 11 * Math.cos(a); heading = a + Math.PI / 2; }
  const fx = -Math.sin(heading), fz = -Math.cos(heading), rx = Math.cos(heading), rz = -Math.sin(heading);
  const volumes = [];
  for (let i = 0; i < 22; i++) volumes.push({ x: cx + fx * (6 - i * 0.62), y: cy, z: cz + fz * (6 - i * 0.62), r: i < 15 ? 1.2 : 0.6 });
  const flap = Math.sin(t * 5) * 3;
  for (const side of [-1, 1]) for (let k = 1; k <= 10; k++) volumes.push({ x: cx + rx * side * k, y: cy + flap * k / 10, z: cz + rz * side * k, r: 1.1 });
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) volumes.push({ x: cx + rx * side * 1.2, y: cy - k * 0.9, z: cz + rz * side * 1.2, r: 0.85 });
  return { centre: { x: cx, y: cy + 0.8, z: cz }, volumes };
}
const nearestPart = (p, volumes) => volumes.reduce((best, v) =>
  (Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) - v.r < Math.hypot(best.x - p.x, best.y - p.y, best.z - p.z) - best.r ? v : best));
function onScreen(camera, p, halfFovDeg = 27.5, aspect = 16 / 9) {
  const dir = camera.getWorldDirection(new THREE.Vector3());
  const rel = new THREE.Vector3(p.x, p.y, p.z).sub(camera.position);
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, dir);
  const z = rel.dot(dir), halfV = Math.tan(halfFovDeg * Math.PI / 180);
  return z > 0.2 && Math.abs(rel.dot(up) / z) < halfV && Math.abs(rel.dot(right) / z) < halfV * aspect;
}

test('in the real camera system a dragon fight never whips, teleports or loses the hero', () => {
  const { system, camera, model, lockOnTargetRef } = cameraSystem();
  const proxy = new THREE.Object3D();
  const dragon = { id: 'fractured-beast', isBoss: true, alive: true, group: proxy, hudAnchor: new THREE.Vector3(), getBodyVolumes: () => [] };
  lockOnTargetRef.current = { id: dragon.id, group: proxy, kind: 'boss', name: 'The Fractured Beast', sourceEnemy: dragon, aliveRef: () => true };
  const dt = 1 / 60;
  let prevDir = null, prevPos = null, maxTurn = 0, maxMove = 0, heroOff = 0, bodyOff = 0;
  for (let f = 0; f < 9 * 60; f++) {
    const t = f * dt;
    model.position.set(Math.sin(t * 0.7) * 2, 0, Math.cos(t * 0.5) * 1.5);
    const d = dragonAt(t);
    dragon.hudAnchor.set(d.centre.x, d.centre.y, d.centre.z);
    dragon.getBodyVolumes = () => d.volumes;
    const part = nearestPart({ x: model.position.x, y: 1, z: model.position.z }, d.volumes);
    proxy.position.set(part.x, part.y, part.z);
    system.update(dt, {});
    const dir = camera.getWorldDirection(new THREE.Vector3());
    if (f > 30) {
      maxTurn = Math.max(maxTurn, dir.angleTo(prevDir));
      maxMove = Math.max(maxMove, camera.position.distanceTo(prevPos));
      if (!onScreen(camera, { x: model.position.x, y: 1.2, z: model.position.z })) heroOff++;
      if (!onScreen(camera, d.centre)) bodyOff++;
    }
    prevDir = dir; prevPos = camera.position.clone();
  }
  assert.ok(maxTurn * 180 / Math.PI < 6, `largest turn in one frame ${(maxTurn * 180 / Math.PI).toFixed(2)} deg`);
  assert.ok(maxMove < 0.75, `largest move in one frame ${maxMove.toFixed(2)} m`);
  assert.equal(heroOff, 0, 'the hero stays on screen');
  assert.equal(bodyOff, 0, 'the dragon stays on screen');
});

test('in the real camera system locking on and letting go both ease, and the distance follows the target', () => {
  const { system, camera, model, lockOnTargetRef, orbit } = cameraSystem();
  const enemy = new THREE.Object3D();
  enemy.position.set(3, 0, -6);
  const lock = { id: 'wolf', group: enemy, kind: 'enemy', aliveRef: () => true };
  const dt = 1 / 60;
  let prev = null, maxMove = 0, maxTurn = 0, prevDir = null;
  for (let f = 0; f < 6 * 60; f++) {
    lockOnTargetRef.current = f >= 60 && f < 240 ? lock : null;
    system.update(dt, {});
    const dir = camera.getWorldDirection(new THREE.Vector3());
    if (prev) { maxMove = Math.max(maxMove, camera.position.distanceTo(prev)); maxTurn = Math.max(maxTurn, dir.angleTo(prevDir)); }
    prev = camera.position.clone(); prevDir = dir;
    if (f === 239) {
      near(orbit.current.yaw, yawToward(model.position, enemy.position), 0.02, 'swung behind the hero toward the enemy');
      near(camera.position.distanceTo(new THREE.Vector3(0, 1.45, 0)), ACTION_CAMERA.lockDistanceMin, 0.35, 'a close lock shot');
    }
  }
  assert.ok(maxMove < 0.3, `no cut on lock in or out (${maxMove.toFixed(3)} m)`);
  assert.ok(maxTurn * 180 / Math.PI < 6, `no whip on lock in or out (${(maxTurn * 180 / Math.PI).toFixed(2)} deg)`);
  near(camera.position.distanceTo(new THREE.Vector3(0, 1.45, 0)), Math.hypot(3.45, 0.32), 0.05, 'back to the follow distance');
});

test('the world keeps the lock-on rules: middle-click locks carry their enemy, bow and aim still win', () => {
  const click = read('src/components/game3d/middleClickHandler.jsx');
  assert.match(click, /id:foundEnemy\.id,group:foundEnemy\.group,[\s\S]{0,400}?sourceEnemy:foundEnemy,/);
  const camera = read('src/components/game3d/player/PlayerCameraSystem.jsx');
  assert.match(camera, /aimBlend<=\.0001&&\(!this\.aim\?\.bowEquipped\|\|lockedTarget\.practiceDummy===true\)/);
  assert.match(camera, /const cinematic=locked\?null:\(this\.bowCinematic\?\.sample\?\.\(\)\|\|null\);/);
  assert.doesNotMatch(camera, /this\.camera\.position\.copy\(tmpCamera\)/, 'no snap-to-pose');
});
