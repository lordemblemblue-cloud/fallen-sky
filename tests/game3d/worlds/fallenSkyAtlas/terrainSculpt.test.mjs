// The sculpted ground, the explorable mountain and the forest floor (owner, 2026-12-06: "focus on cultivating and
// sculpturing with no flat surfaces ... No poly type of sculpture ... We mainly want to focus on the forest. There
// should be a mountain area that you should be able to explore, like how you have on Skyrim").
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { atlasCanvasDocument as document } from "./canvasStub.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import { EXPLORABLE_PEAK, biomeAt, peakLift, peakShape, snowLine } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs";
import { SCULPT, erodeHeights, gridTriangleHeight, groundDetail, sculptSubdivisions } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasTerrainSculpt.mjs";
import { MOUNTAIN_TRAIL, carveTrail, planMountainTrail } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasMountainTrail.mjs";
import { FOREST_FLOOR } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasForestFloor.mjs";

test("ground detail: no land is left dead flat, each land has its own texture", () => {
  const spread = (f, s, d, st, rock) => {
    let lo = Infinity, hi = -Infinity;
    for (let x = 0; x < 200; x += 3.7) for (let z = 0; z < 200; z += 4.1) { const h = groundDetail(x, z, f, s, d, st, rock); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo;
  };
  const meadow = spread(0, 0, 0, 0, 0), forest = spread(1, 0, 0, 0, 0), snow = spread(0, 1, 0, 0, 0), desert = spread(0, 0, 1, 0, 0), rock = spread(0, 0, 0, 0, 1);
  assert.ok(meadow > 0.6 && meadow < 2.5, `meadow swells ${meadow}`);
  assert.ok(forest > meadow, `the forest floor is rougher than a meadow (${forest} vs ${meadow})`);
  assert.ok(rock > forest, `broken rock is rougher still (${rock})`);
  assert.ok(desert < meadow * 0.4, `the dunes keep their own forms (${desert})`);
  assert.ok(snow > 0.4, `snow drifts (${snow})`);
  assert.equal(groundDetail(12.5, 40.25, 0.4, 0, 0, 0, 0), groundDetail(12.5, 40.25, 0.4, 0, 0, 0, 0), "deterministic");
});

test("subdivisions follow the graphics preset; the sampler reads the mesh's own triangles", () => {
  assert.equal(sculptSubdivisions({ quality: "high" }), SCULPT.subdivisions);
  assert.equal(sculptSubdivisions({ quality: "low" }), SCULPT.lowSubdivisions);
  assert.equal(sculptSubdivisions({ quality: "high", tighten: "performance" }), SCULPT.lowSubdivisions);
  const side = 3, h = Float32Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8]); // 2 x 2 cells over 20 m
  assert.equal(gridTriangleHeight(h, side, 20, -10, -10), 0);
  assert.equal(gridTriangleHeight(h, side, 20, 10, 10), 8);
  assert.ok(Math.abs(gridTriangleHeight(h, side, 20, -5, -10) - 0.5) < 1e-9);
});

test("water erosion cuts and fills only where the mask lets it", () => {
  const side = 65, heights = new Float32Array(side * side), mask = new Float32Array(side * side);
  for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) { heights[z * side + x] = 40 - Math.hypot(x - 32, z - 32) * 1.1 + Math.sin(x * 0.7) * 0.5; mask[z * side + x] = x < 32 ? 1 : 0; }
  const before = heights.slice();
  const r = erodeHeights(heights, side, 2.8, mask, { ...SCULPT.erosion, drops: 4000 });
  assert.ok(r.eroded > 1 && r.deposited > 0.1, JSON.stringify(r));
  let changedFree = 0, changedLocked = 0;
  for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) {
    const d = Math.abs(heights[z * side + x] - before[z * side + x]);
    if (x < 31 && d > 1e-4) changedFree++;
    if (x > 33 && d > 1e-6) changedLocked++;
  }
  assert.ok(changedFree > 200, `the free half is shaped (${changedFree})`);
  assert.equal(changedLocked, 0, "the protected half keeps its level");
});

