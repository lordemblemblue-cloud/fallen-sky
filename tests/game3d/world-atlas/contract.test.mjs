/* global URL, setTimeout */ // node globals (eslint.config.js gives them to .js/.jsx only)
// MAP01 plug-in contract: package folders register by scan/glob with no shared registry line, the book p.4 anchor
// manifest schema, the streaming and reality loader (only the active reality is drawn, a transfer commits only when
// its destination is built and safe, the old reality is disposed after, the floor is never released), the shared
// material library's ref counts, the biome atlas slots and the atlas frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import {
  ATLAS_FRAME, allCellIds, cellIdAt, cellBounds, cellNeighbors, cellsOverlapping, localToWorld, worldToLocal, yawForward,
} from '../../../src/components/game3d/worldAtlas/atlasFrame.mjs';
import { validateMapMeta, defineMapMeta, validatePackageInstance, measureObject } from '../../../src/components/game3d/worldAtlas/mapPackageContract.mjs';
import { ANCHOR_FIELDS, validateAnchorManifest, blankAnchorRow, anchorWorldPosition, anchorsForReality } from '../../../src/components/game3d/worldAtlas/anchorManifest.mjs';
import { createMapRegistry, packageFolderOf } from '../../../src/components/game3d/worldAtlas/mapRegistry.mjs';
import { scanMapPackageFolders, loadMapRegistryFromFolder } from '../../../src/components/game3d/worldAtlas/mapRegistryNode.mjs';
import { createWorldAtlas, distanceToFootprint } from '../../../src/components/game3d/worldAtlas/worldAtlas.mjs';
import { createWorldStreamer } from '../../../src/components/game3d/worldAtlas/worldStreaming.mjs';
import { createMaterialLibrary, paletteBytes } from '../../../src/components/game3d/worldAtlas/materialLibrary.mjs';
import { BIOME_ATLAS, BIOME_SLOTS, slotUV, slotsForMap, biomeSlot } from '../../../src/components/game3d/worldAtlas/biomeAtlas.mjs';

const meta = (id, extra = {}) => ({
  id, title: `test ${id}`, bookPage: 8, questIds: ['M01'], realities: ['preserved', 'original'], space: 'surface',
  localDatum: 'road datum', extentMeters: { x: 40, z: 40 }, status: 'BLOCKOUT', sources: ['test fixture'], ...extra,
});

// a package build that makes a 10 x 10 m floor and counts what it frees
function fakeBuild(log) {
  return async (ctx) => {
    const root = new THREE.Group();
    const collisionRoot = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
    floor.rotation.x = -Math.PI / 2;
    collisionRoot.add(floor);
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
    log.push(`build ${ctx.id} ${ctx.reality}`);
    return {
      root, collisionRoot, ground: [floor], colliders: [], navmesh: null,
      stats: () => measureObject(root),
      dispose: () => { log.push(`dispose ${ctx.id} ${ctx.reality}`); floor.geometry.dispose(); },
    };
  };
}

function memoryRegistry(packages) {
  const metas = {}, builders = {}, anchors = {};
  for (const [id, { m, build, rows = [] }] of Object.entries(packages)) {
    metas[`../worldMaps/${id}/meta.mjs`] = { default: m };
    builders[`../worldMaps/${id}/build.mjs`] = async () => ({ default: build });
    anchors[`../worldMaps/${id}/anchors.json`] = async () => rows;
  }
  return createMapRegistry({ metas, builders, anchors });
}

const rect = (cx, cz, half) => ({ kind: 'rect', minX: cx - half, maxX: cx + half, minZ: cz - half, maxZ: cz + half });

