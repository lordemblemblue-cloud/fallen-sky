/* global URL */
// Owner, 2026-12-06: the studio trees, bushes and flowers on the atlas "have physics with them that were built into
// the actual code. They don't actually work ... they are affected by [the player's] touch. They move as well from the
// wind ... if you're far from them, it seems like a lesser version. As you get closer to them, it kind of turns into a
// more higher end version. Make sure that feature works as well."
//
// landscaping/floraMotion.mjs (wind and touch, both renderers), landscaping/floraDetail.mjs (near and far versions,
// plant by plant) and their use by the forest, the botanical review, the studio props and the bush field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import * as WGPU from 'three/webgpu';
import { installWebGPUThreeFixes } from '../src/lib/webgpuThreeFixes.js';
import { applyNodeSetups } from '../src/lib/webgpuNodeKit.js';
import {
  FLORA_CONTACTS, FLORA_TOUCH, FLORA_PROFILES, createFloraContacts, stepFloraContacts, floraOffset, createFloraMotion,
} from '../src/components/game3d/worlds/fallenSkyAtlas/landscaping/floraMotion.mjs';
import { installFloraDetail, fixedInstanceCount } from '../src/components/game3d/worlds/fallenSkyAtlas/landscaping/floraDetail.mjs';
import { bushSwayAttribute } from '../src/components/game3d/worlds/fallenSkyAtlas/layout/atlasBushes.mjs';
import { atlasCanvasDocument as document } from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import { createOwnerAtlasRuntime } from '../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';

const calm = { time: 0, dirX: 1, dirZ: 0, strength: 0, gust: 0, sheet: 0 };
const len = (o) => Math.hypot(o.x, o.y, o.z);
const isZero = (array, slot) => array.subarray(slot * 16, slot * 16 + 16).every((v) => v === 0);

// ------------------------------------------------------------------------------------------------- the touch spring

test('touch: walking through pushes the plants over, and once the player has gone they spring back upright within about 2 s', () => {
  const contacts = createFloraContacts(), state = {};
  assert.equal(contacts.length, FLORA_CONTACTS);
  // walk 3 m in a straight line at 2 m/s
  let pushed = 0;
  for (let i = 0; i < 90; i++) {
    stepFloraContacts(contacts, 1 / 60, { x: i * (2 / 60), y: 0, z: 0 }, state);
    for (const c of contacts) pushed = Math.max(pushed, c.angle);
  }
  const active = contacts.filter((c) => c.active);
  assert.ok(active.length >= 4, `a contact every ${FLORA_TOUCH.detach} m walked (${active.length})`);
  assert.equal(contacts.filter((c) => c.live).length, 1, 'one contact follows the body');
  assert.ok(pushed > 0.15 && pushed <= 0.45, `the body pushes the plants over (${pushed})`);
  assert.ok(contacts.find((c) => c.live).dirX > 0.99, 'the push leans the way the player walks');
  // the player leaves
  let lowest = Infinity, rest = null;
  for (let i = 0; i < 60 * 6; i++) {
    stepFloraContacts(contacts, 1 / 60, null, state);
    for (const c of contacts) if (c.active) lowest = Math.min(lowest, c.angle);
    if (rest === null && contacts.every((c) => !c.active)) rest = i / 60;
  }
  assert.ok(lowest > -0.05, `back to upright without whipping over (${lowest})`);
  assert.ok(rest !== null && rest < 3, `every contact has come to rest (${rest} s)`);
});

test('touch: a teleport lets the old contact go instead of dragging it along', () => {
  const contacts = createFloraContacts(), state = {};
  for (let i = 0; i < 30; i++) stepFloraContacts(contacts, 1 / 60, { x: 0, y: 0, z: 0 }, state);
  stepFloraContacts(contacts, 1 / 60, { x: 40, y: 0, z: 0 }, state);
  const live = contacts.find((c) => c.live);
  assert.equal(live.x, 40);
  assert.ok(contacts.some((c) => c.active && !c.live && c.x === 0), 'the old contact stays where it was and springs back');
});

// -------------------------------------------------------------------------------------------------- the offset

