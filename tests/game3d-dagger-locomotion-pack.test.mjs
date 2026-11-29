// Dagger locomotion (owner 2026-11-28: "We can use the idle for shield and sword for daggers. And the locomotion and
// motion as well"): with the daggers in hand the controller plays the owner's Mixamo Pro Sword and Shield Pack,
// retargeted onto both fused bodies (tools/avatar-motion/mobility-clips.mjs SWORD_SHIELD_CLIPS): its idle, its walk and
// run four ways and its turns on the spot, through the same per-family locomotion as the bow (FAMILY_LOCOMOTION). These
// checks read the files as the game does and drive the real controller on real bodies, and hold the game's reverse-grip
// blades (the line measured from the game's grip, as tests/game3d-dagger-clip-pack.test.mjs) clear of the body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';
import { mobilityClipPackEntries, clipBindsToActor } from '../src/components/game3d/player/mobilityClipPack.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { LOCOMOTION_STATES, strideSlide } from '../src/components/game3d/player/fusedLocomotionSync.js';
import { createLocomotionUnderlay } from '../src/components/game3d/player/locomotionUnderlay.js';
import { findComboBones } from '../src/components/game3d/weapons/weaponComboClips.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { AXE_PLAYER_TRAVERSAL_CONFIG } from '../src/components/game3d/axe/player/AXEPlayerTraversalConfig.js';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const manifest = JSON.parse(read('public/models/animations/mocap/manifest.json'));
const library = read('src/components/game3d/player/playerAnimationLibrary.jsx');
const controllerSource = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
const { walkSpeed: WALK, runSpeed: RUN } = AXE_PLAYER_TRAVERSAL_CONFIG.movement;
const SLOTS = {
  Dagger_Idle: 'daggerIdle',
  Dagger_Walk: 'daggerWalk', Dagger_Walk_Back: 'daggerWalkBack', Dagger_Walk_Left: 'daggerWalkLeft', Dagger_Walk_Right: 'daggerWalkRight',
  Dagger_Run: 'daggerRun', Dagger_Run_Back: 'daggerRunBack', Dagger_Run_Left: 'daggerRunLeft', Dagger_Run_Right: 'daggerRunRight',
  Dagger_Turn_Left: 'daggerTurnLeft', Dagger_Turn_Right: 'daggerTurnRight',
};
const SOURCE = {
  Dagger_Idle: 'sword and shield idle.fbx', Dagger_Walk: 'sword and shield walk.fbx', Dagger_Walk_Back: 'sword and shield walk (2).fbx',
  Dagger_Walk_Left: 'sword and shield strafe (2).fbx', Dagger_Walk_Right: 'sword and shield strafe.fbx', Dagger_Run: 'sword and shield run.fbx',
  Dagger_Run_Back: 'sword and shield run (2).fbx', Dagger_Run_Left: 'sword and shield strafe (3).fbx', Dagger_Run_Right: 'sword and shield strafe (4).fbx',
  Dagger_Turn_Left: 'sword and shield turn (2).fbx', Dagger_Turn_Right: 'sword and shield turn.fbx',
};
const isGait = (name) => /_(Walk|Run)/.test(name);
const AXIS_OF = (name) => (/Back$/.test(name) ? 'back' : /Left$/.test(name) ? 'left' : /Right$/.test(name) ? 'right' : 'forward');
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
// The game's own curved dagger blades, sampled live in each hand bone's space (more than 13 cm from the hand): a straight
// blade line misses their curve (it passed a 2 cm graze of the left thigh that the game showed).
const BLADE_POINTS = JSON.parse(read('tests/fixtures/dagger-blade-points-20261128.json'));
const DEPTH_LIMIT = 0; // every blade point outside the body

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
    assert.equal(clip.name, name);
    clip.userData = { ...(gltf.parser.json.animations[0].extras || {}) };
    out[name] = { clip, slot };
  }
  return (packCache[rigId] = out);
}
const slotted = (clips) => Object.fromEntries(Object.values(clips).map(({ clip, slot }) => {
  const bound = clip.clone(); bound.name = slot; bound.userData = clip.userData; return [slot, bound];
}));
const quatDeg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;

