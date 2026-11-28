// Sumi-e ink on the weapon attacks: the effects' lifecycle (pools, following, drying, idle, dispose), their WebGPU
// shaders, and the real player controller's cues driving them on a real body (docs/game3d/SUMI_INK_ATTACKS_20261128.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import * as WGPU from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createSumiInkEffects } from '../src/components/game3d/vfx/sumiInk/sumiInkEffects.js';
import { SPLASH_FRAGMENT, STROKE_FRAGMENT } from '../src/components/game3d/vfx/sumiInk/sumiInkMaterials.js';
import { createSplashTwin, createStrokeTwin } from '../src/components/game3d/vfx/sumiInk/sumiInkNodes.mjs';
import { SUMI_INK_TIMING, SUMI_INK_LIMITS } from '../src/components/game3d/vfx/sumiInk/sumiInkTiming.mjs';
import { hasNodeTwin } from '../src/lib/webgpuMaterialTwins.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';

globalThis.self ??= globalThis;
const T = SUMI_INK_TIMING;
const noTexture = () => new THREE.Texture();
const makeInk = (extra = {}) => {
  const scene = new THREE.Scene();
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return { scene, ink: createSumiInkEffects({ scene, loadTexture: noTexture, random, ...extra }) };
};
const run = (ink, seconds, each = null) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) { each?.(); ink.update(1 / 60); } };

test('two meshes in the scene from the start (the WebGPU precompile builds both), each with a node twin', () => {
  const { scene, ink } = makeInk();
  const [strokes, splashes] = ink.meshes;
  assert.deepEqual(scene.children.filter((c) => c.userData.sumiInk).map((c) => c.name), ['SumiInkStrokes', 'SumiInkSplashes']);
  for (const mesh of ink.meshes) {
    assert.equal(mesh.visible, true);
    assert.equal(mesh.frustumCulled, false);
    assert.equal(mesh.material.isShaderMaterial, true);
    assert.ok(hasNodeTwin(mesh.material), `${mesh.name}: WebGPU draws its TSL twin`);
    assert.equal(mesh.material.depthWrite, false);
    assert.equal(mesh.material.transparent, true);
  }
  assert.equal(splashes.geometry.instanceCount, SUMI_INK_LIMITS.quads, 'a real draw until the first frame');
  ink.update(1 / 60);
  assert.equal(splashes.geometry.instanceCount, 0, 'idle: no draw');
  assert.equal(strokes.geometry.instanceCount, 0, 'idle: no draw');
  assert.equal(ink.stats().drawCalls, 0);
  assert.equal(strokes.geometry.isInstancedBufferGeometry, true, 'a zero-instance draw is skipped by three.js');
});

test('a melee hit splashes the target, follows it while it plays, then dries away', () => {
  const { scene, ink } = makeInk();
  const target = new THREE.Group();
  scene.add(target);
  target.position.set(2, 0, 5);
  const attacker = new THREE.Object3D();
  attacker.position.set(2, 0, 3);
  assert.equal(ink.strike({ weapon: 'sword', target, attacker }), true);
  const s = ink.stats();
  assert.equal(s.quads, 1 + 8, 'the splash and its drops');
  assert.equal(s.follows, 1);
  ink.update(1 / 60);
  assert.equal(ink.meshes[1].geometry.instanceCount, SUMI_INK_LIMITS.quads);
  assert.equal(ink.stats().drawCalls, 1);
  const iA = ink.meshes[1].geometry.attributes.iA;
  const before = [iA.array[0], iA.array[1], iA.array[2]];
  assert.ok(Math.abs(before[1] - 1.15) < 1e-6, 'at the body\'s height');
  assert.ok(before[2] < 5, 'on the side facing the attacker');
  target.position.x += 1;
  target.updateMatrixWorld(true);
  ink.update(1 / 60);
  assert.ok(Math.abs(iA.array[0] - before[0] - 1) < 1e-6, 'the splash moves with the target');
  run(ink, T.splashLife + 0.1);
  assert.equal(ink.stats().quads, 0);
  assert.equal(ink.stats().follows, 0);
  assert.equal(ink.meshes[1].geometry.instanceCount, 0, 'gone: no draw');
  assert.equal(ink.strike({ weapon: 'fists', target }), false, 'no ink for other weapons');
  assert.equal(ink.strike({ weapon: 'sword', target: null }), false);
});

