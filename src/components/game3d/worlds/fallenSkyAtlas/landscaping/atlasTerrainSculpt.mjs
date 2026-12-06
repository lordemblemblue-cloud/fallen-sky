// Sculpted, realistic ground for the owner's atlas (owner, 2026-12-06: "focus on cultivating and sculpturing with
// no flat surfaces. It should be sculptured pretty well. No poly type of sculpture as well. It needs to be cultivated
// and sculptured out to like real realistic landscaping"; "We mainly want to focus on the forest. There should be a
// mountain area that you should be able to explore, like how you have on Skyrim").
//
// Until now the ground was the page's 240 x 240 grid (8.3 m cells) drawn as flat low-poly facets
// (atlasTerrainFacets.mjs). Here it becomes a finer, smooth landscape, without moving anything that stands on it:
//
//   1. resolution: every grid cell is split into k x k (k = 3 by default, 2.8 m cells; k = 2 on the low graphics
//      preset), the new vertices following a smooth (Catmull-Rom) surface through the grid instead of its straight
//      triangles, so ridges, hills and valleys curve;
//   2. ground detail by land: forest floor with hummocks, root mounds and hollows; rolling swells on the meadows;
//      soft drifts in the snow; broken, ridged rock on the mountains; nothing left dead flat in open land;
//   3. water erosion: rain droplets run down the mountains and hills (a hydraulic droplet simulation: each drop picks
//      up soil where it speeds up and drops it where it slows), cutting gullies and laying fans at their feet, the
//      way real slopes are shaped;
//   4. the mountain trail (atlasMountainTrail.mjs) is cut into the slope as a bench;
//   5. the mesh is drawn smooth: shared vertices, smooth normals, colours blended per vertex.
//
// What does not change: inside every map footprint, along every road and bridge, at towns, on lake and river beds
// and banks, the ground is exactly the page's (the same piecewise-linear surface); the sculpting fades in over the
// landform protection margins (atlasBiomeLandscape.mjs buildLandformProtection). The ground you see is the ground
// you walk on: world.getTerrainHeight reads the fine grid with the mesh's own triangles.
//
// Order in the runtime: installTerrainSculpt after the surface pass (heights are final then; nothing changes them
// afterwards) and before anything is planted, so plants, rocks and grass take root on the sculpted ground; then
// buildSculptedGround in place of installTerrainFacets.
import { biomeWeights, buildLandformProtection, buildMountainProtection, waterLevelAt } from "./atlasBiomeLandscape.mjs";
import { createGroundGritMaps } from "./atlasTerrainFacets.mjs";
import { vnoise } from "./atlasTerrainNoise.mjs";
import { carveTrail, planMountainTrail, trailSections } from "./atlasMountainTrail.mjs";
import { makeRoadClearanceGuard } from "./landscapeGeometry.mjs";

export { vnoise };

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export const SCULPT = Object.freeze({
  subdivisions: 3,          // fine cells per grid cell (2.78 m)
  lowSubdivisions: 2,       // on the low preset or a performance-tightened GPU (4.17 m)
  catmull: 1,               // how much of the smooth surface replaces the straight triangles in open land
  bankClear: [0.8, 3.2],    // metres above the water line over which sculpting fades in (beds and banks stay)
  erosion: Object.freeze({ dropsPerKm2: 52000, life: 34, inertia: 0.06, capacity: 5, minSlope: 0.012, erode: 0.32,
    deposit: 0.25, evaporate: 0.018, gravity: 6, radius: 2, maxChange: 6, seed: 90210 }),
});

/** Fine cells per grid cell for the current graphics budget. */
export function sculptSubdivisions(budget = globalThis.__gw3dGraphicsBudget) {
  if (budget && (budget.quality === "low" || budget.tighten === "performance")) return SCULPT.lowSubdivisions;
  return SCULPT.subdivisions;
}

const ridge = (n) => { const r = 1 - Math.abs(2 * n - 1); return r * r; };