test('atlas frame: 64 cells of 250 m on a 2 x 2 km pilot around the fountain datum, +Z north and +X east', () => {
  assert.equal(ATLAS_FRAME.cellSize, 250);
  assert.equal(allCellIds().length, 64);
  assert.equal(new Set(allCellIds()).size, 64);
  assert.equal(ATLAS_FRAME.pilot.maxX - ATLAS_FRAME.pilot.minX, 2000);
  assert.equal(ATLAS_FRAME.pilot.maxZ - ATLAS_FRAME.pilot.minZ, 2000);
  assert.equal(cellIdAt(-1000, -1000), 'A1');
  assert.equal(cellIdAt(999, 999), 'H8');
  assert.equal(cellIdAt(1000, 1000), 'H8');
  assert.equal(cellIdAt(1001, 0), null);
  assert.equal(cellIdAt(0, 0), 'E5'); // the fountain sits on the corner of D4/E4/D5/E5; inner edges go east/north
  assert.deepEqual(cellBounds('E5'), { minX: 0, maxX: 250, minZ: 0, maxZ: 250 });
  assert.equal(cellNeighbors('A1').length, 3);
  assert.equal(cellNeighbors('D4').length, 8);
  assert.deepEqual(cellsOverlapping({ minX: -10, maxX: 10, minZ: -10, maxZ: 10 }).sort(), ['D4', 'D5', 'E4', 'E5']);
  const [fx, fz] = yawForward(90);
  assert.ok(Math.abs(fx - 1) < 1e-12 && Math.abs(fz) < 1e-12, 'yaw 90 faces +X (east), as rotation.y = PI / 2');
  const placement = { origin: [100, 5, -50], yawDeg: 90 };
  const world = localToWorld(placement, [0, 0, 10]);
  assert.deepEqual(world.map((v) => Math.round(v * 1e9) / 1e9), [110, 5, -50]);
  assert.deepEqual(worldToLocal(placement, world).map((v) => Math.round(v * 1e9) / 1e9), [0, 0, 10]);
  // localToWorld agrees with three.js placing a group at the origin with rotation.y = yaw
  const g = new THREE.Object3D(); g.position.set(100, 5, -50); g.rotation.y = Math.PI / 2; g.updateMatrixWorld(true);
  const v = new THREE.Vector3(3, 1, 7).applyMatrix4(g.matrixWorld);
  const w = localToWorld(placement, [3, 1, 7]);
  assert.ok(Math.abs(v.x - w[0]) < 1e-9 && Math.abs(v.y - w[1]) < 1e-9 && Math.abs(v.z - w[2]) < 1e-9);
});

test('package meta: the contract refuses ids, realities and fields the book does not allow', () => {
  assert.equal(validateMapMeta(meta('MAP02')).ok, true);
  assert.equal(validateMapMeta(meta('MAP46')).ok, false);
  assert.equal(validateMapMeta(meta('MAP02'), { folderName: 'MAP03' }).ok, false);
  assert.match(validateMapMeta(meta('MAP02', { questIds: ['Q1'] })).errors.join(), /not an M\/S\/D story id/);
  assert.match(validateMapMeta(meta('MAP20', { realities: ['unplaced', 'preserved'] })).errors.join(), /never paired/);
  assert.match(validateMapMeta(meta('MAP02', { quality: ['high'] })).errors.join(), /Low first/);
  assert.match(validateMapMeta(meta('MAP02', { sources: [] })).errors.join(), /sources/);
  assert.throws(() => defineMapMeta(meta('MAP02', { space: 'sky' })), /space must be one of/);
  const frozen = defineMapMeta(meta('MAP02'));
  assert.ok(Object.isFrozen(frozen));
  assert.deepEqual(frozen.quality, ['low']);
});

