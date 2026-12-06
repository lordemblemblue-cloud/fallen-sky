// Fewer triangles for a skinned monster mesh (owner, 2026-12-05 21:17, of the atlas's crazed ogres: "if you can reduce
// their poly count as well").
//
// Quadric-error edge collapse (Garland & Heckbert) done as half-edge collapses: a vertex is folded into one of its
// neighbours and no new vertex is ever made, so every vertex that is left keeps its own position, normal, uv, skin
// indices, skin weights and morph targets. The skinning, the animation clips and the materials are therefore the same
// as the file's; only the shape is coarser.
//
// Kept as they are:
//  - seams: a position shared by several vertices (a uv seam, a hard normal edge, a material boundary) is never folded
//    away, so textures do not tear and the material groups keep their edges;
//  - open borders (an edge of a single triangle), so holes do not grow;
//  - a fold that would turn a triangle over, squash it flat, or join two sheets at a vertex (the link condition).
// Folding between vertices driven by different bones costs more (SKIN_COST), so joints keep their rings of vertices.
//
// No three.js import: it works on any BufferGeometry (indexed or not) and replaces its index and attributes in place.
// Run once on a loaded model before it is cloned: clones share the geometry.

const SKIN_COST = 4; // weight of a skin-weight difference, in units of the folded edge's squared length
const MIN_NORMAL_DOT = 0.25; // a triangle may turn by at most ~75 degrees in one fold
const MIN_AREA_RATIO = 0.02; // and must keep a little of its area

/**
 * Simplify `geometry` in place to about `ratio` of its triangles (never below `minTriangles`).
 * Returns { before, after } triangle counts; unchanged geometry when there is nothing to gain.
 */
export function simplifySkinnedGeometry(geometry, { ratio = 0.5, minTriangles = 0 } = {}) {
  const position = geometry?.attributes?.position;
  if (!position || position.isInterleavedBufferAttribute) return { before: 0, after: 0, skipped: 'no plain position' };
  for (const a of Object.values(geometry.attributes)) {
    if (a.isInterleavedBufferAttribute) return { before: 0, after: 0, skipped: 'interleaved attributes' };
  }
  const weld = weldVertices(geometry);
  const triCount = weld.index.length / 3;
  const target = Math.max(Math.floor(minTriangles), Math.floor(triCount * Math.min(1, Math.max(0.02, ratio))));
  if (triCount < 8 || target >= triCount) return { before: triCount, after: triCount, skipped: 'nothing to gain' };

  const result = collapse(weld, target);
  writeBack(geometry, weld, result);
  return { before: triCount, after: result.live };
}

/** Simplify every skinned or plain mesh under `root` once (shared geometries once). Returns summed counts. */
export function simplifyModelMeshes(root, options = {}) {
  const seen = new Set();
  let before = 0, after = 0, meshes = 0;
  root?.traverse?.((node) => {
    if (!node.isMesh || node.isInstancedMesh || !node.geometry || seen.has(node.geometry)) return;
    seen.add(node.geometry);
    const r = simplifySkinnedGeometry(node.geometry, options);
    before += r.before; after += r.after;
    if (r.after < r.before) meshes++;
  });
  return { meshes, before, after };
}

// ------------------------------------------------------------------------------------------------ welding

/**
 * One vertex per distinct set of attribute values (the FBX loader gives three vertices per triangle). Returns
 * { index, source (welded vertex -> original vertex), pos, skinIndex, skinWeight, groupOf (per triangle) }.
 */
