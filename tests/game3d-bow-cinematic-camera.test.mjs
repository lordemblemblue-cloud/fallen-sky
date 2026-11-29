// The basic bow attack's camera: anchor, pullback and recovery (owner 2026-11-28, player/bowCinematicCamera.mjs;
// docs/game3d/BOW_CINEMATIC_20261128.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { buildSync } from 'esbuild';
import { BOW_CINEMATIC, resolveBowCinematicConfig } from '../src/components/game3d/combat/BowCinematicRules.mjs';
import {
  bowCinematicLean, bowCinematicPivot, bowCinematicPullback, bowCinematicExtendEye,
  createBowCinematicCamera, createBowCinematic,
} from '../src/components/game3d/player/bowCinematicCamera.mjs';
import { createOTSAimState, computeOTSAimPose, OTS_AIM } from '../src/components/game3d/player/otsAim.mjs';
import { MANOR_GAME2_CAMERA } from '../src/components/dashboard/lakesideManor/manorGame2Controls.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
const near = (a, b, eps = 1e-9, message) => assert.ok(Math.abs(a - b) <= eps, `${message || ''} ${a} vs ${b}`);
const { camera: CAM } = BOW_CINEMATIC;
const PULLED = 1 + CAM.distanceIncrease;

test('pullback: the distance eases out by the table share over pullbackMs, smoothly and without overshoot', () => {
  const cam = createBowCinematicCamera();
  assert.equal(cam.update(0, { active: false, anchor: at() }).distanceScale, 1);
  const samples = [];
  for (let t = 0; t <= CAM.pullbackMs + 40; t += 5) samples.push(cam.update(1000 + t, { active: true, anchor: at() }).distanceScale);
  assert.equal(samples[0], 1, 'it starts where it was');
  for (let i = 1; i < samples.length; i++) assert.ok(samples[i] >= samples[i - 1] - 1e-12, 'never backs off while pulling out');
  assert.ok(samples.every((s) => s <= PULLED + 1e-12), 'never past the pulled-back distance');
  const half = createBowCinematicCamera();
  half.update(0, { active: true, anchor: at() });
  near(half.update(CAM.pullbackMs / 2, { active: true, anchor: at() }).distanceScale, 1 + CAM.distanceIncrease / 2, 1e-9, 'smoothstep midpoint');
  assert.equal(half.update(CAM.pullbackMs, { active: true, anchor: at() }).distanceScale, PULLED, 'reached at pullbackMs exactly');
  assert.equal(half.update(CAM.pullbackMs + 500, { active: true, anchor: at() }).distanceScale, PULLED, 'held while the sequence lasts');
  assert.ok(PULLED >= 1.1 && PULLED <= 1.2, "the owner's 10–20 %");
});

test('recovery: the distance eases back over recoveryMs, and a sequence that ends mid-pullback never jumps', () => {
  const cam = createBowCinematicCamera();
  cam.update(0, { active: true, anchor: at() });
  cam.update(CAM.pullbackMs, { active: true, anchor: at() });
  const t0 = 1000;
  assert.equal(cam.update(t0, { active: false, anchor: at() }).distanceScale, PULLED, 'the recovery starts from the pulled-back distance');
  near(cam.update(t0 + CAM.recoveryMs / 2, { active: false, anchor: at() }).distanceScale, 1 + CAM.distanceIncrease / 2);
  assert.equal(cam.update(t0 + CAM.recoveryMs, { active: false, anchor: at() }).distanceScale, 1, 'normal again at recoveryMs');
  const cut = createBowCinematicCamera();
  cut.update(0, { active: true, anchor: at() });
  const before = cut.update(80, { active: true, anchor: at() }).distanceScale;
  const after = cut.update(81, { active: false, anchor: at() }).distanceScale;
  assert.ok(Math.abs(after - before) < 0.002, `no jump when it ends during the pullback (${before} -> ${after})`);
  assert.equal(cut.update(81 + CAM.recoveryMs, { active: false, anchor: at() }).distanceScale, 1);
});

test('anchor: the pivot leans only a capped share toward a manifestation, and up a little for an aerial one', () => {
  near(bowCinematicLean(at(), at(2, 0, 0)).x, 2 * CAM.trackingShare, 1e-12, 'a near manifestation: its share of the way');
  const far = bowCinematicLean(at(), at(30, 0, 40));
  near(Math.hypot(far.x, far.z), CAM.trackingMaxMeters, 1e-9, 'however far it is, never further than the cap');
  near(far.x / far.z, 30 / 40, 1e-9, 'toward it');
  assert.equal(bowCinematicLean(at(), at(0, CAM.aerialMinHeight - 0.01, 0)).y, 0, 'below aerial height: no lift');
  near(bowCinematicLean(at(), at(0, 2, 0)).y, 2 * CAM.aerialLiftShare, 1e-12, 'aerial: gently up');
  assert.equal(bowCinematicLean(at(), at(0, 50, 0)).y, CAM.aerialLiftMaxMeters, 'never abandons the anchor');
  assert.equal(bowCinematicLean(at(), at(0, -6, 0)).y, 0, 'never down');
  assert.deepEqual(bowCinematicLean(at(), null), at(), 'no manifestation: no lean');
  const sample = { anchor: at(1, 0, 1), lean: at(0.5, 0.3, 0) };
  assert.deepEqual(bowCinematicPivot(sample, at(9, 9, 9), 0), at(1.5, 0.3, 1));
  assert.deepEqual(bowCinematicPivot(sample, at(9, 9, 9), 1), at(1, 0, 1), 'aimed with the bow: no lean');
  const fallback = at(4, 0, 4);
  assert.equal(bowCinematicPivot(null, fallback, 0), fallback, 'no cinematic: the player as is');
});

