// Bow locomotion (owner 2026-11-28: "fix the bow idle, bow run, bow locomotion ... we need to fix the stiffness"):
// the bow's idle, its walk and run four ways, the run stop and the aim walks come from the owner's Mixamo Pro Longbow
// Pack, retargeted onto both fused bodies (tools/avatar-motion/mobility-clips.mjs) and played by the player controller
// while a bow is in hand. These checks read the files as the game does and drive the real controller on real bodies:
// - the clips bind, stay in place, loop, record their source, and every gait loop starts on the left foot's touchdown
//   (the shared phase the controller switches directions at);
// - of the bow's walk and run, the controller plays the one whose stride fits the ground speed (the game's 4 m/s walk
//   and 9 m/s run are jogs and sprints: the pack's run fits them, its walk only slow movement);
// - the run stop never holds up a dodge, a draw or a move; the code-made run carry stays off the pack's runs;
// - the body leans into turns while moving, toward the inside of the turn, and stands up again after.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mobilityClipPackEntries, clipBindsToActor } from '../src/components/game3d/player/mobilityClipPack.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { LOCOMOTION_STATES, strideSlide } from '../src/components/game3d/player/fusedLocomotionSync.js';
import { AXE_PLAYER_TRAVERSAL_CONFIG } from '../src/components/game3d/axe/player/AXEPlayerTraversalConfig.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { createLocomotionUnderlay } from '../src/components/game3d/player/locomotionUnderlay.js';
import { findComboBones } from '../src/components/game3d/weapons/weaponComboClips.js';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const manifest = JSON.parse(read('public/models/animations/mocap/manifest.json'));
const library = read('src/components/game3d/player/playerAnimationLibrary.jsx');
const controllerSource = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
const { walkSpeed: WALK, runSpeed: RUN } = AXE_PLAYER_TRAVERSAL_CONFIG.movement;
const SLOTS = {
  Bow_Idle: 'bowIdle',
  Bow_Walk: 'bowWalk', Bow_Walk_Back: 'bowWalkBack', Bow_Walk_Left: 'bowWalkLeft', Bow_Walk_Right: 'bowWalkRight',
  Bow_Run: 'bowRun', Bow_Run_Back: 'bowRunBack', Bow_Run_Left: 'bowRunLeft', Bow_Run_Right: 'bowRunRight',
  Bow_Run_Stop: 'bowRunStop',
  Aim_Walk_Forward: 'aimWalkForward', Aim_Walk_Back: 'aimWalkBackward', Aim_Walk_Left: 'aimWalkLeft', Aim_Walk_Right: 'aimWalkRight',
};
const GAITS = Object.keys(SLOTS).filter((name) => !/Idle|Stop/.test(name));
const TURNS = { Bow_Turn_Left: 'bowTurnLeft', Bow_Turn_Right: 'bowTurnRight' };
const AXIS_OF = (name) => (/Back$/.test(name) ? 'back' : /Left$/.test(name) ? 'left' : /Right$/.test(name) ? 'right' : 'forward');
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];

