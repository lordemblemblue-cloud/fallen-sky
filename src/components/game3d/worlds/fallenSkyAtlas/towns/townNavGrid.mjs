// Where a townsperson can walk in one gated town: a 0.5 m grid of ground heights and clear spots (the town's own
// walls, houses, furniture and props stop them as they stop the player), built a slice at a time so no frame
// stalls, and paths over it (A* with no corner cutting, then straightened wherever a straight line stays clear).
// Pure: the ground and the solids are given as functions.

const SQRT2 = Math.SQRT2;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2]];

/**
 * center {x,z}: the town's middle; half: metres to each side; cell: metres.
 * groundAt(x, z) -> y | null; isBlocked(x, y, z) -> boolean (a standing body there touches a solid).
 * maxStep: the tallest step between neighbouring cells (a house's threshold is 0.62 m).
 */
export function createTownNavGrid({ center, half = 48, cell = 0.5, groundAt, isBlocked, maxStep = 0.7 } = {}) {
  const n = Math.max(2, Math.round((half * 2) / cell) + 1);
  const x0 = center.x - half, z0 = center.z - half;
  const total = n * n;
  const height = new Float32Array(total).fill(NaN);
  const open = new Uint8Array(total); // 1: a body can stand here
  // Which open cells reach each other: a spot boxed in by furniture is never chosen as a place to go or start from.
  const region = new Int32Array(total);
  let mainRegion = 0;
  let built = 0;

  const idx = (i, j) => j * n + i;
  const px = (i) => x0 + i * cell, pz = (j) => z0 + j * cell;
  const toI = (x) => Math.round((x - x0) / cell), toJ = (z) => Math.round((z - z0) / cell);
  const inside = (i, j) => i >= 0 && j >= 0 && i < n && j < n;

  /** Build up to `budget` more cells. Returns true once the whole grid is ready. */
  function step(budget = 4000) {
    const end = Math.min(total, built + Math.max(1, budget));
    for (let k = built; k < end; k++) {
      const i = k % n, j = (k - i) / n, x = px(i), z = pz(j);
      const y = groundAt(x, z);
      if (!Number.isFinite(y)) continue;
      height[k] = y;
      open[k] = isBlocked(x, y, z) ? 0 : 1;
    }
    built = end;
    if (built >= total) label();
    return built >= total;
  }
  /** Number the connected open areas; the largest is where people walk. */
  function label() {
    region.fill(0);
    const sizes = [0];
    const queue = new Int32Array(total);
    for (let k0 = 0; k0 < total; k0++) {
      if (!walkable(k0) || region[k0]) continue;
      const id = sizes.length;
      let head = 0, tail = 0, size = 0;
      queue[tail++] = k0; region[k0] = id;
      while (head < tail) {
        const k = queue[head++]; size++;
        const i = k % n, j = (k - i) / n;
        for (const [di, dj] of DIRS) {
          const a = i + di, b = j + dj;
          if (!inside(a, b)) continue;
          const nk = idx(a, b);
          if (region[nk] || !passable(k, nk)) continue;
          if (di && dj && (!walkable(idx(a, j)) || !walkable(idx(i, b)))) continue;
          region[nk] = id; queue[tail++] = nk;
        }
      }
      sizes.push(size);
    }
    mainRegion = sizes.indexOf(Math.max(...sizes));
  }
  /** Mark again the cells in a box (a house was built there). */
  function refresh(minX, minZ, maxX, maxZ) {
    if (built < total) return;
    for (let j = Math.max(0, toJ(minZ) - 1); j <= Math.min(n - 1, toJ(maxZ) + 1); j++) {
      for (let i = Math.max(0, toI(minX) - 1); i <= Math.min(n - 1, toI(maxX) + 1); i++) {
        const k = idx(i, j), x = px(i), z = pz(j), y = groundAt(x, z);
        height[k] = Number.isFinite(y) ? y : NaN;
        open[k] = Number.isFinite(y) && !isBlocked(x, y, z) ? 1 : 0;
      }
    }
    label();
  }
  const ready = () => built >= total;
  const walkable = (k) => open[k] === 1;
  const passable = (a, b) => walkable(a) && walkable(b) && Math.abs(height[a] - height[b]) <= maxStep;

  /** The open cell nearest a point (within `reach` metres), preferring one at the point's own height. */
  function nearestOpen(x, z, y = null, reach = 3) {
    const ci = toI(x), cj = toJ(z), r = Math.ceil(reach / cell);
    let best = -1, bestD = Infinity;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const i = ci + di, j = cj + dj;
      if (!inside(i, j)) continue;
      const k = idx(i, j);
      if (!walkable(k) || (mainRegion && region[k] !== mainRegion)) continue;
      const d = Math.hypot(px(i) - x, pz(j) - z) + (Number.isFinite(y) ? Math.abs(height[k] - y) * 2 : 0);
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  }

  /** A straight walk between two cells stays on open cells with no step too tall. */
  function clearLine(a, b) {
    const ax = px(a % n), az = pz((a - (a % n)) / n), bx = px(b % n), bz = pz((b - (b % n)) / n);
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (cell * 0.5)));
    let prev = a;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const i = toI(ax + (bx - ax) * t), j = toJ(az + (bz - az) * t);
      if (!inside(i, j)) return false;
      const k = idx(i, j);
      if (k === prev) continue;
      if (!passable(prev, k)) return false;
      // a diagonal move between cells must not slip past a blocked corner
      const pi = prev % n, pj = (prev - pi) / n;
      if (pi !== i && pj !== j && (!walkable(idx(i, pj)) || !walkable(idx(pi, j)))) return false;
      prev = k;
    }
    return true;
  }

  // A small binary heap over cell indices keyed by f.
  function heap() {
    const items = [], keys = [];
    return {
      get size() { return items.length; },
      push(item, key) {
        items.push(item); keys.push(key);
        let c = items.length - 1;
        while (c > 0) {
          const p = (c - 1) >> 1;
          if (keys[p] <= keys[c]) break;
          [items[p], items[c]] = [items[c], items[p]]; [keys[p], keys[c]] = [keys[c], keys[p]]; c = p;
        }
      },
      pop() {
        const top = items[0], lastI = items.pop(), lastK = keys.pop();
        if (items.length) {
          items[0] = lastI; keys[0] = lastK;
          let c = 0;
          for (;;) {
            const l = c * 2 + 1, r = l + 1;
            let m = c;
            if (l < items.length && keys[l] < keys[m]) m = l;
            if (r < items.length && keys[r] < keys[m]) m = r;
            if (m === c) break;
            [items[m], items[c]] = [items[c], items[m]]; [keys[m], keys[c]] = [keys[c], keys[m]]; c = m;
          }
        }
        return top;
      },
    };
  }

  /**
   * A path from one point to another: [{x, y, z}, ...] ending at the goal's cell, or null when there is none.
   * from/to: {x, z, y?}. maxExplored caps the search.
   */
  // search state reused between searches (a stamp per search instead of clearing)
  const gCost = new Float32Array(total), came = new Int32Array(total), seenAt = new Uint32Array(total), doneAt = new Uint32Array(total);
  let stamp = 0;
  function findPath(from, to, { maxExplored = total } = {}) {
    if (!ready()) return null;
    const s = nearestOpen(from.x, from.z, from.y), g = nearestOpen(to.x, to.z, to.y);
    if (s < 0 || g < 0) return null;
    stamp++;
    const gi = g % n, gj = (g - gi) / n;
    const h = (k) => { const i = k % n, j = (k - i) / n; const dx = Math.abs(i - gi), dz = Math.abs(j - gj); return (Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz)) * cell; };
    const q = heap();
    gCost[s] = 0; seenAt[s] = stamp; came[s] = -1;
    q.push(s, h(s));
    let explored = 0, found = false;
    while (q.size && explored++ < maxExplored) {
      const k = q.pop();
      if (k === g) { found = true; break; }
      if (doneAt[k] === stamp) continue;
      doneAt[k] = stamp;
      const i = k % n, j = (k - i) / n;
      for (const [di, dj, w] of DIRS) {
        const a = i + di, b = j + dj;
        if (!inside(a, b)) continue;
        const nk = idx(a, b);
        if (doneAt[nk] === stamp || !passable(k, nk)) continue;
        if (di && dj && (!walkable(idx(a, j)) || !walkable(idx(i, b)))) continue;
        const c = gCost[k] + w * cell;
        if (seenAt[nk] === stamp && c >= gCost[nk]) continue;
        gCost[nk] = c; seenAt[nk] = stamp; came[nk] = k;
        q.push(nk, c + h(nk));
      }
    }
    if (!found) return null;
    const cells = [g];
    for (let k = g; k !== s;) { k = came[k]; cells.push(k); }
    cells.reverse();
    // straighten: from each kept cell, jump to the farthest cell still in a clear line
    const kept = [cells[0]];
    for (let a = 0; a < cells.length - 1;) {
      let b = cells.length - 1;
      while (b > a + 1 && !clearLine(cells[a], cells[b])) b--;
      kept.push(cells[b]);
      a = b;
    }
    return kept.map((k) => { const i = k % n; return { x: px(i), y: height[k], z: pz((k - i) / n) }; });
  }

  /** The ground height and whether a body can stand at a point (null outside the grid or not built yet). */
  function sample(x, z) {
    const i = toI(x), j = toJ(z);
    if (!inside(i, j)) return null;
    const k = idx(i, j);
    return { y: height[k], open: open[k] === 1 };
  }

  return {
    n, cell, step, refresh, ready, findPath, nearestOpen, sample,
    get progress() { return built / total; },
    /** The point at a cell index (for tests and placing things on open ground). */
    point(k) { const i = k % n; return { x: px(i), y: height[k], z: pz((k - i) / n) }; },
    isOpenAt(x, z) { const s = sample(x, z); return Boolean(s?.open); },
    /** Whether a point's cell is in the main walking area (reachable from the streets). */
    reachable(x, z) { const i = toI(x), j = toJ(z); return inside(i, j) && walkable(idx(i, j)) && region[idx(i, j)] === mainRegion; },
  };
}