test('anchor manifest: the 19 fields of the book p.4 schema, per-state variants as separate rows, PROPOSED ids listed', () => {
  assert.deepEqual(ANCHOR_FIELDS, ['mapId', 'anchorId', 'existingOrProposed', 'questIds', 'reality', 'position', 'rotation',
    'boundingBoxMeters', 'approachWidth', 'clearanceHeight', 'colliderId', 'navmeshRegion', 'visibilityCondition',
    'prerequisite', 'checkpointId', 'exitId', 'evidenceEvent', 'sourceRevision', 'testStatus']);
  const row = { ...blankAnchorRow('MAP02', 'M01_SPAWN'), existingOrProposed: 'EXISTING', questIds: ['M01'], position: [0, 0, 0],
    rotation: [0, 0, 0], sourceRevision: 'NPC_PHASE46_OPENING_REGION.json @ main f1175d57', testStatus: 'UNTESTED' };
  const destroyed = { ...row, variant: 'destroyed' };
  const proposed = { ...blankAnchorRow('MAP02', 'MAP02_LAYBY_EDGE'), sourceRevision: 'MAP02 survey' };
  const ok = validateAnchorManifest([row, destroyed, proposed], { mapId: 'MAP02', knownExistingIds: new Set(['M01_SPAWN']) });
  assert.equal(ok.ok, true, ok.errors.join('\n'));
  assert.deepEqual(ok.proposed, ['MAP02_LAYBY_EDGE']);
  const dup = validateAnchorManifest([row, { ...row }], { mapId: 'MAP02' });
  assert.match(dup.errors.join(), /duplicate row/);
  const missing = { ...row }; delete missing.exitId;
  assert.match(validateAnchorManifest([missing]).errors.join(), /missing exitId/);
  assert.match(validateAnchorManifest([{ ...row, position: null }]).errors.join(), /only while UNSURVEYED/);
  assert.match(validateAnchorManifest([{ ...row, anchorId: 'NOT_IN_SOURCES' }], { knownExistingIds: new Set(['M01_SPAWN']) }).errors.join(), /mark it PROPOSED/);
  assert.match(validateAnchorManifest([{ ...row, extra: 1 }]).errors.join(), /unknown fields extra/);
  assert.match(validateAnchorManifest([{ ...row, mapId: 'MAP03' }], { mapId: 'MAP02' }).errors.join(), /is not MAP02/);
  const at = anchorWorldPosition({ position: [0, 0, 10] }, { origin: [5, 0, 5], yawDeg: 0 });
  assert.deepEqual(at, [5, 0, 15]);
  assert.equal(anchorsForReality([row, { ...row, reality: 'shared', anchorId: 'X' }, { ...row, reality: 'original', anchorId: 'Y' }], 'preserved').length, 2);
});

test('registry: package folders register from a scan, broken ones are reported and left out, the others still load', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'world-maps-'));
  try {
    const write = (id, files) => {
      mkdirSync(join(dir, id));
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, id, name), text);
    };
    const metaText = (id) => `export default ${JSON.stringify(meta(id))};\n`;
    const buildText = 'export default async function build(ctx) { const g = new ctx.THREE.Group(); const c = new ctx.THREE.Group();'
      + ' const f = new ctx.THREE.Mesh(new ctx.THREE.PlaneGeometry(4, 4), new ctx.THREE.MeshBasicMaterial()); c.add(f);'
      + ' return { root: g, collisionRoot: c, ground: [f], colliders: [], navmesh: null, stats: () => ({}), dispose() {} }; }\n';
    write('MAP02', { 'meta.mjs': metaText('MAP02'), 'build.mjs': buildText, 'anchors.json': '[]' });
    write('MAP05', { 'meta.mjs': metaText('MAP05'), 'build.mjs': buildText }); // no anchors.json
    write('MAP21', { 'meta.mjs': metaText('MAP22'), 'build.mjs': buildText, 'anchors.json': '[]' }); // wrong folder
    write('notes', { 'readme.txt': 'not a package' });
    const scanned = await scanMapPackageFolders(dir);
    assert.equal(Object.keys(scanned.metas).length, 3);
    const registry = createMapRegistry(scanned);
    assert.deepEqual(registry.ids(), ['MAP02']);
    const problems = registry.problems();
    assert.ok(problems.some((p) => p.id === 'MAP05' && p.errors.includes('missing anchors.json')));
    assert.ok(problems.some((p) => p.id === 'MAP21' && p.errors.some((e) => /folder MAP21 holds meta id MAP22/.test(e))));
    const build = await registry.loadBuilder('MAP02');
    const instance = await build({ THREE });
    assert.equal(validatePackageInstance(instance).ok, true);
    assert.deepEqual(await registry.loadAnchors('MAP02'), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(packageFolderOf('../worldMaps/MAP07/meta.mjs'), 'MAP07');
  assert.equal(packageFolderOf('C:\\x\\worldMaps\\MAP07\\build.mjs'), 'MAP07');
  // the real folder scans too (whatever packages it holds must be valid)
  const real = await loadMapRegistryFromFolder();
  assert.deepEqual(real.problems(), []);
});