/**
 * Ground detail (metres) at a point for its land: `f` forest, `s` snow, `d` desert, `st` steppe, `rock` steep high
 * ground. Pure: the tests read it. Swells everywhere (nothing dead flat), hummocks and hollows on the forest floor,
 * drifts in the snow, broken ridged rock on the mountains.
 */
export function groundDetail(x, z, f, s, d, st, rock) {
  // a little domain warp: no detail lies on a grid
  const wx = x + (vnoise(x * 0.021, z * 0.021, 7101) - 0.5) * 16, wz = z + (vnoise(x * 0.021 + 5.3, z * 0.021 - 2.7, 7103) - 0.5) * 16;
  const broad = vnoise(wx / 41, wz / 41, 7111) - 0.5, mid = vnoise(wx / 14, wz / 14, 7121) - 0.5, fine = vnoise(wx / 5.3, wz / 5.3, 7131) - 0.5;
  const open = 1 - f;
  let h = broad * 1.25 + mid * 0.42 + fine * 0.1;                                   // meadow swells
  if (f > 0) {                                                                       // forest floor
    const hummock = Math.pow(vnoise(wx / 6.8, wz / 6.8, 7141), 2.4) * 0.75;         // root mounds, moss hummocks
    const hollow = Math.pow(vnoise(wx / 10.5, wz / 10.5, 7151), 4) * 0.9;           // windthrow pits
    h = h * open + f * (broad * 1.5 + mid * 0.75 + fine * 0.2 + hummock - hollow);
  }
  if (st > 0) h = h * (1 - st) + st * (broad * 0.9 + mid * 0.3);
  if (s > 0) h = h * (1 - s) + s * (broad * 1.1 + mid * 0.22);                       // soft drifts
  if (d > 0) h *= 1 - d * 0.82;                                                       // the dunes have their own forms
  if (rock > 0) {                                                                     // broken rock: crests, ledges, scree
    const crest = ridge(vnoise(wx / 19, wz / 19, 7161)) * 3.6 + ridge(vnoise(wx / 7.5, wz / 7.5, 7171)) * 1.25 - 1.6;
    h = h * (1 - rock) + rock * (crest + fine * 0.5);
  }
  return h;
}

// ---- grid helpers -------------------------------------------------------------------------------------------------
function coarseGrid(world) {
  if (world.terrainGrid) return world.terrainGrid;
  const geo = world.terrainMesh.geometry, p = geo.attributes.position, side = Math.round(Math.sqrt(p.count));
  if (side * side !== p.count) throw new Error("Unexpected atlas terrain grid");
  return { geo, p, side, n: side - 1, size: world.WORLD_SIZE };
}
/** Height on a square grid of heights with the atlas's triangles (diagonal from (i+1, j) to (i, j+1)). */
export function gridTriangleHeight(heights, side, size, x, z) {
  const n = side - 1, gx = clamp((x + size / 2) * n / size, 0, n), gz = clamp((z + size / 2) * n / size, 0, n);
  const ix = Math.min(n - 1, Math.floor(gx)), iz = Math.min(n - 1, Math.floor(gz)), u = gx - ix, v = gz - iz, a = iz * side + ix, b = a + side;
  return u + v <= 1 ? heights[a] * (1 - u - v) + heights[b] * v + heights[a + 1] * u
    : heights[b + 1] * (u + v - 1) + heights[a + 1] * (1 - v) + heights[b] * (1 - u);
}
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

/**
 * Hydraulic droplet erosion on a height grid, in place (after Hans Theobald Beyer, "Implementation of a method for
 * hydraulic erosion", 2015). `mask` (0-1 per vertex) scales every change, so protected ground keeps its level.
 * Returns { drops, eroded, deposited } (cubic metres, roughly).
 */