test('a hit splashes on the target\'s own torso when it has one (a wolf, a person, a boss of any size)', () => {
  const { scene, ink } = makeInk();
  const target = new THREE.Group();
  const hips = new THREE.Bone(); hips.name = 'mixamorigHips'; hips.position.y = 0.5;
  const spine = new THREE.Bone(); spine.name = 'mixamorigSpine'; spine.position.y = 0.2;
  const chest = new THREE.Bone(); chest.name = 'mixamorigSpine2'; chest.position.y = 0.3;
  hips.add(spine); spine.add(chest); target.add(hips);
  target.position.set(0, 0, 4);
  scene.add(target);
  scene.updateMatrixWorld(true);
  const attacker = new THREE.Object3D(); // at the origin, the target ahead along +z
  ink.strike({ weapon: 'dagger', target, attacker, radius: 0.4 });
  const iA = ink.meshes[1].geometry.attributes.iA.array;
  assert.ok(Math.abs(iA[1] - 1.0) < 1e-6, `on the chest bone (${iA[1]}), not a fixed height`);
  assert.ok(Math.abs(iA[2] - (4 - 0.36)) < 1e-6, 'on the side facing the attacker');
  chest.position.y = 1.3; // a taller body
  scene.updateMatrixWorld(true);
  ink.strike({ weapon: 'dagger', target, attacker, radius: 0.4 });
  const next = (1 + 6) * 4; // after the first splash and its six drops
  assert.ok(Math.abs(iA[next + 1] - 2.0) < 1e-6, 'follows the bone');
  // no bone: the given height
  const prop = new THREE.Object3D(); prop.position.set(1, 0, 1); scene.add(prop);
  ink.strike({ weapon: 'sword', target: prop, attacker, heightAboveFeet: 2.8, radius: 0 });
  const third = next + (1 + 6) * 4;
  assert.ok(Math.abs(iA[third + 1] - 2.8) < 1e-6);
});

test('pools: a thousand hits allocate no new objects in the scene and keep the quad ring', () => {
  const { scene, ink } = makeInk();
  const target = new THREE.Object3D();
  scene.add(target);
  const children = scene.children.length;
  const geometries = ink.meshes.map((m) => m.geometry);
  const arrays = ink.meshes.map((m) => Object.values(m.geometry.attributes).map((a) => a.array));
  for (let i = 0; i < 1000; i++) {
    ink.strike({ weapon: i % 2 ? 'dagger' : 'sword', target });
    ink.splashAt({ weapon: 'bow', point: new THREE.Vector3(i, 1, 0), direction: new THREE.Vector3(0, 0, 1) });
    ink.update(1 / 60);
  }
  assert.equal(scene.children.length, children);
  assert.ok(ink.stats().quads <= SUMI_INK_LIMITS.quads);
  assert.ok(ink.stats().follows <= SUMI_INK_LIMITS.quads);
  ink.meshes.forEach((m, k) => {
    assert.equal(m.geometry, geometries[k]);
    Object.values(m.geometry.attributes).forEach((a, j) => assert.equal(a.array, arrays[k][j], `${m.name} buffer reused`));
  });
});

test('arrow impact and bow flick: splash where the arrow landed, a flick along the shot', () => {
  const { ink } = makeInk();
  assert.equal(ink.splashAt({ weapon: 'bow', point: new THREE.Vector3(0, 1.2, 10), direction: new THREE.Vector3(0, 0, 2) }), true);
  assert.equal(ink.stats().quads, 1 + 5);
  const iC = ink.meshes[1].geometry.attributes.iC.array;
  assert.deepEqual([iC[0], iC[1], iC[2]], [0, 0, 1], 'sprayed along the flight');
  assert.equal(ink.flickAt({ weapon: 'bow', origin: new THREE.Vector3(0, 1.3, 0), direction: new THREE.Vector3(1, 0, 0) }), true);
  assert.equal(ink.stats().quads, 6 + 1 + 3);
  assert.equal(ink.flickAt({ weapon: 'bow', origin: new THREE.Vector3(), direction: new THREE.Vector3() }), false);
  run(ink, Math.max(T.arrowLife, T.flickLife) + 0.1);
  assert.equal(ink.stats().quads, 0);
});