const loader = new GLTFLoader();
loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
const parse = (path) => { const b = readFileSync(path); return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
const quatDeg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;

// a fused body scaled to the game's 1.7 m, as the game shows it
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
// the pack's clips for a body, as the game's clip library binds them: renamed to the slot, the extras in userData
const packCache = {};
async function packClips(rigId) {
  if (packCache[rigId]) return packCache[rigId];
  const entries = mobilityClipPackEntries(manifest, rigId);
  const out = {};
  for (const [name, slot] of Object.entries({ ...SLOTS, ...TURNS, Sprint: 'sprint' })) {
    const entry = entries.find((e) => e.name === name);
    assert.ok(entry, `${name} listed for ${rigId}`);
    const gltf = await parse(`public/${entry.url.replace(/^\//, '')}`);
    assert.equal(gltf.animations.length, 1, `${name}: one clip`);
    const clip = gltf.animations[0];
    assert.equal(clip.name, name);
    clip.userData = { ...(gltf.parser.json.animations[0].extras || {}) };
    out[name] = { clip, slot };
  }
  return (packCache[rigId] = out);
}
const slotted = (clips) => Object.fromEntries(Object.values(clips).map(({ clip, slot }) => {
  const bound = clip.clone(); bound.name = slot; bound.userData = clip.userData; return [slot, bound];
}));

test('the controller plays the pack clips on their own bow states, and the cadence sync covers them', () => {
  for (const [name, slot] of Object.entries({ ...SLOTS, ...TURNS })) assert.match(library, new RegExp(`${name}: '${slot}'`), `${name} -> ${slot}`);
  assert.match(controllerSource, /BOW_LOCOMOTION_STATES = Object\.freeze\(\['bowIdle', 'bowWalk', 'bowWalkBack', 'bowWalkLeft', 'bowWalkRight',\s*'bowRun', 'bowRunBack', 'bowRunLeft', 'bowRunRight'\]\)/);
  assert.match(controllerSource, /\.\.\.WEAPON_IDLE_STATES, BOW_HOLD, \.\.\.BOW_LOCOMOTION_STATES,/, 'the bow gaits and idle loop');
  assert.match(controllerSource, /STRIDE_STATE = \/\^\(\?:run\|walk\|aimWalk\|sprint\|bowRun\|bowWalk[|)]/, 'a new gait carries on the stride');
  for (const slot of Object.values(SLOTS).filter((s) => !/Idle|Stop/.test(s))) assert.ok(LOCOMOTION_STATES.has(slot), `${slot} steps at the ground speed`);
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the bow clips bind, stay in place, loop, record their source, and each gait starts on the left touchdown`, async () => {
    const model = await loadBody(bodyName, rigId);
    const clips = await packClips(rigId);
    const leftFoot = model.getObjectByName('mixamorigLeftFoot');
    for (const [name, { clip }] of Object.entries(clips)) {
      const x = clip.userData;
      assert.ok(clipBindsToActor(clip, model), `${name} binds to ${bodyName}`);
      assert.equal(x.inPlace, true, `${name} is in place: the game moves the body`);
      assert.match(x.sourcePack || '', /Longbow/, `${name}: source pack recorded`);
      assert.match(x.sourceFile || '', /\.fbx$/, `${name}: source file recorded`);
      if (name !== 'Sprint') assert.match(x.licence || '', /Mixamo/, `${name}: licence recorded`);
      const hips = clip.tracks.find((t) => t.name.endsWith('Hips.position'));
      for (let i = 0; i < hips.times.length; i++) {
        const v = hips.values;
        assert.ok(Math.hypot(v[i * 3] - v[0], v[i * 3 + 2] - v[2]) < 1e-6, `${name}: no horizontal hips travel`);
      }
      if (name === 'Bow_Run_Stop') { assert.equal(x.loop, false); continue; }
      if (TURNS[name]) continue; // the turns: their own test below
      assert.equal(x.loop, true, `${name} loops`);
      for (const track of clip.tracks.filter((t) => t.name.endsWith('.quaternion'))) {
        const n = track.values.length;
        assert.ok(quatDeg(track.values.slice(0, 4), track.values.slice(n - 4)) < 0.5, `${name}: ${track.name} closes its loop`);
      }
      if (name === 'Bow_Idle') continue;
      assert.equal(x.axis, AXIS_OF(name), `${name} travels ${AXIS_OF(name)}`);
      assert.ok(x.speed > 0.3, `${name}: planted-foot speed measured`);
      assert.equal(x.phaseZero, 'left foot touchdown');
      // phase 0 is the left foot's touchdown: the ankle is in the bottom of its range (the heel strikes a few cm above
      // where the flat foot later settles), and it was higher just before
      const mixer = new THREE.AnimationMixer(model);
      const action = mixer.clipAction(clip); action.play();
      const heightAt = (t) => { action.time = t; mixer.update(0); model.updateMatrixWorld(true); return leftFoot.getWorldPosition(new THREE.Vector3()).y; };
      const samples = Array.from({ length: 48 }, (_, i) => heightAt((i / 48) * clip.duration));
      const low = Math.min(...samples), high = Math.max(...samples), lift = samples[0] - low;
      assert.ok(lift < Math.max(0.045, 0.2 * (high - low)), `${name}: left foot down at phase 0 (${lift.toFixed(3)} m above its lowest, range ${(high - low).toFixed(3)})`);
      assert.ok(heightAt(clip.duration * 0.9) > samples[0], `${name}: the left foot comes down at phase 0, not before`);
      mixer.stopAllAction(); mixer.uncacheRoot(model);
    }
  });

  test(`${bodyName}: at the game's speeds the bow plays the stride that fits; the walk only for slow movement`, async () => {
    const model = await loadBody(bodyName, rigId);
    const scale = model.getWorldScale(new THREE.Vector3()).y;
    const clips = await packClips(rigId);
    const speed = (name) => clips[name].clip.userData.speed;
    const report = [];
    for (const suffix of ['', '_Back', '_Left', '_Right']) {
      const walk = speed(`Bow_Walk${suffix}`), run = speed(`Bow_Run${suffix}`);
      for (const v of [WALK, RUN]) {
        const ws = strideSlide(walk, scale, v), rs = strideSlide(run, scale, v);
        report.push(`${suffix || '_Forward'} ${v} m/s: walk ${ws.toFixed(2)} run ${rs.toFixed(2)}`);
        assert.ok(rs < ws, `${suffix || 'forward'} at ${v} m/s: the run fits better (${rs.toFixed(2)} vs ${ws.toFixed(2)} m/s of slide)`);
      }
      // the 4 m/s walk: the pack's runs keep the feet within a metre a second of the ground, the forward run planted
      assert.ok(strideSlide(run, scale, WALK) < (suffix ? 1 : 0.2), `run${suffix} slides ${strideSlide(run, scale, WALK).toFixed(2)} m/s at ${WALK} m/s`);
      assert.ok(strideSlide(walk, scale, 1.1) < strideSlide(run, scale, 1.1), `walk${suffix} fits slow movement`);
    }
    console.log(`${bodyName} (scale ${scale.toFixed(4)}): ${report.join('; ')}`);
  });
}