export function erodeHeights(heights, side, cell, mask, { drops, life, inertia, capacity, minSlope, erode, deposit, evaporate, gravity, radius, maxChange, seed }) {
  const n = side - 1;
  // erosion brush: the vertices within `radius` cells, weighted by closeness
  const brush = [];
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const d = Math.hypot(dx, dz); if (d < radius) brush.push(dx, dz, radius - d);
  }
  let wsum = 0; for (let k = 2; k < brush.length; k += 3) wsum += brush[k];
  for (let k = 2; k < brush.length; k += 3) brush[k] /= wsum;
  const change = new Float32Array(heights.length);
  // spawn points: only where the mask lets the ground change
  const spawn = [];
  for (let i = 0; i < heights.length; i++) if (mask[i] > 0.25) spawn.push(i);
  if (!spawn.length) return { drops: 0, eroded: 0, deposited: 0 };
  let rng = seed >>> 0;
  const rand = () => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng / 4294967296; };
  const sample = (px, pz) => { // height and gradient (bilinear over the cell)
    const ix = Math.floor(px), iz = Math.floor(pz), u = px - ix, v = pz - iz, a = iz * side + ix;
    const h00 = heights[a], h10 = heights[a + 1], h01 = heights[a + side], h11 = heights[a + side + 1];
    return { h: h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h01 * (1 - u) * v + h11 * u * v,
      gx: ((h10 - h00) * (1 - v) + (h11 - h01) * v) / cell, gz: ((h01 - h00) * (1 - u) + (h11 - h10) * u) / cell };
  };
  let eroded = 0, deposited = 0;
  for (let k = 0; k < drops; k++) {
    const start = spawn[Math.floor(rand() * spawn.length)];
    let px = (start % side) + rand() - 0.5, pz = Math.floor(start / side) + rand() - 0.5;
    let dx = 0, dz = 0, speed = 1, water = 1, sediment = 0;
    for (let step = 0; step < life; step++) {
      if (px < 1 || pz < 1 || px >= n - 1 || pz >= n - 1) break;
      const ix = Math.floor(px), iz = Math.floor(pz), u = px - ix, v = pz - iz, here = sample(px, pz);
      dx = dx * inertia - here.gx * (1 - inertia); dz = dz * inertia - here.gz * (1 - inertia);
      const len = Math.hypot(dx, dz); if (len < 1e-9) break;
      dx /= len; dz /= len; px += dx; pz += dz;
      if (px < 1 || pz < 1 || px >= n - 1 || pz >= n - 1) break;
      const next = sample(px, pz), dh = next.h - here.h;
      const cap = Math.max(-dh * 1, minSlope * cell) * speed * water * capacity;
      const a = iz * side + ix, m = Math.min(mask[a], mask[a + 1], mask[a + side], mask[a + side + 1]);
      if (sediment > cap || dh > 0) { // deposit, on the four corners of the cell it leaves
        const amount = dh > 0 ? Math.min(dh, sediment) : (sediment - cap) * deposit;
        sediment -= amount; deposited += amount;
        const w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], ids = [a, a + 1, a + side, a + side + 1];
        for (let c = 0; c < 4; c++) { const add = amount * w[c] * mask[ids[c]]; heights[ids[c]] += add; change[ids[c]] += add; }
      } else if (m > 0) { // erode, spread over the brush round the cell it leaves
        const amount = Math.min((cap - sediment) * erode, -dh) * m;
        for (let b = 0; b < brush.length; b += 3) {
          const bx = ix + brush[b], bz = iz + brush[b + 1]; if (bx < 0 || bz < 0 || bx > n || bz > n) continue;
          const i = bz * side + bx, take = amount * brush[b + 2] * mask[i];
          if (change[i] - take < -maxChange) continue;
          heights[i] -= take; change[i] -= take; sediment += take; eroded += take;
        }
      }
      speed = Math.sqrt(Math.max(0, speed * speed + dh * -gravity * 0.1));
      water *= 1 - evaporate;
    }
  }
  return { drops, eroded, deposited };
}

/**
 * Stage 1: the sculpted heights and the sampler. Call after the surface pass, before planting.
 * Returns { side, k, cell, heights, heightAt, freedom, erosion, trail, regrounded }.
 */