// a blade on a stick, swung by hand: the runtime's anchors and roots as playerWeaponRuntime.js gives them
function swingRig() {
  const actor = new THREE.Group();
  const right = new THREE.Group(); const left = new THREE.Group();
  actor.add(right, left);
  const tip = new THREE.Object3D(); tip.position.set(0, 0.36, 0);
  const base = new THREE.Object3D(); base.position.set(0, 0.08, 0);
  right.add(tip, base);
  const runtime = { getBladeAnchors: () => ({ base, tip }), getRoots: () => [right, left], getRoot: () => right };
  return { actor, right, left, runtime };
}

test('a sword stroke follows the blade over the clip\'s own sweep, then dries and clears', () => {
  const { scene, ink } = makeInk();
  const { actor, right, runtime } = swingRig();
  scene.add(actor);
  const combo = { state: 'swordCombo1', kind: 'swordCombo', time: 0.09, sweep: [0.09, 0.31] };
  const getComboState = () => combo;
  assert.deepEqual(ink.onCue({ type: 'sweep', kind: 'swordCombo', state: 'swordCombo1', seconds: 0.22 },
    { actor, weaponRuntime: { getBladeAnchors: runtime.getBladeAnchors }, getComboState }), { effect: 'stroke', weapon: 'sword' });
  assert.equal(ink.stats().recording, 1);
  for (let f = 0; f < 20 && ink.stats().recording; f++) {
    combo.time += 1 / 60;
    right.rotation.z += 0.12; // the arc
    actor.updateMatrixWorld(true);
    ink.update(1 / 60);
  }
  assert.equal(ink.stats().recording, 0, 'ends with the arc');
  const inkA = ink.meshes[0].geometry.attributes.inkA.array;
  const us = [];
  for (let i = 0; i < SUMI_INK_LIMITS.strokeSamples; i++) us.push(inkA[i * 8]);
  assert.equal(us[0], 0, 'starts at the sweep\'s start');
  assert.ok(us.includes(1), 'reaches its end');
  for (let i = 1; i < us.length; i++) assert.ok(us[i] >= us[i - 1], 'along the arc');
  const pos = ink.meshes[0].geometry.attributes.position.array;
  assert.ok(Math.hypot(pos[0] - pos[(SUMI_INK_LIMITS.strokeSamples - 1) * 6], pos[1] - pos[(SUMI_INK_LIMITS.strokeSamples - 1) * 6 + 1]) > 0.1,
    'the ribbon spans the blade\'s path');
  assert.equal(ink.stats().drawCalls, 1);
  run(ink, T.strokeHold + T.strokeDry + 0.1);
  assert.equal(ink.stats().strokes, 0);
  assert.equal(ink.meshes[0].geometry.instanceCount, 0);
});

test('a stroke stops when the swing is cut short (a dodge, a hit, the next move)', () => {
  const { scene, ink } = makeInk();
  const { actor, runtime } = swingRig();
  scene.add(actor);
  let combo = { state: 'daggerStab', kind: 'daggerStab', time: 0.1, sweep: [0.1, 0.27] };
  ink.onCue({ type: 'sweep', kind: 'daggerStab', state: 'daggerStab' }, { actor, weaponRuntime: { getBladeAnchors: runtime.getBladeAnchors }, getComboState: () => combo });
  ink.update(1 / 60);
  assert.equal(ink.stats().recording, 1);
  combo = null; // a dodge took over
  ink.update(1 / 60);
  assert.equal(ink.stats().recording, 0);
  assert.equal(ink.stats().strokes, 1, 'what was drawn dries as usual');
});

test('dual daggers: the stroke stays with the blade that cuts', () => {
  const { scene, ink } = makeInk();
  const { actor, right, left, runtime } = swingRig();
  scene.add(actor);
  const combo = { state: 'daggerLight2', kind: 'daggerLight', time: 0.06, sweep: [0.06, 0.22] };
  ink.onCue({ type: 'sweep', kind: 'daggerLight', state: 'daggerLight2' }, { actor, weaponRuntime: runtime, getComboState: () => combo });
  assert.equal(ink.stats().strokes, 2, 'both blades at first');
  for (let f = 0; f < 6; f++) {
    combo.time += 1 / 60;
    left.rotation.x += 0.2; // the left hook; the right hand stays
    actor.updateMatrixWorld(true);
    ink.update(1 / 60);
  }
  assert.equal(ink.stats().strokes, 1, 'the still blade is dropped');
  assert.equal(right.parent, actor);
});

