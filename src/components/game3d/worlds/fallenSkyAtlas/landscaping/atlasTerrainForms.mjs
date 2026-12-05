// Land forms for the re-landscaped atlas (owner, 2026-12-04: "re landscape the current map there in
// fallen sky", with the rolling-mound, sand/snow, environment-asset, foliage and lagoon studios).
// Pure maths, no three.js: gradient noise, ridged mountains, a stream-carving and talus pass on the
// terrain grid, barchan (crescent) dunes, snow drifts and the oasis basin. atlasBiomeLandscape.mjs
// applies these to the atlas grid inside its protection masks.
//
// Shapes taken from the owner's files (heights are scaled to the 2 km map, the profiles are theirs):
//   - sand: the sand/snow studio's dune (SandSurfaceSystem.computeInitialHeight: one sweeping ridge
//     along the wind, cross drift, facet jitter), wind direction (0.86, 0.51);
//   - snow: the studio's wind-drifted banks (SnowSurfaceSystem.computeInitialHeight);
//   - lagoon: the lagoon viewer's atoll basin (getTerrainHeight: bowl, rim, sandbar).
// The crescent dunes follow issue #680 (owner, 2026-12-03): high curved inverted-U ridges, long
// windward slopes, steeper slip faces, 12-35 m relief.

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---- gradient noise (integer hash: the same on every engine) -------------------------------------
function ihash(ix, iz, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0; n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** Value in 0-1 for a lattice cell (placement jitter, per-facet tone). */
export function cellHash(ix, iz, seed = 1) { return ihash(ix, iz, seed); }

function grad(ix, iz, seed, dx, dz) { const a = ihash(ix, iz, seed) * Math.PI * 2; return Math.cos(a) * dx + Math.sin(a) * dz; }
/** Perlin gradient noise, about -1..1. */
export function gnoise(x, z, seed = 1) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = grad(ix, iz, seed, fx, fz), b = grad(ix + 1, iz, seed, fx - 1, fz);
  const c = grad(ix, iz + 1, seed, fx, fz - 1), d = grad(ix + 1, iz + 1, seed, fx - 1, fz - 1);
  return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v) * 1.5;
}
/** Fractal gradient noise, 0-1. */
export function gfbm(x, z, octaves = 4, seed = 1, lacunarity = 2.03, gain = 0.5) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * gnoise(x * freq, z * freq, seed + i * 31); norm += amp; freq *= lacunarity; amp *= gain; }
  return clamp(0.5 + 0.5 * sum / norm);
}
/**
 * Ridged multifractal, 0-1: sharp crest lines with smooth flanks, each octave weighted by the one
 * before it so detail gathers on the ridges and valleys stay clean.
 */
export function ridgedField(x, z, { octaves = 4, seed = 1, lacunarity = 2.09, gain = 2.1 } = {}) {
  let sum = 0, amp = 0.5, freq = 1, weight = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(gnoise(x * freq, z * freq, seed + i * 37));
    n = n * n * weight; weight = clamp(n * gain);
    sum += n * amp; norm += amp; freq *= lacunarity; amp *= 0.5;
  }
  return clamp(sum / norm);
}

// ---- mountains --------------------------------------------------------------------------------
/**
 * Mountain relief (0-1) at a world point: warped ridge lines about 170 m apart with spurs at half
 * and quarter that, peaks pulled up where a broad field is high. Multiply by the massif envelope
 * and its height.
 */
export function mountainRelief(x, z, seed = 1234) {
  const wx = x + gnoise(x * 0.0035 + 7.7, z * 0.0035 - 2.1, seed + 5) * 55;
  const wz = z + gnoise(x * 0.0035 - 4.4, z * 0.0035 + 9.3, seed + 9) * 55;
  const ridge = clamp((ridgedField(wx * 0.0059 + 11, wz * 0.0059 - 4, { octaves: 4, seed, gain: 2.4 }) - 0.06) / 0.46);
  const broad = gfbm(x * 0.0023 + 3, z * 0.0023, 3, seed + 77);
  return clamp(Math.pow(ridge, 1.25) * (0.4 + 1.1 * broad));
}

