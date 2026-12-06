// Natural road edges for the atlas map. Owner, 2026-12-05: "the road that goes through the map, it
// just doesn't look natural. You see, most roads aren't perfect ... the very edges of them, they're
// not perfect. If we could do some type of landscaping to go along the road area, that would make it
// look more natural".
//
// What was unnatural (measured on main 65dbcd6): the road is the owner's RoadForge ribbon, exactly
// 6.4 m wide with two ruled edges, and every planting pass keeps 12 m away from it, so it runs down
// the middle of a bare strip 30 m wide.
//
// Two things are added; the road itself, its width, its surface and its walk rules are not touched.
//   1. Edges. Along both sides, irregular low patches lie over the edge line: tongues in the colour of
//      the ground beside the road, which reach up to a metre onto the road, and aprons in the road's
//      own dirt, which spill up to a metre and a half out of it. The ruled line is gone; the road is
//      between about 4.6 and 9 m wide to the eye. The patches are draped on the ground facet by facet
//      with RoadForge's own draping, a few centimetres up, and are not floor or wall: the feet still
//      walk on the road and the ground under them.
//   2. Planting (planRoadVerges, used by atlasStudioProps): grass right up to the edge and thinning
//      out, wildflowers, pebbles at the edge, and bushes in loose runs a few metres back; in the sand
//      and the snow, stones and that ground's own bush. Nothing here stops the player.
import { sculptedColourAt } from "../landscaping/atlasTerrainSculpt.mjs";
import { drapeRoadTriangles, atlasTerrainSampler, roadForgeTerritory } from "../roadForge/roadForgeTerrain.mjs";
import { atlasLandscapeProtection } from "../landscaping/atlasSurfaceReview.mjs";
import { cellHash, gfbm } from "../landscaping/atlasTerrainForms.mjs";
import { bushSpeciesAt } from "./atlasBushes.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export const ROAD_EDGE = Object.freeze({
  spacing: [1.3, 3.6],     // metres between patches along one side
  tongue: Object.freeze({ share: 0.5, along: [0.9, 2.5], across: [0.4, 0.95], inset: [0.05, 0.55], lift: 0.05 }),
  apron: Object.freeze({ share: 0.38, along: [1.0, 2.8], across: [0.5, 1.35], outset: [0.05, 0.75], lift: 0.032 }),
  gravel: Object.freeze({ along: [0.5, 1.1], across: [0.3, 0.6], lift: 0.058 }),
  fullWidth: 3.1,          // patches only where the road has its full half width (not on a bridge approach)
  // Where a road stops in open country (the page's roads run to the middle of a site and stop with a
  // square cut): over its last metres the ground closes in from both sides, and loose dirt lies beyond.
  end: Object.freeze({ fade: 8.5, step: 0.8, junction: 5, beyond: 5.5, loose: 9, townMargin: 10, sanctumClearing: 60 }),
  cell: 256,               // patches are drawn in squares of this size
  // RoadForge's own dirt tones per territory (roadBase, roadMid of its TERRITORIES table)
  dirt: Object.freeze({ forest: ["#5d432c", "#705337"], winter: ["#dde9f5", "#eef5fc"], desert: ["#d6a96e", "#e3bc84"] }),
});

export const VERGE_LAYOUT = Object.freeze({
  reach: 12,               // the strip the other planting passes leave bare, from the road's edge (m)
  step: 1.6,               // a station every 1.6 m along each side
  bushBack: 2.2,           // bushes stand at least this far from the edge
  townMargin: 8, vortexClearing: 24,
  sanctumClearing: 180,    // the lunar sanctum's clearing stays open, as the forest and the other props keep it
});

/** The dry road as RoadForge built it: runs of { x, z, half, d } points 0.55 m apart (bridges are gaps). */
export function dryRoadRuns(world) {
  const runs = []; let run = null, d = 0;
  for (const s of world.roadForge?.clearanceSections || []) {
    const last = run?.[run.length - 1];
    if (!last || Math.hypot(last.x - s.a.x, last.z - s.a.z) > 0.02) { run = [{ x: s.a.x, z: s.a.z, half: s.halfWidth, d: 0 }]; runs.push(run); d = 0; }
    d += Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
    run.push({ x: s.b.x, z: s.b.z, half: s.halfWidth, d });
  }
  return runs.filter((r) => r.length > 4);
}

