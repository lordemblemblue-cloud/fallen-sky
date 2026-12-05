/* global performance, URL */
// Owner, 2026-12-05: "Make sure there's nothing that would cause the world to lag ... optimization" (far detail cut,
// near detail kept, speed first). The atlas's draw budget and its ground probes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installGridRaycast } from '../src/components/game3d/worlds/fallenSkyAtlas/performance/gridRaycast.mjs';
import { ATLAS_DRAW_BUDGET } from '../src/components/game3d/worlds/fallenSkyAtlas/performance/atlasDrawBudget.mjs';
import { TREE_LOD } from '../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBotanicalReview.mjs';
import { atlasCanvasDocument as document } from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import { createOwnerAtlasRuntime, ownerAtlasStart } from '../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const firstHit = (list) => list.sort((a, b) => a.distance - b.distance)[0] ?? null;

test('the grid raycast finds exactly what three finds, on a bumpy mesh, straight down and at a slant', () => {
  const geo = new THREE.PlaneGeometry(200, 160, 60, 50);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.11) * 3 + Math.cos(p.getZ(i) * 0.07) * 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.position.set(30, -2, -10); mesh.rotation.y = 0.4;
  mesh.updateMatrixWorld(true);
  const reference = (ray) => { const out = []; THREE.Mesh.prototype.raycast.call(mesh, ray, out); return out; };
  const installed = installGridRaycast(THREE, mesh, { cell: 6 });
  assert.ok(installed);
  for (let k = 0; k < 400; k++) {
    const down = k % 2 === 0;
    const origin = new THREE.Vector3(30 + (rnd() - 0.5) * 220, down ? 50 : 6 + rnd() * 20, -10 + (rnd() - 0.5) * 180);
    const dir = down ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(rnd() - 0.5, -0.1 - rnd() * 0.4, rnd() - 0.5).normalize();
    const ray = new THREE.Raycaster(origin, dir, 0, down ? Infinity : 150);
    const a = reference(ray), b = [];
    mesh.raycast(ray, b);
    assert.equal(b.length, a.length, `ray ${k}: as many hits`);
    const ha = firstHit(a), hb = firstHit(b);
    if (ha) {
      assert.ok(Math.abs(ha.distance - hb.distance) < 1e-6, `ray ${k}: the same distance`);
      assert.equal(hb.faceIndex, ha.faceIndex);
      assert.equal(hb.object, mesh);
    }
  }
  // the geometry changes (a terrain edit): the index follows
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 5);
  p.needsUpdate = true; geo.computeBoundingSphere();
  const ray = new THREE.Raycaster(new THREE.Vector3(30, 60, -10), new THREE.Vector3(0, -1, 0));
  const a = firstHit(reference(ray)), b = []; mesh.raycast(ray, b);
  assert.ok(Math.abs(firstHit(b).distance - a.distance) < 1e-6);
  installed.restore();
});

test('the draw budget\'s ranges: far map sites and far trees are not drawn, near trees keep their full model nearer', () => {
  assert.ok(ATLAS_DRAW_BUDGET.siteFar >= 600, 'sites are kept well inside the fog');
  assert.ok(TREE_LOD.near >= 100 && TREE_LOD.near < 135);
  assert.ok(TREE_LOD.far > 700);
});

// ------------------------------------------------------------------------------------------------ the built atlas

const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
const world = runtime.world;
scene.updateMatrixWorld(true);
const visibleIn = (o) => { for (let c = o; c; c = c.parent) if (!c.visible) return false; return true; };

test('the map sites are drawn merged: far fewer pieces, and nothing the page moves or anything see-through is merged', () => {
  const merge = world.siteMerge;
  assert.ok(merge.before > 8000, String(merge.before));
  assert.ok(merge.after < merge.before * 0.4, `${merge.before} -> ${merge.after}`);
  // the page's rotators and seals are still their own pieces, in the scene
  for (const r of world.animatedRotators) assert.ok(r.mesh.parent, 'a rotator is still drawn');
  for (const s of world.animatedSeals) assert.ok(s.parent, 'a seal is still drawn');
  world.landmarksGroup.traverse((o) => {
    if (!o.isMesh || !o.userData.mergedParts) return;
    assert.ok(!o.material.transparent, 'no see-through piece merged');
  });
});