export function installTerrainSculpt(THREE, world, { subdivisions = sculptSubdivisions(), trail = true } = {}) {
  let grid;
  try { grid = coarseGrid(world); } catch { return { skipped: "unexpected-terrain-grid" }; }
  const { p, side: cs } = grid, n = cs - 1, size = world.WORLD_SIZE, k = Math.max(1, Math.round(subdivisions));
  const coarseH = new Float32Array(cs * cs);
  for (let i = 0; i < coarseH.length; i++) coarseH[i] = p.getY(i);
  const waterY = Number.isFinite(world.waterMesh?.position?.y) ? world.waterMesh.position.y : -0.35;

  // Fields on the grid vertices (interpolated to the fine ones): freedom, land, rock and water.
  let landform, mountain;
  try { landform = buildLandformProtection(world); mountain = buildMountainProtection(world); } catch { return { skipped: "protection-unavailable" }; }
  const free = new Float32Array(cs * cs), fForest = new Float32Array(cs * cs), fSnow = new Float32Array(cs * cs), fDesert = new Float32Array(cs * cs),
    fSteppe = new Float32Array(cs * cs), fRock = new Float32Array(cs * cs), fErode = new Float32Array(cs * cs), fWater = new Float32Array(cs * cs);
  const raised = world.biomeFields?.mountain, coarseCell = size / n;
  for (let iz = 0; iz < cs; iz++) for (let ix = 0; ix < cs; ix++) {
    const i = iz * cs + ix, x = -size / 2 + ix * coarseCell, z = -size / 2 + iz * coarseCell, y = coarseH[i];
    const water = waterLevelAt(x, z, waterY); fWater[i] = water;
    const bank = smooth(y - water, SCULPT.bankClear[0], SCULPT.bankClear[1]);
    free[i] = landform(x, z) * bank;
    const w = biomeWeights(x, z);
    fForest[i] = w.forest; fSnow[i] = w.snow; fDesert[i] = w.desert; fSteppe[i] = w.steppe;
    // slope of the grid there (rise over run)
    const l = coarseH[iz * cs + Math.max(0, ix - 1)], r = coarseH[iz * cs + Math.min(n, ix + 1)];
    const d = coarseH[Math.max(0, iz - 1) * cs + ix], u = coarseH[Math.min(n, iz + 1) * cs + ix];
    const slope = Math.hypot(r - l, u - d) / (2 * coarseCell);
    const mount = raised ? raised[i] : 0;
    fRock[i] = Math.max(mount * smooth(slope, 0.3, 0.85), smooth(slope, 0.75, 1.3) * 0.7, mount * smooth(y, 70, 110) * 0.6);
    fErode[i] = free[i] * mountain(x, z) * Math.max(mount, smooth(y, 18, 40)) * smooth(slope, 0.08, 0.3);
  }

  // Fine heights: the grid's own triangles + (smooth surface - triangles + detail), scaled by freedom.
  const fs = n * k + 1, fine = new Float32Array(fs * fs), freedom = new Float32Array(fs * fs), erodeMask = new Float32Array(fs * fs);
  const cell = size / (n * k);
  const H = (ix, iz) => coarseH[clamp(iz, 0, n) * cs + clamp(ix, 0, n)];
  const row = new Float64Array(4);
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
    const a = iz * cs + ix, b = a + cs;
    const h00 = coarseH[a], h10 = coarseH[a + 1], h01 = coarseH[b], h11 = coarseH[b + 1];
    const lo = Math.min(h00, h10, h01, h11), hi = Math.max(h00, h10, h01, h11), pad = 0.15 * (hi - lo) + 0.2;
    const lastZ = iz === n - 1 ? k : k - 1, lastX = ix === n - 1 ? k : k - 1;
    for (let sz = 0; sz <= lastZ; sz++) for (let sx = 0; sx <= lastX; sx++) {
      const u = sx / k, v = sz / k, fi = (iz * k + sz) * fs + (ix * k + sx);
      const lin = u + v <= 1 ? h00 * (1 - u - v) + h01 * v + h10 * u : h11 * (u + v - 1) + h10 * (1 - v) + h01 * (1 - u);
      const bil = (q) => q[a] * (1 - u) * (1 - v) + q[a + 1] * u * (1 - v) + q[b] * (1 - u) * v + q[b + 1] * u * v;
      const w = bil(free);
      freedom[fi] = w;
      if (w <= 0.0005) { fine[fi] = lin; continue; }
      for (let r = 0; r < 4; r++) row[r] = catmull(H(ix - 1, iz - 1 + r), H(ix, iz - 1 + r), H(ix + 1, iz - 1 + r), H(ix + 2, iz - 1 + r), u);
      const cat = clamp(catmull(row[0], row[1], row[2], row[3], v), lo - pad, hi + pad);
      const x = -size / 2 + (ix * k + sx) * cell, z = -size / 2 + (iz * k + sz) * cell;
      const detail = groundDetail(x, z, bil(fForest), bil(fSnow), bil(fDesert), bil(fSteppe), bil(fRock));
      fine[fi] = lin + w * ((cat - lin) * SCULPT.catmull + detail);
      erodeMask[fi] = bil(fErode);
    }
  }

  // Water erosion on the mountains and hills.
  const E = SCULPT.erosion, areaKm2 = (size / 1000) ** 2;
  let erodeArea = 0; for (let i = 0; i < erodeMask.length; i++) erodeArea += erodeMask[i] > 0.25 ? 1 : 0;
  const drops = Math.round(E.dropsPerKm2 * areaKm2 * (erodeArea / erodeMask.length) * (k / 3) ** 2);
  const erosion = drops > 0 ? erodeHeights(fine, fs, cell, erodeMask, { ...E, drops }) : { drops: 0, eroded: 0, deposited: 0 };

  // The mountain trail, cut as a bench into the sculpted slope.
  let trailResult = null;
  if (trail) {
    try {
      const sampleFree = (x, z) => gridTriangleHeight(freedom, fs, size, x, z);
      const heightOnFine = (x, z) => gridTriangleHeight(fine, fs, size, x, z);
      const plan = planMountainTrail(heightOnFine, { open: (x, z) => sampleFree(x, z) > 0.6 });
      const carved = carveTrail({ heights: fine, side: fs, size, cell }, plan);
      trailResult = { ...plan, mask: carved.mask, maxCut: carved.maxCut, maxFill: carved.maxFill, sections: trailSections(plan) };
      // Plants, rocks and grass keep off the trail the way they keep off the roads.
      world.trailSections = trailSections(plan);
      const roads = world.roadClearance, trailGuard = makeRoadClearanceGuard(world.trailSections);
      world.roadClearance = roads ? (x, z, r = 0) => roads(x, z, r) || trailGuard(x, z, r) : trailGuard;
    } catch (error) {
      console.warn("[Fallen Sky] The mountain trail was not laid.", error);
      trailResult = { skipped: "trail-failed" };
    }
  }

  const heightAt = (x, z) => gridTriangleHeight(fine, fs, size, x, z);
  const original = world.getTerrainHeight;
  world.getTerrainHeight = heightAt;
  world.terrainFine = { heights: fine, side: fs, k, cell, size, freedom, trailMask: trailResult?.mask || null };

  // The page's own scatter (placed before this pass) follows the new ground, keeping each model's offset.
  const matrix = new THREE.Matrix4();
  let regrounded = 0;
  for (const mesh of world.scatterGroup?.children || []) {
    if (!mesh.isInstancedMesh) continue;
    let moved = false;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix); const e = matrix.elements;
      if (e[13] < -10 || !Number.isFinite(e[12] + e[13] + e[14]) || Math.hypot(e[0], e[1], e[2]) < 0.005) continue;
      const dy = heightAt(e[12], e[14]) - original(e[12], e[14]);
      if (!Number.isFinite(dy) || Math.abs(dy) < 1e-4) continue;
      e[13] += dy; mesh.setMatrixAt(i, matrix); moved = true; regrounded++;
    }
    if (moved) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingBox?.(); mesh.computeBoundingSphere?.(); }
  }
  return { side: fs, k, cell, heights: fine, freedom, heightAt, erosion, trail: trailResult, regrounded };
}