// ---- the real player controller on a real fused body ----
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
  createWeaponComboBinder({ model, controller: ctl }); // the weapon moves and the bow's draw / hold, as at load
  const scale = model.getWorldScale(new THREE.Vector3()).y;
  let moving = { moving: false, running: false, direction: 'forward' };
  let speed = 0, yawRate = 0;
  const step = (seconds, each = null) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      holder.rotation.y += yawRate / 60; holder.updateMatrixWorld(true);
      ctl.updateAnimation?.(1 / 60);
      ctl.updateMotion(holder, 1 / 60, 0); // as the world does each frame: timers, special moves
      mixer.update(1 / 60);
      model.updateMatrixWorld(true);
      each?.('mixed');
      ctl.lateUpdate(1 / 60);
      model.updateMatrixWorld(true);
      each?.('late');
      if (moving.moving && speed > 0) ctl.setGroundSpeed(speed, scale);
      ctl.updateActionState({ ...moving, aiming: ctl.getIsAiming() });
    }
  };
  return {
    ctl, model, holder, step,
    move: (m, v = 0) => { moving = { direction: 'forward', ...m }; speed = v; if (v > 0) ctl.setGroundSpeed(v, scale); ctl.updateActionState({ ...moving, aiming: ctl.getIsAiming() }); },
    turn: (rate) => { yawRate = rate; },
  };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: holding the bow, the controller plays the pack's idle, the input-selected gait, the four directions and the run stop`, async () => {
    const { ctl, step, move } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    step(0.5);
    assert.equal(ctl.getCurrent(), 'bowIdle', 'standing with the bow: the pack idle');
    move({ moving: true, running: false }, WALK); step(0.6);
    assert.equal(ctl.getCurrent(), 'bowWalk', 'normal movement never uses the former sprint take');
    assert.equal(ctl.getMontageState().bowCarry, 0, 'the pack walk carries the bow itself: no code-made carry');
    move({ moving: true, running: false }, 1.1); step(0.4);
    assert.equal(ctl.getCurrent(), 'bowWalk', 'slow movement: the pack walk');
    move({ moving: true, running: false }, WALK); step(0.4);
    for (const [direction, state] of [['left', 'bowWalkLeft'], ['backward', 'bowWalkBack'], ['right', 'bowWalkRight'], ['forward', 'bowWalk']]) {
      move({ moving: true, running: false, direction }, WALK); step(0.3);
      assert.equal(ctl.getCurrent(), state, `${direction} -> ${state}`);
    }
    move({ moving: true, running: true }, RUN); step(0.6);
    assert.equal(ctl.getCurrent(), 'bowRun', 'the Shift run');
    move({ moving: false, running: true }); step(0.1);
    assert.equal(ctl.getCurrent(), 'bowRunStop', 'letting go of a run plays the run stop');
    step(0.7);
    assert.equal(ctl.getCurrent(), 'bowIdle', 'the stop settles into the bow idle');
    // the run stop never holds up the next thing the player does
    move({ moving: true, running: true }, RUN); step(0.5); move({ moving: false, running: true }); step(0.1);
    assert.equal(ctl.getCurrent(), 'bowRunStop');
    assert.ok(ctl.requestDodge(new THREE.Vector3(0, 0, 1), 'forward'), 'a dodge goes at once');
    step(1.5);
    move({ moving: true, running: true }, RUN); step(0.5); move({ moving: false, running: true }); step(0.1);
    assert.equal(ctl.getCurrent(), 'bowRunStop');
    ctl.setAiming(true); step(0.05);
    assert.equal(ctl.getCurrent(), 'bowDraw', 'the draw goes at once');
    ctl.setAiming(false); step(1);
    move({ moving: true, running: true }, RUN); step(0.5); move({ moving: false, running: true }); step(0.1);
    move({ moving: true, running: false }, WALK); step(0.05);
    assert.equal(ctl.getCurrent(), 'bowWalk', 'moving again goes at once');
  });

  test(`${bodyName}: moving, the body leans into a turn (toward its inside) and stands up again after; not standing still`, async () => {
    const { ctl, model, step, move, turn } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    move({ moving: true, running: false }, WALK); step(0.8);
    turn(1.5); step(0.5); // turning left (+yaw turns the body's forward, +Z, toward its left, +X)
    const leaning = ctl.getLean();
    assert.ok(leaning < -0.005 && leaning >= -0.045 - 1e-9, `turning left leans left (roll ${leaning.toFixed(3)} rad about the forward axis)`);
    // what the lean adds to the pose the mixer left: the hips roll about the body's forward axis, and the head moves to
    // the body's left (the inside of the turn), staying nearly upright
    const head = model.getObjectByName('mixamorigHead'), hips = model.getObjectByName('mixamorigHips');
    const at = {};
    step(1 / 60, (stage) => { at[stage] = { hips: hips.getWorldQuaternion(new THREE.Quaternion()), head: head.getWorldPosition(new THREE.Vector3()) }; });
    const body = model.getWorldQuaternion(new THREE.Quaternion());
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(body), left = new THREE.Vector3(1, 0, 0).applyQuaternion(body);
    const roll = at.late.hips.clone().multiply(at.mixed.hips.clone().invert());
    const axis = new THREE.Vector3(roll.x, roll.y, roll.z), angle = 2 * Math.atan2(axis.length(), roll.w);
    assert.ok(Math.abs(axis.normalize().dot(forward)) > 0.95, 'the hips roll about the forward axis of the body');
    assert.ok(Math.sign(axis.dot(forward)) * angle < -0.001, `toward the inside (${(Math.sign(axis.dot(forward)) * angle).toFixed(3)} rad)`);
    const shift = at.late.head.clone().sub(at.mixed.head).dot(left);
    assert.ok(shift > 0 && shift < 0.06, `the head moves ${shift.toFixed(3)} m to the inside of the turn`);
    turn(-1.5); step(0.5);
    assert.ok(ctl.getLean() > 0.005 && ctl.getLean() <= 0.045 + 1e-9, `turning right leans right (${ctl.getLean().toFixed(3)})`);
    turn(0); step(0.8);
    assert.ok(Math.abs(ctl.getLean()) < 0.01, `straight again: upright (${ctl.getLean().toFixed(4)})`);
    assert.ok(Math.abs(ctl.getLean()) <= 0.045 + 1e-9);
    move({ moving: true, running: true }, RUN); turn(3); step(0.8);
    assert.ok(ctl.getLean() < -0.005 && ctl.getLean() >= -0.075 - 1e-9, 'running bank stays subtle');
    move({ moving: true, running: false, strafe: true }, WALK); turn(-3); step(0.8);
    assert.ok(ctl.getLean() > 0 && ctl.getLean() <= 0.0225 + 1e-9, 'walking strafe keeps an even smaller balance correction');
    move({ moving: false, running: false }); turn(3); step(0.6);
    assert.ok(Math.abs(ctl.getLean()) < 0.01, 'turning on the spot does not lean');
  });
}