test('the lean eases in during a sequence and out after it; a committed dodge hands the camera to the new spot', () => {
  const cine = createBowCinematic();
  cine.update(0, { dodgeSerial: 0, physical: at() });
  cine.release(10, at());
  cine.setManifestation(at(10, 0, 0));
  let sample = null;
  for (let t = 10; t <= 10 + CAM.pullbackMs; t += 16) sample = (cine.update(t, { dodgeSerial: 0, physical: at() }), cine.sample());
  assert.ok(sample.lean.x > 0.9 * CAM.trackingMaxMeters && sample.lean.x <= CAM.trackingMaxMeters + 1e-9, `leans in (${sample.lean.x})`);
  assert.equal(sample.active, true);
  // the dodge moved the physical body (by the dodge's own sweep): the camera follows the new spot fully
  const events = cine.update(300, { dodgeSerial: 1, physical: at(10, 0, 0) });
  assert.deepEqual(events.map((e) => e.type), ['commit', 'end']);
  for (let t = 316; t <= 300 + CAM.recoveryMs + 200; t += 16) sample = (cine.update(t, { dodgeSerial: 1, physical: at(10, 0, 0) }), cine.sample());
  assert.equal(sample.active, false);
  assert.equal(sample.distanceScale, 1);
  assert.ok(Math.hypot(sample.lean.x, sample.lean.y, sample.lean.z) < 0.02, 'no lean left');
  const pivot = bowCinematicPivot(sample, at(), 0);
  assert.ok(Math.hypot(pivot.x - 10, pivot.z) < 0.02, 'the pivot is the committed spot');
  assert.equal(cine.describe().recent.some((e) => e.type === 'commit'), true, 'QA can read what happened');
});

test('the pullback keeps the view direction exactly: the eye moves back along its own line', () => {
  const pose = { target: at(0, 1.45, 0), eye: at(0.32, 2.05, 3.4) };
  const pulled = bowCinematicPullback(pose, 1.15);
  const dir = (p) => { const d = [p.target.x - p.eye.x, p.target.y - p.eye.y, p.target.z - p.eye.z]; const l = Math.hypot(...d); return d.map((v) => v / l); };
  dir(pose).forEach((v, i) => near(v, dir(pulled)[i], 1e-12));
  near(Math.hypot(pulled.eye.x - 0, pulled.eye.y - 1.45, pulled.eye.z) / Math.hypot(0.32, 0.6, 3.4), 1.15, 1e-12);
  assert.equal(bowCinematicPullback(pose, 1), pose);
  // the aimed (shoulder) camera: its eye moves back by the boom's share along the same line to its far target
  const aim = computeOTSAimPose({ x: 0, y: 0, z: 0, yaw: 0.4, pitch: 0.1, side: 1 });
  const extra = OTS_AIM.boom * CAM.distanceIncrease;
  const eye = bowCinematicExtendEye(aim.eye, aim.target, extra);
  dir({ eye: aim.eye, target: aim.target }).forEach((v, i) => near(v, dir({ eye, target: aim.target })[i], 1e-12));
  near(Math.hypot(eye.x - aim.eye.x, eye.y - aim.eye.y, eye.z - aim.eye.z), extra, 1e-9);
});