/**
 * Stage 2: the sculpted ground mesh, in place of the facets. Smooth shared vertices, smooth normals, a colour per
 * vertex from the surface painter (painter.sample), the grit maps on top. Returns the same summary the facets did
 * ({ triangles, facets: counts by surface kind, facetKind per triangle, kindNames }) for the passes and tests that
 * read it.
 */
export function buildSculptedGround(THREE, world) {
  const painter = world.surfacePainter, fineGrid = world.terrainFine;
  if (!painter?.sample || !fineGrid) return { skipped: "sculpt-or-surface-missing" };
  const { heights, side, size, cell } = fineGrid, n = side - 1, count = side * side;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const sand = new Float32Array(count), dirt = new Float32Array(count), kindOf = new Uint8Array(count);
  const target = new THREE.Color(), uvTile = 5;
  // Canopy shade: under and round every tree the ground is darker and strewn with fallen leaves and needles.
  const trees = [...(world.lowPolyForest?.trees || []), ...(world.botanicalReview?.treePoints || [])];
  const treeBins = new Map(), bin = 12, tkey = (bx, bz) => bx + "," + bz;
  for (const t of trees) { if (!Number.isFinite(t.x + t.z)) continue; const k = tkey(Math.floor(t.x / bin), Math.floor(t.z / bin)); if (!treeBins.has(k)) treeBins.set(k, []); treeBins.get(k).push(t); }
  const canopyAt = (x, z) => {
    let shade = 0; const bx = Math.floor(x / bin), bz = Math.floor(z / bin);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const t of treeBins.get(tkey(bx + dx, bz + dz)) || []) {
      const R = 3.4 + 2.6 * Math.min(1.6, t.s || 1), d = Math.hypot(t.x - x, t.z - z); if (d < R) shade += (1 - d / R) * (1 - d / R);
    }
    return Math.min(1, shade);
  };
  const kinds = new Uint32Array(painter.SURFACE_NAMES.length);
  for (let iz = 0; iz <= n; iz++) for (let ix = 0; ix <= n; ix++) {
    const i = iz * side + ix, x = -size / 2 + ix * cell, z = -size / 2 + iz * cell, y = heights[i];
    const l = heights[iz * side + Math.max(0, ix - 1)], r = heights[iz * side + Math.min(n, ix + 1)];
    const d = heights[Math.max(0, iz - 1) * side + ix], u = heights[Math.min(n, iz + 1) * side + ix];
    const sx = (ix > 0 && ix < n ? 2 : 1) * cell, sz = (iz > 0 && iz < n ? 2 : 1) * cell;
    let nx = -(r - l) / sx, ny = 1, nz = -(u - d) / sz; const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    nor[i * 3] = nx; nor[i * 3 + 1] = ny; nor[i * 3 + 2] = nz;
    const cavity = (l + r + d + u) / 4 - y; // > 0 in a hollow, < 0 on a crest
    // The colour reads the steeper side of each vertex (a cliff's lip and foot are rock too); the light keeps the
    // smooth normal.
    const gxp = Math.max(Math.abs(r - l) / sx, 0.8 * Math.max(Math.abs(r - y), Math.abs(y - l)) / cell) * Math.sign(r - l || 1);
    const gzp = Math.max(Math.abs(u - d) / sz, 0.8 * Math.max(Math.abs(u - y), Math.abs(y - d)) / cell) * Math.sign(u - d || 1);
    const pl = Math.hypot(gxp, 1, gzp);
    const res = painter.sample(x, z, y, -gxp / pl, 1 / pl, -gzp / pl, target, cavity);
    col[i * 3] = target.r; col[i * 3 + 1] = target.g; col[i * 3 + 2] = target.b;
    const canopy = treeBins.size && res.kind !== 7 && res.kind !== 9 && res.kind !== 3 ? canopyAt(x, z) : 0; // not on water beds, town paving or sand
    if (canopy > 0.02 && y > 0.4) {
      const litter = vnoise(x / 1.9, z / 1.9, 7411), tone = 1 - canopy * 0.26;
      const lr = 0.1 + litter * 0.04, lg = 0.07 + litter * 0.03, lb = 0.03; // leaf and needle litter (linear: sRGB ~#5a4a30)
      const m = canopy * (0.35 + 0.35 * litter);
      target.r = (target.r + (lr - target.r) * m) * tone; target.g = (target.g + (lg - target.g) * m) * tone; target.b = (target.b + (lb - target.b) * m) * tone;
      col[i * 3] = target.r; col[i * 3 + 1] = target.g; col[i * 3 + 2] = target.b;
    }
    const worn = fineGrid.trailMask ? fineGrid.trailMask[i] : 0;
    if (worn > 0) { // the trail's tread: packed earth and grit, a little paler in the middle
      const g = 0.9 + 0.2 * vnoise(x / 1.7, z / 1.7, 7401);
      target.r += (0.19 * g - target.r) * worn * 0.85; target.g += (0.135 * g - target.g) * worn * 0.85; target.b += (0.075 * g - target.b) * worn * 0.85; // packed earth, sRGB ~#78654c
      col[i * 3] = target.r; col[i * 3 + 1] = target.g; col[i * 3 + 2] = target.b;
    }
    sand[i] = res.sand; dirt[i] = Math.max(res.dirt, worn); kindOf[i] = res.kind;
    uv[i * 2] = x / uvTile; uv[i * 2 + 1] = z / uvTile;
  }
  // Two triangles a cell with the grid's own diagonal, wound to face up.
  const index = count > 65535 ? new Uint32Array(n * n * 6) : new Uint16Array(n * n * 6);
  const facetKind = new Uint8Array(n * n * 2);
  let o = 0, t = 0;
  const vote = (a, b, c) => { const ka = kindOf[a], kb = kindOf[b], kc = kindOf[c]; return ka === kb || ka === kc ? ka : kb === kc ? kb : ka; };
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
    const a = iz * side + ix, b = a + side;
    index[o++] = a; index[o++] = b; index[o++] = a + 1;
    index[o++] = b; index[o++] = b + 1; index[o++] = a + 1;
    let kind = vote(a, b, a + 1); facetKind[t++] = kind; kinds[kind]++;
    kind = vote(b, b + 1, a + 1); facetKind[t++] = kind; kinds[kind]++;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("reviewSandMask", new THREE.BufferAttribute(sand, 1));
  geometry.setAttribute("reviewDirtMask", new THREE.BufferAttribute(dirt, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.sculpt = { side, cell, size, subdivisions: fineGrid.k };

  const grid = coarseGrid(world);
  world.terrainGrid = grid;
  const old = world.terrainMesh.geometry;
  world.terrainMesh.geometry = geometry;
  if (old !== grid.geo) old.dispose?.();
  const mat = world.terrainMat, maps = createGroundGritMaps(THREE), previous = [mat.normalMap, mat.roughnessMap];
  mat.normalMap = maps.normalMap; mat.roughnessMap = maps.roughnessMap;
  mat.normalScale?.set(0.24, 0.24); mat.roughness = 0.94; mat.metalness = 0.0; mat.flatShading = false; mat.vertexColors = true; mat.needsUpdate = true;
  for (const tex of previous) tex?.dispose?.();
  const facets = {};
  painter.SURFACE_NAMES.forEach((name, i) => { facets[name] = kinds[i]; });
  return { triangles: n * n * 2, vertices: count, facets, facetKind, kindNames: painter.SURFACE_NAMES, sculpted: true, dispose() { grid.geo.dispose(); } };
}

/** The colour of the drawn ground at (x, z) (bilinear over the sculpted mesh's vertex colours). */
export function sculptedColourAt(world, x, z, out) {
  const g = world.terrainMesh.geometry, info = g.userData?.sculpt, c = g.attributes.color;
  if (!info || !c) return null;
  const n = info.side - 1, gx = clamp((x + info.size / 2) / info.cell, 0, n - 1e-6), gz = clamp((z + info.size / 2) / info.cell, 0, n - 1e-6);
  const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz, a = iz * info.side + ix, b = a + info.side;
  const w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], ids = [a, a + 1, b, b + 1];
  out.r = out.g = out.b = 0;
  for (let q = 0; q < 4; q++) { out.r += c.getX(ids[q]) * w[q]; out.g += c.getY(ids[q]) * w[q]; out.b += c.getZ(ids[q]) * w[q]; }
  return out;
}