/**
 * Carve valleys into a height grid and settle over-steep slopes. `height` is changed in place;
 * `weight` (0-1) limits how much each cell may change, so protected ground keeps its level.
 *   - streams: every cell drains to its lowest neighbour; the carve grows with the square root of
 *     the area draining through it, then spreads a cell either side so a valley has a floor;
 *   - talus: any step steeper than `talus` (rise over run) slumps onto the lower cell.
 * Returns { carved: cells cut by more than 0.5 m, maxCut }.
 */
export function carveAndSettle(height, weight, side, cell, { passes = 2, cut = 1.7, maxCut = 26, talus = 1.12, talusPasses = 14, floor = 0.9 } = {}) {
  const count = side * side, area = new Float32Array(count), carve = new Float32Array(count), blur = new Float32Array(count);
  const order = new Uint32Array(count);
  let carved = 0, deepest = 0;
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < count; i++) order[i] = i;
    order.sort((a, b) => height[b] - height[a]);
    area.fill(1);
    for (let k = 0; k < count; k++) {
      const i = order[k], x = i % side, z = (i - x) / side;
      let low = height[i], to = -1;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= side || nz >= side) continue;
        const j = nz * side + nx; if (height[j] < low) { low = height[j]; to = j; }
      }
      if (to >= 0) area[to] += area[i];
    }
    for (let i = 0; i < count; i++) carve[i] = weight[i] > 0 ? Math.min(maxCut, cut * (Math.sqrt(area[i]) - 1)) * weight[i] : 0;
    // Spread the cut one cell either way (twice) so valleys are V-shaped across several cells.
    for (let b = 0; b < 2; b++) {
      for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) {
        const i = z * side + x;
        if (!(weight[i] > 0)) { blur[i] = 0; continue; }
        let s = carve[i] * 2, n = 2;
        if (x > 0) { s += carve[i - 1]; n++; } if (x < side - 1) { s += carve[i + 1]; n++; }
        if (z > 0) { s += carve[i - side]; n++; } if (z < side - 1) { s += carve[i + side]; n++; }
        blur[i] = Math.min(s / n, maxCut) * Math.min(1, weight[i] * 1.5);
      }
      carve.set(blur);
    }
    for (let i = 0; i < count; i++) {
      if (!(carve[i] > 0)) continue;
      const next = Math.max(Math.min(height[i], floor), height[i] - carve[i] / passes);
      const d = height[i] - next; height[i] = next;
      if (pass === passes - 1 && d > 0.5) carved++;
      deepest = Math.max(deepest, d);
    }
  }
  for (let pass = 0; pass < talusPasses; pass++) {
    let moved = false;
    for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) {
      const i = z * side + x; if (!(weight[i] > 0)) continue;
      // The angle of repose varies from place to place, so flanks do not settle into one flat plane.
      const step = talus * cell * (0.72 + 0.62 * ihash(x >> 1, z >> 1, 811));
      for (const j of [x > 0 ? i - 1 : -1, x < side - 1 ? i + 1 : -1, z > 0 ? i - side : -1, z < side - 1 ? i + side : -1]) {
        if (j < 0) continue;
        const d = height[i] - height[j];
        if (d <= step) continue;
        // Protected neighbours never receive material: the slope is eased from this side only.
        const give = (d - step) * 0.25 * weight[i];
        height[i] -= give; if (weight[j] > 0) height[j] += give * weight[j];
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { carved, maxCut: deepest };
}

/** Box blur of a grid field (radius in cells), used for the desert floor under the dunes. */
export function blurGrid(field, side, radius) {
  const tmp = new Float32Array(field.length), out = new Float32Array(field.length);
  for (let z = 0; z < side; z++) {
    let sum = 0, n = 0;
    for (let x = -radius; x < side; x++) {
      const add = x + radius, drop = x - radius - 1;
      if (add < side) { sum += field[z * side + add]; n++; }
      if (drop >= 0) { sum -= field[z * side + drop]; n--; }
      if (x >= 0) tmp[z * side + x] = sum / n;
    }
  }
  for (let x = 0; x < side; x++) {
    let sum = 0, n = 0;
    for (let z = -radius; z < side; z++) {
      const add = z + radius, drop = z - radius - 1;
      if (add < side) { sum += tmp[add * side + x]; n++; }
      if (drop >= 0) { sum -= tmp[drop * side + x]; n--; }
      if (z >= 0) out[z * side + x] = sum / n;
    }
  }
  return out;
}

// ---- desert ------------------------------------------------------------------------------------
/** The sand studio's wind (uWindDir), as a unit vector in x and z. */
export const DUNE_WIND = Object.freeze({ x: 0.86 / Math.hypot(0.86, 0.51), z: 0.51 / Math.hypot(0.86, 0.51) });

/**
 * One barchan dune: a crescent whose horns trail downwind. `dune` = { x, z, halfWidth, height,
 * windward (m of rise at the centre line), horn (0-1, how far the horns reach) }.
 * Windward side: a long convex rise. Lee side: a straight slip face at the angle of repose.
 */
export function barchanHeight(x, z, dune, wind = DUNE_WIND) {
  const dx = x - dune.x, dz = z - dune.z;
  const u = dx * wind.x + dz * wind.z, v = -dx * wind.z + dz * wind.x;
  const q = v / dune.halfWidth, q2 = q * q;
  if (q2 >= 1) return 0;
  const crest = dune.height * Math.pow(1 - q2, 0.8);
  const s = u - dune.horn * dune.halfWidth * q2;
  if (s <= 0) {
    const t = 1 + s / (dune.windward * (0.5 + 0.5 * (1 - q2)));
    return t <= 0 ? 0 : crest * (1 - Math.pow(1 - t, 1.9));
  }
  const slip = Math.max(14, crest * 1.55); // ~33 degrees
  return s >= slip ? 0 : crest * (1 - s / slip);
}

/**
 * Lay out a dune field over a rectangle: staggered rows across the wind, jittered, sizes varied.
 * `accept(x, z)` returns 0-1 (protection at the dune's crest); dunes on protected ground are
 * dropped and partly protected ones lowered, so no dune is cut in half by a road or a map.
 */
export function layoutDunes({ minX, maxX, minZ, maxZ, seed = 4242, rowGap = 168, colGap = 150, accept = () => 1, wind = DUNE_WIND, sizes = { halfWidth: [50, 116], aspect: [0.2, 0.28], minHeight: 9, maxHeight: 31 } }) {
  const dunes = [];
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, reach = Math.hypot(maxX - minX, maxZ - minZ) / 2;
  let n = 0;
  for (let r = -Math.ceil(reach / rowGap); r <= Math.ceil(reach / rowGap); r++) {
    for (let c = -Math.ceil(reach / colGap); c <= Math.ceil(reach / colGap); c++) {
      n++;
      const along = (r + (ihash(r, c, seed) - 0.5) * 0.7) * rowGap;
      const across = (c + (r & 1 ? 0.5 : 0) + (ihash(r, c, seed + 1) - 0.5) * 0.6) * colGap;
      const x = cx + along * wind.x - across * wind.z, z = cz + along * wind.z + across * wind.x;
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      const halfWidth = lerp(sizes.halfWidth[0], sizes.halfWidth[1], Math.pow(ihash(r, c, seed + 2), 0.8));
      let height = clamp(halfWidth * lerp(sizes.aspect[0], sizes.aspect[1], ihash(r, c, seed + 3)), sizes.minHeight, sizes.maxHeight);
      const dune = { x, z, halfWidth, height, windward: 0, horn: lerp(0.5, 0.9, ihash(r, c, seed + 4)) };
      // Protection at the crest line and the horn tips: the weakest point decides.
      let ok = 1;
      for (const q of [0, -0.45, 0.45]) {
        const u = dune.horn * halfWidth * q * q, v = q * halfWidth;
        ok = Math.min(ok, accept(x + u * wind.x - v * wind.z, z + u * wind.z + v * wind.x));
      }
      if (ok < 0.3) continue;
      height *= smooth(ok, 0.2, 0.85); if (height < sizes.minHeight * 0.6) continue;
      dune.height = height; dune.windward = height * lerp(3.3, 4.3, ihash(r, c, seed + 5));
      dune.id = n; dunes.push(dune);
    }
  }
  return dunes;
}

/** Height of the dune field at a point: the tallest dune there, plus the sand sea between them. */
export function createDuneField(dunes, { wind = DUNE_WIND, swell = 3.2, ripple = 1.5, seed = 51 } = {}) {
  const bin = 160, bins = new Map();
  for (const d of dunes) {
    const reach = Math.max(d.halfWidth, d.windward) + d.height * 1.6 + d.horn * d.halfWidth;
    for (let iz = Math.floor((d.z - reach) / bin); iz <= Math.floor((d.z + reach) / bin); iz++)
      for (let ix = Math.floor((d.x - reach) / bin); ix <= Math.floor((d.x + reach) / bin); ix++) {
        const k = ix + "," + iz; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(d);
      }
  }
  return {
    dunes,
    /** { height, dune: height of the tallest crescent alone } */
    sample(x, z) {
      let dune = 0;
      for (const d of bins.get(Math.floor(x / bin) + "," + Math.floor(z / bin)) || []) dune = Math.max(dune, barchanHeight(x, z, d, wind));
      // The studio's dune: one sweeping ridge along the wind with a cross drift, here as the low sand
      // sea between the crescents (its page slab is 4.2 m; the ridge spacing is scaled to ~85 m).
      const axis = (x * wind.x + z * wind.z) / 13.5, cross = (-x * wind.z + z * wind.x) / 13.5;
      const sea = (Math.sin(axis * 1.15 + Math.sin(cross * 0.31) * 1.3) * 0.16 + Math.cos(axis * 2.1 - 0.5) * 0.065 + Math.sin(cross * 1.65 - axis * 0.55) * 0.055) / 0.28;
      const low = swell * (gfbm(x * 0.0042 + 2, z * 0.0042 - 5, 3, seed) - 0.35) + ripple * sea * (1 - smooth(dune, 1, 7));
      return { height: Math.max(0, dune) + low, dune };
    },
  };
}

// ---- snow --------------------------------------------------------------------------------------
/** Wind-drifted snowbanks (the snow studio's two drifts, scaled to ~70 m and ~45 m), in metres. */
export function snowDrift(x, z) {
  const sx = x / 11, sz = z / 11;
  const drift = Math.cos(sx * 1.1 - sz * 0.65) * 0.15 + Math.sin(sz * 1.35 + sx * 0.45) * 0.09;
  return (drift / 0.24) * 2.1 + (gfbm(x * 0.011, z * 0.011, 3, 613) - 0.5) * 3.2;
}

// ---- oasis -------------------------------------------------------------------------------------
/**
 * The oasis lagoon basin, after the lagoon viewer's atoll: a bowl under the water line with a
 * sandbar, a shelving beach and a low rim that eases back to the land around it.
 * `pool` = { x, z, rx, rz, rot, depth, bank (m, how far the land eases down toward the shore) }.
 * Returns { level, blend, rim, rimBlend }: the ground level the basin wants and how strongly (0-1),
 * and the least height the banks may have (so the hollow holds its water on every side, also where
 * the land around it is no higher than the water) with its own weight, which eases out past the bank.
 */
export function lagoonBasin(x, z, pool, waterY) {
  const c = Math.cos(pool.rot || 0), s = Math.sin(pool.rot || 0), dx = x - pool.x, dz = z - pool.z;
  const u = (dx * c + dz * s) / pool.rx, v = (-dx * s + dz * c) / pool.rz;
  const wobble = 1 + 0.16 * gnoise(Math.atan2(v, u) * 1.3 + pool.x * 0.01, pool.z * 0.01, 91) + 0.07 * gnoise(x * 0.03, z * 0.03, 93);
  const r = Math.hypot(u, v) / wobble;
  const bankR = 1 + pool.bank / Math.min(pool.rx, pool.rz), outerR = bankR + 0.7;
  if (r >= outerR) return { level: 0, blend: 0, rim: -Infinity, rimBlend: 0 };
  if (r < 1) {
    const bowl = -pool.depth * Math.pow(1 - r * r, 1.15);
    const bar = 0.55 * pool.depth * Math.exp(-Math.pow((r - 0.62) / 0.12, 2)) * (0.5 + 0.5 * Math.sin(Math.atan2(v, u) * 2 + 0.6));
    return { level: waterY - 0.12 + bowl + Math.max(0, bar), blend: 1, rim: -Infinity, rimBlend: 0 };
  }
  const t = (r - 1) / (bankR - 1);
  const rim = waterY + 0.2 + 0.65 * smooth(t, 0, 0.6), rimBlend = 1 - smooth(r, bankR, outerR);
  if (r >= bankR) return { level: 0, blend: 0, rim, rimBlend };
  // Beach: just above the water at the shore line, then the land eases up to where it was.
  return { level: waterY + 0.16 + 3.4 * Math.pow(t, 0.85), blend: 1 - smooth(t, 0.08, 0.85), rim, rimBlend };
}
