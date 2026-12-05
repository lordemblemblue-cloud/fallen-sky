/* global performance */
// Owner, 2026-12-05 ("diagnose the choppy animations"): the frame was 83-97 ms with ~30 ms of rendering; the rest was
// ground probes against the whole 115,200-triangle atlas terrain (~5 ms each, 10-15 a frame). The terrain and big
// floors are indexed (performance/gridRaycast.mjs): same hits, a fraction of the time. ?groundIndex=0 turns it off.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installGridRaycast } from '../src/components/game3d/worlds/fallenSkyAtlas/performance/gridRaycast.mjs';
import { atlasCanvasDocument as document } from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import { createOwnerAtlasRuntime, ownerAtlasStart, groundIndexEnabled } from '../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';

let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const first = (list) => list.sort((a, b) => a.distance - b.distance)[0] ?? null;

test('the index finds exactly what three finds, straight down and at a slant, and follows a geometry change', () => {
  const geo = new THREE.PlaneGeometry(200, 160, 60, 50);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.11) * 3 + Math.cos(p.getZ(i) * 0.07) * 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.position.set(30, -2, -10); mesh.rotation.y = 0.4; mesh.updateMatrixWorld(true);
  const reference = (ray) => { const out = []; THREE.Mesh.prototype.raycast.call(mesh, ray, out); return out; };
  const installed = installGridRaycast(THREE, mesh, { cell: 6 });
  for (let k = 0; k < 400; k++) {
    const down = k % 2 === 0;
    const origin = new THREE.Vector3(30 + (rnd() - 0.5) * 220, down ? 50 : 6 + rnd() * 20, -10 + (rnd() - 0.5) * 180);
    const dir = down ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(rnd() - 0.5, -0.1 - rnd() * 0.4, rnd() - 0.5).normalize();
    const ray = new THREE.Raycaster(origin, dir, 0, down ? Infinity : 150);
    const a = reference(ray), b = [];
    mesh.raycast(ray, b);
    assert.equal(b.length, a.length, `ray ${k}`);
    const ha = first(a), hb = first(b);
    if (ha) { assert.ok(Math.abs(ha.distance - hb.distance) < 1e-6); assert.equal(hb.faceIndex, ha.faceIndex); }
  }
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 5);
  p.needsUpdate = true; geo.computeBoundingSphere();
  const ray = new THREE.Raycaster(new THREE.Vector3(30, 60, -10), new THREE.Vector3(0, -1, 0));
  const b = []; mesh.raycast(ray, b);
  assert.ok(Math.abs(first(b).distance - first(reference(ray)).distance) < 1e-6);
  installed.restore();
});

test('?groundIndex=0 turns the index off (revert without a deploy)', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  try {
    Object.defineProperty(globalThis, 'location', { value: { search: '?groundIndex=0' }, configurable: true });
    assert.equal(groundIndexEnabled(), false);
    Object.defineProperty(globalThis, 'location', { value: { search: '?x=1' }, configurable: true });
    assert.equal(groundIndexEnabled(), true);
    assert.equal(groundIndexEnabled({ groundIndex: false }), false);
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had); else delete globalThis.location;
  }
});

test('on the built atlas a ground probe costs a fraction of a millisecond, and lands where it did before', () => {
  const scene = new THREE.Scene();
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
  scene.updateMatrixWorld(true);
  const world = runtime.world;
  assert.ok(world.gridRaycasts.length >= 1);
  const start = ownerAtlasStart(world);
  runtime.updateFocus(start);
  const surfaces = runtime.getWalkableSurfaces();
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  const probe = (x, z) => { ray.set(new THREE.Vector3(x, 1500, z), down); return first(ray.intersectObjects(surfaces, true)); };
  probe(start.x, start.z); // builds the index
  const t0 = performance.now();
  for (let i = 0; i < 100; i++) probe(start.x + (i % 10), start.z + (i / 10 | 0));
  const ms = (performance.now() - t0) / 100;
  assert.ok(ms < 1.5, `${ms.toFixed(3)} ms a probe`);
  // the same ground as three's own test of every triangle
  for (let i = 0; i < 40; i++) {
    const x = (rnd() - 0.5) * 1800, z = (rnd() - 0.5) * 1800;
    ray.set(new THREE.Vector3(x, 1500, z), down);
    const indexed = [], plain = [];
    world.terrainMesh.raycast(ray, indexed);
    THREE.Mesh.prototype.raycast.call(world.terrainMesh, ray, plain);
    assert.equal(indexed.length, plain.length);
    if (plain.length) assert.ok(Math.abs(first(indexed).point.y - first(plain).point.y) < 1e-6);
  }
});