test("Southwood Peak: one tall peak in the south-west forest, its zones climbing with it", () => {
  const P = EXPLORABLE_PEAK;
  assert.ok(peakShape(P.x, P.z) > P.height * 0.6 && peakShape(P.x, P.z) > peakShape(P.x + 40, P.z), "the summit");
  assert.ok(peakShape(P.x + P.radius * 0.5, P.z) < peakShape(P.x + P.radius * 0.2, P.z), "it falls away from the top");
  assert.equal(peakShape(P.x + P.radius + 1, P.z), 0);
  assert.ok(peakLift(P.x, P.z) > 60 && peakLift(0, 0) === 0);
  assert.ok(snowLine(P.x, P.z) > snowLine(-300, -600) + 50, "the snow line stands high on the peak");
  assert.equal(biomeAt(P.x + 120, P.z, 70), "forest", "its lower slopes are forest");
});

test("the trail keeps a walking grade, winds round the mountain and is cut in as a bench", () => {
  // a test mountain: a cone 160 m high, 300 m across
  const P = { ...EXPLORABLE_PEAK, x: 0, z: 0, radius: 300, height: 160 };
  const heightAt = (x, z) => Math.max(0, 160 * Math.pow(1 - Math.min(1, Math.hypot(x, z) / 300), 1.4));
  const spec = { ...MOUNTAIN_TRAIL, peak: P, trailhead: { x: 280, z: 40 } };
  const trail = planMountainTrail(heightAt, { spec });
  const pts = trail.points;
  assert.ok(Math.hypot(pts.at(-1).x, pts.at(-1).z) < 8, "it reaches the summit");
  assert.ok(trail.climb > 140, `it climbs the mountain (${trail.climb})`);
  assert.ok(trail.length > trail.climb / MOUNTAIN_TRAIL.maxGrade, `it winds instead of running straight up (${trail.length} m)`);
  let steep = 0;
  for (let i = 1; i < pts.length; i++) if ((pts[i].y - pts[i - 1].y) / Math.max(1e-6, pts[i].d - pts[i - 1].d) > 0.3) steep++;
  assert.ok(steep / pts.length < 0.05, `the tread keeps a walkable grade (${steep} steep steps of ${pts.length})`);
  // carved into a grid: the tread is level across, at the trail's height
  const size = 700, side = 251, cell = size / (side - 1), heights = new Float32Array(side * side);
  for (let iz = 0; iz < side; iz++) for (let ix = 0; ix < side; ix++) heights[iz * side + ix] = heightAt(-size / 2 + ix * cell, -size / 2 + iz * cell);
  const { mask } = carveTrail({ heights, side, size, cell }, trail, spec);
  const mid = pts[Math.floor(pts.length * 0.4)];
  const tread = gridTriangleHeight(heights, side, size, mid.x, mid.z);
  assert.ok(Math.abs(tread - mid.y) < 0.6, `the tread is at the trail's height (${tread} vs ${mid.y})`);
  assert.ok(mask.some((m) => m > 0.9), "the tread is marked for its worn colour");
});

