// Every tree on the atlas map is one of the owner's Biome Trees Studio trees (owner, 2026-12-05: "replace all the trees
// on the map with these. These already have all the logic built into it. Long distance, reduce poly. As you get
// close, the poly count goes up").
//
// The trees are the owner's page as written (owner/ownerBiomeTrees.mjs, tools/owner-monsters): three dead desert
// trees, three forest trees and three winter trees, each with its own LOD0 (<= 1,000 triangles), LOD1 and LOD2. Here:
//  - where: every place the map had a tree (the low-poly forest's 5,701, the botanical review's 294 and the 24 trees
//    it set at the map sites) gets one, of the biome under it (desert and steppe: the dead desert trees; snow and
//    ground: the winter trees; everywhere else, green alpine slopes too: the forest trees) and one of its three versions (by place,
//    so the same spot always has the same tree). The old tree models are hidden; their trunk colliders stay, so
//    walking and blocking do not change.
//  - the page's own distance bands, with its hysteresis: LOD0 to 40 m (back at 34), LOD1 to 155 m (back at 142),
//    LOD2 to 305 m (back at 285), not drawn beyond.
//  - drawn as instanced batches: each tree and level is baked once per material, and each batch holds the trees at
//    that level now. 62 draw calls for every tree on the map, whatever the count; the levels are re-sorted when the
//    player has moved a few metres.
//  - the page's wind sway runs from its own uniforms (on the WebGL renderer; WebGPU draws the trees still).
import { createOwnerBiomeTrees } from './owner/ownerBiomeTrees.mjs';
import { biomeAt } from '../landscaping/atlasBiomeLandscape.mjs';

export const BIOME_TREES = Object.freeze({
  bands: Object.freeze({ toLod1: 40, fromLod1: 34, toLod2: 155, fromLod2: 142, toCull: 305, fromCull: 285 }),
  cell: 64, // m: the grid the trees are looked up in
  moveStep: 5, // m the player moves before the levels are sorted again
  scale: Object.freeze({ desert: [0.9, 1.3], forest: [1.05, 1.5], winter: [1.05, 1.45] }), // x the old tree's size (0.75-1.3)
});

/** The tree kind for a biome name (landscaping/atlasBiomeLandscape.mjs biomeAt). */
export function treeBiomeFor(biome) {
  if (biome === 'desert' || biome === 'steppe') return 'desert';
  if (biome === 'snow') return 'winter'; // (green alpine slopes above 34 m keep forest trees: only snow ground is winter)
  return 'forest';
}

/** A number in [0, 1) from a place (the same place, the same number). */
export function placeHash(x, z, salt = 0) {
  let h = Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The page's hysteresis: the next level (3 = not drawn) for a tree at `lod` now and `dist` metres away. */
export function nextTreeLod(lod, dist, b = BIOME_TREES.bands) {
  if (lod === 0) return dist > b.toLod1 ? nextTreeLod(1, dist, b) : 0;
  if (lod === 1) { if (dist < b.fromLod1) return 0; return dist > b.toLod2 ? nextTreeLod(2, dist, b) : 1; }
  if (lod === 2) { if (dist < b.fromLod2) return nextTreeLod(1, dist, b); return dist > b.toCull ? 3 : 2; }
  return dist < b.fromCull ? nextTreeLod(2, dist, b) : 3;
}

/** A group's meshes baked per material, in the group's own space: [{ material, geometry }]. */
function bakeTree(THREE, group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map();
  group.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  const out = [];
  for (const [material, parts] of byMat) {
    const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    const col = material.vertexColors ? new Float32Array(total * 3) : null;
    let at = 0;
    for (const g of parts) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, at * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, at * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, at * 2);
      if (col) {
        if (g.attributes.color && g.attributes.color.itemSize === 3) col.set(g.attributes.color.array, at * 3);
        else col.fill(1, at * 3, (at + n) * 3);
      }
      at += n;
      g.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geometry.computeBoundingSphere();
    out.push({ material, geometry });
  }
  return out;
}

