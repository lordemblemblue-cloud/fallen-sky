/* global performance */
// Owner, 2026-12-05: "replace all the trees on the map with these ... Long distance, reduce poly. As you get close,
// the poly count goes up". The owner's Biome Trees Studio, imported as written, on every tree place of the atlas.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOwnerBiomeTrees } from '../src/components/game3d/worlds/fallenSkyAtlas/trees/owner/ownerBiomeTrees.mjs';
import { BIOME_TREES, nextTreeLod, treeBiomeFor, placeHash } from '../src/components/game3d/worlds/fallenSkyAtlas/trees/atlasBiomeTrees.mjs';
import { atlasCanvasDocument as document } from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import { createOwnerAtlasRuntime, ownerAtlasStart } from '../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';

const tris = (group) => {
  let n = 0;
  group.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return Math.round(n);
};

test('the nine trees are the page\'s: LOD0 at most 1,000 triangles, each level lighter than the one before', () => {
  const kit = createOwnerBiomeTrees(THREE, { createCanvas: () => document.createElement('canvas') });
  for (const biome of ['desert', 'forest', 'winter']) for (let v = 0; v < 3; v++) {
    const [l0, l1, l2] = [0, 1, 2].map((lod) => tris(kit.build(biome, v, lod)));
    assert.ok(l0 <= 1000, `${biome} V${v + 1} LOD0 ${l0}`);
    assert.ok(l1 < l0 && l2 < l1, `${biome} V${v + 1}: ${l0} > ${l1} > ${l2}`);
  }
});

test('the page\'s distance bands and hysteresis decide the level (3 = not drawn)', () => {
  const b = BIOME_TREES.bands;
  assert.deepEqual(b, { toLod1: 40, fromLod1: 34, toLod2: 155, fromLod2: 142, toCull: 305, fromCull: 285 });
  assert.equal(nextTreeLod(3, 10), 0, 'first seen close: full detail at once');
  assert.equal(nextTreeLod(3, 100), 1);
  assert.equal(nextTreeLod(3, 200), 2);
  assert.equal(nextTreeLod(3, 400), 3);
  assert.equal(nextTreeLod(0, 38), 0, 'inside the band');
  assert.equal(nextTreeLod(0, 41), 1);
  assert.equal(nextTreeLod(1, 36), 1, 'hysteresis: not back to LOD0 until 34 m');
  assert.equal(nextTreeLod(1, 33), 0);
  assert.equal(nextTreeLod(2, 300), 2);
  assert.equal(nextTreeLod(3, 290), 3, 'not drawn until back inside 285 m');
});

test('a place\'s biome picks the tree kind, and the same place always has the same version', () => {
  assert.equal(treeBiomeFor('desert'), 'desert');
  assert.equal(treeBiomeFor('steppe'), 'desert');
  assert.equal(treeBiomeFor('snow'), 'winter');
  assert.equal(treeBiomeFor('alpine'), 'forest', 'green alpine slopes keep forest trees');
  assert.equal(treeBiomeFor('meadow'), 'forest');
  assert.equal(placeHash(12.3, -45.6, 1), placeHash(12.3, -45.6, 1));
  assert.notEqual(placeHash(12.3, -45.6, 1), placeHash(12.4, -45.6, 1));
});

// ------------------------------------------------------------------------------------------------ the built atlas

const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
const world = runtime.world;
const visibleIn = (o) => { for (let c = o; c; c = c.parent) if (!c.visible) return false; return true; };

test('every tree place of the map has a biome tree; the old tree models are hidden and their trunk colliders stay', () => {
  const trees = world.biomeTrees;
  assert.ok(!trees.skipped, trees.skipped);
  assert.ok(trees.trees >= 5900, String(trees.trees));
  assert.ok(trees.counts.forest > 0 && trees.counts.winter > 0 && trees.counts.desert > 0, JSON.stringify(trees.counts));
  assert.equal(visibleIn(world.lowPolyForest.root), false);
  assert.equal(visibleIn(world.root.getObjectByName('Stage01 botanical atlas trees')), false);
  let proxies = 0;
  world.scatterGroup.traverse((o) => { if (o.name === 'atlas-forest-trunk-proxies' || o.name === 'atlas-botanical-trunk-proxies') proxies += o.count; });
  assert.ok(proxies >= 5900, 'the trunk colliders are where they were');
});

test('near trees are full detail, far ones lighter, beyond 305 m none; a handful of draw calls and a cheap update', () => {
  const trees = world.biomeTrees;
  assert.ok(trees.draws <= 62);
  const start = ownerAtlasStart(world);
  for (const p of [start, { x: -269, z: -213 }, { x: -392, z: 865 }]) {
    const t0 = performance.now();
    trees.update(p, true);
    const ms = performance.now() - t0;
    let draws = 0, drawn = 0;
    trees.root.traverse((o) => { if (o.isInstancedMesh && o.count) { draws++; drawn += o.geometry.attributes.position.count / 3 * o.count; } });
    assert.ok(draws <= 62);
    assert.ok(drawn < 300000, `${Math.round(drawn)} tree triangles drawn`);
    assert.ok(ms < 20, `${ms.toFixed(2)} ms`);
    for (let i = 0; i < trees.places.length; i += 37) {
      const t = trees.places[i], d = Math.hypot(t.x - p.x, t.z - p.z), lod = trees.lodOf(i);
      if (d < 30) assert.equal(lod, 0, 'close: LOD0');
      if (d > 330) assert.equal(lod, 3, 'far: not drawn');
    }
  }
});