// The real camera system, bundled as the game ships it.
const require = createRequire(import.meta.url);
const THREE = require('three');
const cameraBundle = buildSync({
  entryPoints: ['src/components/game3d/player/PlayerCameraSystem.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
  resolveExtensions: ['.jsx', '.js', '.mjs', '.json'], define: { 'import.meta.env': '{}' }, logLevel: 'error',
}).outputFiles[0].text;
function cameraSystem() {
  if (!globalThis.window) globalThis.window = new globalThis.EventTarget();
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', cameraBundle)(runtime, runtime.exports, require);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  const model = new THREE.Object3D();
  const aim = createOTSAimState();
  aim.bowEquipped = true; // a bow in hand: the auto-lock stays out of it, as in the game
  const orbit = { current: { yaw: 0.7, pitch: 0.18, distance: 3.45 } };
  const system = new runtime.exports.PlayerCameraSystem({ camera, orbit, modelRef: { current: model },
    lockOnTargetRef: { current: null }, groundMeshes: [], aim, cameraColliders: [] });
  return { system, camera, model, aim, orbit };
}
// the eye's distance to the follow target (the pullback scales this whole line, the shoulder offset included)
const reachOf = (camera, model) => camera.position.distanceTo(
  new THREE.Vector3(model.position.x, model.position.y + MANOR_GAME2_CAMERA.targetHeight, model.position.z));

test('in the real camera system a sequence pulls the follow camera out 15 % and back, the aim unchanged', () => {
  const { system, camera, model } = cameraSystem();
  const cine = createBowCinematic();
  system.bowCinematic = cine;
  let now = 0;
  const frame = (ms = 1000 / 60) => {
    now += ms;
    cine.update(now, { dodgeSerial: 0, physical: model.position, attackHeldSince: null });
    system.update(ms / 1000, {});
  };
  for (let i = 0; i < 30; i++) frame();
  const normal = reachOf(camera, model);
  near(normal, Math.hypot(3.45, MANOR_GAME2_CAMERA.shoulderOffset), 1e-6, 'the normal follow distance');
  const lookBefore = camera.getWorldDirection(new THREE.Vector3());
  cine.release(now, model.position);
  for (let elapsed = 0; elapsed < CAM.pullbackMs + 20; elapsed += 1000 / 60) frame();
  near(reachOf(camera, model) / normal, PULLED, 1e-6, 'pulled back by the table share');
  const lookDuring = camera.getWorldDirection(new THREE.Vector3());
  near(lookDuring.angleTo(lookBefore), 0, 1e-6, 'the view direction (the reticle) did not turn');
  // no attack: the window runs out (700 ms after the release), then the camera recovers
  for (let elapsed = 0; elapsed < BOW_CINEMATIC.timing.continuationWindowMs + CAM.recoveryMs + 60; elapsed += 1000 / 60) frame();
  near(reachOf(camera, model) / normal, 1, 1e-6, 'back to normal');
  assert.equal(cine.describe().recent.some((e) => e.type === 'end' && e.reason === 'stopped'), true);
});

test('in the real camera system the aimed shoulder camera pulls back along its view line too', () => {
  const { system, camera, model, aim } = cameraSystem();
  const cine = createBowCinematic({ overrides: { camera: { distanceIncrease: 0.2 } } });
  system.bowCinematic = cine;
  aim.beginHold(0);
  let now = 0;
  const frame = (ms = 1000 / 60) => {
    now += ms;
    cine.update(now, { dodgeSerial: 0, physical: model.position });
    system.update(ms / 1000, {});
  };
  for (let i = 0; i < 90; i++) frame(); // fully aimed
  const eyeBefore = camera.position.clone();
  const lookBefore = camera.getWorldDirection(new THREE.Vector3());
  cine.release(now, model.position);
  for (let elapsed = 0; elapsed < CAM.pullbackMs + 20; elapsed += 1000 / 60) frame();
  near(camera.getWorldDirection(new THREE.Vector3()).angleTo(lookBefore), 0, 1e-6, 'aim unchanged');
  near(camera.position.distanceTo(eyeBefore), OTS_AIM.boom * 0.2, 1e-6, 'the boom grew by its share');
});

test('switched off (?bowCinematic=0) the camera never moves for a shot', () => {
  const { system, camera, model } = cameraSystem();
  const cine = createBowCinematic({ enabled: false });
  system.bowCinematic = cine;
  let now = 0;
  for (let i = 0; i < 30; i++) { now += 16; cine.update(now, { physical: model.position }); system.update(0.016, {}); }
  const normal = reachOf(camera, model);
  cine.release(now, model.position);
  for (let i = 0; i < 30; i++) { now += 16; cine.update(now, { physical: model.position }); system.update(0.016, {}); }
  near(reachOf(camera, model), normal, 1e-9);
  assert.equal(resolveBowCinematicConfig({ enabled: false }).enabled, false);
});

test('the world feeds only basic arrows to the sequence and updates it just before the camera', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  // the PvE and the duel bow paths, never a skill (nor a spirit's extra arrow: the finisher's or one along a hop)
  assert.equal((world.match(/if\(!isSkillStrike&&!spirit\)bowCinematic\.release\(performance\.now\(\),model\.position\)/g) || []).length, 1);
  assert.equal((world.match(/if\(!isSkillStrike\)bowCinematic\.release\(performance\.now\(\),model\.position\)/g) || []).length, 1);
  // the sequence's update, then the spirits (player/bowManifestationRuntime.mjs), then the camera
  assert.match(world, /bowCinematic\.update\(performance\.now\(\),\{attackHeldSince:heldBow\.active\?heldBow\.startedAt:null,\s*dodgeSerial:playerDodgeSequence,physical:model\.position,[\s\S]{0,260}?\}\);\s*bowSpirit\.update\(performance\.now\(\), delta\);[^\n]*\n\s*\/\/ Smooth camera system[^\n]*\n\s*playerCameraSystem\.update\(/);
  assert.match(world, /playerCameraSystem\.bowCinematic=bowCinematic;/);
  assert.match(world, /get\('bowCinematic'\)!=='0'/);
  assert.match(world, /if\(window\.__fallenSkyBowCinematic===bowCinematic\)window\.__fallenSkyBowCinematic=null;/);
});