test('the browser registry finds packages by import glob only: no shared registry line to edit', () => {
  const glob = readFileSync(new URL('../../../src/components/game3d/worldAtlas/mapPackages.glob.js', import.meta.url), 'utf8');
  assert.match(glob, /import\.meta\.glob\('\.\.\/worldMaps\/MAP\*\/meta\.mjs', \{ eager: true \}\)/);
  assert.match(glob, /import\.meta\.glob\('\.\.\/worldMaps\/MAP\*\/build\.mjs'\)/);
  assert.match(glob, /import\.meta\.glob\('\.\.\/worldMaps\/MAP\*\/anchors\.json', \{ import: 'default' \}\)/);
  assert.doesNotMatch(glob, /MAP\d\d/, 'no package id is written into the shared file');
});

test('package instance: render, collision and navigation stay separate trees', () => {
  const root = new THREE.Group(), collisionRoot = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  collisionRoot.add(floor);
  const good = { root, collisionRoot, ground: [floor], colliders: [], navmesh: null, stats: () => ({}), dispose() {} };
  assert.equal(validatePackageInstance(good).ok, true);
  root.add(collisionRoot);
  assert.match(validatePackageInstance(good).errors.join(), /separate trees/);
  assert.match(validatePackageInstance({ ...good, ground: [] }).errors.join(), /at least one walkable mesh/);
  const counted = new THREE.Group();
  counted.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), 5);
  counted.add(inst);
  assert.deepEqual(measureObject(counted), { triangles: 12 + 10, drawCalls: 2, materials: 2, textures: 0 });
});

function streamingWorld(log) {
  const atlas = createWorldAtlas({
    packages: {
      MAP02: { status: 'PROPOSED', realities: ['preserved'], space: 'surface', placement: { origin: [0, 0, 0], yawDeg: 0 }, footprint: rect(0, 0, 50) },
      MAP03: { status: 'PROPOSED', realities: ['preserved'], space: 'surface', placement: { origin: [800, 0, 0], yawDeg: 0 }, footprint: rect(800, 0, 20) },
      MAP04: { status: 'PROPOSED', realities: ['original'], space: 'surface', placement: { origin: [0, 0, 0], yawDeg: 0 }, footprint: rect(0, 0, 90) },
      MAP08: { status: 'PROPOSED', realities: ['preserved', 'original'], space: 'surface', overlapAllowed: true, placement: { origin: [-900, 0, 0], yawDeg: 0 }, footprint: rect(-900, 0, 21) },
      MAP20: { status: 'UNPLACED', realities: ['unplaced'], space: 'isolated', placement: null, footprint: null },
    },
  });
  const registry = memoryRegistry({
    MAP02: { m: meta('MAP02', { realities: ['preserved'] }), build: fakeBuild(log) },
    MAP03: { m: meta('MAP03', { realities: ['preserved'] }), build: fakeBuild(log) },
    MAP04: { m: meta('MAP04', { realities: ['original'] }), build: fakeBuild(log) },
    MAP08: { m: meta('MAP08', { overlap: true }), build: fakeBuild(log) },
  });
  const drawn = new Set();
  const streamer = createWorldStreamer({
    atlas, registry, makeContext: () => ({ THREE }),
    attach: (e) => { drawn.add(e.key); log.push(`attach ${e.id} ${e.reality}`); },
    detach: (e) => { drawn.delete(e.key); log.push(`detach ${e.id} ${e.reality}`); },
  });
  return { atlas, registry, streamer, drawn };
}