test('every cue the ink does not use, and every call after dispose, is a no-op; dispose frees everything once', () => {
  const { scene, ink } = makeInk();
  assert.equal(ink.onCue({ type: 'hit', kind: 'swordCombo', state: 'swordCombo1' }, {}), null);
  assert.equal(ink.onCue({ type: 'sweep', kind: 'swordCombo', state: 'swordCombo1' }, {}), null, 'no blade, no stroke');
  const disposed = [];
  for (const mesh of ink.meshes) {
    mesh.geometry.addEventListener('dispose', () => disposed.push(`${mesh.name} geometry`));
    mesh.material.addEventListener('dispose', () => disposed.push(`${mesh.name} material`));
    mesh.material.uniforms.uAtlas.value.addEventListener('dispose', () => disposed.push(`${mesh.name} atlas`));
  }
  ink.strike({ weapon: 'dagger', target: new THREE.Object3D() });
  ink.dispose();
  ink.dispose();
  assert.equal(scene.children.filter((c) => c.userData.sumiInk).length, 0);
  assert.deepEqual(disposed.sort(), ['SumiInkSplashes atlas', 'SumiInkSplashes geometry', 'SumiInkSplashes material',
    'SumiInkStrokes atlas', 'SumiInkStrokes geometry', 'SumiInkStrokes material']);
  assert.equal(ink.strike({ weapon: 'dagger', target: new THREE.Object3D() }), false);
  assert.equal(ink.onCue({ type: 'hit', kind: 'bowQuick' }, {}), null);
  ink.update(1 / 60);
});

// ---- WebGPU: the twins' WGSL, built without a GPU (three r171 builds the shader source on the CPU) ----
const FRAGMENT_ONLY = /\b(dpdx|dpdy|fwidth|textureSample)\s*\(/;
function wgslOf(material, geometry) {
  const renderer = new WGPU.WebGPURenderer({ canvas: {} });
  renderer.backend.device = { features: new Set(), limits: {} };
  const scene = new WGPU.Scene(); const camera = new WGPU.PerspectiveCamera();
  const mesh = new WGPU.Mesh(geometry, material);
  scene.add(mesh);
  const builder = renderer.backend.createNodeBuilder(mesh, renderer);
  Object.assign(builder, { scene, camera, material, lightsNode: renderer.lighting.getNode(scene, camera) });
  builder.context.material = material;
  builder.build();
  return { vertex: builder.vertexShader, fragment: builder.fragmentShader };
}

test('WebGPU: both node twins build valid WGSL (no fragment-only built-ins in the vertex stage)', () => {
  const { ink } = makeInk();
  const [strokes, splashes] = ink.meshes;
  for (const [mesh, factory, attrs] of [[splashes, createSplashTwin, ['iA', 'iB', 'iC', 'iD', 'iE']], [strokes, createStrokeTwin, ['inkA', 'inkB']]]) {
    const twin = factory(mesh.material);
    assert.equal(twin.isNodeMaterial, true);
    const { vertex, fragment } = wgslOf(twin, mesh.geometry);
    assert.doesNotMatch(vertex, FRAGMENT_ONLY, `${mesh.name}: vertex`);
    assert.match(fragment, /textureSample/, `${mesh.name}: samples its atlas in the fragment stage`);
    assert.match(fragment, /discard/, `${mesh.name}: bare paper is discarded`);
    for (const a of attrs) assert.match(vertex, new RegExp(`\\b${a}\\b`), `${mesh.name}: reads ${a}`);
  }
  ink.dispose();
});

test('WebGL fallback: the GLSL finishes like a built-in material (tone mapping, output colour space)', () => {
  for (const glsl of [SPLASH_FRAGMENT, STROKE_FRAGMENT]) {
    assert.match(glsl, /#include <tonemapping_fragment>/);
    assert.match(glsl, /#include <colorspace_fragment>/);
    assert.match(glsl, /discard/);
  }
});

// ---- the real player controller on a real body: its cues start the ink at the clip's own times ----
const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
async function liveBody(rigId, file) {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const bytes = readFileSync(file);
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const model = gltf.scene;
  model.animations = gltf.animations;
  model.userData.rigId = rigId;
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((n) => { if (n.isSkinnedMesh) box.expandByObject(n); });
  model.scale.multiplyScalar(1.7 / (box.max.y - box.min.y));
  model.updateMatrixWorld(true);
  const clock = { seconds: 0 };
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', 'performance', built[0].text)(
    runtime, runtime.exports, createRequire(import.meta.url), { now: () => clock.seconds * 1000 });
  const mixer = new THREE.AnimationMixer(model);
  const ctl = runtime.exports.createLunaDashboardPlayerController({ mixer });
  const clip = (name) => model.animations.find((c) => c.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: clip('Stand'), walk: clip('Walk'), run: clip('Run') });
  createWeaponComboBinder({ model, controller: ctl });
  // the blades as playerWeaponRuntime.js anchors them: a root in each hand, the tip and base on the first
  const hand = (side) => model.getObjectByName(`mixamorig${side}Hand`);
  const right = new THREE.Group(); const left = new THREE.Group();
  hand('Right').add(right); hand('Left').add(left);
  const tip = new THREE.Object3D(); tip.position.set(0, 0.36, 0);
  const base = new THREE.Object3D(); base.position.set(0, 0.08, 0);
  right.add(tip, base);
  const weaponRuntime = { getBladeAnchors: () => ({ base, tip }), getRoots: () => [right, left], getRoot: () => left };
  const scene = new THREE.Scene();
  scene.add(model);
  const ink = createSumiInkEffects({ scene, loadTexture: noTexture });
  const cues = [];
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: ctl.getIsAiming() });
      model.updateMatrixWorld(true);
      for (const cue of ctl.pollComboEvents()) {
        const combo = ctl.getComboState();
        cues.push({ ...cue, clipTime: combo?.time ?? null, sweep: combo?.sweep ?? null, hitAt: combo?.hit ?? null,
          started: ink.onCue(cue, { actor: model, weaponRuntime, getComboState: () => ctl.getComboState() }), quadsAfter: ink.stats().quads });
      }
      ink.update(1 / 60);
    }
  };
  return { ctl, ink, step, cues, clock };
}
const BODIES = [['fused-male-v1', 'public/models/characters/fused/Male_Fused_v2.glb'],
  ['fused-female-v1', 'public/models/characters/fused/Female_Fused_v2.glb']];