test('walking and blocking are unchanged: the collision index keeps its original pieces', () => {
  const start = ownerAtlasStart(world);
  runtime.updateFocus(start);
  const blockers = runtime.getBlockingColliders();
  assert.ok(blockers.length > 0);
  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(start.x, 1500, start.z), new THREE.Vector3(0, -1, 0));
  const hit = firstHit(ray.intersectObjects(runtime.getWalkableSurfaces(), true));
  assert.ok(hit && Math.abs(hit.point.y - start.y) < 0.5, 'the start stands on its ground');
});

test('far map sites are not drawn, and come back when the player walks to them', () => {
  const culling = world.siteCulling;
  assert.ok(culling.sites.length > 20);
  const start = ownerAtlasStart(world);
  culling.update(start, true);
  const far = culling.sites.filter((s) => Math.hypot(s.x - start.x, s.z - start.z) - s.r > ATLAS_DRAW_BUDGET.siteFar + ATLAS_DRAW_BUDGET.siteHysteresis);
  assert.ok(far.length > 0);
  for (const s of far) assert.equal(s.object.visible, false);
  const there = far[0];
  culling.update({ x: there.x, z: there.z }, true);
  assert.equal(there.object.visible, true);
  culling.update(start, true);
});

test('a ground probe costs a fraction of a millisecond (it was ~5 ms, the terrain alone ~4 ms)', () => {
  assert.ok(world.gridRaycasts.length >= 1, 'the terrain is indexed');
  const start = ownerAtlasStart(world);
  runtime.updateFocus(start);
  const surfaces = runtime.getWalkableSurfaces();
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  ray.set(new THREE.Vector3(start.x, 1500, start.z), down);
  ray.intersectObjects(surfaces, true); // (the first probe builds the index)
  const t0 = performance.now();
  for (let i = 0; i < 100; i++) { ray.set(new THREE.Vector3(start.x + (i % 10), 1500, start.z + (i / 10 | 0)), down); ray.intersectObjects(surfaces, true); }
  const ms = (performance.now() - t0) / 100;
  assert.ok(ms < 1.5, `${ms.toFixed(3)} ms a probe`);
});

test('at the start far fewer objects are drawn than before the budget (10,282 then)', () => {
  const start = ownerAtlasStart(world);
  runtime.updateFocus(start);
  world.updateNearField(start, true);
  let draws = 0;
  scene.traverse((o) => { if ((o.isMesh || o.isPoints) && visibleIn(o)) draws++; });
  assert.ok(draws < 4500, String(draws));
});

// ------------------------------------------------------------------------------------------------ second pass (15:35)

test('static matrices: the atlas is frozen except what moves, and anything moved later is unfrozen by the watchdog', () => {
  const freeze = world.matrixFreeze;
  assert.ok(freeze.stats.frozen > 5000, String(freeze.stats.frozen));
  assert.equal(world.root.matrixAutoUpdate, false);
  for (const r of world.animatedRotators) assert.equal(r.mesh.matrixAutoUpdate, true, 'a rotator keeps moving');
  assert.equal(world.waterMesh.matrixAutoUpdate, true, 'the water keeps its shimmer');
  const site = world.landmarksGroup.children.find((c) => c.matrixAutoUpdate === false);
  const x0 = site.position.x;
  site.position.x += 3;
  for (let i = 0; i < 200 && !site.matrixAutoUpdate; i++) freeze.watch();
  assert.equal(site.matrixAutoUpdate, true, 'the watchdog saw it move');
  scene.updateMatrixWorld();
  site.updateMatrixWorld(true);
  const e = new THREE.Vector3().setFromMatrixPosition(site.matrixWorld);
  site.position.x = x0;
  site.updateMatrixWorld(true);
  assert.ok(Math.abs(e.x - new THREE.Vector3().setFromMatrixPosition(site.matrixWorld).x - 3) < 1e-6, 'it is drawn where it was moved');
});