test('wind: the root stays put, the plant bends rigidly (nothing stretches), more at the top, and it moves over time', () => {
  const R = { x: 12, y: 3, z: -7 };
  const wind = { time: 2.3, dirX: 0.8, dirZ: 0.6, strength: 1, gust: 0.6, sheet: 1.5 };
  for (const name of ['tree', 'bush', 'flower', 'grass']) {
    const profile = { ...FLORA_PROFILES[name], params: [...FLORA_PROFILES[name].params] };
    profile.params[2] = 0; // no flutter: the bend alone
    const aFlora = FLORA_PROFILES[name].attribute ? [1, 0.3, 1] : null;
    const H = profile.params[0];
    assert.equal(len(floraOffset({ ...R }, R, { wind, profile, aFlora })), 0, `${name}: the root`);
    const top = { x: R.x, y: R.y + H, z: R.z }, mid = { x: R.x, y: R.y + H / 2, z: R.z };
    const o = floraOffset(top, R, { wind, profile, aFlora });
    const moved = { x: top.x + o.x - R.x, y: top.y + o.y - R.y, z: top.z + o.z - R.z };
    assert.ok(Math.abs(len(moved) - H) < 1e-9, `${name}: the same length from the root`);
    assert.ok(Math.hypot(o.x, o.z) > 1e-3, `${name}: the wind bends it`);
    if (!aFlora) assert.ok(Math.hypot(o.x, o.z) > 2 * Math.hypot(...Object.values(floraOffset(mid, R, { wind, profile, aFlora }))), `${name}: more at the top`);
    const later = floraOffset(top, R, { wind: { ...wind, time: wind.time + 0.7 }, profile, aFlora });
    assert.ok(Math.hypot(later.x - o.x, later.z - o.z) > 1e-4, `${name}: it sways`);
  }
  // two plants side by side do not sway in step
  const a = floraOffset({ x: 0, y: 6, z: 0 }, { x: 0, y: 0, z: 0 }, { wind, profile: FLORA_PROFILES.tree });
  const b = floraOffset({ x: 9, y: 6, z: 4 }, { x: 9, y: 0, z: 4 }, { wind, profile: FLORA_PROFILES.tree });
  assert.ok(Math.abs(a.x - b.x) > 1e-4);
});

test('touch: a plant is pushed away from the player, a tree only a little, and nothing beyond reach moves', () => {
  const contacts = [{ x: 0, y: 0, z: 0, dirX: 1, dirZ: 0, angle: 0.3, active: true }];
  const R = { x: 0.3, y: 0, z: 0.1 };
  const bush = floraOffset({ x: 0.3, y: 0.8, z: 0.1 }, R, { wind: calm, contacts, profile: FLORA_PROFILES.bush, aFlora: [1, 0, 0] });
  assert.ok(bush.x > 0.1, `away from the player (${bush.x})`);
  const flower = floraOffset({ x: 0.3, y: 0.5, z: 0.1 }, R, { wind: calm, contacts, profile: FLORA_PROFILES.flower });
  assert.ok(flower.x > 0.03);
  const T = { x: 0.6, y: 0, z: 0 };
  const tree = floraOffset({ x: 0.6, y: 6, z: 0 }, T, { wind: calm, contacts, profile: FLORA_PROFILES.tree });
  assert.ok(tree.x > 0 && tree.x < 0.3, `a tree leans a touch (${tree.x})`);
  const W = { x: 3, y: 0.5, z: 0 }, F = { x: 3, y: 0, z: 0 };
  const far = floraOffset(W, F, { wind: calm, contacts, profile: FLORA_PROFILES.flower });
  assert.deepEqual(far, floraOffset(W, F, { wind: calm, profile: FLORA_PROFILES.flower }), 'out of reach: as if no one were there');
});

// ------------------------------------------------------------------------------------------------- the renderers

