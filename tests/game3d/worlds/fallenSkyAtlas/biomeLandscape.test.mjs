// Whole-map landscaping, second pass (2026-12-04): biomes, land forms, town plateaus, the faceted
// ground, the oasis lagoon, forests and the studio props.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { atlasCanvasDocument as document } from "./canvasStub.mjs";
import { buildOwnerAtlasWorld } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasWorld.mjs";
import { installAtlasReliefReview } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasReliefReview.mjs";
import { readAtlasRoadSections } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/landscapeGeometry.mjs";
import {
  OASIS_POOLS, TOWN_PLATEAUS, biomeAt, biomeWeights, installBiomeTerrain, mountainShape, snowLine, waterLevelAt,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs";
import {
  DUNE_WIND, barchanHeight, carveAndSettle, gnoise, lagoonBasin, layoutDunes, ridgedField,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasTerrainForms.mjs";
import { buildFacetGeometry, createGroundGritMaps } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasTerrainFacets.mjs";
import {
  FOREST_SPECIES, buildLowPolyTreeData, forestDensity, rootedBase, FOREST_LAYOUT,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasLowPolyForest.mjs";
import {
  PROP_LAYOUT, ROCK_KINDS, buildCarvedRockGeometry, buildGrassTuftGeometry, buildWildflowerGeometry,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasStudioProps.mjs";
import { isSandGround, isSnowGround } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormLogic.mjs";
import { createWaterSurfaceIndex } from "../../../../src/components/game3d/axe/world/game3dWaterSurface.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";

test("biomes: desert south-east, oasis band, scrubland north-east, snow north-west, woodland west and south, meadow at the hub", () => {
  assert.equal(biomeAt(660, -280, 4), "desert");
  assert.equal(biomeAt(560, -600, 40), "desert", "a tall dune is still desert");
  assert.equal(biomeAt(640, 20, 10), "oasis");
  assert.equal(biomeAt(-600, 760, 60), "snow");
  assert.equal(biomeAt(-320, -60, 6), "forest");
  assert.equal(biomeAt(80, -420, 6), "forest");
  assert.equal(biomeAt(520, 300, 8), "steppe");
  assert.equal(biomeAt(0, -14, 2), "meadow");
  assert.equal(biomeAt(0, 0, -1), "water");
  // The desert follows the storms' sand rule (x > 340, z < -120) away from its warped edge.
  for (const [x, z] of [[500, -400], [700, -700], [450, -200]]) assert.ok(biomeWeights(x, z).desert > 0.9, `${x},${z}`);
  for (const [x, z] of [[100, 0], [-100, -100], [200, 300]]) assert.equal(biomeWeights(x, z).desert, 0, `${x},${z}`);
  // No ruled edges: each border wanders either side of the page's straight line (the storms keep the
  // line itself), by tens of metres but never far from it.
  const crossing = (weight, fixed, along, from, to) => { // where the weight passes 0.5 along a line across the border
    for (let t = from; t !== to; t += Math.sign(to - from)) { const [x, z] = along === "z" ? [fixed, t] : [t, fixed]; if (biomeWeights(x, z)[weight] >= 0.5) return t; }
    return NaN;
  };
  const wander = (list, line, name) => {
    const lo = Math.min(...list), hi = Math.max(...list);
    assert.ok(list.every(Number.isFinite), `${name} border found on every line`);
    assert.ok(hi - lo > 40, `${name} border wanders (${lo}..${hi})`);
    assert.ok(Math.abs(lo - line) < 130 && Math.abs(hi - line) < 130, `${name} border stays near ${line} (${lo}..${hi})`);
  };
  const xs = [], zs = [];
  for (let x = 420; x <= 680; x += 20) zs.push(crossing("desert", x, "z", 60, -320));   // the desert's north edge, walking south
  for (let z = -900; z <= -220; z += 40) xs.push(crossing("desert", z, "x", 180, 520));    // its west edge, walking east
  wander(zs, -127, "desert north"); wander(xs, 347, "desert west");
  const snowZ = [], snowX = [];
  for (let x = -900; x <= -460; x += 40) snowZ.push(crossing("snow", x, "z", 380, 760));   // the snowlands' south edge, walking north
  for (let z = 680; z <= 940; z += 20) snowX.push(crossing("snow", z, "x", -180, -540));   // their east edge, walking west
  wander(snowZ, 575, "snow south"); wander(snowX, -350, "snow east");
  // The lagoon has its own water level; the atlas water plane rules everywhere else.
  const pool = OASIS_POOLS[0];
  // Its banks are oasis on every side, wherever the desert's edge wanders.
  for (let a = 0; a < 6.28; a += 0.4) {
    const x = pool.x + Math.cos(a) * (pool.rx + pool.bank), z = pool.z + Math.sin(a) * (pool.rz + pool.bank), w = biomeWeights(x, z);
    assert.ok(w.desert === 0 && w.oasis === 1, `lagoon bank at ${x.toFixed(0)},${z.toFixed(0)}: desert ${w.desert}, oasis ${w.oasis}`);
  }
  assert.equal(waterLevelAt(pool.x, pool.z), pool.level);
  assert.equal(waterLevelAt(0, 0), -0.35);
  assert.equal(biomeAt(pool.x, pool.z, pool.level - 1), "water");
  // Snow line: low in the snowlands, never in the desert.
  assert.ok(snowLine(-600, 760) < 40 && snowLine(0, 300) > 50 && snowLine(600, -500) > 300);
});

test("storms: a tall dune is sand, not snow", () => {
  assert.ok(isSandGround(560, -600, 40) && !isSnowGround(560, -600, 40));
  assert.ok(isSandGround(600, -400, 8) && !isSandGround(600, -400, 0.1) && !isSandGround(300, -400, 8));
});

test("mountains rise only in the wilderness shapes", () => {
  assert.equal(mountainShape(0, 0), 0);
  assert.equal(mountainShape(300, -300), 0);
  let rimN = 0, rimW = 0, range = 0;
  for (let k = -60; k <= 60; k += 20) { rimN = Math.max(rimN, mountainShape(k, 950)); rimW = Math.max(rimW, mountainShape(-960, k)); range = Math.max(range, mountainShape(610 + k, 700)); }
  assert.ok(rimN > 20 && rimW > 20 && range > 40, `${rimN} ${rimW} ${range}`);
});

test("land forms: deterministic noise, crescent dunes with a steep lee, carving that respects protection, a lagoon bowl", () => {
  assert.equal(gnoise(12.3, -4.5, 7), gnoise(12.3, -4.5, 7));
  const r = ridgedField(3.3, 9.1); assert.ok(r >= 0 && r <= 1);
  // A dune at the origin: highest at the crest, long windward rise, short slip face, nothing off its sides.
  const dune = { x: 0, z: 0, halfWidth: 100, height: 24, windward: 90, horn: 0.7 };
  const along = (s) => barchanHeight(DUNE_WIND.x * s, DUNE_WIND.z * s, dune);
  assert.ok(Math.abs(along(0) - 24) < 1e-6, "crest height");
  assert.ok(along(-45) > 12 && along(-89) > 0 && along(-91) === 0, "windward slope reaches 90 m upwind");
  assert.ok(along(20) < along(-20) && along(40) === 0, "the slip face is the short side");
  assert.equal(barchanHeight(-DUNE_WIND.z * 101, DUNE_WIND.x * 101, dune), 0);
  // Dunes are laid out whole: none where the ground is refused.
  const dunes = layoutDunes({ minX: 0, maxX: 800, minZ: 0, maxZ: 800, accept: (x) => (x < 400 ? 0 : 1) });
  assert.ok(dunes.length > 4 && dunes.every((d) => d.x >= 400), "dunes only on accepted ground");
  // Carving and settling never touch a cell whose weight is zero.
  const side = 24, height = new Float32Array(side * side), weight = new Float32Array(side * side);
  for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) { height[z * side + x] = 40 * Math.exp(-((x - 12) ** 2 + (z - 12) ** 2) / 30) + x; weight[z * side + x] = x > 4 && x < 19 ? 1 : 0; }
  const before = height.slice();
  carveAndSettle(height, weight, side, 8.33);
  for (let i = 0; i < height.length; i++) if (!weight[i]) assert.equal(height[i], before[i]);
  assert.ok(height.some((h, i) => Math.abs(h - before[i]) > 0.5), "open cells change");
  // The lagoon: under water in the middle, a beach at the shore, no pull beyond the bank.
  const pool = { x: 0, z: 0, rx: 30, rz: 30, depth: 2.5, bank: 40 };
  assert.ok(lagoonBasin(0, 0, pool, 5).level < 3 && lagoonBasin(0, 0, pool, 5).blend === 1);
  assert.equal(lagoonBasin(120, 0, pool, 5).blend, 0);
  // The banks have a dry rim (so the hollow holds its water where the land around is low), which eases out past the bank.
  const onBank = lagoonBasin(62, 0, pool, 5), pastBank = lagoonBasin(85, 0, pool, 5), far = lagoonBasin(120, 0, pool, 5);
  assert.ok(onBank.rim > 5.6 && onBank.rimBlend === 1, JSON.stringify(onBank));
  assert.ok(pastBank.blend === 0 && pastBank.rimBlend > 0 && pastBank.rimBlend < 1, JSON.stringify(pastBank));
  assert.equal(far.rimBlend, 0);
  assert.equal(lagoonBasin(0, 0, pool, 5).rimBlend, 0, "no rim inside the pool");
});

function reliefWorld() {
  const world = buildOwnerAtlasWorld(THREE, { document });
  installAtlasReliefReview(THREE, world);
  return world;
}

test("terrain pass: mountains, dunes and the lagoon in the open; maps and roads untouched; towns on flat plateaus", () => {
  const world = reliefWorld();
  const before = (x, z) => world.getTerrainHeight(x, z);
  // MAP07 (the old archive placeholder) stands inside the hub town and is hidden by the runtime.
  const maps = world.MAPS_DATA.filter((m) => !["MAP01", "MAP45", "MAP07"].includes(m.code) && !TOWN_PLATEAUS.some((t) => t.code === m.code));
  const mapSamples = maps.flatMap((m) => [[m.x, m.z], [m.x + m.w / 2, m.z], [m.x, m.z - m.d / 2]].map(([x, z]) => [x, z, before(x, z), m.code]));
  // Roads through a town are re-laid on its plateau (RoadForge drapes them later); all others stay.
  const inTown = (x, z) => TOWN_PLATEAUS.some((t) => {
    const m = world.MAPS_DATA.find((d) => d.code === t.code);
    return Math.abs(x - m.x) < t.halfX + t.feather && Math.abs(z - m.z) < t.halfZ + t.feather;
  });
  const roads = readAtlasRoadSections(world.compactedRoadSegments);
  const roadSamples = roads.filter((s, i) => i % 5 === 0 && !inTown(s.a.x, s.a.z)).map(({ a }) => [a.x, a.z, before(a.x, a.z)]);
  assert.ok(roadSamples.length > 40);
  // The grid before the pass, vertex by vertex.
  const gridP = world.terrainMesh.geometry.attributes.position, gridSide = Math.round(Math.sqrt(gridP.count));
  const y0 = Float32Array.from({ length: gridP.count }, (_, i) => gridP.getY(i));
  const result = installBiomeTerrain(THREE, world);
  assert.equal(world.inkWireMesh.visible, false, "the studio wire grid is hidden");
  assert.ok(result.maxRaise > 60, `max raise ${result.maxRaise}`);
  assert.ok(result.valleys.carved > 1000, "valleys are carved into the mountains");
  for (const [x, z, h, code] of mapSamples) assert.ok(Math.abs(world.getTerrainHeight(x, z) - h) < 0.02, `${code} moved at ${x},${z}`);
  for (const [x, z, h] of roadSamples) assert.ok(Math.abs(world.getTerrainHeight(x, z) - h) < 0.02, `road moved at ${x},${z}`);
  // Water stays water: the river beside the hub and the lake are not filled.
  assert.ok(world.getTerrainHeight(world.getRiverCenterX(0), 0) < 0, "river beside the hub");
  assert.ok(world.getTerrainHeight(330, -310) < 0, "sunken temple lake");
  // Every vertex under the atlas water plane keeps its height, and no land is taken under it.
  const waterY = world.waterMesh.position.y;
  const inTownRect = (x, z) => result.towns.some((t) => Math.abs(x - t.x) <= t.halfX && Math.abs(z - t.z) <= t.halfZ);
  let underWater = 0;
  for (let i = 0; i < gridP.count; i++) {
    const x = gridP.getX(i), z = gridP.getZ(i), y = gridP.getY(i);
    if (y0[i] < waterY) { underWater++; if (!inTownRect(x, z)) assert.ok(Math.abs(y - y0[i]) < 1e-4, `water bed moved at ${x.toFixed(0)},${z.toFixed(0)}: ${y0[i]} -> ${y}`); }
    else if (y0[i] > 0.2) assert.ok(y > waterY + 0.3, `land flooded at ${x.toFixed(0)},${z.toFixed(0)}: ${y0[i]} -> ${y}`);
  }
  assert.ok(underWater > 3000, `water vertices ${underWater}`);
  // The desert meets water and low ground (under 1.8 m on the page) as a slope: no dune ends in a
  // wall there. The page's own bank may stay where a map, a road or the river protects it, but the
  // pass adds little to it.
  let shoreSteps = 0;
  const shoreStep = (i, j) => {
    if (Math.min(y0[i], y0[j]) >= 1.8) return;
    const xi = gridP.getX(i), zi = gridP.getZ(i);
    if (biomeWeights(xi, zi).desert < 0.5 || biomeWeights(gridP.getX(j), gridP.getZ(j)).desert < 0.5) return;
    shoreSteps++;
    const was = Math.abs(y0[i] - y0[j]), now = Math.abs(gridP.getY(i) - gridP.getY(j));
    // A slope of up to 5 m a cell (0.6, a dune's own slip face) is not a wall; more only where the page had it.
    assert.ok(now <= Math.max(was + 1, 5), `a ${now.toFixed(1)} m wall at the desert's low edge near ${xi.toFixed(0)},${zi.toFixed(0)} (the page had ${was.toFixed(1)} m)`);
  };
  for (let iz = 0; iz < gridSide; iz++) for (let ix = 0; ix < gridSide; ix++) {
    const i = iz * gridSide + ix;
    if (ix < gridSide - 1) shoreStep(i, i + 1);
    if (iz < gridSide - 1) shoreStep(i, i + gridSide);
  }
  assert.ok(shoreSteps > 100, `desert shore edges checked: ${shoreSteps}`);
  // Dunes (issue #680): a field of crescents, the great ones 12 m or more, every crest in open desert,
  // all of it under the snowstorm height and well under the sand sky island.
  assert.ok(result.dunes.length >= 25, `dunes ${result.dunes.length}`);
  assert.ok(result.dunes.filter((d) => d.height >= 12).length >= 8, "great dunes");
  for (const d of result.dunes) {
    assert.ok(biomeWeights(d.x, d.z).desert > 0.3, `dune outside the desert at ${d.x},${d.z}`);
    assert.ok(!roads.some(({ a }) => Math.hypot(a.x - d.x, a.z - d.z) < 12), `dune crest on a road at ${d.x},${d.z}`);
  }
  let desertTop = 0;
  for (let x = 350; x <= 800; x += 10) for (let z = -980; z <= -130; z += 10) if (biomeWeights(x, z).desert > 0.9 && mountainShape(x, z) === 0) desertTop = Math.max(desertTop, world.getTerrainHeight(x, z));
  assert.ok(desertTop > 22 && desertTop < 48, `highest dune ground ${desertTop}`);
  // The oasis lagoon: a bowl under its water level with dry banks, clear of every road.
  for (const pool of result.pools) {
    assert.ok(pool.weakestProtection > 0.95, `${pool.name} lies in open ground`);
    assert.ok(world.getTerrainHeight(pool.x, pool.z) < pool.level - 1.5, `${pool.name} holds water`);
    for (let a = 0; a < 8; a++) {
      const x = pool.x + Math.cos(a) * (pool.rx + pool.bank), z = pool.z + Math.sin(a) * (pool.rz + pool.bank);
      assert.ok(world.getTerrainHeight(x, z) > pool.level + 0.3, `${pool.name} bank is dry at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
    assert.ok(!roads.some(({ a }) => Math.hypot(a.x - pool.x, a.z - pool.z) < pool.rx + 40), `${pool.name} is clear of the roads`);
  }
  for (const t of result.towns) {
    const heights = [];
    for (let dx = -0.9; dx <= 0.9; dx += 0.3) for (let dz = -0.9; dz <= 0.9; dz += 0.3) heights.push(world.getTerrainHeight(t.x + dx * t.halfX, t.z + dz * t.halfZ));
    assert.ok(Math.max(...heights) - Math.min(...heights) < 0.01, `${t.code} plateau is flat`);
    assert.ok(Math.abs(heights[0] - t.target) < 0.01, `${t.code} plateau at the town's level`);
  }
});

test("facet mesh: the grid's own triangles, unshared, one normal each; seeded grit maps", () => {
  const plane = new THREE.PlaneGeometry(40, 40, 4, 4); plane.rotateX(-Math.PI / 2);
  const p = plane.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.3) * 2 + p.getZ(i) * 0.1);
  let faces = 0;
  const geometry = buildFacetGeometry(THREE, { position: p, side: 5 }, (ia, ib, ic, normal, out) => { faces++; assert.ok(normal.y > 0); out.fill(0.5, 0, 9); });
  assert.equal(faces, 32); assert.equal(geometry.index, null); assert.equal(geometry.attributes.position.count, 96);
  // Same surface as the indexed grid: rays land at the same height on both.
  const grid = new THREE.Mesh(plane), facets = new THREE.Mesh(geometry), ray = new THREE.Raycaster();
  for (const [x, z] of [[-13.2, 4.1], [0.5, 0.5], [17.7, -19.1], [9.9, 9.8]]) {
    ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
    assert.ok(Math.abs(ray.intersectObject(grid)[0].point.y - ray.intersectObject(facets)[0].point.y) < 1e-5);
  }
  const a = createGroundGritMaps(THREE, { size: 32 }), b = createGroundGritMaps(THREE, { size: 32 });
  assert.deepEqual(a.normalMap.image.data, b.normalMap.image.data);
  for (const t of [a.normalMap, a.roughnessMap, b.normalMap, b.roughnessMap]) t.dispose();
  plane.dispose(); geometry.dispose();
});

test("studio trees: the three archetypes, the frosted pine and the oasis palm; roots reach below the base", () => {
  assert.deepEqual([...FOREST_SPECIES], ["pine", "oak", "maple", "frostPine", "palm"]);
  for (const species of FOREST_SPECIES) {
    for (const lod of ["near", "far"]) {
      const { bark, foliage } = buildLowPolyTreeData(THREE, species, lod);
      assert.ok(bark.positions.length > 0 && foliage.positions.length > 0, `${species} ${lod}`);
      assert.equal(foliage.colors.length, foliage.positions.length);
    }
    if (species === "palm") continue; // a single trunk, no root flares
    const near = buildLowPolyTreeData(THREE, species, "near");
    let minY = Infinity; for (let i = 1; i < near.bark.positions.length; i += 3) minY = Math.min(minY, near.bark.positions[i]);
    assert.ok(minY < 0, `${species} roots dip below the base`);
  }
});

test("tree sites: rooted at the lowest ground under the spread; no trees on sand, water or steep rock; palms at the lagoon", () => {
  const slope = (x, z) => 0.3 * x + 1;
  const base = rootedBase(slope, 0, 0, 1);
  assert.ok(Math.abs(base.y - 0.7) < 1e-9);
  assert.ok(Math.abs(base.slope - 0.3) < 1e-9);
  assert.equal(forestDensity(600, -500, 5, 0.05).density, 0, "desert");
  assert.equal(forestDensity(0, 0, -1, 0).density, 0, "water");
  assert.equal(forestDensity(-320, -60, 6, 0.8).density, 0, "steep");
  let woodland = 0; for (let k = 0; k < 20; k++) woodland = Math.max(woodland, forestDensity(-320 - k * 9, -60, 6, 0.05).density);
  assert.ok(woodland > 0.3, `woodland ${woodland}`);
  const pool = OASIS_POOLS[0];
  assert.equal(forestDensity(pool.x, pool.z, pool.level - 1, 0).density, 0, "none in the lagoon");
  const shore = forestDensity(pool.x + pool.rx + 14, pool.z, pool.level + 2, 0.05);
  assert.ok(shore.density > 0.3 && ["palm", "oak"].includes(shore.species), JSON.stringify(shore));
});

// The bushes are the owner's bush studio species since the layout correction of 2026-12-05: layoutCorrection.test.mjs.
test("studio props: the owner's rocks and wildflowers build as faceted, coloured pieces", () => {
  assert.deepEqual([...ROCK_KINDS], ["crag", "monolith", "mossy", "sandstone", "snowy"]);
  for (const kind of ROCK_KINDS) {
    const g = buildCarvedRockGeometry(THREE, kind);
    assert.equal(g.attributes.position.count, 540, kind); // the studio's 180-facet carved icosahedron
    // The studio flattens the underside and lifts the rock so it rests at its origin (it is then sunk 8 % of its size).
    assert.ok(g.boundingBox.min.y > -0.2 && g.boundingBox.min.y < 0.2 && g.boundingBox.max.y > 0.9, `${kind} sits on its base (${g.boundingBox.min.y.toFixed(2)})`);
    g.dispose();
  }
  const sizes = {};
  for (const [name, build] of [["flowers", buildWildflowerGeometry]]) {
    const near = build(THREE, "near"), far = build(THREE, "far");
    sizes[name] = [near.attributes.position.count / 3, far.attributes.position.count / 3];
    assert.ok(sizes[name][1] < sizes[name][0] / 2, `${name} far version is lighter`);
    assert.equal(near.attributes.color.count, near.attributes.position.count);
    near.dispose(); far.dispose();
  }
  const grass = buildGrassTuftGeometry(THREE); assert.equal(grass.attributes.position.count / 3, 180); grass.dispose();
});

test("runtime: sculpted ground, towns seated, lagoon swimmable, forests and props rooted and off the roads", () => {
  const scene = new THREE.Scene();
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
  const world = runtime.world;
  try {
    // The ground (owner 2026-12-06: "no flat surfaces ... No poly type of sculpture"): still world.terrainMesh and
    // walkable, now the sculpted mesh (atlasTerrainSculpt.mjs): the grid split 3 x 3, shared vertices, smooth normals;
    // the page's grid is kept for the passes that read it.
    const geo = world.terrainMesh.geometry, k = world.terrainFine.k, fs = 240 * k + 1;
    assert.equal(k, 3);
    assert.ok(geo.index, "the sculpted ground shares its vertices");
    assert.equal(geo.attributes.position.count, fs * fs);
    assert.equal(world.terrainFacets.triangles, 240 * 240 * 2 * k * k);
    assert.equal(world.terrainFacets.sculpted, true);
    assert.equal(world.terrainMat.flatShading, false, "smooth shading, no flat facets");
    assert.equal(world.terrainGrid.p.count, 241 * 241);
    assert.ok(runtime.getWalkableSurfaces().includes(world.terrainMesh));
    assert.equal(world.terrainMesh.visible, true);
    const ray = new THREE.Raycaster();
    for (const [x, z] of [[0, -14], [560, -600], [-600, 700], [610, 700], [-300, -100], [742, -72], [120, 400], [-604, -452], [-742, -718]]) {
      ray.set(new THREE.Vector3(x, 2000, z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(world.terrainMesh, false)[0];
      assert.ok(hit && Math.abs(hit.point.y - world.getTerrainHeight(x, z)) < 1e-3, `drawn ground and sampler agree at ${x},${z}`);
    }
    for (const kind of ["meadow", "forest", "desert", "oasis", "snow", "rock", "water"]) assert.ok(world.terrainFacets.facets[kind] > 4500, `${kind} facets ${world.terrainFacets.facets[kind]}`);
    // Banks on low ground away from the mountains keep their biome's colour; real cliffs are rock. On the sculpted
    // ground a triangle is 2.8 m across, so a bank and a cliff are told by their slope (rise over run), the slopes the
    // facet tests used per 8.3 m cell: a bank 0.54-1.02, a cliff over 1.44.
    {
      const fp = geo.attributes.position, idx = geo.index, fc = geo.attributes.color;
      const { facetKind, kindNames } = world.terrainFacets, field = world.biomeFields.dune, side = world.terrainGrid.side, cell = world.terrainFine.cell;
      assert.equal(facetKind.length, world.terrainFacets.triangles);
      let banks = 0, cliffs = 0, sandBanks = 0;
      const v = [0, 0, 0], notRock = [], rockBanks = [];
      for (let t = 0; t < facetKind.length; t++) {
        for (let q = 0; q < 3; q++) v[q] = idx.getX(t * 3 + q);
        const ys = v.map((i) => fp.getY(i)), low = Math.min(...ys), high = Math.max(...ys), slope = (high - low) / cell;
        if (slope < 0.54) continue;
        const x = (fp.getX(v[0]) + fp.getX(v[1]) + fp.getX(v[2])) / 3, z = (fp.getZ(v[0]) + fp.getZ(v[1]) + fp.getZ(v[2])) / 3;
        if (mountainShape(x, z) > 0) continue;
        const kind = kindNames[facetKind[t]];
        if (slope > 1.44 && low < (world.waterMesh?.position?.y ?? -0.35) + 0.6) continue; // a drop into the water: its foot is the bed
        if (slope > 1.6) { cliffs++; if (kind !== "rock") notRock.push(`${slope.toFixed(1)} at ${x.toFixed(0)},${z.toFixed(0)} (${kind})`); continue; }
        if (slope > 1.02 || high > 13 || low < 0.9) continue;
        if (field[Math.round((z + 1000) * 240 / 2000) * side + Math.round((x + 1000) * 240 / 2000)] > 0.2) continue; // dunes have their own tones
        banks++;
        if (kind === "rock") rockBanks.push(`${slope.toFixed(2)} at ${x.toFixed(0)},${z.toFixed(0)}`);
        if (biomeWeights(x, z).desert > 0.95 && !world.biomeTerrain.towns.some((town) => Math.abs(x - town.x) < town.halfX + 25 && Math.abs(z - town.z) < town.halfZ + 25)) {
          sandBanks++;
          assert.ok(fc.getX(v[0]) > 0.18 && fc.getX(v[0]) > fc.getZ(v[0]) * 1.6, `dark or grey sand bank at ${x.toFixed(0)},${z.toFixed(0)}: ${fc.getX(v[0]).toFixed(2)},${fc.getY(v[0]).toFixed(2)},${fc.getZ(v[0]).toFixed(2)}`);
        }
      }
      assert.ok(banks > 200 && sandBanks > 2 && cliffs >= 20, `low banks checked ${banks}, in the desert ${sandBanks}, cliffs ${cliffs}`);
      // Smooth ground blends rock into grass over a vertex or two, so a triangle where a bank meets a cliff may take
      // either colour: nearly every bank keeps its biome's colour and nearly every cliff is rock.
      assert.ok(rockBanks.length <= banks * 0.02, `${rockBanks.length} of ${banks} banks painted as rock: ${rockBanks.slice(0, 8).join("; ")}`);
      assert.ok(notRock.length <= cliffs * 0.1, `${notRock.length} of ${cliffs} cliffs not rock: ${notRock.slice(0, 8).join("; ")}`);
    }
    // Towns.
    assert.equal(runtime.territoryTowns.townGrounds.length, 0, "the town ground squares are retired");
    for (const placement of ["MAP05", "MAP37", "MAP38"]) {
      const group = world.landmarksGroup.children.find((g) => g.userData?.data?.code === placement);
      const town = group.children.find((c) => c.userData?.role === "territory-town");
      const sheet = town.children.find((c) => c.isMesh && c.geometry?.type === "PlaneGeometry");
      assert.equal(sheet.visible, false, placement);
      const y = sheet.getWorldPosition(new THREE.Vector3()).y;
      assert.ok(Math.abs(world.getTerrainHeight(group.position.x + 20, group.position.z - 10) - y) < 0.05, `${placement} town meets its ground`);
    }
    // Water: restyled, and the lagoon hangs from the atlas water plane so the swim index finds it.
    assert.notEqual(world.waterMat.color.getHexString(), "14b8a6", "water is no longer bright teal");
    const pool = OASIS_POOLS[0], lagoon = world.waterMesh.children.find((c) => c.name === "atlas-oasis-lagoon");
    assert.ok(lagoon, "lagoon water");
    const swim = createWaterSurfaceIndex(); swim.addMesh(world.waterMesh);
    const surface = swim.surfaceAt(pool.x, pool.z, pool.level);
    assert.ok(Math.abs(surface - pool.level) < 0.1, `lagoon surface ${surface}`);
    assert.ok(surface - world.getTerrainHeight(pool.x, pool.z) > 1.5, "deep enough to swim");
    // Forest.
    const forest = world.lowPolyForest;
    assert.ok(forest.trees.length > 3000 && forest.trees.length <= FOREST_LAYOUT.maxTrees, `trees ${forest.trees.length}`);
    for (const s of FOREST_SPECIES) assert.ok(forest.counts[s] > 50, `${s} ${forest.counts[s]}`);
    const sanctum = world.moonSanctum.site, dune = world.biomeFields.dune, grid = world.terrainGrid;
    const duneAt = (x, z) => dune[Math.round((z + 1000) * 240 / 2000) * grid.side + Math.round((x + 1000) * 240 / 2000)];
    const spreads = { pine: 0.48, frostPine: 0.48, oak: 0.62, maple: 0.52, palm: 0.3 };
    const desertTown = world.biomeTerrain.towns.find((t) => t.theme === "desert");
    for (const t of forest.trees) {
      const spread = spreads[t.species] * t.s;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, gx = t.x + Math.cos(a) * spread, gz = t.z + Math.sin(a) * spread;
        assert.ok(t.y - 0.04 * t.s <= world.getTerrainHeight(gx, gz) + 1e-6, `root tip floats at ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
      }
      assert.ok(!world.roadClearance(t.x, t.z, 1), `tree on a road at ${t.x},${t.z}`);
      assert.ok(Math.hypot(t.x - sanctum.x, t.z - sanctum.z) >= FOREST_LAYOUT.sanctumClearing);
      const ground = world.getTerrainHeight(t.x, t.z), biome = biomeAt(t.x, t.z, ground);
      assert.notEqual(biome, "water", `tree in water at ${t.x},${t.z}`);
      assert.ok(duneAt(t.x, t.z) < 2, `tree on a dune at ${t.x},${t.z}`);
      // Deep in the desert only the palms of the desert town's ring stand (its warped fringe may hold a tree).
      if (biome === "desert" && biomeWeights(t.x, t.z).desert > 0.85)
        assert.ok(t.species === "palm" && Math.hypot(t.x - desertTown.x, t.z - desertTown.z) < 140, `${t.species} in the desert at ${t.x},${t.z}`);
    }
    assert.ok(forest.trees.filter((t) => t.species === "palm" && Math.hypot(t.x - pool.x, t.z - pool.z) < 110).length >= 15, "palms round the lagoon");
    // Trunk colliders are indexed: standing in a trunk is blocked near a tree.
    const blockedAt = (x, y, z) => {
      runtime.updateFocus({ x, z });
      const box = new THREE.Box3(), probe = new THREE.Vector3(x, y + 1, z);
      return runtime.getBlockingColliders().some((c) => c.name === "atlas-tree-trunk" && box.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld).containsPoint(probe));
    };
    const oak = forest.trees.find((tree) => tree.species === "oak");
    assert.ok(blockedAt(oak.x, oak.y, oak.z), "tree trunk is a blocker");
    // Studio props.
    const props = world.studioProps;
    assert.ok(props.counts.rocks > 500 && props.counts.bushes > 500 && props.counts.flowers > 300 && props.counts.grass > 8000, JSON.stringify(props.counts));
    for (const kind of ["rocks", "bushes", "flowers", "grass"]) {
      for (const p of props.plan[kind]) {
        assert.ok(p.y <= world.getTerrainHeight(p.x, p.z) + 1e-6, `${kind} piece above the ground at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
        // Grass grows right up to a road's edge since the layout correction (the tufts along the roads); nothing stands on a road.
        assert.ok(!world.roadClearance(p.x, p.z, kind === "grass" ? 0.1 : 0.8), `${kind} piece on a road at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
        assert.ok(Math.hypot(p.x - sanctum.x, p.z - sanctum.z) >= PROP_LAYOUT.sanctumClearing);
      }
    }
    for (const p of props.plan.grass) { const b = biomeAt(p.x, p.z, world.getTerrainHeight(p.x, p.z)); assert.ok(b !== "water" && b !== "snow", `grass tuft on ${b}`); }
    for (const p of props.plan.rocks) assert.ok(duneAt(p.x, p.z) < 5, "no boulder on a dune");
    const boulder = props.plan.rocks.find((r) => r.s >= 1.6 && r.kind !== "monolith");
    assert.ok(blockedAt(boulder.x, boulder.y, boulder.z), "a large rock is a blocker");
    // Only what is near the player is drawn.
    runtime.updateFocus({ x: -300, y: 6, z: -100 });
    const shown = props.root.children.filter((m) => m.visible), grass = props.root.children.filter((m) => m.name === "studio-grass-tufts");
    assert.ok(shown.length > 0 && shown.length < props.root.children.length / 3, `${shown.length} of ${props.root.children.length} prop batches drawn`);
    assert.ok(grass.filter((m) => m.visible).length < grass.length / 10, "grass only round the player");
    // From the air (glider, sky islands): no grass, plants in their far version, and the rocks still there.
    const rocksShown = () => props.root.children.filter((m) => m.visible && m.name.startsWith("studio-rock-")).length;
    const rocksOnFoot = rocksShown();
    assert.ok(rocksOnFoot > 0, "rocks are drawn round the player");
    runtime.updateFocus({ x: -300, y: world.getTerrainHeight(-300, -100) + 120, z: -100 });
    assert.ok(rocksShown() >= rocksOnFoot, `rocks stay when flying (${rocksShown()} of ${rocksOnFoot})`);
    assert.equal(grass.filter((m) => m.visible).length, 0, "no grass tufts drawn from 120 m up");
    assert.equal(props.root.children.filter((m) => m.visible && m.name === "studio-wildflowers").length, 0, "flowers use their far version from the air");
    const bushBatches = props.bushField.root.children;
    assert.equal(bushBatches.filter((m) => m.visible && m.name.startsWith("bush-studio-hero-")).length, 0, "no full-detail bush is drawn from the air");
    assert.ok(bushBatches.some((m) => m.visible && m.name.startsWith("bush-studio-") && !m.name.startsWith("bush-studio-hero-")), "the bushes' game version is drawn from the air");
    runtime.updateFocus({ x: -300, y: 6, z: -100 });
    // The older scatter grass is not left on snow or sand.
    const m = new THREE.Matrix4();
    for (const mesh of world.scatterGroup.children) {
      if (!mesh.isInstancedMesh || !String(mesh.name).startsWith("atlas-natural-grass-")) continue;
      for (let i = 0; i < mesh.count; i += 7) {
        mesh.getMatrixAt(i, m);
        const x = m.elements[12], z = m.elements[14], b = biomeAt(x, z, world.getTerrainHeight(x, z));
        assert.ok(b !== "snow" && b !== "desert", `grass on ${b} at ${x},${z}`);
      }
    }
  } finally {
    runtime.dispose();
  }
});

test("sky islands keep clear air above the new mountains and dunes", async () => {
  const hadDocument = "document" in globalThis, previous = globalThis.document;
  globalThis.document = document; // the island assets draw canvas textures
  const { createAtlasWindGlider } = await import("../../../../src/components/game3d/worlds/fallenSkyAtlas/vortex/windGlider.mjs");
  const scene = new THREE.Scene();
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
  const world = runtime.world, glider = createAtlasWindGlider(THREE, world);
  try {
    // Since the layout correction (2026-12-05) the lands are the owner's upgraded pages, 400 to 1,400 m
    // across: the ground is compared under each part of a land, not under its whole bounding box
    // (each 20 m part, as skylands.test.mjs does, with SKYLAND_RULES.groundClearance, 25 m).
    for (const v of world.activeVortices) {
      glider.updateFocus({ x: v.group.position.x, y: v.group.position.y, z: v.group.position.z });
      const land = glider.getSkyland(v.id);
      assert.ok(land, `${v.id} island loads`);
      const parts = new Map(), p = new THREE.Vector3();
      land.group.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.userData.skylandMoving || o.name === "cloudborne-clouds") return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 3) { p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const k = Math.floor(p.x / 20) + "," + Math.floor(p.z / 20); parts.set(k, Math.min(parts.get(k) ?? Infinity, p.y)); }
      });
      for (const [k, lowest] of parts) {
        const [i, j] = k.split(",").map(Number); let ground = -Infinity;
        for (let x = i * 20; x <= i * 20 + 20; x += 5) for (let z = j * 20; z <= j * 20 + 20; z += 5) ground = Math.max(ground, world.getTerrainHeight(x, z));
        assert.ok(lowest - ground >= 25, `${v.id} island underside ${lowest.toFixed(1)} over ground ${ground.toFixed(1)} at ${k}`);
      }
      glider.updateFocus({ x: 5000, y: 0, z: 5000 });
    }
  } finally {
    glider.dispose(); runtime.dispose();
    if (hadDocument) globalThis.document = previous; else delete globalThis.document;
  }
});