test('a far or hidden character animates less often but at the same pace; a near one every frame', async () => {
  const { createMixerThrottle, mixerStride } = await import('../src/components/game3d/performance/mixerThrottle.mjs');
  assert.equal(mixerStride(10), 1);
  assert.equal(mixerStride(70), 2);
  assert.equal(mixerStride(300), 4);
  const throttle = createMixerThrottle();
  const mixer = () => { const m = { t: 0, calls: 0, update(dt) { m.t += dt; m.calls++; } }; return m; };
  const near = mixer(), far = mixer(), hidden = mixer();
  const a = {}, b = {}, c = {};
  for (let i = 0; i < 120; i++) {
    throttle.tick();
    throttle.update(a, near, 1 / 60, 5);
    throttle.update(b, far, 1 / 60, 300);
    throttle.update(c, hidden, 1 / 60, 5, false);
  }
  assert.equal(near.calls, 120);
  assert.ok(far.calls <= 31 && far.calls >= 29, String(far.calls));
  assert.ok(Math.abs(far.t - 2) < 4 / 60 + 1e-9, 'the far one keeps time');
  assert.equal(hidden.calls, 0);
  throttle.tick(); throttle.update(c, hidden, 1 / 60, 5, true);
  assert.ok(Math.abs(hidden.t - 1) < 1e-9, 'shown again: its waiting time (up to a second) is applied');
});

test('the game freezes the scene matrices on the atlas and throttles far enemies and quest givers', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8');
  assert.match(src, /scene\.matrixAutoUpdate=false;scene\.updateMatrix\(\);/);
  assert.match(src, /if \(qn\.mixer\) mixerThrottle\.update\(qn, qn\.mixer, delta,/);
  assert.match(src, /if \(enemy\.mixer\) mixerThrottle\.update\(enemy, enemy\.mixer, delta,/);
  assert.match(src, /mixerThrottle\.tick\(\);/);
});

// ------------------------------------------------------------------------------------------------ third pass (16:02)

test('the map\'s point lights run through a fixed pool of 8: never a change in the light count', () => {
  const pool = world.lightPool;
  assert.ok(pool.sources >= 20, String(pool.sources));
  assert.equal(pool.pool.length, 8);
  let inGraph = 0;
  scene.traverse((o) => { if (o.isPointLight) inGraph++; });
  assert.equal(inGraph, 8, 'only the pool is in the scene');
  const start = ownerAtlasStart(world);
  world.updateNearField(start, true);
  scene.updateMatrixWorld(true);
  const lit = pool.update(new THREE.Vector3(start.x, start.y + 3, start.z + 6));
  assert.ok(lit >= 0 && lit <= 8);
  // far away nothing is lit, and the pool is still there (intensity 0, same count)
  assert.equal(pool.update(new THREE.Vector3(5000, 0, 5000)), 0);
  for (const l of pool.pool) { assert.equal(l.intensity, 0); assert.equal(l.visible, true); }
});

test('sky-island glass draws as plain see-through: no second pass of the whole scene', async () => {
  const { plainGlass } = await import('../src/components/game3d/worlds/fallenSkyAtlas/skylands/skylandBake.mjs');
  const m = new THREE.MeshPhysicalMaterial({ transmission: 0.6 });
  assert.equal(plainGlass(m), true);
  assert.equal(m.transmission, 0);
  assert.equal(m.transparent, true);
  assert.ok(m.opacity > 0.5 && m.opacity < 0.8);
  assert.equal(plainGlass(new THREE.MeshStandardMaterial()), false);
});

test('story characters\' and mounts\' textures are capped at 1024 (aspect kept); the player\'s own are not touched', async () => {
  const { cappedSize, capObjectTextures } = await import('../src/components/game3d/performance/textureCap.mjs');
  assert.deepEqual(cappedSize(2048, 2048), { width: 1024, height: 1024 });
  assert.deepEqual(cappedSize(2048, 512), { width: 1024, height: 256 });
  assert.equal(cappedSize(1024, 1024), null);
  const tex = new THREE.Texture({ width: 2048, height: 2048 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: tex, normalMap: tex }));
  const drawn = [];
  const createCanvas = (w, h) => ({ width: w, height: h, getContext: () => ({ drawImage: (_i, _x, _y, dw, dh) => drawn.push([dw, dh]) }) });
  assert.equal(capObjectTextures(mesh, { createCanvas }), 1, 'a shared texture once');
  assert.deepEqual(drawn, [[1024, 1024]]);
  assert.equal(tex.image.width, 1024);
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8');
  assert.match(src, /loadGltf: \(url\) => worldGltfLoader\.loadAsync\(url\)\.then\(\(gltf\) => \{ capObjectTextures\(gltf\.scene\); return gltf; \}\)/);
  assert.match(src, /if \(root\) capObjectTextures\(root\); \/\/ a mount's/);
});