// ---- the bow in the pack's own hold: clear of the body through every pack clip ----
// The longbow pack's clips were made around a bow held their way: with the game's carry grip the fantasy bow runs
// through the waist (Adam's idle: 10 cm into the torso). The measured "pack" grip (manifest grips[rig].pack, from
// tools/game3d-weapons/pack-grips.json) holds it clear of the head, torso, thighs and shins at every frame.
const weaponsManifest = JSON.parse(read('public/game3d/weapons/manifest.json'));
const runtimeSource = read('src/components/game3d/weapons/playerWeaponRuntime.js');
const { ConvexHull } = await import('three/examples/jsm/math/ConvexHull.js');
const PACK_STATES = ['Bow_Idle', 'Bow_Walk', 'Bow_Walk_Back', 'Bow_Walk_Left', 'Bow_Walk_Right', 'Bow_Run', 'Bow_Run_Back',
  'Bow_Run_Left', 'Bow_Run_Right', 'Bow_Run_Stop', 'Sprint'];

test('the weapon runtime holds a bow in its measured pack grip while a pack clip plays', () => {
  const bow = weaponsManifest.weapons.find((w) => w.id === 'fantasy_bow');
  for (const [rigId] of BODIES) {
    const g = bow.grips[rigId];
    assert.ok(g.pack, `${rigId}: a pack grip`);
    assert.deepEqual(g.pack.position, g.combat.position, 'at the handle point the combat grip uses');
    assert.equal(g.pack.scale, g.combat.scale);
  }
  const packStates = runtimeSource.match(/PACK_GRIP_STATES = new Set\(\[([^\]]*)\]\)/)?.[1] || '';
  for (const slot of ['bowIdle', 'bowWalk', 'bowWalkBack', 'bowWalkLeft', 'bowWalkRight', 'bowRun', 'bowRunBack', 'bowRunLeft', 'bowRunRight', 'bowRunStop', 'sprint']) {
    assert.ok(packStates.includes(`'${slot}'`), `${slot} holds the bow in the pack grip`);
  }
  assert.match(runtimeSource, /packWeight \+= \(\(!combat && PACK_GRIP_STATES\.has\(state\) \? 1 : 0\) - packWeight\)/, 'blended in, never over the combat grip');
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: in the pack grip the fantasy bow stays clear of the head, torso, thighs and shins in every pack clip`, async () => {
    const model = await loadBody(bodyName, rigId);
    const clips = await packClips(rigId);
    const entry = weaponsManifest.weapons.find((w) => w.id === 'fantasy_bow');
    const grip = entry.grips[rigId].pack;
    const bowScene = (await parse('public/game3d/weapons/fantasy_bow.glb')).scene;
    const hand = model.getObjectByName('mixamorigLeftHand');
    const root = new THREE.Group();
    root.position.fromArray(grip.position); root.quaternion.fromArray(grip.quaternion); root.scale.setScalar(grip.scale);
    hand.add(root);
    // the bow's surface and its string (straight between the string ends while not drawn), in the weapon's frame
    const local = [];
    bowScene.updateMatrixWorld(true);
    bowScene.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 500));
      for (let i = 0; i < p.count; i += step) local.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
    });
    const [top, bottom] = [entry.points.stringTop, entry.points.stringBottom].map((a) => new THREE.Vector3().fromArray(a));
    for (let i = 0; i <= 40; i++) local.push(top.clone().lerp(bottom, i / 40));
    // the body's parts: skin vertices by their strongest bone
    const short = (n) => n.replace(/^mixamorig:?/, '');
    const PART = { Head: 'head', Hips: 'torso', Spine: 'torso', Spine1: 'torso', Spine2: 'torso', LeftUpLeg: 'left thigh',
      RightUpLeg: 'right thigh', LeftLeg: 'left shin', RightLeg: 'right shin' };
    const groups = {};
    model.traverse((mesh) => {
      if (!mesh.isSkinnedMesh || /^hair/i.test(mesh.name)) return;
      const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i += 2) {
        let best = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
        const part = PART[short(mesh.skeleton.bones[skinIndex.getComponent(i, best)].name)];
        if (part) (groups[part] ||= []).push([mesh, i]);
      }
    });
    const mixer = new THREE.AnimationMixer(model);
    const worst = {};
    const w = new THREE.Vector3();
    for (const name of PACK_STATES) {
      const clip = clips[name].clip;
      const action = mixer.clipAction(clip); action.play();
      const dt = name === 'Bow_Idle' ? 0.2 : 1 / 15;
      for (let t = 0; t <= clip.duration + 1e-9; t += dt) {
        action.time = Math.min(t, clip.duration - 1e-4); mixer.update(0); model.updateMatrixWorld(true);
        const hulls = Object.entries(groups).map(([part, g]) => [part, new ConvexHull().setFromPoints(g.map(([mesh, i]) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)))]);
        const palm = hand.getWorldPosition(new THREE.Vector3());
        for (const lp of local) {
          w.copy(lp).applyMatrix4(root.matrixWorld);
          if (w.distanceTo(palm) < 0.09) continue; // the handle, inside the fist
          for (const [part, hull] of hulls) {
            const depth = -Math.max(...hull.faces.map((f) => f.distanceToPoint(w)));
            if (!worst[part] || depth > worst[part].depth) worst[part] = { depth, at: `${name} ${t.toFixed(2)} s` };
          }
        }
      }
      action.stop(); mixer.uncacheAction(clip);
    }
    // turning on the spot: the turn's legs over the idle (as the controller lays them), through each whole turn
    const turnLegs = createLocomotionUnderlay(model, findComboBones(model));
    const idle = mixer.clipAction(clips.Bow_Idle.clip); idle.play();
    for (const name of Object.keys(TURNS)) {
      for (const t of [0, 1.2, 2.4, 3.6]) {
        for (let k = 1; k < 12; k++) {
          idle.time = t; mixer.update(0);
          turnLegs.blendPose(clips[name].clip, k / 12, 1, { legsOnly: true });
          model.updateMatrixWorld(true);
          const hulls = Object.entries(groups).map(([part, g]) => [part, new ConvexHull().setFromPoints(g.map(([mesh, i]) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)))]);
          const palm = hand.getWorldPosition(new THREE.Vector3());
          for (const lp of local) {
            w.copy(lp).applyMatrix4(root.matrixWorld);
            if (w.distanceTo(palm) < 0.09) continue;
            for (const [part, hull] of hulls) {
              const depth = -Math.max(...hull.faces.map((f) => f.distanceToPoint(w)));
              if (!worst[part] || depth > worst[part].depth) worst[part] = { depth, at: `${name} ${(k / 12).toFixed(2)} over the idle at ${t} s` };
            }
          }
        }
      }
    }
    hand.remove(root);
    const summary = Object.entries(worst).map(([part, x]) => `${part} ${(x.depth * 100).toFixed(1)} cm (${x.at})`).join('; ');
    console.log(`${bodyName}, the bow against the body (negative = clear): ${summary}`);
    for (const [part, x] of Object.entries(worst)) assert.ok(x.depth < 0.005, `${bodyName}: the bow ${(x.depth * 100).toFixed(1)} cm into the ${part} at ${x.at}`);
  });
}

// ---- W+A: the diagonal between two directional gaits ----
const sampleQuat = (clip, boneName, time) => {
  const track = clip.tracks.find((t) => t.name === `${boneName}.quaternion`);
  const out = new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(time)); return out.normalize();
};
for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: W+A blends the left strafe and the forward run half and half at one stride phase; under the held draw only the legs`, async () => {
    const { ctl, model, step, move } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    const thigh = model.getObjectByName('mixamorigLeftUpLeg');
    const halfway = (phase) => {
      const left = ctl.actions.bowRunLeft.getClip(), fwd = ctl.actions.bowRun.getClip();
      return sampleQuat(left, thigh.name, phase * left.duration).slerp(sampleQuat(fwd, thigh.name, phase * fwd.duration), 0.5);
    };
    const deg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / Math.PI;
    // locked on, W+A: the world sends the left strafe and the travel 45 deg to the left of the facing
    move({ moving: true, running: true, direction: 'left', moveAngle: Math.PI / 4 }, RUN); step(0.6);
    assert.equal(ctl.getCurrent(), 'bowRunLeft');
    let diagonal = ctl.getDiagonal();
    assert.equal(diagonal.state, 'bowRun', 'the forward run blended in');
    assert.ok(Math.abs(diagonal.weight - 0.5) < 1e-6, `half and half (${diagonal.weight})`);
    const left = ctl.actions.bowRunLeft;
    const phase = left.time / left.getClip().duration;
    assert.ok(deg(thigh.quaternion, halfway(phase)) < 1.5, `the thigh halfway between the two at phase ${phase.toFixed(2)} (${deg(thigh.quaternion, halfway(phase)).toFixed(2)} deg)`);
    // the keys alone said left but the travel is straight ahead (A and D cancel): the forward run takes the whole body
    move({ moving: true, running: true, direction: 'left', moveAngle: 0 }, RUN); step(0.3);
    assert.equal(ctl.getDiagonal().weight, 1);
    // free movement (no angle sent): no blend
    move({ moving: true, running: true, direction: 'forward' }, RUN); step(0.3);
    assert.equal(ctl.getDiagonal().weight, 0);
    // the bow drawn and held, W+A: the legs under the hold blend the same way, the upper body stays the hold's
    move({ moving: true, running: true, direction: 'left', moveAngle: Math.PI / 4 }, RUN);
    ctl.setAiming(true); step(1.6);
    assert.equal(ctl.getCurrent(), 'bowHold');
    diagonal = ctl.getDiagonal();
    assert.equal(diagonal.state, 'bowRun');
    assert.ok(Math.abs(diagonal.weight - 0.5) < 1e-6);
    const legsPhase = ctl.getMontageState().phase;
    assert.ok(deg(thigh.quaternion, halfway(legsPhase)) < 1.5, `under the hold the thigh is halfway too (${deg(thigh.quaternion, halfway(legsPhase)).toFixed(2)} deg)`);
    const hold = ctl.actions.bowHold;
    const arm = model.getObjectByName('mixamorigLeftArm');
    assert.ok(deg(arm.quaternion, sampleQuat(hold.getClip(), arm.name, hold.time)) < 0.5, 'the bow arm stays the hold\'s own');
  });
}