for (const [rig, file] of BODIES) {
  test(`${rig}: the sword's stroke starts at its clip's sweep, the dagger's too, the bow's flick at its release`, async () => {
    const { ctl, ink, step, cues } = await liveBody(rig, file);
    ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
    step(0.3);
    assert.equal(ctl.HandleCombat('swordCombo', { speed: 1 }), true);
    step(0.12);
    const sweep = cues.find((c) => c.type === 'sweep');
    assert.ok(sweep, 'a sweep cue');
    assert.deepEqual(sweep.started, { effect: 'stroke', weapon: 'sword' });
    assert.ok(sweep.clipTime >= sweep.sweep[0] - 1e-6 && sweep.clipTime < sweep.sweep[0] + 1 / 30, `at the clip's sweep start (${sweep.clipTime} vs ${sweep.sweep[0]})`);
    assert.equal(ink.stats().recording, 1);
    step(0.6);
    assert.equal(ink.stats().recording, 0, 'the stroke ended with the arc');
    step(1.2);
    cues.length = 0;
    ctl.setEquipmentContext({ weaponType: 'daggers', equipped: true, summon: true });
    step(0.5);
    assert.equal(ctl.HandleCombat('daggerLight', { speed: 1 }), true);
    step(0.5);
    const daggerSweep = cues.find((c) => c.type === 'sweep');
    assert.ok(daggerSweep, 'a dagger sweep cue');
    assert.deepEqual(daggerSweep.started, { effect: 'stroke', weapon: 'dagger' });
    step(1.2);
    cues.length = 0;
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    step(0.5);
    const before = ink.stats().quads;
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), true);
    step(0.6);
    const release = cues.find((c) => c.type === 'hit');
    assert.ok(release, 'the release cue');
    assert.deepEqual(release.started, { effect: 'flick', weapon: 'bow' });
    assert.ok(Math.abs(release.clipTime - release.hitAt) < 1 / 30 + 1e-6, `at the clip's release (${release.clipTime} vs ${release.hitAt})`);
    assert.ok(release.quadsAfter >= before + 4, `the flick and its drops (${before} -> ${release.quadsAfter})`);
    ink.dispose();
  });
}
