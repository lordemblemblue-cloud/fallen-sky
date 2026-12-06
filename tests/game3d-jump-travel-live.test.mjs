// The jump carries the held direction (owner 2026-12-05): the real player controller on both fused bodies, with the
// studio's jump clips, driven frame by frame as GameWorld3D drives it (the keys' ground velocity handed over before the
// body moves; the world's mover a plain move on flat ground). The numbers and the wiring are in
// tests/game3d-jump-travel.test.mjs.
/* global URL, console */ // node globals (eslint.config.js gives them to .js/.jsx only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JUMP, JUMP_TRAVEL, createHover, jumpAirSeconds } from '../src/components/game3d/player/jumpHover.mjs';
import { mobilityClipPackEntries } from '../src/components/game3d/player/mobilityClipPack.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const manifest = JSON.parse(read('public/models/animations/mocap/manifest.json'));
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
const close = (a, b, tol) => Math.abs(a - b) <= tol;
const RUN = 9; // m/s (axe/player/AXEPlayerTraversalConfig.js movement.runSpeed)

const SLOTS = { Jump_Start: 'jumpStart', Jump_Loop: 'jumpLoop', Jump_Land: 'jumpLand', Fall_Loop: 'fallLoop', Hover_Loop: 'hoverLoop' };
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
  const holder = new THREE.Group(); holder.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const ctl = runtime.exports.createLunaDashboardPlayerController({ mixer });
  const native = (name) => model.animations.find((c) => c.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run'),
    ...slotted(await packClips(rigId)) });
  createWeaponComboBinder({ model, controller: ctl });
  const hover = createHover();
  ctl.setHover(hover);
  // the keys: a ground velocity (m/s, world x/z) or none; paused: something else owns the travel this frame
  const input = { held: false, wish: null, paused: false };
  let moved = 0; // metres the controller moved the body through the world's mover
  // the world's mover on flat ground: the move as asked, the ground under the feet at 0
  const moveWithCollision = (dx, dz) => { holder.position.x += dx; holder.position.z += dz; moved += Math.hypot(dx, dz); return 0; };
  // as GameWorld3D a frame: the animation, the mixer, the late layers, the keys handed over, the hover, the body's motion,
  // then the movement report
  const step = (seconds, each = null) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      model.updateMatrixWorld(true);
      const w = input.wish;
      ctl.setJumpTravelWish(w ? w.x : 0, w ? w.z : 0, { paused: input.paused });
      const air = ctl.getAirState();
      hover.update({ dt: 1 / 60, held: input.held, airborne: air.jumping, vy: air.vy ?? 0 });
      ctl.updateMotion(holder, 1 / 60, 0, moveWithCollision);
      ctl.updateActionState({ moving: !!w, running: !!w, direction: 'forward', aiming: ctl.getIsAiming(), strafe: false });
      each?.();
    }
  };
  return { ctl, holder, hover, step, input, moved: () => moved };
}