/**
 * The tree places of the built atlas: [{ x, y, z, rot, source }]. `world`: the atlas world (lowPolyForest,
 * botanicalReview, landmarksGroup). Also returns what to hide.
 */
export function collectAtlasTreePlaces(THREE, world) {
  const places = [], hide = [];
  // each old tree's size against the middle size of its kind: the new tree keeps it (big trees stay big)
  const median = (list) => { const v = list.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 1; };
  const rel = (s, mid) => (Number.isFinite(s) && mid > 0 ? Math.max(0.75, Math.min(1.3, s / mid)) : 1);
  const forestMid = {};
  for (const t of world.lowPolyForest?.trees || []) (forestMid[t.species] ||= []).push(t.s);
  for (const k of Object.keys(forestMid)) forestMid[k] = median(forestMid[k]);
  const botanicalMid = median((world.botanicalReview?.treePoints || []).map((t) => t.s));
  for (const t of world.lowPolyForest?.trees || []) places.push({ x: t.x, y: t.y, z: t.z, rot: t.rot || 0, rel: rel(t.s, forestMid[t.species]), source: 'forest' });
  if (world.lowPolyForest?.root) hide.push(world.lowPolyForest.root);
  for (const t of world.botanicalReview?.treePoints || []) places.push({ x: t.x, y: t.y, z: t.z, rot: t.rot || 0, rel: rel(t.s, botanicalMid), source: 'botanical' });
  const botanicalRoot = world.root?.getObjectByName?.('Stage01 botanical atlas trees');
  if (botanicalRoot) hide.push(botanicalRoot);
  const at = new THREE.Vector3();
  world.root?.updateMatrixWorld?.(true);
  world.landmarksGroup?.traverse?.((o) => {
    if (o.name !== 'owner-botanical-authored-tree') return;
    o.getWorldPosition(at);
    places.push({ x: at.x, y: at.y, z: at.z, rot: 0, rel: 1, source: 'site' });
    hide.push(o);
  });
  return { places, hide };
}