test('streaming: nearby packages of the active reality build and attach; far ones never load; walking away releases them', async () => {
  const log = [];
  const { streamer, drawn } = streamingWorld(log);
  streamer.update({ x: 0, z: 0 });
  await streamer.settle();
  assert.deepEqual([...drawn], ['MAP02|preserved'], 'MAP04 is original-only, MAP03 is 780 m away');
  assert.equal(log.filter((l) => l.startsWith('build')).length, 1);
  streamer.update({ x: 560, z: 0 }); // 490 m from MAP02 (beyond release), 220 m from MAP03 (inside prefetch)
  await streamer.settle();
  assert.deepEqual(streamer.snapshot().map((s) => `${s.id}:${s.state}`), ['MAP03:ready']);
  assert.ok(log.includes('dispose MAP02 preserved'));
  streamer.update({ x: 600, z: 0 }); // 180 m: inside the 200 m activation
  assert.deepEqual([...drawn], ['MAP03|preserved']);
});

test('streaming: the package under the player is never released, however far the reported position jumps', async () => {
  const log = [];
  const { streamer } = streamingWorld(log);
  streamer.update({ x: 0, z: 0, floorPackageId: 'MAP02' });
  await streamer.settle();
  streamer.update({ x: 900, z: 900, floorPackageId: 'MAP02' });
  assert.deepEqual(streamer.snapshot().map((s) => `${s.id}:${s.state}`), ['MAP02:active']);
  streamer.update({ x: 900, z: 900, floorPackageId: null });
  assert.deepEqual(streamer.snapshot(), []);
});

test('transfer: the destination builds first, commit waits for ready and safe, then only the new reality is drawn and the old one is disposed', async () => {
  const log = [];
  const { streamer, drawn } = streamingWorld(log);
  streamer.update({ x: 0, z: 0, floorPackageId: 'MAP02' });
  await streamer.settle();
  let safe = false;
  const moved = [];
  const handle = streamer.beginTransfer({ toReality: 'original', at: { x: 0, z: 10 }, isSafe: () => safe, onCommitted: (e) => moved.push(e) });
  assert.equal(handle.state, 'preloading');
  assert.equal(handle.commit(), false, 'nothing switches before the destination is built');
  assert.deepEqual(handle.ids, ['MAP04']);
  streamer.update({ x: 0, z: 0, floorPackageId: 'MAP02' }); // a frame while it builds: the preload is kept, not drawn
  await handle.ready;
  assert.equal(handle.state, 'ready');
  assert.deepEqual([...drawn], ['MAP02|preserved'], 'the old floor stays until the commit');
  assert.equal(handle.commit(), false, 'not while the host says it is unsafe');
  safe = true;
  assert.equal(handle.commit(), true);
  assert.equal(streamer.activeReality, 'original');
  assert.deepEqual([...drawn], ['MAP04|original']);
  assert.deepEqual(moved, [{ from: 'preserved', to: 'original', at: { x: 0, z: 10 } }]);
  assert.ok(log.indexOf('attach MAP04 original') < log.indexOf('dispose MAP02 preserved'), 'disposed after the commit');
  assert.ok(log.includes('dispose MAP02 preserved'));
  assert.ok(streamer.snapshot().every((s) => s.reality === 'original'));
});