// ---- turning on the spot ----
// With a bow in hand the body faces the camera, so turning the camera while standing turns the body where it stands.
// The pack's turns, their hips' own turn taken out (the game turns the body), step the legs round under it.
const yawOfOn = (v, up) => { v.sub(up.clone().multiplyScalar(v.dot(up))); return Math.atan2(v.x, v.z); };
for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the turn clips keep the body facing ahead (the game turns it) while the feet step round under it`, async () => {
    const model = await loadBody(bodyName, rigId);
    const clips = await packClips(rigId);
    const bone = (n) => model.getObjectByName(`mixamorig${n}`);
    const up = new THREE.Vector3(0, 1, 0);
    for (const [name, sign] of [['Bow_Turn_Left', 1], ['Bow_Turn_Right', -1]]) {
      const { clip } = clips[name];
      const x = clip.userData;
      assert.ok(clipBindsToActor(clip, model), `${name} binds`);
      assert.equal(x.inPlace, true); assert.equal(x.loop, false); assert.equal(x.hipsTurnRemoved, true);
      assert.match(x.sourcePack, /Longbow/); assert.match(x.sourceFile, /^standing turn 90 (left|right)\.fbx$/); assert.match(x.licence, /Mixamo/);
      assert.ok(Math.abs(x.turnDegrees - sign * 90) < 5, `${name}: the take turns ${x.turnDegrees} deg`);
      const mixer = new THREE.AnimationMixer(model);
      const action = mixer.clipAction(clip); action.play();
      const at = (t) => { action.time = t; mixer.update(0); model.updateMatrixWorld(true);
        const p = (n) => bone(n).getWorldPosition(new THREE.Vector3());
        return { pelvis: yawOfOn(p('LeftUpLeg').sub(p('RightUpLeg')), up), left: yawOfOn(p('LeftToeBase').sub(p('LeftFoot')), up), right: yawOfOn(p('RightToeBase').sub(p('RightFoot')), up) }; };
      const first = at(0);
      const diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180 / Math.PI;
      let pelvisMost = 0, feetMost = 0;
      for (let i = 0; i <= 30; i++) {
        const now = at((i / 30) * clip.duration);
        pelvisMost = Math.max(pelvisMost, diff(now.pelvis, first.pelvis));
        feetMost = Math.max(feetMost, diff(now.left, first.left), diff(now.right, first.right));
      }
      const last = at(clip.duration - 1e-4);
      assert.ok(pelvisMost < 3, `${name}: the hips keep facing ahead (at most ${pelvisMost.toFixed(1)} deg off)`);
      assert.ok(feetMost > 25, `${name}: the feet turn round under the body (up to ${feetMost.toFixed(0)} deg)`);
      assert.ok(diff(last.left, first.left) < 25 && diff(last.right, first.right) < 25, `${name}: the feet end back under the body`);
      mixer.stopAllAction(); mixer.uncacheRoot(model);
    }
  });

  test(`${bodyName}: standing with the bow, turning steps the legs (left or right, at the turn's pace), settles when still, never while moving`, async () => {
    const { ctl, model, step, move, turn } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    step(0.5);
    assert.equal(ctl.getCurrent(), 'bowIdle');
    assert.equal(ctl.getTurnStep().state, null, 'standing still: no step');
    const thigh = model.getObjectByName('mixamorigLeftUpLeg');
    const deg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / Math.PI;
    turn(2); step(0.6); // the camera swings left: the body turns at 2 rad/s
    let s = ctl.getTurnStep();
    assert.equal(s.state, 'bowTurnLeft'); assert.equal(s.weight, 1);
    assert.ok(s.time > 0.3, `the step plays on (${s.time.toFixed(2)} s into the turn)`);
    const legs = sampleQuat(ctl.actions.bowTurnLeft.getClip(), thigh.name, s.time);
    assert.ok(deg(thigh.quaternion, legs) < 0.5, `the thigh is the turn's own (${deg(thigh.quaternion, legs).toFixed(2)} deg)`);
    assert.equal(ctl.getCurrent(), 'bowIdle', 'the upper body keeps the idle');
    turn(0); step(0.6);
    s = ctl.getTurnStep();
    assert.equal(s.state, null, 'still again: the legs settle back into the stance'); assert.equal(s.weight, 0);
    turn(-2); step(0.4);
    assert.equal(ctl.getTurnStep().state, 'bowTurnRight');
    turn(0); step(0.6);
    turn(0.5); step(0.8); // a slow pan: no step yet...
    assert.equal(ctl.getTurnStep().state, null, 'a slow turn waits');
    step(0.8); // ...until the body has turned 0.6 rad without one
    assert.equal(ctl.getTurnStep().state, 'bowTurnLeft', 'then it steps');
    turn(0); step(0.6);
    move({ moving: true, running: false }, WALK); turn(2); step(0.5);
    assert.equal(ctl.getTurnStep().state, null, 'moving: the gait carries the turn, no step');
    move({ moving: false, running: false }); turn(0); step(0.8);
    // the bow drawn and held, standing, turning: the step under the hold, the bow arm the hold's own
    ctl.setAiming(true); step(1.6);
    assert.equal(ctl.getCurrent(), 'bowHold');
    turn(2); step(0.5);
    assert.equal(ctl.getTurnStep().state, 'bowTurnLeft', 'under the held draw too');
    const arm = model.getObjectByName('mixamorigLeftArm'), hold = ctl.actions.bowHold;
    assert.ok(deg(arm.quaternion, sampleQuat(hold.getClip(), arm.name, hold.time)) < 0.5, 'the bow arm stays the hold\'s own');
    ctl.setAiming(false); turn(0); step(1.5);
    // empty hands: no turn step (bow only, for now)
    ctl.setEquipmentContext({ weaponType: 'unarmed', equipped: false });
    step(0.5); turn(2); step(0.5);
    assert.equal(ctl.getTurnStep().state, null, 'unarmed: no step');
  });
}