test('the classic WebGL renderer: the material is patched, its own hook still runs, and the program key tells the variants apart', () => {
  const motion = createFloraMotion(THREE);
  const plain = new THREE.MeshStandardMaterial();
  let earlier = 0;
  plain.onBeforeCompile = (shader) => { earlier++; shader.vertexShader += '\n// earlier hook'; };
  motion.apply(plain, 'flower');
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: '', defines: {} };
  plain.onBeforeCompile(shader, null);
  assert.equal(earlier, 1);
  assert.match(shader.vertexShader, /earlier hook/);
  assert.match(shader.vertexShader, /vec3 floraOffset\(/);
  assert.doesNotMatch(shader.vertexShader, /#include <project_vertex>/);
  assert.match(shader.vertexShader, /floraWorld\.xyz \+= floraOffset/);
  assert.ok(shader.uniforms.uFloraTime && shader.uniforms.uFloraA.value.length === FLORA_CONTACTS);
  assert.equal(shader.uniforms.uFloraParams.value, plain.__flora.params);
  const bush = new THREE.MeshStandardMaterial();
  motion.apply(bush, 'bush');
  const s2 = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: '', defines: {} };
  bush.onBeforeCompile(s2, null);
  assert.ok('FLORA_ATTRIBUTE' in s2.defines, 'the bush reads its per-vertex flex');
  assert.notEqual(plain.customProgramCacheKey(), bush.customProgramCacheKey());
  assert.match(plain.customProgramCacheKey(), /earlier hook/, 'the earlier hook stays part of the key');
  // applied once: a material shared by two kinds of plant keeps its first motion
  motion.apply(plain, 'tree');
  assert.equal(plain.__flora.profile, FLORA_PROFILES.flower);
  motion.dispose?.();
});

const wgslVertex = (motion, profile, withAttribute) => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  motion.apply(material, profile);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  if (withAttribute) geo.setAttribute('aFlora', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(0.5), 3));
  const renderer = new WGPU.WebGPURenderer({ canvas: {} });
  renderer.backend.device = { features: new Set(), limits: {} };
  const nodeMaterial = applyNodeSetups(material, renderer.library.fromMaterial(material));
  const mesh = new WGPU.InstancedMesh(geo, nodeMaterial, 3);
  const scene = new WGPU.Scene(), camera = new WGPU.PerspectiveCamera();
  scene.add(mesh);
  const builder = renderer.backend.createNodeBuilder(mesh, renderer);
  Object.assign(builder, { scene, camera, material: nodeMaterial, lightsNode: renderer.lighting.getNode(scene, camera) });
  builder.context.material = nodeMaterial;
  builder.build();
  return builder.vertexShader;
};