/** Point at distance `at` along a run, with the unit normal to its left (n) and the half width there. */
function along(run, at, cursor) {
  let i = cursor.i; while (i + 2 < run.length && run[i + 1].d < at) i++;
  cursor.i = i;
  const a = run[i], b = run[i + 1], l = Math.max(1e-6, b.d - a.d), t = clamp((at - a.d) / l), fx = (b.x - a.x) / l, fz = (b.z - a.z) / l;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, fx, fz, nx: -fz, nz: fx, half: Math.min(a.half, b.half) };
}

/** The colour of the ground facet under (x, z), from the facet mesh the landscaping drew. */
export function facetColourAt(world, x, z, out) {
  if (sculptedColourAt(world, x, z, out)) return out; // the sculpted ground (atlasTerrainSculpt.mjs)
  const geometry = world.terrainMesh.geometry, n = geometry.userData?.facets?.cellsPerSide, colour = geometry.attributes.color;
  if (!n || !colour) { out.r = out.g = out.b = 0.3; return out; }
  const size = world.WORLD_SIZE, gx = clamp(((x + size / 2) * n) / size, 0, n - 1e-6), gz = clamp(((z + size / 2) * n) / size, 0, n - 1e-6);
  const ix = Math.floor(gx), iz = Math.floor(gz), first = ((iz * n + ix) * 2 + (gx - ix + (gz - iz) <= 1 ? 0 : 1)) * 3;
  out.r = (colour.getX(first) + colour.getX(first + 1) + colour.getX(first + 2)) / 3;
  out.g = (colour.getY(first) + colour.getY(first + 1) + colour.getY(first + 2)) / 3;
  out.b = (colour.getZ(first) + colour.getZ(first + 1) + colour.getZ(first + 2)) / 3;
  return out;
}