test('transfer: a destination that fails to build changes nothing; a destination with nothing to stand on is refused', async () => {
  const log = [];
  const atlas = createWorldAtlas({ packages: {
    MAP02: { status: 'PROPOSED', realities: ['preserved'], space: 'surface', placement: { origin: [0, 0, 0], yawDeg: 0 }, footprint: rect(0, 0, 50) },
    MAP04: { status: 'PROPOSED', realities: ['original'], space: 'surface', placement: { origin: [0, 0, 0], yawDeg: 0 }, footprint: rect(0, 0, 90) },
  } });
  const errors = [];
  const registry = memoryRegistry({
    MAP02: { m: meta('MAP02', { realities: ['preserved'] }), build: fakeBuild(log) },
    MAP04: { m: meta('MAP04', { realities: ['original'] }), build: async () => { throw new Error('collider bake failed'); } },
  });
  const drawn = new Set();
  const streamer = createWorldStreamer({ atlas, registry, makeContext: () => ({ THREE }), onError: (e) => errors.push(e),
    attach: (e) => drawn.add(e.key), detach: (e) => drawn.delete(e.key) });
  streamer.update({ x: 0, z: 0, floorPackageId: 'MAP02' });
  await streamer.settle();
  const handle = streamer.beginTransfer({ toReality: 'original', at: { x: 0, z: 0 } });
  await handle.ready;
  assert.equal(handle.state, 'failed');
  assert.match(String(handle.error.message), /collider bake failed/);
  assert.equal(handle.commit(), false);
  assert.equal(streamer.activeReality, 'preserved');
  assert.deepEqual([...drawn], ['MAP02|preserved']);
  assert.equal(errors.length, 1);
  handle.cancel();
  const empty = streamer.beginTransfer({ toReality: 'original', at: { x: 5000, z: 5000 } });
  await empty.ready;
  assert.equal(empty.state, 'failed');
  assert.match(String(empty.error.message), /nothing of original to stand on/);
  assert.throws(() => streamer.beginTransfer({ toReality: 'unplaced', at: { x: 0, z: 0 } }), /cannot transfer/);
});

test('overlap: only a package the atlas and its meta both allow may draw a second reality, and only while in overlap', async () => {
  const log = [];
  const { streamer, drawn } = streamingWorld(log);
  assert.throws(() => streamer.enterOverlap('MAP02', 'original'), /does not allow/);
  streamer.update({ x: -900, z: 0, floorPackageId: 'MAP08' });
  await streamer.settle();
  await streamer.enterOverlap('MAP08', 'original');
  assert.deepEqual([...drawn].sort(), ['MAP08|original', 'MAP08|preserved']);
  streamer.update({ x: -900, z: 0, floorPackageId: 'MAP08' });
  assert.equal(drawn.size, 2, 'the overlap survives a frame');
  streamer.exitOverlap();
  assert.deepEqual([...drawn], ['MAP08|preserved']);
  assert.ok(log.includes('dispose MAP08 original'));
});

test('material library: shared materials are ref counted, freed on the last release, and start on the palette (never black)', async () => {
  let resolveLoad;
  const lib = createMaterialLibrary(THREE, { loadTexture: () => new Promise((r) => { resolveLoad = r; }) });
  const a = lib.acquire('atlas');
  const b = lib.acquire('atlas');
  assert.equal(a, b);
  assert.equal(lib.refs('atlas'), 2);
  assert.ok(a.map?.isDataTexture, 'the 8 x 8 palette until the PNG arrives');
  assert.equal(a.map.image.width, 8);
  const png = new THREE.Texture();
  await new Promise((r) => setTimeout(r, 0)); // the load starts on the next microtask
  resolveLoad(png);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(a.map, png);
  assert.equal(lib.atlasStatus().status, 'loaded');
  let freed = 0;
  a.addEventListener('dispose', () => { freed += 1; });
  png.addEventListener('dispose', () => { freed += 10; });
  lib.release('atlas');
  assert.equal(freed, 0);
  lib.release('atlas');
  assert.equal(freed, 11, 'material and atlas texture freed with the last user');
  const terrain = lib.acquire('terrain');
  assert.equal(terrain.vertexColors, true);
  assert.equal(terrain.flatShading, true);
  assert.equal(lib.acquire('collision').visible, false);
  assert.throws(() => lib.acquire('glow'), /no kind glow/);
  lib.dispose();
  const failing = createMaterialLibrary(THREE, { loadTexture: async () => { throw new Error('404'); } });
  const m = failing.acquire('atlas-double');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(failing.atlasStatus().status, 'failed');
  assert.ok(m.map?.isDataTexture, 'a missing atlas keeps the palette colours');
  assert.equal(m.side, THREE.DoubleSide);
});