function weldVertices(geometry) {
  const position = geometry.attributes.position;
  const names = Object.keys(geometry.attributes);
  const attrs = names.map((n) => geometry.attributes[n]);
  const morphs = Object.values(geometry.morphAttributes || {}).flat();
  const count = position.count;
  const original = geometry.index ? Array.from(geometry.index.array).slice(0, geometry.index.count) : null;
  const indexCount = original ? original.length : count;
  const key = (v) => {
    let s = '';
    for (const a of attrs) for (let k = 0; k < a.itemSize; k++) s += Math.round(a.array[v * a.itemSize + k] * 1e5) + ',';
    for (const a of morphs) for (let k = 0; k < a.itemSize; k++) s += Math.round(a.array[v * a.itemSize + k] * 1e5) + ',';
    return s;
  };
  const map = new Map();
  const source = [];
  const remap = new Int32Array(count).fill(-1);
  for (let v = 0; v < count; v++) {
    const k = key(v);
    let id = map.get(k);
    if (id === undefined) { id = source.length; map.set(k, id); source.push(v); }
    remap[v] = id;
  }
  const index = new Uint32Array(indexCount - (indexCount % 3));
  for (let i = 0; i < index.length; i++) index[i] = remap[original ? original[i] : i];
  // material group of each triangle (groups count index entries, or vertices when not indexed: the same numbers)
  const groupOf = new Int32Array(index.length / 3);
  for (const g of geometry.groups || []) {
    const first = Math.floor(g.start / 3), last = Math.min(groupOf.length, Math.floor((g.start + g.count) / 3));
    for (let t = first; t < last; t++) groupOf[t] = g.materialIndex ?? 0;
  }
  const V = source.length;
  const pos = new Float64Array(V * 3);
  for (let v = 0; v < V; v++) for (let k = 0; k < 3; k++) pos[v * 3 + k] = position.array[source[v] * 3 + k];
  const si = geometry.attributes.skinIndex, sw = geometry.attributes.skinWeight;
  return {
    index, source, pos, groupOf, V,
    skinIndex: si ? (v) => [0, 1, 2, 3].map((k) => si.array[source[v] * si.itemSize + k]) : null,
    skinWeight: sw ? (v) => [0, 1, 2, 3].map((k) => sw.array[source[v] * sw.itemSize + k]) : null,
  };
}

// ------------------------------------------------------------------------------------------------ the folds