/** Lay the edge patches. Run after installTerrainFacets (it reads the facets' colours). */
export function installRoadEdges(THREE, world, { layout = ROAD_EDGE, towns = [], sanctum = null } = {}) {
  const runs = dryRoadRuns(world);
  if (!runs.length) return { skipped: "no-dry-road" };
  const height = atlasTerrainSampler(world), waterY = world.waterMesh?.position?.y ?? -0.35;
  const side = Math.round(Math.sqrt(world.terrainGrid?.p?.count ?? 0));
  if (!(side > 1)) return { skipped: "unexpected-terrain-grid" };
  const cells = new Map(), mix = (a, b, t) => a + (b - a) * t;
  let patches = 0, seq = 0;
  const TONGUE = 0, APRON = 1, GRAVEL = 2;
  // One patch: a seven-sided fan round (cx, cz), `ra` along the road and `rc` across it, in the frame of `p`.
  // `even` rounds the rim (the closing patches of a road's end must not leave gaps between them).
  const patch = (kind, lift, cx, cz, p, ra, rc, turn, tone, even = 0) => {
    if (height(cx, cz) < waterY + 0.12) return;
    const key = Math.floor(cx / layout.cell) + "," + Math.floor(cz / layout.cell);
    if (!cells.has(key)) cells.set(key, { pos: [], uv: [], idx: [] });
    const g = cells.get(key), base = g.pos.length / 3, rim = 7;
    const push = (x, z) => { g.pos.push(x, height(x, z) + lift, z); g.uv.push(kind, tone); };
    push(cx, cz);
    for (let k = 0; k < rim; k++) {
      const a = turn + (k / rim) * Math.PI * 2, reach = even ? 0.9 + 0.2 * cellHash(seq, 20 + k, 6107) : 0.68 + 0.5 * cellHash(seq, 20 + k, 6107);
      const u = Math.cos(a) * ra * reach, v = Math.sin(a) * rc * reach; // u along the road, v across it
      push(cx + p.fx * u + p.nx * v, cz + p.fz * u + p.nz * v);
    }
    for (let k = 0; k < rim; k++) g.idx.push(base, base + 1 + ((k + 1) % rim), base + 1 + k); // wound to face up
    patches++;
  };
  runs.forEach((run, r) => {
    const total = run[run.length - 1].d;
    for (const sideSign of [-1, 1]) {
      const cursor = { i: 0 };
      let at = 1.2 + cellHash(r, sideSign, 6101) * 2;
      while (at < total - 1.2) {
        seq++;
        const h = (k) => cellHash(seq, k, 6103), p = along(run, at, cursor);
        at += mix(layout.spacing[0], layout.spacing[1], h(1));
        if (p.half < layout.fullWidth) continue; // a bridge approach narrows to the deck: left as built
        const roll = h(2), kind = roll < layout.tongue.share ? TONGUE : roll < layout.tongue.share + layout.apron.share ? APRON : GRAVEL;
        const spec = kind === TONGUE ? layout.tongue : kind === APRON ? layout.apron : layout.gravel;
        const ra = mix(spec.along[0], spec.along[1], h(3) * h(3)), rc = mix(spec.across[0], spec.across[1], h(4));
        const shift = kind === TONGUE ? -mix(spec.inset[0], spec.inset[1], h(5)) : kind === APRON ? mix(spec.outset[0], spec.outset[1], h(5)) : (h(5) - 0.5) * 0.5;
        const cx = p.x + p.nx * sideSign * (p.half + shift), cz = p.z + p.nz * sideSign * (p.half + shift);
        patch(kind, spec.lift, cx, cz, p, ra, rc, h(6) * Math.PI * 2, h(7));
      }
    }
  });
  // Open ends.
  const ends = [];
  runs.forEach((run, r) => {
    const total = run[run.length - 1].d;
    if (total < layout.end.fade + 2) return;
    for (const [at, sign] of [[0, -1], [total, 1]]) {
      const p = along(run, at, { i: 0 });
      if (p.half < layout.fullWidth) continue; // a bridge takes the road on
      if (runs.some((other, o) => o !== r && other.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < layout.end.junction))) continue; // a junction
      if (towns.some((t) => Math.abs(p.x - t.x) < t.halfX + layout.end.townMargin && Math.abs(p.z - t.z) < t.halfZ + layout.end.townMargin)) continue; // a town's own paving
      if (sanctum && Math.hypot(p.x - sanctum.x, p.z - sanctum.z) < layout.end.sanctumClearing) continue;
      ends.push({ x: p.x, z: p.z, run: r, at });
      for (let back = 0; back <= layout.end.fade; back += layout.end.step) {
        const q = along(run, at - sign * back, { i: 0 }), closing = Math.pow(1 - back / layout.end.fade, 1.35); // 1 at the very end
        for (const sideSign of [-1, 1]) {
          seq++;
          const h = (k) => cellHash(seq, k, 6131), reach = q.half * closing * (0.82 + 0.3 * h(1)); // how far the ground comes in from this edge
          if (reach < 0.25) continue;
          const mid = q.half - reach / 2 + 0.25;
          patch(TONGUE, layout.tongue.lift, q.x + q.nx * sideSign * mid, q.z + q.nz * sideSign * mid, q, 0.75 + h(2) * 0.6, reach / 2 + 0.45, h(3) * Math.PI * 2, h(4), 1);
        }
      }
      // The cut itself, and loose dirt beyond it.
      for (let k = -1; k <= 1; k++) { seq++; patch(TONGUE, layout.tongue.lift, p.x + p.nx * k * p.half * 0.62 + p.fx * sign * 0.35, p.z + p.nz * k * p.half * 0.62 + p.fz * sign * 0.35, p, 1.0, p.half * 0.5, cellHash(seq, 5, 6131) * Math.PI * 2, cellHash(seq, 6, 6131), 1); }
      for (let k = 0; k < layout.end.loose; k++) {
        seq++;
        const h = (j) => cellHash(seq, j, 6137), out = 0.4 + Math.pow(h(1), 1.4) * layout.end.beyond, wide = (h(2) - 0.5) * 2 * (p.half * 0.9 + out * 0.35);
        const kind = h(3) < 0.7 ? APRON : GRAVEL, small = 1 - 0.55 * (out / layout.end.beyond);
        patch(kind, kind === APRON ? layout.apron.lift : layout.gravel.lift, p.x + p.fx * sign * out + p.nx * wide, p.z + p.fz * sign * out + p.nz * wide, p, (0.5 + h(4) * 0.9) * small, (0.35 + h(5) * 0.6) * small, h(6) * Math.PI * 2, h(7));
      }
    }
  });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 });
  material.name = "atlas-road-edge";
  const root = new THREE.Group(); root.name = "atlas-road-edges";
  const ground = { r: 0, g: 0, b: 0 }, dirtA = new THREE.Color(), dirtB = new THREE.Color();
  let triangles = 0;
  for (const g of cells.values()) {
    drapeRoadTriangles(g, world.WORLD_SIZE, side, height);
    const position = new Float32Array(g.idx.length * 3), colour = new Float32Array(g.idx.length * 3);
    for (let t = 0; t < g.idx.length; t += 3) {
      const ia = g.idx[t], ib = g.idx[t + 1], ic = g.idx[t + 2];
      const mx = (g.pos[ia * 3] + g.pos[ib * 3] + g.pos[ic * 3]) / 3, mz = (g.pos[ia * 3 + 2] + g.pos[ib * 3 + 2] + g.pos[ic * 3 + 2]) / 3;
      const kind = Math.round(g.uv[ia * 2]), tone = g.uv[ia * 2 + 1];
      let cr, cg, cb;
      if (kind === TONGUE) { facetColourAt(world, mx, mz, ground); const k = 0.94 + tone * 0.1; cr = ground.r * k; cg = ground.g * k; cb = ground.b * k; }
      else {
        const pair = layout.dirt[roadForgeTerritory(mx, mz, height(mx, mz))] || layout.dirt.forest;
        dirtA.set(pair[0]); dirtB.set(pair[1]); dirtA.lerp(dirtB, kind === GRAVEL ? 0.75 + tone * 0.5 : tone);
        const k = kind === GRAVEL ? 1.12 : 0.96 + cellHash(ia, ic, 6113) * 0.1; cr = dirtA.r * k; cg = dirtA.g * k; cb = dirtA.b * k;
      }
      for (const [k, i] of [[0, ia], [1, ib], [2, ic]]) {
        position.set([g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], (t + k) * 3);
        colour.set([cr, cg, cb], (t + k) * 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "atlas-road-edge-patches"; mesh.receiveShadow = true; mesh.castShadow = false; mesh.raycast = () => {}; mesh.matrixAutoUpdate = false;
    mesh.userData.ownerBotanicalVisual = true; // drawn only: never a floor or a wall
    root.add(mesh); triangles += g.idx.length / 3;
  }
  world.root.add(root); root.updateMatrixWorld(true);
  return { root, patches, triangles, meshes: root.children.length, runs: runs.length, ends, dispose() { root.removeFromParent(); for (const m of root.children) m.geometry.dispose(); material.dispose(); } };
}

/**
 * Planting for the strip beside the roads. `fields(x, z)` are the landscape's biome fields; `towns`
 * the gated towns' plateaus. Returns { rocks: [], pebbles, bushes, flowers, grass } in the studio
 * props' own point shapes; nothing in it is large enough to stop the player.
 */
export function planRoadVerges(world, { fields, towns = [], sanctum = null, layout = VERGE_LAYOUT } = {}) {
  const out = { pebbles: [], bushes: [], flowers: [], grass: [] };
  const runs = dryRoadRuns(world);
  if (!runs.length || typeof fields !== "function") return out;
  const blocked = atlasLandscapeProtection(world, { roads: false, released: true });
  const vortices = (world.activeVortices || []).map((v) => ({ x: v.group?.position?.x ?? v.x, z: v.group?.position?.z ?? v.z }));
  const open = (x, z) => Math.abs(x) < 972 && Math.abs(z) < 972 && !blocked(x, z) &&
    !towns.some((t) => Math.abs(x - t.x) < t.halfX + layout.townMargin && Math.abs(z - t.z) < t.halfZ + layout.townMargin) &&
    !(sanctum && Math.hypot(x - sanctum.x, z - sanctum.z) < layout.sanctumClearing) &&
    !vortices.some((v) => Math.hypot(x - v.x, z - v.z) < layout.vortexClearing);
  const ground = (x, z, spread) => {
    let low = world.getTerrainHeight(x, z), high = low;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6, h = world.getTerrainHeight(x + Math.cos(a) * spread, z + Math.sin(a) * spread); low = Math.min(low, h); high = Math.max(high, h); }
    return { low, slope: (high - low) / (2 * spread) };
  };
  let seq = 0;
  runs.forEach((run) => {
    const total = run[run.length - 1].d;
    for (const sideSign of [-1, 1]) {
      const cursor = { i: 0 };
      for (let at = 0.8; at < total - 0.8; at += layout.step) {
        seq++;
        const h = (k) => cellHash(seq, k, 6211), p = along(run, at + (h(1) - 0.5) * layout.step * 0.8, cursor);
        const spot = (back) => ({ x: p.x + p.nx * sideSign * (p.half + back), z: p.z + p.nz * sideSign * (p.half + back) });
        const plant = (back, radius) => {
          const s = spot(back); if (!open(s.x, s.z) || world.roadClearance?.(s.x, s.z, radius)) return null;
          const f = fields(s.x, s.z); if (!f || !(f.y > f.water + 0.35)) return null;
          return { ...s, f: { desert: f.desert, snow: f.snow, steppe: f.steppe, forest: f.forest, oasis: f.oasis, y: f.y, line: f.line, water: f.water } };
        };
        const grassy = (f) => (1 - f.desert) * (1 - f.snow) * (1 - f.steppe * 0.85) * smooth(f.y - f.water, 0.6, 0.9) * (1 - smooth(f.y, 30, 42));
        // Grass: up to two tufts per station (one in two is kept, for the triangle count), crowded toward the edge.
        for (let k = 0; k < 2; k++) {
          const back = 0.25 + Math.pow(h(10 + k), 1.7) * (layout.reach - 0.4), s = plant(back, 0.15); if (!s) continue;
          if (h(12 + k) > grassy(s.f) * (0.52 - 0.26 * (back / layout.reach))) continue;
          const g = ground(s.x, s.z, 0.6); if (g.slope > 0.4) continue;
          out.grass.push({ x: s.x, z: s.z, y: g.low - 0.02, s: 0.9 + h(14 + k) * 0.8, rot: h(16 + k) * Math.PI * 2 });
        }
        // Pebbles at the edge: every second station or so.
        if (h(20) < 0.42) {
          const back = -0.25 + h(21) * 1.7, s = spot(back);
          if (open(s.x, s.z)) {
            const f = fields(s.x, s.z);
            if (f && f.y > f.water + 0.2) {
              const snowy = Math.max(f.snow, f.y > f.line ? 1 : 0), kind = snowy > 0.5 ? "snowy" : Math.max(f.desert, f.steppe * 0.9) > 0.5 ? "sandstone" : h(22) < 0.5 ? "crag" : "mossy";
              const scale = 0.1 + Math.pow(h(23), 2) * 0.24;
              out.pebbles.push({ x: s.x, z: s.z, y: world.getTerrainHeight(s.x, s.z) - 0.05 * scale, s: scale, rot: h(24) * Math.PI * 2, kind });
            }
          }
        }
        // Wildflowers: here and there in the green.
        if (h(30) < 0.08) {
          const s = plant(0.9 + h(31) * (layout.reach - 1.4), 0.8);
          if (s && h(32) < grassy(s.f) * (1 - s.f.forest * 0.5)) {
            const g = ground(s.x, s.z, 0.9);
            if (g.slope <= 0.4) out.flowers.push({ x: s.x, z: s.z, y: g.low - 0.02, s: 0.85 + h(33) * 0.55, rot: h(34) * Math.PI * 2 });
          }
        }
        // Bushes in loose runs: a slow field along the road decides where a run stands.
        if (h(40) < 0.3) {
          const s = plant(layout.bushBack + Math.pow(h(41), 1.3) * (layout.reach - layout.bushBack - 0.6), 1.3);
          if (s) {
            const hedge = smooth(gfbm(s.x * 0.016 + 5, s.z * 0.016 - 8, 2, 6217), 0.44, 0.62);
            const snowy = Math.max(s.f.snow, s.f.y > s.f.line ? 1 : 0), dry = Math.max(s.f.desert, s.f.steppe * 0.9);
            const chance = Math.max(snowy, dry) > 0.5 ? 0.16 + 0.3 * hedge : 0.1 + 0.75 * hedge;
            if (h(42) < chance) {
              const scale = 0.75 + h(43) * 0.5, g = ground(s.x, s.z, scale);
              if (g.slope <= 0.45) out.bushes.push({ x: s.x, z: s.z, y: g.low - 0.03, s: scale, rot: h(44) * Math.PI * 2, species: bushSpeciesAt(s.x, s.z, s.f, h(45)) });
            }
          }
        }
      }
    }
  });
  return out;
}