test('biome atlas: 64 unique slots inside their gutters, every surface the book names has a slot, one debug slot', () => {
  assert.equal(BIOME_SLOTS.length, 64);
  assert.equal(new Set(BIOME_SLOTS.map((s) => s.id)).size, 64);
  for (const s of BIOME_SLOTS) {
    const uv = slotUV(s.id);
    assert.ok(uv.u0 > 0 && uv.u1 < 1 && uv.v0 > 0 && uv.v1 < 1 && uv.u0 < uv.u1 && uv.v0 < uv.v1, s.id);
    const px = BIOME_ATLAS.size;
    assert.ok(Math.abs((uv.u1 - uv.u0) * px - 112) < 1e-9, 'a 128 px slot keeps 112 px inside an 8 px gutter');
    if (s.id !== 'debug_missing') assert.ok(s.maps.length > 0, `${s.id} is named by a map prompt`);
  }
  assert.equal(biomeSlot('debug_missing').maps.length, 0);
  // every map prompt with a material list gets slots (MAP20 is a neutral untextured test; MAP45 adds no decoration)
  for (let n = 1; n <= 45; n += 1) {
    const id = `MAP${String(n).padStart(2, '0')}`;
    if (id === 'MAP20' || id === 'MAP45') assert.equal(slotsForMap(id).length, 0, id);
    else assert.ok(slotsForMap(id).length > 0, `${id} has no atlas slot`);
  }
  assert.throws(() => biomeSlot('marble'), /ask the MAP01 owner/);
  const pal = paletteBytes();
  assert.equal(pal.length, 64 * 4);
  // palette row 0 of the atlas (top) is the last data row (DataTexture rows run bottom-up)
  const soil = biomeSlot('soil_ochre');
  const o = ((BIOME_ATLAS.rows - 1 - soil.row) * 8 + soil.column) * 4;
  assert.deepEqual([...pal.slice(o, o + 3)], [0xa8, 0x83, 0x4e]);
});

test('world atlas: footprints, distances and unplaced packages', () => {
  assert.equal(distanceToFootprint(rect(0, 0, 10), 5, 5), 0);
  assert.equal(distanceToFootprint(rect(0, 0, 10), 13, 14), 5);
  const tri = { kind: 'polygon', points: [[0, 0], [10, 0], [0, 10]] };
  assert.equal(distanceToFootprint(tri, 1, 1), 0);
  assert.ok(Math.abs(distanceToFootprint(tri, -3, 5) - 3) < 1e-9);
  assert.throws(() => createWorldAtlas({ packages: { MAP20: { status: 'UNPLACED', realities: ['unplaced'], placement: { origin: [0, 0, 0], yawDeg: 0 }, footprint: null } } }), /no placement/);
  assert.throws(() => createWorldAtlas({ packages: { MAP02: { status: 'PROPOSED', realities: ['unplaced'], placement: { origin: [0, 0, 0], yawDeg: 0 }, footprint: rect(0, 0, 5) } } }), /cannot be placed/);
  const atlas = createWorldAtlas({ packages: {
    MAP02: { status: 'PROPOSED', realities: ['preserved'], placement: { origin: [0, 0, 0], yawDeg: 0 }, footprint: rect(0, 0, 10) },
    MAP20: { status: 'UNPLACED', realities: ['unplaced'], placement: null, footprint: null },
  } });
  assert.equal(atlas.isPlaced('MAP20'), false);
  assert.deepEqual(atlas.packagesAround(0, 0, 1e9).map((p) => p.id), ['MAP02']);
  assert.deepEqual(atlas.packagesAround(0, 0, 1e9, 'original'), []);
});