function collapse(weld, target) {
  const { index, pos, V } = weld;
  const T = index.length / 3;
  const tri = index; // edited in place
  const triAlive = new Uint8Array(T).fill(1);
  const trisOf = Array.from({ length: V }, () => []);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) trisOf[tri[t * 3 + k]].push(t);

  // locked vertices: seams (a position shared by several vertices), open borders, vertices of two material groups
  const locked = new Uint8Array(V);
  const posKey = (v) => `${Math.round(pos[v * 3] * 1e4)},${Math.round(pos[v * 3 + 1] * 1e4)},${Math.round(pos[v * 3 + 2] * 1e4)}`;
  const byPos = new Map();
  for (let v = 0; v < V; v++) { const k = posKey(v); byPos.set(k, (byPos.get(k) || 0) + 1); }
  for (let v = 0; v < V; v++) if (byPos.get(posKey(v)) > 1) locked[v] = 1;
  const edgeUse = new Map();
  const ek = (a, b) => (a < b ? a * V + b : b * V + a);
  for (let t = 0; t < T; t++) {
    for (let k = 0; k < 3; k++) {
      const e = ek(tri[t * 3 + k], tri[t * 3 + ((k + 1) % 3)]);
      edgeUse.set(e, (edgeUse.get(e) || 0) + 1);
    }
  }
  for (const [e, n] of edgeUse) if (n !== 2) { locked[Math.floor(e / V)] = 1; locked[e % V] = 1; }
  for (let v = 0; v < V; v++) {
    const g = weld.groupOf[trisOf[v][0]];
    if (trisOf[v].some((t) => weld.groupOf[t] !== g)) locked[v] = 1;
  }

  // quadrics, 10 numbers each (symmetric 4x4)
  const Q = new Float64Array(V * 10);
  for (let t = 0; t < T; t++) {
    const p = planeOf(pos, tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
    if (!p) continue;
    const [a, b, c, d, area] = p;
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) { const o = tri[t * 3 + k] * 10; for (let j = 0; j < 10; j++) Q[o + j] += q[j] * area; }
  }
  const skinOf = weld.skinWeight && weld.skinIndex ? (v) => {
    const i = weld.skinIndex(v), w = weld.skinWeight(v), m = new Map();
    for (let k = 0; k < 4; k++) if (w[k] > 0) m.set(i[k], (m.get(i[k]) || 0) + w[k]);
    return m;
  } : null;
  const skins = skinOf ? Array.from({ length: V }, (_, v) => skinOf(v)) : null;
  const skinDiff = (u, v) => {
    if (!skins) return 0;
    const a = skins[u], b = skins[v];
    let d = 0;
    for (const [bone, w] of a) d += Math.abs(w - (b.get(bone) || 0));
    for (const [bone, w] of b) if (!a.has(bone)) d += w;
    return d;
  };

  const version = new Uint32Array(V);
  const heap = new MinHeap(edgeUse.size * 2 + 16);
  const cost = (u, v) => {
    const o = u * 10, p = v * 10;
    const q = new Array(10);
    for (let j = 0; j < 10; j++) q[j] = Q[o + j] + Q[p + j];
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const err = q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z
      + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
    const len2 = (x - pos[u * 3]) ** 2 + (y - pos[u * 3 + 1]) ** 2 + (z - pos[u * 3 + 2]) ** 2;
    return Math.max(0, err) + SKIN_COST * skinDiff(u, v) * len2 + 1e-12 * len2;
  };
  const push = (u, v) => { if (!locked[u] && u !== v) heap.push(cost(u, v), u, v, version[u], version[v]); };
  for (const e of edgeUse.keys()) { const a = Math.floor(e / V), b = e % V; push(a, b); push(b, a); }

  const removed = new Uint8Array(V);
  let live = T;
  const neighbours = (v) => {
    const s = new Set();
    for (const t of trisOf[v]) for (let k = 0; k < 3; k++) { const w = tri[t * 3 + k]; if (w !== v) s.add(w); }
    return s;
  };
  while (live > target && heap.size) {
    const [, u, v, vu, vv] = heap.pop();
    if (removed[u] || removed[v] || version[u] !== vu || version[v] !== vv) continue;
    // u and v must still share an edge
    const shared = trisOf[u].filter((t) => tri[t * 3] === v || tri[t * 3 + 1] === v || tri[t * 3 + 2] === v);
    if (!shared.length) continue;
    // link condition: the only common neighbours are the far corners of the shared triangles
    const nu = neighbours(u), nv = neighbours(v);
    let common = 0;
    for (const w of nu) if (nv.has(w)) common++;
    if (common > shared.length) continue;
    // no triangle may flip or collapse
    let ok = true;
    for (const t of trisOf[u]) {
      if (shared.includes(t)) continue;
      const before = planeOf(pos, tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
      const ids = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]].map((w) => (w === u ? v : w));
      const after = planeOf(pos, ids[0], ids[1], ids[2]);
      if (!before || !after) { ok = false; break; }
      if (before[0] * after[0] + before[1] * after[1] + before[2] * after[2] < MIN_NORMAL_DOT ||
          after[4] < before[4] * MIN_AREA_RATIO) { ok = false; break; }
    }
    if (!ok) continue;
    // fold u into v
    for (const t of shared) {
      triAlive[t] = 0; live--;
      for (let k = 0; k < 3; k++) {
        const w = tri[t * 3 + k];
        if (w !== u) trisOf[w] = trisOf[w].filter((x) => x !== t);
      }
    }
    for (const t of trisOf[u]) {
      if (!triAlive[t]) continue;
      for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === u) tri[t * 3 + k] = v;
      trisOf[v].push(t);
    }
    trisOf[u] = [];
    removed[u] = 1;
    for (let j = 0; j < 10; j++) Q[v * 10 + j] += Q[u * 10 + j];
    version[v]++;
    for (const w of neighbours(v)) { push(v, w); push(w, v); }
  }
  return { tri, triAlive, live };
}

/** Unit normal (a, b, c), offset d and area of a triangle; null when it has no area. */
function planeOf(pos, i, j, k) {
  const ax = pos[i * 3], ay = pos[i * 3 + 1], az = pos[i * 3 + 2];
  const ux = pos[j * 3] - ax, uy = pos[j * 3 + 1] - ay, uz = pos[j * 3 + 2] - az;
  const vx = pos[k * 3] - ax, vy = pos[k * 3 + 1] - ay, vz = pos[k * 3 + 2] - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (!(len > 1e-14)) return null;
  const a = nx / len, b = ny / len, c = nz / len;
  return [a, b, c, -(a * ax + b * ay + c * az), len / 2];
}