test('WebGPU: both variants build to WGSL, and the motion is computed from the instanced position', () => {
  installWebGPUThreeFixes();
  const motion = createFloraMotion(THREE);
  for (const [profile, withAttribute] of [['grass', false], ['bush', true]]) {
    const v = wgslVertex(motion, profile, withAttribute);
    assert.ok(v.length > 1000, profile);
    assert.equal(/aFlora/.test(v), withAttribute, `${profile}: the per-vertex flex`);
    // r171 applies the instance matrix AFTER a material's positionNode (floraMotion.mjs, above buildPositionNode):
    // the last write to positionLocal is three's instancing, the one before it adds the plant's offset, and the
    // offset itself was computed from the instanced position. If a three upgrade changes this order, the plants
    // would bend the wrong way on WebGPU only: revisit buildPositionNode.
    const writes = v.split('\n').map((l) => l.trim()).filter((l) => /^varyings\.positionLocal = /.test(l));
    const instanced = /\[ instanceIndex \] \* vec4<f32>\( varyings\.positionLocal, 1\.0 \)/;
    assert.ok(writes.length >= 3, writes.join('\n'));
    assert.match(writes.at(-1), instanced, 'three instances last');
    assert.match(writes.at(-2), /^varyings\.positionLocal = \( varyings\.positionLocal \+ /, 'the offset is added before');
    const body = v.slice(v.indexOf('fn main'));
    const firstInstanced = body.search(instanced);
    assert.ok(firstInstanced >= 0 && firstInstanced < body.indexOf(writes.at(-2)), 'the offset is computed from the instanced position');
    assert.match(body, /cross\(/, 'and goes back through the instance matrix');
  }
  motion.dispose?.();
});

// ------------------------------------------------------------------------------------------------- near and far

test('near and far versions are chosen plant by plant, with a dead band, and no batch ever changes its count', () => {
  const box = (s) => [{ geo: new THREE.BoxGeometry(s, s, s), material: new THREE.MeshBasicMaterial() }];
  const parent = new THREE.Group();
  const points = [];
  for (let i = 0; i < 40; i++) points.push({ x: (i % 8) * 25 - 90, y: 0, z: Math.floor(i / 8) * 25 - 50, s: 1, rot: i });
  points.push({ x: 400, y: 0, z: 400, s: 1, rot: 0 }); // a lone plant: its own cell of one
  const d = installFloraDetail(THREE, { parent, points, near: box(1), far: box(2), cell: 160, nearRange: 30, nearKeep: 40, farRange: 600, name: 't' });
  const counts = new Map(d.meshes.map((m) => [m, m.count]));
  for (const m of d.meshes) assert.ok(m.count >= 2 && m.count === fixedInstanceCount(m.count), m.name);
  const check = (pos) => {
    d.update(pos);
    for (const p of points) {
      const dist = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (dist < 30) assert.ok(d.isNear(p), `near at ${dist.toFixed(1)} m`);
      if (dist > 40) assert.ok(!d.isNear(p), `far at ${dist.toFixed(1)} m`);
      if (dist > 40 && dist < 500) assert.ok(d.isFar(p));
    }
    for (const c of d.cells) c.points.forEach((p, i) => {
      // a plant is in exactly one batch: its slot is empty in the other
      const nearEmpty = isZero(c.near[0].instanceMatrix.array, i), farEmpty = isZero(c.far[0].instanceMatrix.array, i);
      assert.equal(nearEmpty, !c.isNear[i]);
      assert.equal(farEmpty, !!c.isNear[i]);
    });
    for (const [m, n] of counts) assert.equal(m.count, n, 'the count never changes');
  };
  for (const pos of [{ x: -90, z: -50 }, { x: 0, z: 0 }, { x: 60, z: 30 }, { x: 401, z: 400 }, { x: 2000, z: 0 }]) check(pos);
  // the dead band: a plant brought near stays near out to nearKeep
  const p = points[0];
  d.update({ x: p.x + 20, z: p.z });
  assert.ok(d.isNear(p));
  d.update({ x: p.x + 35, z: p.z });
  assert.ok(d.isNear(p), 'kept near inside the dead band');
  d.update({ x: p.x + 45, z: p.z });
  assert.ok(!d.isNear(p));
  // the lone plant's spare slot is empty, its bounds hold the plant
  const lone = d.cells.find((c) => c.points.length === 1);
  assert.ok(isZero(lone.near[0].instanceMatrix.array, 1) && isZero(lone.far[0].instanceMatrix.array, 1));
  assert.ok(lone.near[0].boundingSphere.center.distanceTo(new THREE.Vector3(400, 0, 400)) < 2);
  // high in the air: everything far
  d.update({ x: 0, z: 0 }, { near: false });
  assert.equal(d.counts().near, 0);
  d.dispose();
  assert.equal(parent.children.length, 0);
});

test('the bush page\'s sway weights: one [flex, phase, leaf] per vertex, wood stiffer than leaves, the agave stiffest', () => {
  const wood = [0.34, 1.2, 0.17, 0.5], leaf = [0.34, 2.0];
  const a = bushSwayAttribute(wood, leaf, 'forest_hazel');
  assert.equal(a.length, 9);
  assert.ok(Math.abs(a[6] - 0.72) < 1e-6, 'a leaf at the page\'s full flex');
  assert.ok(Math.abs(a[0] - 0.72 * 0.038 / 0.055) < 1e-6, 'wood bends less');
  assert.ok(Math.abs(a[1] - 1.2) < 1e-6, 'the page\'s phase'); assert.equal(a[2], 0); assert.equal(a[8], 1);
  const agave = bushSwayAttribute(wood, leaf, 'desert_agave_sage');
  assert.ok(agave[6] < a[6] / 3);
});

// ------------------------------------------------------------------------------------------------- the built atlas

const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
const world = runtime.world;
scene.updateMatrixWorld(true);

test('the atlas: every studio tree, bush and flower material has the wind and the touch', () => {
  const fm = world.floraMotion;
  assert.ok(fm, 'the atlas has one flora motion');
  const want = new Set();
  const forest = world.lowPolyForest, botanical = world.botanicalReview, props = world.studioProps;
  for (const detail of Object.values(forest.detail)) for (const m of detail.meshes) want.add(m.material);
  for (const d of [...botanical.treeDetail, ...botanical.flowerDetail]) for (const m of d.meshes) want.add(m.material);
  for (const m of props.flowerDetail.meshes) want.add(m.material);
  for (const s of Object.values(props.bushKit.species)) want.add(s.material);
  assert.ok(want.size >= 20, String(want.size));
  for (const material of want) {
    assert.ok(material.__flora, `${material.name || material.type} moves`);
    assert.ok(fm.materials.includes(material));
  }
});

test('the atlas: standing beside a plant shows its near version; from far away, its far version', () => {
  const forest = world.lowPolyForest, botanical = world.botanicalReview, props = world.studioProps;
  const beside = (p, check) => { runtime.updateNearField({ x: p.x + 1.5, y: p.y + 1, z: p.z }, true); return check(p); };
  const sample = (list, n) => list.filter((_, i) => i % Math.max(1, Math.floor(list.length / n)) === 0);
  for (const t of sample(forest.trees, 60)) assert.equal(beside(t, (p) => forest.versionOf(p)), 'near', `forest ${t.species}`);
  for (const t of sample(botanical.treePoints, 40)) assert.equal(beside(t, (p) => botanical.versionOf(p)), 'near', 'botanical tree');
  for (const q of sample(botanical.flowerPoints, 40)) assert.equal(beside(q, (p) => botanical.versionOf(p)), 'near', 'botanical flower');
  for (const q of sample(props.plan.flowers, 40)) assert.ok(beside(q, (p) => props.flowerDetail.isNear(p)), 'studio wildflowers');
  const t = forest.trees[Math.floor(forest.trees.length / 2)];
  runtime.updateNearField({ x: t.x + 300, y: world.getTerrainHeight(t.x + 300, t.z) + 1, z: t.z }, true);
  assert.equal(forest.versionOf(t), 'far');
});

test('the atlas: the hero bushes and every vegetation batch keep their instance counts while the player moves', () => {
  const field = world.studioProps.bushField;
  const meshes = [];
  field.root.traverse((o) => { if (o.isInstancedMesh) meshes.push(o); });
  for (const d of Object.values(world.lowPolyForest.detail)) meshes.push(...d.meshes);
  const before = meshes.map((m) => m.count);
  for (const m of meshes) assert.ok(m.count >= 2, m.name);
  let heroes = 0;
  for (const b of field.bushes().filter((_, i) => i % 23 === 0).slice(0, 30)) {
    runtime.updateNearField({ x: b.x + 1, y: b.y + 1, z: b.z }, true);
    heroes = Math.max(heroes, field.heroCount);
  }
  assert.ok(heroes > 0, 'bushes are drawn in their hero version up close');
  assert.deepEqual(meshes.map((m) => m.count), before);
});

test('the atlas: the player\'s feet reach the motion every frame, and the motion runs with the terrain\'s frame', () => {
  const fm = world.floraMotion;
  for (let i = 0; i < 40; i++) { runtime.updateNearField({ x: 10 + i * 0.05, y: 5, z: 3 }); fm.update(1 / 60); }
  const live = fm.contacts.find((c) => c.live);
  assert.ok(live && live.angle > 0.05, 'the body pushes the plants');
  assert.ok(Math.abs(live.x - 10) < 2);
  const source = readFileSync(new URL('../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs', import.meta.url), 'utf8');
  const near = source.slice(source.indexOf('updateNearField'));
  assert.ok(near.indexOf('world.floraMotion?.touch(position)') > 0, 'updateNearField hands over the feet');
  assert.match(source, /world\.floraMotion\?\.update\(dt\)/, 'the motion steps with the frame');
  runtime.dispose();
});