test('the daggers play the sword-and-shield clips on their own states, through the per-family locomotion', () => {
  for (const [name, slot] of Object.entries(SLOTS)) assert.match(library, new RegExp(`${name}: '${slot}'`), `${name} -> ${slot}`);
  assert.match(controllerSource, /FAMILY_LOCOMOTION = Object\.freeze\(\{ bow: 'bow', dual_blades: 'dagger' \}\)/);
  assert.match(controllerSource, /\.\.\.BOW_LOCOMOTION_STATES, \.\.\.DAGGER_LOCOMOTION_STATES,/, 'the dagger idle and gaits loop');
  for (const slot of Object.values(SLOTS).filter((s) => /Walk|Run/.test(s))) assert.ok(LOCOMOTION_STATES.has(slot), `${slot} steps at the ground speed`);
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the dagger clips bind, stay in place, loop, record their source; gaits start on the left touchdown, turns keep the hips ahead`, async () => {
    const model = await loadBody(bodyName, rigId);
    const clips = await packClips(rigId);
    const leftFoot = model.getObjectByName('mixamorigLeftFoot');
    for (const [name, { clip }] of Object.entries(clips)) {
      const x = clip.userData;
      assert.ok(clipBindsToActor(clip, model), `${name} binds to ${bodyName}`);
      assert.equal(x.inPlace, true, `${name} is in place`);
      assert.match(x.sourcePack || '', /Sword and Shield/, `${name}: source pack recorded`);
      assert.equal(x.sourceFile, SOURCE[name], `${name}: source file recorded`);
      assert.match(x.licence || '', /Mixamo/);
      assert.deepEqual(x.armOpenedDegrees, { Left: 13 }, `${name}: the left arm opened so the left blade clears the thigh`);
      const hips = clip.tracks.find((t) => t.name.endsWith('Hips.position'));
      for (let i = 0; i < hips.times.length; i++) assert.ok(Math.hypot(hips.values[i * 3] - hips.values[0], hips.values[i * 3 + 2] - hips.values[2]) < 1e-6, `${name}: no horizontal hips travel`);
      if (/Turn/.test(name)) {
        assert.equal(x.hipsTurnRemoved, true);
        assert.ok(Math.abs(Math.abs(x.turnDegrees) - 100) < 6 && Math.sign(x.turnDegrees) === (/Left/.test(name) ? 1 : -1), `${name}: the take turns ${x.turnDegrees} deg`);
        continue;
      }
      assert.equal(x.loop, true, `${name} loops`);
      for (const track of clip.tracks.filter((t) => t.name.endsWith('.quaternion'))) {
        const n = track.values.length;
        assert.ok(quatDeg(track.values.slice(0, 4), track.values.slice(n - 4)) < 0.5, `${name}: ${track.name} closes its loop`);
      }
      if (!isGait(name)) continue;
      assert.equal(x.axis, AXIS_OF(name));
      assert.ok(x.speed > 0.3, `${name}: planted-foot speed measured`);
      assert.equal(x.phaseZero, 'left foot touchdown');
      const mixer = new THREE.AnimationMixer(model);
      const action = mixer.clipAction(clip); action.play();
      const heightAt = (t) => { action.time = t; mixer.update(0); model.updateMatrixWorld(true); return leftFoot.getWorldPosition(new THREE.Vector3()).y; };
      const samples = Array.from({ length: 48 }, (_, i) => heightAt((i / 48) * clip.duration));
      const low = Math.min(...samples), high = Math.max(...samples);
      assert.ok(samples[0] - low < Math.max(0.045, 0.2 * (high - low)), `${name}: left foot down at phase 0`);
      mixer.stopAllAction(); mixer.uncacheRoot(model);
    }
  });

  test(`${bodyName}: the dagger clips' own speeds against the game's (foot slide; the controller picks by run intent)`, async () => {
    const model = await loadBody(bodyName, rigId);
    const scale = model.getWorldScale(new THREE.Vector3()).y;
    const clips = await packClips(rigId);
    const speed = (name) => clips[name].clip.userData.speed;
    const report = [];
    for (const suffix of ['', '_Back', '_Left', '_Right']) {
      const walk = speed(`Dagger_Walk${suffix}`), run = speed(`Dagger_Run${suffix}`);
      for (const v of [WALK, RUN]) {
        const ws = strideSlide(walk, scale, v), rs = strideSlide(run, scale, v);
        report.push(`${suffix || '_Forward'} ${v} m/s: walk ${ws.toFixed(2)} run ${rs.toFixed(2)}`);
        assert.ok(rs < ws, `${suffix || 'forward'} at ${v} m/s: the run fits better`);
      }
      assert.ok(strideSlide(run, scale, WALK) < 1, `run${suffix} slides ${strideSlide(run, scale, WALK).toFixed(2)} m/s at ${WALK} m/s`);
      assert.ok(strideSlide(walk, scale, 1.1) < strideSlide(run, scale, 1.1), `walk${suffix} fits slow movement`);
    }
    console.log(`${bodyName} (scale ${scale.toFixed(4)}): ${report.join('; ')}`);
  });

  test(`${bodyName}: the reverse-grip blades stay clear of the head, torso, thighs, shins and the other forearm in every dagger clip`, async () => {
    const model = await loadBody(bodyName, rigId);
    const clips = await packClips(rigId);
    const short = (n) => n.replace(/^mixamorig:?/, '');
    const PART = { Head: 'head', Hips: 'torso', Spine: 'torso', Spine1: 'torso', Spine2: 'torso', LeftUpLeg: 'left thigh',
      RightUpLeg: 'right thigh', LeftLeg: 'left shin', RightLeg: 'right shin', LeftForeArm: 'left forearm', RightForeArm: 'right forearm' };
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
    const hand = { Left: model.getObjectByName('mixamorigLeftHand'), Right: model.getObjectByName('mixamorigRightHand') };
    const bladeLocal = Object.fromEntries(['Left', 'Right'].map((side) => [side, BLADE_POINTS[rigId][side].map((a) => new THREE.Vector3().fromArray(a))]));
    const bladePoints = (side) => bladeLocal[side].map((p) => hand[side].localToWorld(p.clone()));
    const v = new THREE.Vector3();
    const skin = ([mesh, i]) => mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone();
    const depthIn = (hull, p) => -Math.max(...hull.faces.map((f) => f.distanceToPoint(p)));
    const worst = {};
    const measure = (label) => {
      const hulls = Object.entries(groups).map(([part, g]) => [part, new ConvexHull().setFromPoints(g.map(skin))]);
      for (const side of ['Left', 'Right']) for (const p of bladePoints(side)) for (const [part, hull] of hulls) {
        if (part === `${side.toLowerCase()} forearm`) continue; // the blade lies along its own forearm
        const d = depthIn(hull, p);
        const key = `${side.toLowerCase()} blade in the ${part}`;
        if (!worst[key] || d > worst[key].depth) worst[key] = { depth: d, at: label };
      }
    };
    const mixer = new THREE.AnimationMixer(model);
    for (const [name, { clip }] of Object.entries(clips)) {
      const action = mixer.clipAction(clip); action.play();
      for (let t = 0; t <= clip.duration + 1e-9; t += name === 'Dagger_Idle' ? 0.1 : 1 / 30) {
        action.time = Math.min(t, clip.duration - 1e-4); mixer.update(0); model.updateMatrixWorld(true);
        measure(`${name} ${t.toFixed(2)} s`);
      }
      action.stop(); mixer.uncacheAction(clip);
    }
    // the turning legs over the idle, as the controller lays them
    const legs = createLocomotionUnderlay(model, findComboBones(model));
    const idle = mixer.clipAction(clips.Dagger_Idle.clip); idle.play();
    for (const name of ['Dagger_Turn_Left', 'Dagger_Turn_Right']) for (const t of [0, 1.2, 2.4]) for (let k = 1; k < 10; k++) {
      idle.time = t; mixer.update(0);
      legs.blendPose(clips[name].clip, k / 10, 1, { legsOnly: true });
      model.updateMatrixWorld(true);
      measure(`${name} ${(k / 10).toFixed(1)} over the idle at ${t} s`);
    }
    const summary = Object.entries(worst).sort((a, b) => b[1].depth - a[1].depth).slice(0, 4)
      .map(([k, x]) => `${k} ${(x.depth * 100).toFixed(1)} cm (${x.at})`).join('; ');
    console.log(`${bodyName}, the closest the blades come (negative = clear): ${summary}`);
    for (const [k, x] of Object.entries(worst)) assert.ok(x.depth <= DEPTH_LIMIT, `${bodyName}: the ${k}: ${(x.depth * 100).toFixed(1)} cm at ${x.at}`);
  });
}

// ---- the real player controller on a real fused body, daggers in hand ----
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
  const scale = model.getWorldScale(new THREE.Vector3()).y;
  let moving = { moving: false, running: false, direction: 'forward' };
  let speed = 0, yawRate = 0;
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      holder.rotation.y += yawRate / 60; holder.updateMatrixWorld(true);
      ctl.updateAnimation?.(1 / 60);
      ctl.updateMotion(holder, 1 / 60, 0);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      model.updateMatrixWorld(true);
      if (moving.moving && speed > 0) ctl.setGroundSpeed(speed, scale);
      ctl.updateActionState({ ...moving, aiming: false });
    }
  };
  return {
    ctl, model, step,
    move: (m, v = 0) => { moving = { direction: 'forward', ...m }; speed = v; if (v > 0) ctl.setGroundSpeed(v, scale); ctl.updateActionState({ ...moving, aiming: false }); },
    turn: (rate) => { yawRate = rate; },
  };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: daggers in hand, the controller plays the pack idle, the input-selected gait, four directions, diagonals and the turn step`, async () => {
    const { ctl, step, move, turn } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'dual_blades', equipped: true, summon: true });
    step(0.5);
    assert.equal(ctl.getCurrent(), 'daggerIdle', 'standing with the daggers: the pack idle');
    move({ moving: true, running: false }, WALK); step(0.6);
    assert.equal(ctl.getCurrent(), 'daggerWalk', 'normal movement walks: no run without run intent');
    move({ moving: true, running: true }, RUN); step(0.4);
    assert.equal(ctl.getCurrent(), 'daggerRun', 'run intent: the pack run');
    move({ moving: true, running: false }, 1.1); step(0.4);
    assert.equal(ctl.getCurrent(), 'daggerWalk', 'slow movement: the pack walk');
    move({ moving: true, running: false }, WALK); step(0.4);
    for (const running of [false, true]) {
      const gait = running ? 'daggerRun' : 'daggerWalk';
      for (const [direction, suffix] of [['left', 'Left'], ['backward', 'Back'], ['right', 'Right'], ['forward', '']]) {
        move({ moving: true, running, direction }, running ? RUN : WALK); step(0.3);
        assert.equal(ctl.getCurrent(), gait + suffix, `${direction}${running ? ' running' : ''} -> ${gait + suffix}`);
      }
    }
    move({ moving: true, running: false, direction: 'left', moveAngle: Math.PI / 4 }, WALK); step(0.4);
    assert.deepEqual(ctl.getDiagonal(), { weight: 0.5, state: 'daggerWalk' }, 'W+A: the forward walk blended in at half');
    move({ moving: false, running: false }); step(0.6);
    assert.equal(ctl.getCurrent(), 'daggerIdle');
    turn(2); step(0.5);
    assert.equal(ctl.getTurnStep().state, 'daggerTurnLeft', 'turning on the spot steps the dagger turn');
    turn(0); step(0.6);
    assert.equal(ctl.getTurnStep().state, null);
    // a swing still plays over the dagger gaits, and the stance comes back after it
    move({ moving: true, running: false }, WALK); step(0.4);
    assert.equal(ctl.HandleCombat('daggerLight', { speed: 1 }), true, 'the dagger light swing plays');
    step(0.1);
    assert.equal(ctl.getGait(), 'daggerWalk', 'the legs keep the dagger walk under the swing');
    move({ moving: false, running: false }); step(1.2);
    assert.equal(ctl.getCurrent(), 'daggerIdle', 'back to the pack idle after the swing');
  });
}