// ------------------------------------------------------------------------------------------------ writing back

function writeBack(geometry, weld, { tri, triAlive }) {
  const T = triAlive.length;
  // live triangles, grouped by material as before (stable within a group)
  const order = [];
  for (let t = 0; t < T; t++) if (triAlive[t]) order.push(t);
  order.sort((a, b) => weld.groupOf[a] - weld.groupOf[b] || a - b);
  const used = new Map();
  const keep = [];
  const index = new Array(order.length * 3);
  order.forEach((t, n) => {
    for (let k = 0; k < 3; k++) {
      const w = tri[t * 3 + k];
      let id = used.get(w);
      if (id === undefined) { id = keep.length; used.set(w, id); keep.push(weld.source[w]); }
      index[n * 3 + k] = id;
    }
  });
  const copy = (attribute) => {
    const size = attribute.itemSize, src = attribute.array;
    const out = new src.constructor(keep.length * size);
    keep.forEach((v, n) => { for (let k = 0; k < size; k++) out[n * size + k] = src[v * size + k]; });
    return new attribute.constructor(out, size, attribute.normalized);
  };
  for (const name of Object.keys(geometry.attributes)) geometry.setAttribute(name, copy(geometry.attributes[name]));
  for (const name of Object.keys(geometry.morphAttributes || {})) {
    geometry.morphAttributes[name] = geometry.morphAttributes[name].map(copy);
  }
  geometry.setIndex(index);
  const groups = [];
  order.forEach((t, n) => {
    const g = weld.groupOf[t], last = groups[groups.length - 1];
    if (last && last.materialIndex === g) last.count += 3;
    else groups.push({ start: n * 3, count: 3, materialIndex: g });
  });
  const hadGroups = (geometry.groups || []).length > 0;
  geometry.clearGroups();
  if (hadGroups) for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex);
  geometry.computeBoundingBox?.();
  geometry.computeBoundingSphere?.();
}

// ------------------------------------------------------------------------------------------------ a binary heap

class MinHeap {
  constructor(capacity = 1024) { this.n = 0; this.grow(capacity); }
  grow(capacity) {
    const keep = (Old, New) => { const a = new New(capacity); if (Old) a.set(Old.subarray(0, this.n)); return a; };
    this.cost = keep(this.cost, Float64Array); this.u = keep(this.u, Int32Array); this.v = keep(this.v, Int32Array);
    this.vu = keep(this.vu, Uint32Array); this.vv = keep(this.vv, Uint32Array);
    this.capacity = capacity;
  }
  get size() { return this.n; }
  swap(i, j) {
    let t = this.cost[i]; this.cost[i] = this.cost[j]; this.cost[j] = t;
    t = this.u[i]; this.u[i] = this.u[j]; this.u[j] = t;
    t = this.v[i]; this.v[i] = this.v[j]; this.v[j] = t;
    t = this.vu[i]; this.vu[i] = this.vu[j]; this.vu[j] = t;
    t = this.vv[i]; this.vv[i] = this.vv[j]; this.vv[j] = t;
  }
  push(cost, u, v, vu, vv) {
    if (this.n === this.capacity) this.grow(this.capacity * 2);
    let i = this.n++;
    this.cost[i] = cost; this.u[i] = u; this.v[i] = v; this.vu[i] = vu; this.vv[i] = vv;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cost[p] <= this.cost[i]) break;
      this.swap(p, i); i = p;
    }
  }
  /** Removes the cheapest entry; returns [cost, u, v, versionU, versionV]. */
  pop() {
    const top = [this.cost[0], this.u[0], this.v[0], this.vu[0], this.vv[0]];
    const last = --this.n;
    if (last > 0) {
      this.cost[0] = this.cost[last]; this.u[0] = this.u[last]; this.v[0] = this.v[last];
      this.vu[0] = this.vu[last]; this.vv[0] = this.vv[last];
      let i = 0;
      const c = this.cost;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < last && c[l] < c[m]) m = l;
        if (r < last && c[r] < c[m]) m = r;
        if (m === i) break;
        this.swap(m, i); i = m;
      }
    }
    return top;
  }
}