export function installAtlasBiomeTrees(THREE, world, { document = globalThis.document, cfg = BIOME_TREES } = {}) {
  const { places, hide } = collectAtlasTreePlaces(THREE, world);
  if (!places.length) return { skipped: 'no-tree-places', trees: 0 };
  const kit = createOwnerBiomeTrees(THREE, { createCanvas: () => document.createElement('canvas') });
  const root = new THREE.Group();
  root.name = 'atlas-biome-trees';
  // one baked model per tree, level and material
  const KINDS = [];
  for (const biome of ['desert', 'forest', 'winter']) for (let v = 0; v < 3; v++) KINDS.push({ biome, v });
  const kindIndex = (biome, v) => KINDS.findIndex((k) => k.biome === biome && k.v === v);
  // the trees
  const n = places.length;
  const kindOf = new Uint8Array(n), lodOf = new Uint8Array(n).fill(3);
  const matrices = new Float32Array(n * 16);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const perKind = new Array(KINDS.length).fill(0);
  const counts = { desert: 0, forest: 0, winter: 0 };
  places.forEach((t, i) => {
    const biome = treeBiomeFor(biomeAt(t.x, t.z, t.y));
    const v = Math.min(2, Math.floor(placeHash(t.x, t.z, 1) * 3));
    const k = kindIndex(biome, v);
    kindOf[i] = k; perKind[k]++; counts[biome]++;
    const [lo, hi] = cfg.scale[biome];
    // the middle of the biome's size range, times the old tree's own size (with a little of the place's own)
    const sc = ((lo + hi) / 2) * (t.rel ?? 1) * (0.94 + 0.12 * placeHash(t.x, t.z, 2));
    const rot = t.rot || placeHash(t.x, t.z, 3) * Math.PI * 2;
    m.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(up, rot), s.set(sc, sc, sc));
    m.toArray(matrices, i * 16);
  });
  // a batch per (kind, level, material), sized for every tree of that kind
  const batches = []; // [kind][lod] -> [InstancedMesh]
  let triangles = [0, 0, 0];
  KINDS.forEach((kind, k) => {
    batches[k] = [];
    for (let lod = 0; lod < 3; lod++) {
      const parts = perKind[k] ? bakeTree(THREE, kit.build(kind.biome, kind.v, lod)) : [];
      batches[k][lod] = parts.map(({ material, geometry }) => {
        triangles[lod] += geometry.attributes.position.count / 3;
        const mesh = new THREE.InstancedMesh(geometry, material, perKind[k]);
        mesh.name = `biome-tree-${kind.biome}-v${kind.v + 1}-lod${lod}`;
        mesh.count = 0;
        mesh.frustumCulled = false; // the batch spans the player's surroundings: three's per-batch sphere would be stale
        mesh.castShadow = false; mesh.receiveShadow = true;
        mesh.raycast = () => {}; // trees are never ground or camera colliders (their trunk proxies are)
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        root.add(mesh);
        return mesh;
      });
    }
  });
  triangles = triangles.map((t) => Math.round(t));
  // the trees looked up by grid cell
  const cells = new Map();
  const cellKey = (cx, cz) => cx + ',' + cz;
  places.forEach((t, i) => {
    const key = cellKey(Math.floor(t.x / cfg.cell), Math.floor(t.z / cfg.cell));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  });
  for (const o of hide) o.visible = false;
  world.root.add(root);

  let last = null;
  const near = [];
  const tierCounts = [0, 0, 0, 0];
  function update(position, force = false) {
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return false;
    if (!force && last && Math.hypot(position.x - last.x, position.z - last.z) < cfg.moveStep) return false;
    // trees that were drawn but are now out of the scanned square are not drawn
    const reach = cfg.bands.toCull + cfg.cell;
    const c0x = Math.floor((position.x - reach) / cfg.cell), c1x = Math.floor((position.x + reach) / cfg.cell);
    const c0z = Math.floor((position.z - reach) / cfg.cell), c1z = Math.floor((position.z + reach) / cfg.cell);
    if (last) for (const i of near) {
      const t = places[i];
      const cx = Math.floor(t.x / cfg.cell), cz = Math.floor(t.z / cfg.cell);
      if (cx < c0x || cx > c1x || cz < c0z || cz > c1z) lodOf[i] = 3;
    }
    last = { x: position.x, z: position.z };
    near.length = 0;
    for (const list of batches) for (const lodList of list) for (const mesh of lodList) mesh.count = 0;
    tierCounts.fill(0);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const list = cells.get(cellKey(cx, cz));
      if (!list) continue;
      for (const i of list) {
        const t = places[i];
        const lod = nextTreeLod(lodOf[i], Math.hypot(t.x - position.x, (t.y - (position.y ?? t.y)) * 0.5, t.z - position.z), cfg.bands);
        lodOf[i] = lod;
        near.push(i);
        tierCounts[lod]++;
        if (lod === 3) continue;
        for (const mesh of batches[kindOf[i]][lod]) {
          mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), mesh.count * 16);
          mesh.count++;
        }
      }
    }
    for (const list of batches) for (const lodList of list) for (const mesh of lodList) if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    return true;
  }

  return {
    root, trees: n, counts, kinds: KINDS.length, triangles,
    draws: batches.reduce((a, list) => a + list.reduce((b, l) => b + l.length, 0), 0),
    get tiers() { return tierCounts.slice(); },
    update,
    /** The page's wind time (seconds). */
    tick(elapsed) { kit.windUniforms.uTime.value = elapsed; },
    lodOf: (i) => lodOf[i],
    places,
    dispose() {
      root.removeFromParent();
      root.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose?.(); } });
      for (const mat of kit.materials) { for (const key of ['map', 'bumpMap']) mat[key]?.dispose?.(); mat.dispose(); }
      for (const o of hide) o.visible = true;
    },
  };
}