test("runtime: the sculpted ground keeps every map footprint, the trail climbs the peak, the forest floor is planted", () => {
  const scene = new THREE.Scene();
  const flat = createOwnerAtlasRuntime(THREE, new THREE.Scene(), { document, sculpt: false });
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
  const world = runtime.world;
  try {
    assert.ok(world.terrainSculpt && !world.terrainSculpt.skipped && world.terrainSculpt.k === 3);
    assert.ok(world.terrainSculpt.erosion.drops > 10000, "the mountains were eroded");
    // inside every map footprint and on every road the ground is the page's
    for (const m of world.MAPS_DATA) {
      if (m.code === "MAP01" || m.code === "MAP45") continue;
      for (const [dx, dz] of [[0, 0], [0.4, 0], [0, -0.4], [-0.4, 0.4]]) {
        const x = m.x + dx * m.w, z = m.z + dz * m.d;
        if (Math.abs(x) > 990 || Math.abs(z) > 990) continue;
        assert.ok(Math.abs(world.getTerrainHeight(x, z) - flat.world.getTerrainHeight(x, z)) < 0.02, `${m.code} footprint kept at ${x.toFixed(0)},${z.toFixed(0)}`);
      }
    }
    // open land is no longer flat: across a 60 m patch of forest there are rises and dips
    let lo = Infinity, hi = -Infinity, open = 0;
    for (let x = -420; x < -360; x += 2) for (let z = -560; z < -500; z += 2) {
      const d = world.getTerrainHeight(x, z) - flat.world.getTerrainHeight(x, z); lo = Math.min(lo, d); hi = Math.max(hi, d); open++;
    }
    assert.ok(hi - lo > 0.4, `sculpted relief over open land (${(hi - lo).toFixed(2)} m)`);
    // the trail
    const trail = world.terrainSculpt.trail;
    assert.ok(trail.points.length > 100 && trail.climb > 120, `trail ${trail.length?.toFixed(0)} m, climb ${trail.climb?.toFixed(0)} m`);
    assert.ok(trail.summit && Math.hypot(trail.summit.x - EXPLORABLE_PEAK.x, trail.summit.z - EXPLORABLE_PEAK.z) < 50, "it ends on Southwood Peak");
    // the tread is underfoot (at hairpins the turn is graded between its legs) and walkable all the way up
    const off = trail.points.filter((p) => Math.abs(world.getTerrainHeight(p.x, p.z) - p.y) > 0.8).length;
    assert.ok(off < trail.points.length * 0.12, `${off} of ${trail.points.length} trail points off the tread`);
    let steps = 0; const where = [];
    const scramble = trail.points.findIndex((p) => p.d > trail.length - 120); // the last 120 m are a scramble onto the summit
    for (let i = 1; i < scramble; i++) {
      const a = trail.points[i - 1], b = trail.points[i], run = Math.hypot(b.x - a.x, b.z - a.z);
      if (Math.abs(world.getTerrainHeight(b.x, b.z) - world.getTerrainHeight(a.x, a.z)) / Math.max(run, 0.5) > 0.45) { steps++; where.push(`${i}:${b.x.toFixed(0)},${b.z.toFixed(0)} ${((world.getTerrainHeight(b.x, b.z) - world.getTerrainHeight(a.x, a.z)) / Math.max(run, 0.5)).toFixed(2)}`); }
    }
    assert.ok(steps <= scramble * 0.03, `${steps} steep steps on the trail: ${where.join("; ")}`);
    assert.ok(world.roadClearance(trail.points[50].x, trail.points[50].z, 0), "plants keep off the trail");
    const marks = world.mountainTrail;
    assert.ok(marks.cairns >= 10 && marks.posts >= 3, `cairns ${marks.cairns}, posts ${marks.posts}`);
    runtime.updateFocus({ x: marks.summit.x, z: marks.summit.z });
    assert.ok(runtime.getBlockingColliders().some((c) => c.name === "summit-standing-stone"), "the summit stones are solid");
    // the forest floor
    const floor = world.forestFloor;
    assert.ok(floor.counts.logs > 300 && floor.counts.stumps > 300 && floor.counts.mushrooms > 200 && floor.counts.ferns > 3000, JSON.stringify(floor.counts));
    for (const log of floor.plan.log.slice(0, 200)) assert.ok(!world.roadClearance(log.x, log.z, 0.5), `a log on a road at ${log.x},${log.z}`);
    for (const fern of floor.plan.fern.filter((_, i) => i % 37 === 0)) assert.ok(Math.abs(fern.y - world.getTerrainHeight(fern.x, fern.z)) < 0.05, "ferns take root on the sculpted ground");
    assert.ok(FOREST_FLOOR.minForest > 0.5);
  } finally {
    runtime.dispose(); flat.dispose();
  }
});