// flies one jump to its landing; returns the frame the feet came down and what was seen on the way
function flyToLanding(live, seconds = 2.2, each = null) {
  const { ctl, holder, step } = live;
  const states = [];
  let top = 0, airborne = 0, landedAt = null, landedAtZ = null, landedAtX = null;
  step(seconds, () => {
    const y = holder.position.y;
    top = Math.max(top, y);
    const state = ctl.getCurrent();
    if (states.at(-1) !== state) states.push(state);
    if (y > 0.05) airborne += 1;
    else if (airborne > 0 && landedAt === null) { landedAt = airborne / 60; landedAtZ = holder.position.z; landedAtX = holder.position.x; }
    each?.();
  });
  return { states, top, landedAt, landedAtZ, landedAtX };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: W held, the jump carries on: about 10.8 m at run speed, the same 3.24 m top and 1.2 s, and lands into the run`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, step, input } = live;
    input.wish = { x: 0, z: RUN };
    step(0.5);
    assert.equal(holder.position.z, 0, 'on the ground the world moves the body, not the controller');
    assert.ok(ctl.requestJump(), 'the jump starts');
    assert.equal(ctl.isMovementOverridden(), true, 'the jump\'s own poses: the world\'s keys do not move the body');
    const seen = flyToLanding(live, 2);
    console.log(`${bodyName}: running jump ${seen.landedAtZ?.toFixed(2)} m, top ${seen.top.toFixed(3)} m, ${seen.landedAt?.toFixed(3)} s, states ${seen.states.join(' > ')}`);
    assert.ok(close(seen.top, JUMP.apexMeters, 0.06), `the top unchanged: ${seen.top.toFixed(3)} m`);
    assert.ok(seen.landedAt !== null && close(seen.landedAt, jumpAirSeconds(), 0.05), `in the air ${seen.landedAt} s`);
    assert.ok(close(seen.landedAtZ, RUN * jumpAirSeconds(), 0.35), `carried ${seen.landedAtZ.toFixed(2)} m forward`);
    assert.ok(close(seen.landedAtX, 0, 1e-6), 'straight ahead');
    const order = ['jumpStart', 'jumpLoop', 'fallLoop'];
    assert.deepEqual(seen.states.filter((s) => order.includes(s)), order, `the jump's poses in order: ${seen.states.join(' > ')}`);
    assert.ok(!seen.states.includes('jumpLand'), `no standing landing: ${seen.states.join(' > ')}`);
    assert.equal(seen.states.at(-1), 'run', `runs on: ${seen.states.join(' > ')}`);
    assert.equal(ctl.getDebugState().jumpPhase, null, 'the jump over');
    assert.equal(ctl.getDebugState().isBusy, false, 'nothing busy: the keys move the body again');
    assert.equal(ctl.isMovementOverridden(), false);
    // on the ground the controller has stopped moving the body
    const z = holder.position.z;
    step(0.5);
    assert.equal(holder.position.z, z, 'no travel left over on the ground');
    assert.equal(ctl.getJumpTravel(), null);
  });

  test(`${bodyName}: no key held, the jump goes straight up and lands standing, as before`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, step } = live;
    step(0.5);
    assert.ok(ctl.requestJump());
    const seen = flyToLanding(live, 2);
    assert.ok(close(seen.top, JUMP.apexMeters, 0.06));
    assert.equal(live.moved(), 0, 'not moved on the ground plane');
    assert.equal(holder.position.x, 0); assert.equal(holder.position.z, 0);
    const order = ['jumpStart', 'jumpLoop', 'fallLoop', 'jumpLand'];
    assert.deepEqual(seen.states.filter((s) => order.includes(s)), order, `the standing landing: ${seen.states.join(' > ')}`);
  });

  test(`${bodyName}: let go of W at the top, the momentum carries on and fades, and the jump lands standing`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, step, input } = live;
    input.wish = { x: 0, z: RUN };
    step(0.5);
    assert.ok(ctl.requestJump());
    let letGoAt = null;
    const seen = flyToLanding(live, 2, () => {
      if (letGoAt === null && ctl.getAirState().velocityY <= 0) { letGoAt = holder.position.z; input.wish = null; }
    });
    const travel = seen.landedAtZ;
    console.log(`${bodyName}: let go at the top (${letGoAt?.toFixed(2)} m): landed ${travel?.toFixed(2)} m, ${seen.states.join(' > ')}`);
    assert.ok(close(letGoAt, RUN * jumpAirSeconds() / 2, 0.3), `at run speed to the top: ${letGoAt.toFixed(2)} m`);
    // the second half coasts: 9 m/s fading over 1.5 s for 0.6 s, about 4.45 m more
    const coast = RUN * JUMP_TRAVEL.coastSeconds * (1 - Math.exp(-(jumpAirSeconds() / 2) / JUMP_TRAVEL.coastSeconds));
    assert.ok(close(travel - letGoAt, coast, 0.35), `coasted ${(travel - letGoAt).toFixed(2)} m (expected about ${coast.toFixed(2)} m)`);
    assert.ok(seen.states.includes('jumpLand'), `no key held at landing: the standing landing (${seen.states.join(' > ')})`);
    const landedZ = holder.position.z;
    step(0.5);
    assert.equal(holder.position.z, landedZ, 'stopped on the ground');
  });

  test(`${bodyName}: a key pressed in the air steers a standing jump that way`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, step, input } = live;
    step(0.5);
    assert.ok(ctl.requestJump());
    step(0.3);
    assert.equal(holder.position.x, 0, 'straight up so far');
    input.wish = { x: RUN, z: 0 }; // D
    const seen = flyToLanding(live, 1.8);
    console.log(`${bodyName}: D pressed 0.3 s in: landed ${seen.landedAtX?.toFixed(2)} m to the side, ${seen.states.join(' > ')}`);
    assert.ok(seen.landedAtX > 5 && seen.landedAtX < 7.5, `steered ${seen.landedAtX.toFixed(2)} m`);
    assert.ok(close(seen.landedAtZ, 0, 1e-6));
    assert.equal(seen.states.at(-1), 'run', 'D still held at landing: runs on');
  });

  test(`${bodyName}: the bow's hop out of a running jump keeps its own stationary movement`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, step, input } = live;
    input.wish = { x: 0, z: RUN };
    step(0.5);
    assert.ok(ctl.requestJump());
    step(0.3);
    const z = holder.position.z;
    assert.ok(z > 2, `carried before the hop: ${z.toFixed(2)} m`);
    assert.equal(ctl.launchBowHop(), true, 'a hop in the jump\'s air');
    assert.equal(ctl.getJumpTravel(), null, 'the hop carries no travel');
    const seen = flyToLanding(live, 3);
    assert.ok(seen.landedAt !== null, 'lands');
    assert.equal(holder.position.z, z, 'not moved from where the hop started');
  });

  test(`${bodyName}: the hover lets the world's keys move the body; the jump's travel picks up again after it and runs on at landing`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, hover, step, input } = live;
    input.wish = { x: 0, z: RUN };
    step(0.5);
    input.held = true; // the right button: the hover waits for the top
    assert.ok(ctl.requestJump());
    let engagedZ = null;
    step(1, () => { if (engagedZ === null && hover.isHovering()) engagedZ = holder.position.z; });
    assert.ok(engagedZ !== null, 'the hover engaged');
    assert.equal(ctl.isMovementOverridden(), false, 'hovering: the world\'s keys move the body (as before)');
    const z = holder.position.z;
    step(0.5);
    assert.equal(holder.position.z, z, 'the controller does not move it on top of the keys');
    assert.ok(close(Math.hypot(ctl.getJumpTravel().x, ctl.getJumpTravel().z), RUN, 0.01), 'the travel follows the keys meanwhile');
    input.held = false; // let go: falling, the jump's travel carries the body again
    const seen = flyToLanding(live, 3);
    assert.ok(seen.landedAtZ - z > 2, `carried on after the hover: ${(seen.landedAtZ - z).toFixed(2)} m`);
    assert.equal(seen.states.at(-1), 'run', `runs on at landing: ${seen.states.join(' > ')}`);
  });

  test(`${bodyName}: while something else owns the travel (a blink, a dash, a lock) the jump's travel waits`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, step, input } = live;
    input.wish = { x: 0, z: RUN };
    step(0.5);
    assert.ok(ctl.requestJump());
    step(0.2);
    const z = holder.position.z;
    input.paused = true;
    step(0.25);
    assert.equal(holder.position.z, z, 'paused: not moved');
    input.paused = false;
    step(0.2);
    assert.ok(holder.position.z - z > 1.4, `on again at run speed: ${(holder.position.z - z).toFixed(2)} m in 0.2 s`);
  });
}
