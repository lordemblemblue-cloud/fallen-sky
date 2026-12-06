// Whole-map landscaping for the owner's atlas, second pass (owner, 2026-12-04: "pick up from the github
// and redo the landscaping for fallen sky map ... you can use these to help you re landscape the current
// map", with eight studio files). It replaces the first biome pass of the same day (PR #696) and keeps
// its contract: no map, landmark, quest, road, bridge, vortex or story site moves, and the ground you
// see is the ground you walk on.
//
// What the owner asked for, and where it is done here:
//   2026-12-04  a snow land, a desert land, a forest land, a mountain area; the gated towns evenly on
//               the ground with the terrain around them
//   2026-12-03  (issue #680) a continuous, cinematic, Egypt-inspired desert with high curved crescent
//               ridges; the green band between the two sandy regions as a tropical oasis with water;
//               the connecting town road untouched
// Three passes on the existing atlas terrain grid:
//   installBiomeTerrain  heights, before roads, bridges and towns are indexed: ridged mountains with
//                        carved valleys, the crescent dune field, snow drifts, the oasis basin, flat
//                        plateaus under the three gated towns
//   installBiomeSurface  biome colours on the grid, the water, the oasis lagoon
//   installTerrainFacets the ground redrawn as low-poly facets, the way the owner's rolling-mound,
//                        sand/snow and environment-asset studios draw theirs (last, once every pass
//                        that reads the grid has run)
// Land forms: atlasTerrainForms.mjs. Facet mesh and grit maps: atlasTerrainFacets.mjs.
// The desert and snow borders follow the ones the storms use (atlasStormLogic.mjs: sand east of x 340
// and south of z -120; snow west of x -360 and north of z 580), wandering either side of those lines.
import { fbm } from "./atlasSurfaceReview.mjs";
import { readAtlasRoadSections } from "./landscapeGeometry.mjs";
import {
  DUNE_WIND, blurGrid, carveAndSettle, cellHash, createDuneField, gfbm, gnoise, lagoonBasin, layoutDunes, mountainRelief, snowDrift,
} from "./atlasTerrainForms.mjs";
import { buildFacetGeometry, createGroundGritMaps } from "./atlasTerrainFacets.mjs";
import { vnoise } from "./atlasTerrainNoise.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// The oasis lagoon (issue #680: "an irregular shallow turquoise lagoon"). The ground there stands 6 m or
// more above the atlas water plane, so the lagoon has its own water level in a graded hollow with a dry
// rim. It lies in the most open ground of the band (measured: 58 m or more clear of every map footprint
// and road), between the dunes to the south and the bamboo coast (MAP39) to the north, east of the road
// to the desert town.
export const OASIS_POOLS = Object.freeze([
  Object.freeze({ name: "oasis lagoon", x: 742, z: -72, rx: 35, rz: 26, rot: 0.25, depth: 2.7, bank: 46, level: 6.6 }),
]);

// ---------------------------------------------------------------------------------------------------
// Biomes (pure, deterministic). The page's biomes are rectangles (and the storms keep its straight
// rules); here each border wanders either side of that line, in bays a few hundred metres long with
// smaller notches, so no biome ends on a ruled edge: by up to 55 m on the four borders the test measures.
// ---------------------------------------------------------------------------------------------------
export function biomeWeights(x, z) {
  const wx = x + gnoise(x * 0.0041 + 1.7, z * 0.0041 - 3.1, 501) * 78 + gnoise(x * 0.0125 + 3, z * 0.0125, 503) * 22 + (fbm(x * 0.019 + 3, z * 0.019, 2, 503) - 0.5) * 16;
  const wz = z + gnoise(x * 0.0041 - 5.3, z * 0.0041 + 7.9, 777) * 78 + gnoise(x * 0.0125 - 5, z * 0.0125 + 2, 779) * 22 + (fbm(x * 0.019 - 5, z * 0.019 + 2, 2, 779) - 0.5) * 16;
  // The lagoon keeps its green banks wherever the desert's edge wanders.
  let lagoon = 0;
  for (const pool of OASIS_POOLS) lagoon = Math.max(lagoon, 1 - smooth(Math.hypot(x - pool.x, z - pool.z) - Math.max(pool.rx, pool.rz) - pool.bank, 10, 80));
  const desert = smooth(wx, 320, 375) * smooth(-wz, 100, 155) * (1 - lagoon);
  // The green band between the page's two sandy regions (issue #680), east of the siege city.
  const oasis = (1 - desert) * Math.max(lagoon, smooth(wx, 455, 530) * smooth(wz, -160, -112) * (1 - smooth(wz, 105, 160)));
  // The page's second, northern sandy region: dry scrubland up to the north-east range.
  const steppe = (1 - desert) * (1 - oasis) * smooth(wx, 235, 300) * smooth(wz, 115, 180);
  const snow = smooth(-wx, 300, 400) * smooth(wz, 530, 620);
  const westWood = smooth(-wx, 130, 230) * (1 - smooth(wz, 430, 530));
  const southWood = smooth(-wz, 165, 260) * (1 - smooth(wx, 240, 340));
  const forest = Math.max(westWood, southWood) * (1 - snow) * (1 - desert);
  const ocean = smooth(x, 770, 820);
  return { desert, oasis, steppe, snow, forest, ocean };
}

/**
 * Snow line: low in the north-west snowlands, about 66 m elsewhere (the page itself paints snow above
 * 52 m and the storms blow snow there), never in the desert. Noisy, so caps have ragged edges.
 */
export function snowLine(x, z) {
  const w = biomeWeights(x, z);
  return lerp(66, 24, w.snow) + (fbm(x * 0.012, z * 0.012, 2, 911) - 0.5) * 18 + w.desert * 300 + peakLift(x, z);
}
/**
 * On Southwood Peak the zones climb with the mountain (a tall peak keeps forest on its lower slopes, then alpine
 * turf, rock and a snow cap): metres added to the tree line, alpine line and snow line there.
 */
export function peakLift(x, z, P = EXPLORABLE_PEAK) {
  const r = Math.hypot(x - P.x, z - P.z);
  return r >= P.radius * 1.15 ? 0 : 78 * smooth(1 - r / (P.radius * 1.15), 0, 0.6);
}

function poolSpace(x, z, pool) {
  const c = Math.cos(pool.rot || 0), s = Math.sin(pool.rot || 0), dx = x - pool.x, dz = z - pool.z;
  return Math.hypot((dx * c + dz * s) / pool.rx, (-dx * s + dz * c) / pool.rz);
}
/** The water level standing over a point: a lagoon's own level inside its hollow, else the atlas water plane. */
export function waterLevelAt(x, z, atlasWaterY = -0.35) {
  for (const pool of OASIS_POOLS) if (poolSpace(x, z, pool) < 1.3) return pool.level;
  return atlasWaterY;
}

/** The dominant biome name at a point (for placement rules). */
export function biomeAt(x, z, y = 0) {
  if (y < 0.2 || y < waterLevelAt(x, z, -Infinity) + 0.1) return "water";
  const w = biomeWeights(x, z);
  if (w.desert > 0.5 && y < 62) return "desert";
  if (w.snow > 0.5 || y > snowLine(x, z)) return "snow";
  if (y > 34 + peakLift(x, z)) return "alpine";
  if (w.oasis > 0.5) return "oasis";
  if (w.steppe > 0.5) return "steppe";
  if (w.forest > 0.5) return "forest";
  return "meadow";
}

// ---------------------------------------------------------------------------------------------------
// Mountains
// ---------------------------------------------------------------------------------------------------
function ellipse(x, z, cx, cz, rx, rz, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), dx = x - cx, dz = z - cz;
  const u = (dx * c + dz * s) / rx, v = (-dx * s + dz * c) / rz;
  return smooth(1 - Math.hypot(u, v), 0, 0.65);
}
// Open wilderness the atlas leaves between its maps: the world's north, west and south rims, and
// massifs in the north-east, the northern highlands, the north-west snowlands, the western woodland
// hills and the south-west forest. Height in metres above the existing ground, before protection.
export const MOUNTAIN_MASSIFS = Object.freeze([
  Object.freeze({ name: "north-east range", x: 610, z: 700, rx: 260, rz: 230, rot: 0.35, height: 135 }),
  Object.freeze({ name: "northern highlands", x: 330, z: 790, rx: 190, rz: 150, rot: -0.2, height: 110 }),
  Object.freeze({ name: "snowland peaks", x: -720, z: 590, rx: 240, rz: 280, rot: 0.25, height: 135 }),
  Object.freeze({ name: "frost spine", x: -380, z: 880, rx: 230, rz: 110, rot: 0.1, height: 100 }),
  Object.freeze({ name: "western woodland hills", x: -690, z: 230, rx: 150, rz: 220, rot: 0, height: 78 }),
  Object.freeze({ name: "south-west forest hills", x: -700, z: -700, rx: 260, rz: 240, rot: 0.6, height: 70 }),
  Object.freeze({ name: "north-central crag", x: -120, z: 610, rx: 95, rz: 70, rot: 0.4, height: 62 }),
]);
function mountainEnvelope(x, z) {
  const rimN = smooth(z, 770, 965), rimW = smooth(-x, 650, 950), rimS = smooth(-z, 830, 975) * 0.55;
  let mask = Math.max(rimN, rimW, rimS), amp = 110 * Math.max(rimN, rimW) + 64 * rimS;
  for (const m of MOUNTAIN_MASSIFS) {
    const e = ellipse(x, z, m.x, m.z, m.rx, m.rz, m.rot);
    if (e > 0) { mask = Math.max(mask, e); amp = Math.max(amp, m.height * e); }
  }
  return { mask, amp };
}
/**
 * The explorable mountain (owner, 2026-12-06: "There should be a mountain area that you should be able to explore,
 * like how you have on Skyrim"): one dominant peak in the south-west forest, rising out of the woods through alpine
 * turf and bare rock to a snow cap, with spurs radiating from the summit and the valleys between them. A trail
 * climbs it from the woods south of the Public Village (MAP44) to the summit (atlasMountainTrail.mjs).
 */
export const EXPLORABLE_PEAK = Object.freeze({ name: "Southwood Peak", x: -742, z: -718, radius: 300, height: 205, spurs: 5, seed: 6301 });
/** The peak's own lift (metres) at a point: a concave cone with radial spurs and a sharpened summit. */
export function peakShape(x, z, P = EXPLORABLE_PEAK) {
  const dx = x - P.x, dz = z - P.z, r = Math.hypot(dx, dz);
  if (r >= P.radius) return 0;
  const t = r / P.radius, theta = Math.atan2(dz, dx);
  const wobble = gnoise(r * 0.009 + 3.1, theta * 1.3, P.seed) * 1.6 + r * 0.0035;
  const spur = Math.pow(0.5 + 0.5 * Math.cos(P.spurs * theta + wobble), 1.6) * smooth(t, 0.04, 0.2);
  const shoulder = gfbm(x * 0.006 + 2, z * 0.006 - 1, 3, P.seed + 11);
  const profile = Math.pow(1 - t, 1.55) * (0.62 + 0.38 * spur) * (0.85 + 0.3 * shoulder);
  const summit = Math.pow(Math.max(0, 1 - t / 0.2), 1.8) * 0.08;
  return P.height * (profile + summit) * smooth(1 - t, 0, 0.12);
}
/** Mountain lift at a point before protection and before the valleys are carved (metres). */
export function mountainShape(x, z) {
  const { mask, amp } = mountainEnvelope(x, z);
  const range = mask <= 0 ? 0 : Math.pow(mask, 0.6) * amp * (0.07 + 0.93 * mountainRelief(x, z));
  return Math.max(range, peakShape(x, z));
}

// ---------------------------------------------------------------------------------------------------
// Gated towns: plateau sizes (half extents of each town's built area) and lift above its map group.
// MAP05 keeps clear of the river east of the hub (centre x ~74 at z 0).
// ---------------------------------------------------------------------------------------------------
export const TOWN_PLATEAUS = Object.freeze([
  Object.freeze({ code: "MAP05", theme: "forest", lift: 0.16, halfX: 47, halfZ: 50, feather: 40 }),
  Object.freeze({ code: "MAP38", theme: "winter", lift: 0, halfX: 57.5, halfZ: 50, feather: 70 }),
  Object.freeze({ code: "MAP37", theme: "desert", lift: 0, halfX: 55, halfZ: 47.5, feather: 60 }),
]);
const TOWN_SINK = 0.03; // terrain sits just under the town's own paving and walls

function rectDistance(x, z, cx, cz, hx, hz) {
  return Math.hypot(Math.max(Math.abs(x - cx) - hx, 0), Math.max(Math.abs(z - cz) - hz, 0));
}
function segDistance(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
}

// One protection builder for both feathers. Returns (x, z) -> 0 where nothing may change, 1 in open land.
// Organic edges (owner, 2026-12-06: "Some parts of the landscaping is really kind of out of place. It looks like square
// octagon pieces ... We do not need terrain that looks like it's cylinder"). A protected footprint (a map, a vortex,
// the falls, the updraft site) kept its ground inside `near` and let the land forms rise again over a perfect circle
// or rectangle out to `far`: mountains then stood round a site as a round or square wall. Here the distance past
// `near` is stretched and shrunk by broad noise (and its direction wobbles), so the land comes back in bays, spurs and
// uneven slopes, the way hills meet a clearing; inside `near` nothing changes.
function organicSmooth(d, near, far, x, z, seed, amount = 0.42) {
  if (d <= near) return 0;
  const n = gfbm(x * 0.011 + seed * 0.37, z * 0.011 - seed * 0.21, 3, 5101 + seed) * 2 - 1; // about -1..1, ~90 m bays
  const fine = gfbm(x * 0.034 - seed, z * 0.034 + seed, 2, 5207 + seed) * 2 - 1; // spurs and notches
  const k = Math.max(0.45, 1 + amount * n + amount * 0.35 * fine);
  return smooth(near + (d - near) * k, near, far);
}

function buildProtection(world, o) {
  const bins = new Map(), unit = 100, key = (x, z) => Math.floor(x / unit) + "," + Math.floor(z / unit);
  const add = (x0, z0, x1, z1, f) => {
    for (let iz = Math.floor(z0 / unit); iz <= Math.floor(z1 / unit); iz++)
      for (let ix = Math.floor(x0 / unit); ix <= Math.floor(x1 / unit); ix++) {
        const k = ix + "," + iz; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(f);
      }
  };
  for (const m of world.MAPS_DATA) {
    if (m.code === "MAP01" || m.code === "MAP45") continue;
    const hw = m.w / 2, hd = m.d / 2;
    const seed = Math.round(m.x * 0.37 + m.z * 0.11) % 97;
    const reach = o.mapNear + (o.mapFar - o.mapNear) / 0.45; // the farthest the warped falloff can run
    add(m.x - hw - reach, m.z - hd - reach, m.x + hw + reach, m.z + hd + reach,
      (x, z) => organicSmooth(rectDistance(x, z, m.x, m.z, hw, hd), o.mapNear, o.mapFar, x, z, seed));
  }
  for (const { a, b, halfWidth } of readAtlasRoadSections(world.compactedRoadSegments)) {
    const far = halfWidth + o.roadFar;
    add(Math.min(a.x, b.x) - far, Math.min(a.z, b.z) - far, Math.max(a.x, b.x) + far, Math.max(a.z, b.z) + far,
      (x, z) => smooth(segDistance(x, z, a, b), halfWidth + o.roadNear, far));
  }
  const vortices = (world.activeVortices || []).map((v) => ({ x: v.group?.position?.x ?? v.x, z: v.group?.position?.z ?? v.z }));
  const sanctum = world.MAPS_DATA.find((m) => m.code === "MAP03");
  return (x, z) => {
    let w = 1;
    if (z < 500) w = Math.min(w, smooth(Math.abs(x - world.getRiverCenterX(z)), o.river[0], o.river[1]));
    w = Math.min(w, organicSmooth(Math.hypot((x - 330) / 75, (z + 310) / 58), o.lake[0], o.lake[1], x, z, 11, 0.3));
    w = Math.min(w, organicSmooth(Math.hypot(x + 215, z + 245), o.falls[0], o.falls[1], x, z, 23));
    w = Math.min(w, organicSmooth(Math.hypot(x - 256, z - 943), o.updraft[0], o.updraft[1], x, z, 37)); // snow updraft site
    if (sanctum) w = Math.min(w, organicSmooth(Math.hypot(x - sanctum.x, z - sanctum.z), o.sanctum[0], o.sanctum[1], x, z, 41));
    for (let vi = 0; vi < vortices.length; vi++) { const v = vortices[vi]; w = Math.min(w, organicSmooth(Math.hypot(x - v.x, z - v.z), o.vortex[0], o.vortex[1], x, z, 53 + vi * 7)); }
    if (o.coast) w = Math.min(w, 1 - smooth(x, o.coast[0], o.coast[1]));
    if (o.edge) w = Math.min(w, smooth(Math.min(1000 - Math.abs(x), 1000 - Math.abs(z)), o.edge[0], o.edge[1]));
    if (!w) return 0;
    for (const f of bins.get(key(x, z)) || []) { w = Math.min(w, f(x, z)); if (!w) return 0; }
    return w;
  };
}
/** Mountains: 0 within 30 m of a map footprint or 22 m of a road, 1 beyond 120-130 m; water, vortices, the sanctum and the coast kept. */
export function buildMountainProtection(world) {
  return buildProtection(world, { mapNear: 30, mapFar: 150, roadNear: 22, roadFar: 130, river: [55, 160], lake: [1.7, 2.8], falls: [105, 200], updraft: [45, 175], sanctum: [150, 260], vortex: [60, 185], coast: [700, 790] });
}
/** Low land forms (dunes, drifts, the oasis hollow): 0 within 10 m of a map footprint or 9 m of a road edge, 1 beyond 46 m. */
export function buildLandformProtection(world) {
  return buildProtection(world, { mapNear: 10, mapFar: 46, roadNear: 9, roadFar: 42, river: [36, 78], lake: [1.45, 2.1], falls: [92, 145], updraft: [40, 95], sanctum: [95, 150], vortex: [42, 92], edge: [6, 50] });
}

function gridOf(world) {
  if (world.terrainGrid) return world.terrainGrid;
  const geo = world.terrainMesh.geometry, p = geo.attributes.position, side = Math.round(Math.sqrt(p.count));
  if (side * side !== p.count) throw new Error("Unexpected atlas terrain grid");
  return { geo, p, side, n: side - 1, size: world.WORLD_SIZE };
}

/** Heights pass. Run after installAtlasReliefReview and before towns, bridges and roads are built. */
export function installBiomeTerrain(THREE, world) {
  if (world.inkWireMesh) world.inkWireMesh.visible = false;
  let grid;
  try { grid = gridOf(world); } catch { return { skipped: "unexpected-terrain-grid" }; }
  const { geo, p, side, size } = grid, count = p.count, cell = size / (side - 1);
  let protectMountain, protectLand;
  try { protectMountain = buildMountainProtection(world); protectLand = buildLandformProtection(world); }
  catch { return { skipped: "road-guard-unavailable" }; }
  const waterY = Number.isFinite(world.waterMesh?.position?.y) ? world.waterMesh.position.y : -0.35;

  const base = new Float32Array(count), height = new Float32Array(count), land = new Float32Array(count), duneAt = new Float32Array(count);
  for (let i = 0; i < count; i++) { base[i] = p.getY(i); height[i] = base[i]; land[i] = protectLand(p.getX(i), p.getZ(i)); }

  // The sky islands (windGlider.mjs) float beside their vortex at the vortex top, the sand island to the
  // west and the others to the east, up to ~420 m across with their underside up to ~80 m below the
  // landing. Mountains stay 40 m under that; dune crests stay under 42 m (36 m below Sirocco Solis).
  const islandBoxes = (world.activeVortices || []).filter((v) => v.id !== "ocean" && v.group && Number.isFinite(v.height)).map((v) => {
    const dir = v.id === "sand" ? -1 : 1, x0 = v.group.position.x - dir * 60, x1 = v.group.position.x + dir * 540, top = v.group.position.y + v.height;
    return { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: v.group.position.z - 260, maxZ: v.group.position.z + 260, mountainCap: top - 120, duneCap: top - 98 };
  });
  const insideBox = (a, x, z) => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;
  const aerialCaps = world.MAPS_DATA.filter((m) => m.yOverride !== undefined)
    .map((m) => ({ x: m.x, z: m.z, r: Math.max(m.w, m.d) / 2 + 90, cap: m.yOverride - 25 }));

  // 1. Desert: the page's single sine wave is levelled to a broad sand floor, and a field of crescent
  //    dunes stands on it (issue #680). Dunes are laid out whole: none is cut by a road or a map.
  //    The page's sand is a raised block with straight edges (a 3-10 m bank along x ~358 and z ~-137,
  //    where it meets the lake, the river and the low green band). Following the levelled floor on
  //    both sides of that bank turns it into a slope about 130 m wide, and dunes fade out toward low or
  //    wet ground instead of ending in a wall at the water. Water itself is never raised.
  const floor = blurGrid(base, side, 8);
  const lowGround = new Float32Array(count);
  for (let i = 0; i < count; i++) lowGround[i] = 1 - smooth(base[i], 0.4, 1.8); // water, the wash line and the flats a step above them
  const nearLow = blurGrid(lowGround, side, 6), widerLow = blurGrid(lowGround, side, 12); // within ~50 m and ~100 m
  const vertexAt = (x, z) => Math.round(clamp((z + size / 2) / cell, 0, side - 1)) * side + Math.round(clamp((x + size / 2) / cell, 0, side - 1));
  // Where a dune's crest may stand: open desert, clear of roads and maps, back from the coast and from low ground.
  const openSand = (x, z) => biomeWeights(x, z).desert * protectLand(x, z) * (1 - smooth(x, 765, 812)) * (1 - smooth(widerLow[vertexAt(x, z)], 0.05, 0.32));
  const desertBounds = { minX: 290, maxX: 812, minZ: -985, maxZ: -60, accept: openSand }; // the wandering border decides, inside this box
  // Great crescents, then smaller ones in the gaps between them (they merge into ridges where they meet).
  const dunes = [
    ...layoutDunes({ ...desertBounds, seed: 4242, rowGap: 128, colGap: 118 }),
    ...layoutDunes({ ...desertBounds, seed: 977, rowGap: 92, colGap: 84, sizes: { halfWidth: [26, 48], aspect: [0.19, 0.25], minHeight: 4.5, maxHeight: 10 } }),
  ];
  const duneField = createDuneField(dunes);
  let duneVertices = 0;
  for (let i = 0; i < count; i++) {
    if (!land[i]) continue;
    const x = p.getX(i), z = p.getZ(i), w = biomeWeights(x, z);
    if (w.desert > 0.01) {
      // Vertices under water or on the wash line (below 0.15 m) keep their height.
      const k = w.desert * land[i] * smooth(base[i], 0.15, 0.5) * (1 - smooth(x, 775, 825));
      if (k > 0) {
        const s = duneField.sample(x, z), dry = 1 - smooth(nearLow[i], 0.04, 0.42);
        // The levelled floor, never below the land's own shore height, with the dunes and the sand sea
        // on it where the ground is dry; a trough of the sand sea never dips land under the water.
        const shore = Math.min(base[i], 0.8);
        let target = Math.max(Math.max(floor[i], shore) + s.height * dry, shore);
        for (const a of islandBoxes) if (insideBox(a, x, z)) target = Math.min(target, Math.max(base[i], a.duneCap));
        height[i] = lerp(base[i], target, k); duneAt[i] = s.dune * k * dry;
        if (duneAt[i] > 1) duneVertices++;
      }
    }
    // 2. Snowlands: wind-drifted banks. Northern scrubland: low sand swells.
    if (w.snow > 0.01) height[i] += snowDrift(x, z) * w.snow * land[i] * smooth(base[i], 3, 9);
    if (w.steppe > 0.01) height[i] += (gfbm(x * 0.0095 + 4, z * 0.0095 - 1, 3, 733) - 0.5) * 5.5 * w.steppe * land[i] * smooth(base[i], 1, 3);
  }

  // 3. Mountains: ridged relief inside the massif envelopes, then valleys carved by drainage and
  //    over-steep steps settled, all inside the mountain protection.
  const mountain = new Float32Array(count);
  let mountainCells = 0;
  for (let i = 0; i < count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    // eased: the land climbs from a protected edge over foothills, not up a wall (owner 2026-12-06)
    const w = Math.pow(protectMountain(x, z), 1.6) * smooth(base[i], 0.6, 3);
    if (!w) continue;
    let add = mountainShape(x, z) * w;
    if (!(add > 0)) continue;
    // Never lift the ground into a floating aerial map (MAP20, MAP42) or toward a sky island.
    for (const a of aerialCaps) if (Math.hypot(x - a.x, z - a.z) < a.r) add = Math.min(add, Math.max(0, a.cap - height[i]));
    for (const a of islandBoxes) if (insideBox(a, x, z)) add = Math.min(add, Math.max(0, a.mountainCap - height[i]));
    if (!(add > 0)) continue;
    height[i] += add; mountain[i] = w * smooth(add, 0.5, 6); mountainCells++;
  }
  const carved = mountainCells ? carveAndSettle(height, mountain, side, cell, { floor: 0.9 }) : { carved: 0, maxCut: 0 };

  // 4. The oasis lagoon hollow.
  const pools = [];
  for (const pool of OASIS_POOLS) {
    const reach = (1.7 + pool.bank / Math.min(pool.rx, pool.rz)) * Math.max(pool.rx, pool.rz) * 1.3 + 12; // past the rim, with its wobble
    let wet = 0, weakest = 1;
    for (let i = 0; i < count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      if (Math.abs(x - pool.x) > reach || Math.abs(z - pool.z) > reach) continue;
      const b = lagoonBasin(x, z, pool, pool.level);
      if (!b.blend && !b.rimBlend) continue;
      if (poolSpace(x, z, pool) < 1) weakest = Math.min(weakest, land[i]);
      if (b.blend) height[i] = lerp(height[i], Math.min(b.level, Math.max(height[i], pool.level + 0.2)), b.blend * land[i]);
      // Banks no higher than the water are lifted to a dry rim, so the hollow holds its water all round.
      if (b.rimBlend && height[i] < b.rim) height[i] = lerp(height[i], b.rim, b.rimBlend * land[i]);
      if (height[i] < pool.level - 0.3) wet++;
    }
    pools.push({ ...pool, wetVertices: wet, weakestProtection: weakest });
  }

  // 4b. The Silent Waterfall's escarpment (MAP22). The page cuts a perfect half-disc out of the land there: inside 85 m
  //     of the falls everything south of a ruled line (z -245) is pulled up to an 18 m shelf and everything north of
  //     it down to a -2.5 m pool, so the shelf stood as half a cylinder with a ruler-straight face (owner 2026-12-06:
  //     "terrain that looks like it's cylinder"). Here the same shelf and pool keep their heights, but the cliff line
  //     wanders in bays and buttresses, the face is a steep slope rather than a wall, and the shelf's outer rim melts
  //     into the land over uneven ground instead of a circle. The pool bed and the map's anchor points keep the page's ground.
  const falls = { x: -215, z: -245, r: 85, reach: 118 };
  const fallsAt = (d) => Math.pow(Math.max(0, 1 - d / falls.r), 1.5);
  let fallsVertices = 0;
  for (let i = 0; i < count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x - falls.x, z - falls.z);
    if (d > falls.reach) continue;
    const f = fallsAt(d);
    // the ground there without the page's shelf: read just outside its disc, along the same bearing
    const ox = falls.x + (x - falls.x) * (falls.r + 6) / Math.max(d, 1e-3), oz = falls.z + (z - falls.z) * (falls.r + 6) / Math.max(d, 1e-3);
    const outside = base[vertexAt(ox, oz)];
    const plain = f < 0.92 ? (base[i] - (z < falls.z ? 18 : -2.5) * f) / (1 - f) : outside;
    const h0 = lerp(plain, outside, smooth(f, 0.6, 0.92));
    // the cliff line: bays and buttresses, about +-9 m off the page's line; the face about 7 m deep
    const edge = falls.z + (gfbm(x * 0.028 + 7, 3.1, 3, 6101) - 0.5) * 18 + Math.sin((x - falls.x) * 0.05) * 3;
    const up = edge - z;
    // a broken face: a lower ledge, then the upper cliff, both slanting; the shelf top rolls (no flat lid)
    let shelf = lerp(-2.5, 7, smooth(up, -1.5, 1.5)) + 11 * smooth(up, 3.5, 7.5);
    shelf += (gfbm(x * 0.045 + 2, z * 0.045 - 3, 3, 6127) - 0.5) * 7 * smooth(up, 8, 22);
    // the shelf's outer rim: a warped radius, so it meets the land in spurs and hollows
    const warp = 1 + (gfbm(x * 0.014 - 4, z * 0.014 + 9, 3, 6113) - 0.5) * 0.55;
    const g = Math.pow(Math.max(0, 1 - (d * warp) / (falls.r * 1.12)), 1.35);
    // The map's anchor points (its centre and edge midpoints, which every map keeps) and the pool bed keep the
    // page's ground; the reshaping fades in from one grid cell away from each anchor.
    if (base[i] < waterY) continue; // the water bed is never moved
    const keep = Math.min(...[[0, 0], [32, 0], [0, -32]].map(([ax, az]) => smooth(Math.hypot(x - falls.x - ax, z - falls.z - az), 8.5, 15)));
    const shaped = Math.max(lerp(h0, shelf, g), Math.min(base[i], waterY + 0.3)); // and dry land is never sunk under it
    height[i] += (shaped - base[i]) * keep; // in place of the page's shelf; other passes keep their part
    fallsVertices++;
  }

  // 5. Town plateaus (last, so each feather blends into the final ground).
  const towns = [];
  for (const t of TOWN_PLATEAUS) {
    const m = world.MAPS_DATA.find((d) => d.code === t.code);
    if (!m || !Number.isFinite(m.computedY)) continue;
    towns.push({ ...t, x: m.x, z: m.z, target: m.computedY + t.lift - TOWN_SINK });
  }
  const delta = new Float32Array(count);
  let mountainVertices = 0, townVertices = 0, maxRaise = 0, changed = 0;
  for (let i = 0; i < count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let h = height[i];
    for (const t of towns) {
      const d = rectDistance(x, z, t.x, t.z, t.halfX, t.halfZ);
      if (d >= t.feather) continue;
      if (base[i] < 0.4 && d > 0) continue; // never fill the river or a lake beside a town
      h = t.target + (h - t.target) * smooth(d, 0, t.feather);
      townVertices++;
    }
    delta[i] = h - base[i];
    if (Math.abs(delta[i]) < 1e-5) { delta[i] = 0; continue; }
    changed++;
    if (mountain[i] > 0 && delta[i] > 0.05) { mountainVertices++; maxRaise = Math.max(maxRaise, delta[i]); }
  }
  for (let i = 0; i < count; i++) if (delta[i]) p.setY(i, base[i] + delta[i]);
  p.needsUpdate = true;
  geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();

  // 6. Keep the owner's scatter (rocks, trunks, bamboo, flowers, grass) on the reshaped ground.
  // world.getTerrainHeight already reads this grid (installAtlasReliefReview), so it follows.
  const matrix = new THREE.Matrix4(); let regrounded = 0;
  const deltaAt = (x, z) => {
    const n = side - 1, gx = clamp((x + size / 2) * n / size, 0, n), gz = clamp((z + size / 2) * n / size, 0, n);
    const ix = Math.min(n - 1, Math.floor(gx)), iz = Math.min(n - 1, Math.floor(gz)), u = gx - ix, v = gz - iz, a = iz * side + ix, b = a + side;
    return u + v <= 1 ? delta[a] * (1 - u - v) + delta[b] * v + delta[a + 1] * u : delta[b + 1] * (u + v - 1) + delta[a + 1] * (1 - v) + delta[b] * (1 - u);
  };
  for (const mesh of world.scatterGroup.children) {
    if (!mesh.isInstancedMesh) continue;
    let moved = false;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix); const e = matrix.elements;
      if (e[13] < -10 || !Number.isFinite(e[12] + e[13] + e[14]) || Math.hypot(e[0], e[1], e[2]) < 0.005) continue;
      const d = deltaAt(e[12], e[14]);
      if (Math.abs(d) < 0.0001) continue;
      e[13] += d; mesh.setMatrixAt(i, matrix); moved = true; regrounded++;
    }
    if (moved) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingBox(); mesh.computeBoundingSphere(); }
  }
  // Wind vortices and clouds stand on the ground they were built on; the vortices are protected, so
  // nothing else moves. Landmarks are protected by their footprints.
  world.landscapeBiome = biomeAt;
  world.biomeFields = { dune: duneAt, mountain, waterY }; // per grid vertex: dune height (m), how far a mountain was raised there (0-1)
  return {
    changed, mountainVertices, townVertices, maxRaise, regrounded, towns, deltaAt,
    dunes: dunes.map((d) => ({ x: Math.round(d.x), z: Math.round(d.z), halfWidth: Math.round(d.halfWidth), height: +d.height.toFixed(1) })),
    duneVertices, valleys: carved, pools, fallsVertices,
  };
}

/**
 * Hide each gated town's square ground sheet and drop it from the walkable list: the terrain plateau
 * under it is now the ground, so the town meets the land around it instead of a raised square.
 * Mutates and returns the given array (emptied).
 */
export function seatTownsOnTerrain(townGrounds) {
  const hidden = [];
  for (const ground of townGrounds) {
    ground.visible = false;
    if (ground.userData) delete ground.userData.role;
    hidden.push(ground.name);
  }
  townGrounds.length = 0;
  return { hidden };
}

// ---------------------------------------------------------------------------------------------------
// Surface colours. Every tone is from one of the owner's studios (sRGB hex), named where it is used.
// ---------------------------------------------------------------------------------------------------
export const LANDSCAPE_PALETTE = Object.freeze({
  // Rolling-mound terrain viewer (RollingMoundTerrain.palette)
  grassDeep: "#2d5a22", grassMid: "#4a852d", grassLush: "#74b43c", dirtLight: "#d2ae7e", dirtMid: "#b68b56", dirtDark: "#866037",
  // Sand/snow studio (SandSurfaceSystem, SnowSurfaceSystem)
  sandTrough: "#a66c2e", sandMid: "#dba154", sandCrest: "#f5d08a", sandDamp: "#8c5520",
  snowShadow: "#9cb8d9", snowMid: "#dce9f7", snowCrest: "#ffffff", snowIce: "#7fa4cf",
  // Environment-assets studio (CarvedRockSystem palettes: crag and mossy)
  rockDeep: "#3f444d", rockMid: "#646b75", rockRidge: "#9ca3af", rockMoss: "#4d6b34", rockWarm: "#6e685f", rockWarmLight: "#a39b8e",
  // Water lagoon viewer (rebuildTerrainGeometry: deep sand, wet sand, dry sand, rock, moss)
  bedDeep: "#0c3547", shoreWet: "#b89f74", shoreDry: "#e2c999", lagoonRock: "#475569", lagoonMoss: "#2d5a3c",
  // Tones derived from the above for biomes the studios do not show on their own
  forestFloor: "#2a4f22", forestMoss: "#3d6a2b", forestLitter: "#5e5636", meadowDry: "#8c9445",
  oasisLush: "#5cab3a", oasisDeep: "#2f7d2e", steppeA: "#b6a263", steppeB: "#9c9153", steppeSand: "#cdb07c",
  alpineTurf: "#5f7d40", sandstone: "#b08a5e", sandstoneDark: "#8a6846", bedShallow: "#e4d9b4", bedMid: "#5fb3a8", foam: "#f3f1e4",
  townForest: "#5a8a38", townWinter: "#e6eef6", townDesert: "#d6ad74",
});
const SURFACE = Object.freeze({ meadow: 0, forest: 1, steppe: 2, desert: 3, oasis: 4, snow: 5, rock: 6, water: 7, shore: 8, town: 9 });
const SURFACE_NAMES = Object.keys(SURFACE);

function createSurfacePainter(THREE, world, towns) {
  const { p, side, size } = gridOf(world), count = p.count;
  const C = {}; for (const [k, v] of Object.entries(LANDSCAPE_PALETTE)) C[k] = new THREE.Color(v);
  const col = new THREE.Color(), tmp = new THREE.Color();
  const waterY = Number.isFinite(world.waterMesh?.position?.y) ? world.waterMesh.position.y : -0.35;
  const dune = world.biomeFields?.dune || new Float32Array(count), raised = world.biomeFields?.mountain;
  const townAreas = towns.map((t) => ({ ...t, color: C[t.theme === "winter" ? "townWinter" : t.theme === "desert" ? "townDesert" : "townForest"] }));

  // Per-vertex fields, computed once: biome weights, three noise scales, dirt spots, snow line, water level, town.
  const F = {};
  for (const k of ["desert", "oasis", "steppe", "snow", "forest", "n1", "n2", "n3", "dirt", "line", "water", "town", "mount", "cliff", "lift"]) F[k] = new Float32Array(count);
  const townColor = new Int8Array(count).fill(-1);
  for (let i = 0; i < count; i++) {
    const x = p.getX(i), z = p.getZ(i), w = biomeWeights(x, z);
    F.desert[i] = w.desert; F.oasis[i] = w.oasis; F.steppe[i] = w.steppe; F.snow[i] = w.snow; F.forest[i] = w.forest;
    F.n1[i] = fbm(x * 0.018, z * 0.018, 3, 61); F.n2[i] = fbm(x * 0.055 + 9, z * 0.055 - 4, 2, 73); F.n3[i] = fbm(x * 0.006, z * 0.006, 2, 97);
    // Worn ground (owner 2026-12-06: no "octagon pieces"): the rolling-mound studio's tan dirt, now in irregular,
    // drawn-out patches that fade into the grass through part-worn facets, instead of clean islands of 4-6 facets,
    // which the flat facets drew as hexagons and octagons. The field is domain-warped and stretched along a drift.
    {
      const wx = x + (fbm(x * 0.009 + 3, z * 0.009 - 2, 2, 4051) - 0.5) * 70, wz = z + (fbm(x * 0.009 - 6, z * 0.009 + 5, 2, 4053) - 0.5) * 70;
      const u = wx * 0.83 + wz * 0.56, v = -wx * 0.56 + wz * 0.83; // the drift: patches run along it
      F.dirt[i] = smooth(fbm(u * 0.03 + 5, v * 0.07 - 7, 3, 4041) * 0.7 + fbm(x * 0.012, z * 0.012, 2, 4043) * 0.3, 0.62, 0.8);
    }
    F.lift[i] = peakLift(x, z);
    F.line[i] = lerp(66, 24, w.snow) + (fbm(x * 0.012, z * 0.012, 2, 911) - 0.5) * 18 + w.desert * 300 + F.lift[i];
    F.water[i] = waterLevelAt(x, z, waterY);
    F.cliff[i] = 1 - smooth(Math.hypot(x + 215, z + 245), 80, 115); // the Silent Waterfall escarpment: its faces are real cliffs
    F.mount[i] = raised ? raised[i] : smooth(mountainShape(x, z), 1, 6); // where a mountain was raised (inside a massif or a rim, clear of protected ground)
    for (let t = 0; t < townAreas.length; t++) {
      const d = rectDistance(x, z, townAreas[t].x, townAreas[t].z, townAreas[t].halfX, townAreas[t].halfZ);
      if (d < 22) { F.town[i] = 1 - smooth(d, 0, 22); townColor[i] = t; }
    }
  }
  const mix = (target, color, t) => { if (t > 0) target.lerp(color, clamp(t)); };
  const wornTone = new THREE.Color();
  /** Worn ground over a colour: light tan at the fringe, darker where it is most worn. */
  function wear(target, dirt) {
    wornTone.copy(C.dirtLight).lerp(C.dirtMid, clamp(dirt * 1.15)); if (dirt > 0.65) wornTone.lerp(C.dirtDark, (dirt - 0.65) * 1.4);
    mix(target, wornTone, Math.pow(dirt, 1.35) * 0.68);
  }
  const s = {}; // the sample being shaded

  /** Colour for one sample (a vertex or the mean of a facet). Leaves the colour in `col`; returns the surface kind. */
  function shade() {
    const up = clamp(s.up, 0.02, 1), rise = Math.sqrt(Math.max(0, 1 - up * up)) / up; // rise over run
    const y = s.y, n1 = s.n1, n2 = s.n2, n3 = s.n3;
    let kind = SURFACE.meadow;
    // Meadow (rolling-mound greens): deep to mid by broad drift, lush on the flats that face the sky.
    col.copy(C.grassDeep).lerp(C.grassMid, 0.22 + 0.58 * smooth(n1, 0.3, 0.7));
    mix(col, C.grassLush, clamp((up - 0.955) * 22) * (0.08 + 0.42 * smooth(n2, 0.35, 0.8)));
    mix(col, C.meadowDry, smooth(n3, 0.5, 0.8) * 0.36);
    // Woodland floor: darker, mossy, with leaf litter.
    tmp.copy(C.forestFloor).lerp(C.forestMoss, smooth(n1, 0.3, 0.65)); tmp.lerp(C.forestLitter, smooth(n2, 0.7, 0.95) * 0.4);
    mix(col, tmp, s.forest * 0.85); if (s.forest > 0.5) kind = SURFACE.forest;
    // Northern scrubland: golden grass over pale sand.
    tmp.copy(C.steppeB).lerp(C.steppeA, smooth(n1, 0.3, 0.6)).lerp(C.steppeSand, smooth(n2, 0.45, 0.85) * 0.7);
    mix(col, tmp, s.steppe); if (s.steppe > 0.5) kind = SURFACE.steppe;
    // Oasis: the lushest green on the map.
    tmp.copy(C.oasisDeep).lerp(C.oasisLush, 0.2 + 0.6 * smooth(n1, 0.3, 0.7)); mix(tmp, C.grassLush, clamp((up - 0.955) * 22) * 0.35 * smooth(n2, 0.4, 0.8));
    mix(col, tmp, s.oasis); if (s.oasis > 0.5) kind = SURFACE.oasis;
    // Tan dirt spots on grassy, gentle ground.
    const grassy = (1 - s.desert) * (1 - s.snow) * (1 - s.steppe * 0.8) * (1 - smooth(y, 30, 40)) * (1 - smooth(rise, 0.22, 0.4)) * smooth(y - s.water, 1.2, 2);
    s.dirtWeight = grassy * (1 - s.town);
    const dirt = s.dirt * s.dirtWeight;
    if (dirt > 0) wear(col, dirt);
    s.dirtMask = dirt;
    // Desert (sand studio): damp ochre troughs, golden flats, sunlit crests; slip faces fall into shade.
    const desertW = s.desert * (1 - smooth(y, 56, 66));
    if (desertW > 0) {
      const along = s.nx * DUNE_WIND.x + s.nz * DUNE_WIND.z;
      // (slip faces belong to dunes: a plain sand bank that happens to face downwind keeps the flat tone)
      const tone = clamp(0.5 + 0.32 * smooth(s.dune, 2, 20) + 0.18 * clamp(-along * 4) - 0.46 * clamp(along * 3.2) * smooth(rise, 0.22, 0.5) * smooth(s.dune, 0.3, 1.5) + (n2 - 0.5) * 0.16);
      if (tone < 0.5) tmp.copy(C.sandTrough).lerp(C.sandMid, tone * 2); else tmp.copy(C.sandMid).lerp(C.sandCrest, (tone - 0.5) * 2);
      mix(col, tmp, desertW); if (desertW > 0.5) kind = SURFACE.desert;
    }
    s.sandMask = desertW * smooth(y - s.water, 0.5, 1.5);
    // Highland: alpine turf above ~30 m, bare rock on steep faces and high ground (carved-rock tones,
    // sandstone in the dry east), lighter strata bands so cliffs read as layered stone.
    const ye = y - (s.lift || 0); // the zones climb with Southwood Peak
    mix(col, C.alpineTurf, smooth(ye, 28, 42) * (1 - desertW) * (1 - s.oasis) * 0.65);
    // No rock on the dunes. Away from the mountains, low ground also keeps its own colour on banks under
    // about 9 m: the page's biome blocks and map plateaus end in such straight steps (protected ground
    // that keeps them), and painted as rock they read as ruled dark bands. Real cliffs there (the river
    // gorge, the falls) are steeper and stay bare rock.
    const bank = (1 - s.mount) * (1 - smooth(y, 14, 26));
    // At the Silent Waterfall a facet that drops over ~11 m is the escarpment's face: bare rock, however it slants.
    // On Southwood Peak the lower slopes keep their soil (forest and turf); bare rock takes over higher up.
    const soil = s.lift > 0 ? (1 - smooth(ye, 22, 75)) * smooth(s.lift, 4, 30) * 0.85 : 0;
    const rockW = Math.max(smooth(rise, 0.6 + 0.5 * bank + soil * 0.5, 0.92 + 0.6 * bank + soil * 0.6), smooth(ye, 96, 120) * 0.35, smooth(s.step, 9.5, 11) * s.cliff) * (1 - smooth(s.dune, 1, 5));
    if (rockW > 0) {
      // Strata: on the sculpted ground (s.fine) the bands are bent and broken by noise and fainter, so smooth slopes do
      // not read as contour lines; the facets keep the page's bands.
      const bend = s.fine ? (vnoise(s.x * 0.045, s.z * 0.045, 8807) - 0.5) * 9 + (vnoise(s.x * 0.16, s.z * 0.16, 8809) - 0.5) * 2.4 : 0;
      const dry = Math.max(desertW, s.steppe * 0.7), strata = smooth(Math.sin(y * 0.52 + n2 * 5 + bend), 0.1, 0.6) * (s.fine ? 0.25 + 0.75 * smooth(vnoise(s.x * 0.02, s.z * 0.02, 8811), 0.35, 0.8) : 1);
      tmp.copy(C.rockDeep).lerp(C.rockMid, 0.35 + 0.5 * smooth(n2, 0.25, 0.7)).lerp(C.rockRidge, strata * (s.fine ? 0.38 : 0.55));
      if (dry > 0) tmp.lerp(strata > 0.5 ? C.sandstone : C.sandstoneDark, dry * 0.9);
      mix(tmp, C.rockMoss, (1 - dry) * smooth(up, 0.6, 0.8) * (1 - smooth(y, 40, 60)) * 0.4);
      mix(col, tmp, rockW); if (rockW > 0.5) kind = SURFACE.rock;
    }
    // Snow (snow studio): blue-violet in the lee and on tilted faces, crisp white on sunlit flats.
    // Snow clings to steeper faces in the snowlands and well above the snow line; elsewhere steep rock sheds it.
    const deep = Math.max(s.snow, smooth(y - s.line, 6, 45)), hold = 0.8 + 0.6 * deep;
    const snowW = Math.max(s.snow * smooth(y, 5, 12), smooth(y, s.line - 5, s.line + 7)) * (1 - smooth(rise, hold, hold + 0.42) * (0.94 - 0.3 * deep)) * (1 - desertW);
    if (snowW > 0) {
      const lee = clamp((s.nx * DUNE_WIND.x + s.nz * DUNE_WIND.z) * 2.6);
      const tone = clamp(1.05 - smooth(rise, 0.1, 0.85) * 0.62 - lee * 0.32 + (n2 - 0.5) * 0.14);
      if (tone < 0.45) tmp.copy(C.snowShadow).lerp(C.snowMid, tone / 0.45); else tmp.copy(C.snowMid).lerp(C.snowCrest, (tone - 0.45) / 0.55);
      mix(col, tmp, snowW); if (snowW > 0.5) kind = SURFACE.snow;
    }
    // Shores and beds (lagoon viewer): dry sand, wet sand at the water line, then the bed, bright in
    // the shallows and falling to deep blue-green, so the see-through water shades itself by depth.
    const over = y - s.water;
    if (over < 0.7) {
      mix(col, s.water > 1 ? C.shoreWet : C.shoreDry, (1 - smooth(over, 0.25, 0.7)) * (1 - snowW) * (s.water > 1 ? 0.6 : 0.85));
      if (over < 0.25) mix(col, C.shoreWet, 1 - smooth(over, 0.04, 0.25));
      if (over < 0.02) {
        const depth = -over;
        col.copy(C.bedShallow).lerp(C.bedMid, smooth(depth, 0.15, 1.3)).lerp(C.bedDeep, smooth(depth, 1.1, 4.2));
        kind = SURFACE.water;
      } else if (over < 0.45 && kind !== SURFACE.snow) kind = SURFACE.shore;
    }
    // Town plateaus: each town's own ground tone, feathered into its surroundings.
    if (s.town > 0 && s.townColor >= 0) { mix(col, townAreas[s.townColor].color, s.town); if (s.town >= 0.999) kind = SURFACE.town; }
    return kind;
  }
  function load(i) {
    s.y = p.getY(i); s.desert = F.desert[i]; s.oasis = F.oasis[i]; s.steppe = F.steppe[i]; s.snow = F.snow[i]; s.forest = F.forest[i];
    s.n1 = F.n1[i]; s.n2 = F.n2[i]; s.n3 = F.n3[i]; s.dirt = F.dirt[i]; s.line = F.line[i]; s.water = F.water[i]; s.dune = dune[i];
    s.town = F.town[i]; s.townColor = townColor[i]; s.mount = F.mount[i]; s.cliff = F.cliff[i]; s.lift = F.lift[i];
  }
  const KEYS = ["desert", "oasis", "steppe", "snow", "forest", "n1", "n2", "n3", "dirt", "line", "dune", "town", "mount", "cliff", "lift"];
  const cornerCol = new THREE.Color();
  const at = {};
  return {
    waterY, SURFACE_NAMES,
    /**
     * The landscape's fields at a world point, for planting: the ground height and water level there,
     * and the biome weights, snow line and dune height of the nearest grid vertex. The returned
     * object is reused on the next call.
     */
    fieldsAt(x, z) {
      const n = side - 1, gx = Math.round((x + size / 2) * n / size), gz = Math.round((z + size / 2) * n / size);
      if (!(gx >= 0 && gz >= 0 && gx <= n && gz <= n)) return null;
      const i = gz * side + gx;
      at.y = world.getTerrainHeight(x, z); at.water = waterLevelAt(x, z, waterY); at.desert = F.desert[i]; at.oasis = F.oasis[i]; at.steppe = F.steppe[i];
      at.snow = F.snow[i]; at.forest = F.forest[i]; at.line = F.line[i]; at.dune = dune[i]; at.town = F.town[i];
      return at;
    },
    /**
     * Colour of any ground point (the sculpted ground's vertices, atlasTerrainSculpt.mjs): the grid's fields
     * interpolated to (x, z), shaded with the point's own height and smooth normal. The rock test reads the slope as
     * the step it would make across one grid cell. Leaves the colour in `target`; returns { kind, sand, dirt }.
     */
    sample(x, z, y, nx, ny, nz, target, cavity = 0) {
      const n = side - 1, gx = clamp((x + size / 2) * n / size, 0, n - 1e-6), gz = clamp((z + size / 2) * n / size, 0, n - 1e-6);
      const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz, a = iz * side + ix, b = a + side;
      const w00 = (1 - u) * (1 - v), w10 = u * (1 - v), w01 = (1 - u) * v, w11 = u * v;
      for (const key of KEYS) { const q = key === "dune" ? dune : F[key]; s[key] = q[a] * w00 + q[a + 1] * w10 + q[b] * w01 + q[b + 1] * w11; }
      s.water = F.water[a] * w00 + F.water[a + 1] * w10 + F.water[b] * w01 + F.water[b + 1] * w11;
      const near = w00 >= w10 && w00 >= w01 && w00 >= w11 ? a : w10 >= w01 && w10 >= w11 ? a + 1 : w01 >= w11 ? b : b + 1;
      s.townColor = townColor[near];
      const up = clamp(ny, 0.02, 1), rise = Math.sqrt(Math.max(0, 1 - up * up)) / up;
      s.y = y; s.up = ny; s.nx = nx; s.nz = nz; s.step = rise * (size / n); s.x = x; s.z = z; s.fine = true;
      const kind = shade(); s.fine = false;
      // Fine ground tones the grid cannot carry: hollows hold shade and damp, crests catch light (cavity, metres of
      // the point below the mean of its neighbours), and the forest floor is patched with leaf litter and moss.
      if (kind !== SURFACE.water) {
        const c = clamp(cavity, -1.5, 1.5);
        col.multiplyScalar(1 - clamp(c * 0.55, -0.1, 0.22));
        const patch = vnoise(x / 4.3, z / 4.3, 8821), patch2 = vnoise(x / 11, z / 11, 8823);
        if (s.forest > 0.05 && kind !== SURFACE.snow && kind !== SURFACE.rock) {
          tmp.copy(C.forestLitter); mix(col, tmp, s.forest * smooth(patch, 0.55, 0.85) * 0.45);
          tmp.copy(C.forestMoss); mix(col, tmp, s.forest * smooth(patch2, 0.6, 0.9) * 0.35);
        }
        col.multiplyScalar(0.94 + 0.12 * vnoise(x / 2.1, z / 2.1, 8825));
      }
      target.copy(col); return { kind, sand: s.sandMask, dirt: s.dirtMask };
    },
    /** Colour of a grid vertex with its smooth normal (the grid's own colours, and the counts). */
    vertex(i, nx, ny, nz, target) { load(i); s.step = 0; s.up = ny; s.nx = nx; s.nz = nz; const kind = shade(); target.copy(col); return { kind, sand: s.sandMask, dirt: s.dirtMask }; },
    /** One facet: flat colour from the mean of its corners and its own normal, a slight tone of its own. */
    face(ia, ib, ic, normal, out) {
      const ya = p.getY(ia), yb = p.getY(ib), yc = p.getY(ic), mean = (ya + yb + yc) / 3;
      s.y = mean; s.up = normal.y; s.nx = normal.x; s.nz = normal.z; s.step = Math.max(ya, yb, yc) - Math.min(ya, yb, yc);
      for (const k of KEYS) { const a = k === "dune" ? dune : F[k]; s[k] = (a[ia] + a[ib] + a[ic]) / 3; }
      // Worn ground is laid on by corner, not by facet (owner 2026-12-06: no "octagon pieces"): the facet is shaded
      // without it, and each corner takes the wear of its own grid point, so a patch's edge runs smoothly across the
      // facets instead of following their outlines.
      const wearAt = [F.dirt[ia], F.dirt[ib], F.dirt[ic]], meanDirt = s.dirt;
      s.dirt = 0;
      // Water level and town tone are not averaged across a border: the lowest corner decides the water.
      s.water = Math.min(F.water[ia], F.water[ib], F.water[ic]);
      s.townColor = townColor[ia] >= 0 ? townColor[ia] : townColor[ib] >= 0 ? townColor[ib] : townColor[ic];
      const kind = shade();
      // A facet that crosses the water line is the wash line: wet sand flecked with foam.
      const low = Math.min(ya, yb, yc), high = Math.max(ya, yb, yc);
      if (low < s.water && high > s.water + 0.02 && kind !== SURFACE.snow) col.lerp(C.foam, s.water > 1 ? 0.12 : 0.3);
      // Each facet gets its own tone (the studios' faceted look); snow and water stay cleaner.
      const spread = kind === SURFACE.snow ? 0.035 : kind === SURFACE.water ? 0.05 : kind === SURFACE.desert ? 0.075 : 0.13;
      const tone = 1 + (cellHash(ia, ic, 7741) - 0.5) * spread;
      // Within the facet the higher corners catch a little more light.
      const corner = (yv) => 1 + clamp((yv - mean) * 0.012, -0.035, 0.035);
      const ys = [ya, yb, yc], weight = s.dirtWeight || 0;
      let worn = 0;
      for (let c = 0; c < 3; c++) {
        cornerCol.copy(col);
        const d = wearAt[c] * weight;
        if (d > 0) { wear(cornerCol, d); worn += d; }
        const k = tone * corner(ys[c]);
        out[c * 3] = cornerCol.r * k; out[c * 3 + 1] = cornerCol.g * k; out[c * 3 + 2] = cornerCol.b * k;
      }
      s.dirt = meanDirt;
      out[9] = s.sandMask; out[10] = worn / 3;
      return kind;
    },
  };
}

/** Colours pass on the grid, the water and the oasis lagoon. Run after installAtlasSurfaceReview. */
export function installBiomeSurface(THREE, world, { towns = [] } = {}) {
  let grid;
  try { grid = gridOf(world); } catch { return { skipped: "unexpected-terrain-grid" }; }
  const { geo, p } = grid;
  const c = geo.attributes.color, nrm = geo.attributes.normal;
  if (!c || !nrm) return { skipped: "terrain-colour-unavailable" };
  const painter = createSurfacePainter(THREE, world, towns);
  world.surfacePainter = painter;
  const dirtAttr = geo.attributes.reviewDirtMask, sandAttr = geo.attributes.reviewSandMask;
  const counts = { meadow: 0, forest: 0, steppe: 0, desert: 0, oasis: 0, snow: 0, rock: 0, water: 0, shore: 0, town: 0, dirt: 0 };
  const col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const r = painter.vertex(i, nrm.getX(i), nrm.getY(i), nrm.getZ(i), col);
    c.setXYZ(i, col.r, col.g, col.b);
    if (dirtAttr) dirtAttr.array[i] = r.dirt;
    if (sandAttr) sandAttr.array[i] = r.sand;
    counts[SURFACE_NAMES[r.kind]]++; if (r.dirt >= 0.5) counts.dirt++;
  }
  c.needsUpdate = true;
  if (dirtAttr) dirtAttr.needsUpdate = true;
  if (sandAttr) sandAttr.needsUpdate = true;

  // Water: the lagoon viewer's clear blue instead of the page's teal, see-through enough for the bed to shade it.
  const water = world.waterMat;
  if (water?.color) {
    water.color.set("#2f9bd1");
    water.opacity = 0.7; water.transparent = true;
    if ("roughness" in water) water.roughness = 0.1;
    if ("metalness" in water) water.metalness = 0.12;
    if (water.emissive) water.emissive.set("#06283a");
    water.needsUpdate = true;
  }
  counts.lagoons = installOasisLagoons(THREE, world, painter.waterY);
  return counts;
}

/**
 * The oasis lagoon's water: a low-poly disc after the lagoon viewer's body of water (polar facets,
 * shallow aqua to turquoise to deep blue by depth, a foam fleck at the wash line). It hangs from the
 * atlas water plane, so it rises and falls with it and the game's swim index picks it up with it.
 */
function installOasisLagoons(THREE, world, atlasWaterY) {
  if (!world.waterMesh) return 0;
  const shallow = new THREE.Color("#9ddcf2"), mid = new THREE.Color("#38bdf8"), deep = new THREE.Color("#0284c7"), foam = new THREE.Color("#ffffff"), tone = new THREE.Color();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.8, flatShading: true });
  material.name = "atlas-oasis-lagoon-water";
  let built = 0;
  for (const pool of OASIS_POOLS) {
    const rings = 9, sectors = 30, reach = 1.2, c = Math.cos(pool.rot || 0), s = Math.sin(pool.rot || 0);
    const pos = [], colors = [];
    const point = (ring, sector) => {
      const r = Math.pow(ring / rings, 0.9) * reach, a = (sector / sectors) * Math.PI * 2, u = Math.cos(a) * r * pool.rx, v = Math.sin(a) * r * pool.rz;
      const x = pool.x + u * c - v * s, z = pool.z + u * s + v * c, depth = pool.level - world.getTerrainHeight(x, z);
      tone.copy(shallow).lerp(mid, smooth(depth, 0.1, 1.1)).lerp(deep, smooth(depth, 1, 2.8));
      if (depth > 0 && depth < 0.3) tone.lerp(foam, 0.3 * (0.5 + 0.5 * Math.sin(a * 7 + pool.x)));
      // A few centimetres of fixed chop so the facets catch the light differently.
      return [x, (cellHash(ring, sector, 311) - 0.5) * 0.07 * Math.min(1, ring), z, tone.r, tone.g, tone.b];
    };
    const push = (q) => { pos.push(q[0], q[1], q[2]); colors.push(q[3], q[4], q[5]); };
    for (let ring = 0; ring < rings; ring++) for (let sector = 0; sector < sectors; sector++) {
      const a = point(ring, sector), b = point(ring + 1, sector), d = point(ring, sector + 1), e = point(ring + 1, sector + 1);
      if (ring > 0) { push(a); push(d); push(b); }
      push(b); push(d); push(e);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "atlas-oasis-lagoon"; mesh.userData.pool = pool.name;
    mesh.position.y = pool.level - atlasWaterY; // the parent plane sits at the atlas water level
    mesh.renderOrder = 1;
    world.waterMesh.add(mesh); built++;
  }
  world.waterMesh.updateMatrixWorld(true);
  return built;
}

/**
 * Redraw the ground as facets (see atlasTerrainFacets.mjs). Run last: the grid stays on
 * world.terrainGrid for the height sampler and for anything that reads terrain data, and
 * world.terrainMesh keeps its place, name, role and material.
 */
export function installTerrainFacets(THREE, world) {
  const painter = world.surfacePainter;
  if (!painter) return { skipped: "surface-pass-missing" };
  let grid;
  try { grid = gridOf(world); } catch { return { skipped: "unexpected-terrain-grid" }; }
  const kinds = new Uint32Array(SURFACE_NAMES.length), n = grid.side - 1, facetKind = new Uint8Array(n * n * 2);
  let facet = 0;
  const geometry = buildFacetGeometry(THREE, { position: grid.p, side: grid.side }, (ia, ib, ic, normal, out) => { const kind = painter.face(ia, ib, ic, normal, out); kinds[kind]++; facetKind[facet++] = kind; });
  world.terrainGrid = grid;
  world.terrainMesh.geometry = geometry;
  const mat = world.terrainMat, maps = createGroundGritMaps(THREE), previous = [mat.normalMap, mat.roughnessMap];
  mat.normalMap = maps.normalMap; mat.roughnessMap = maps.roughnessMap;
  mat.normalScale?.set(0.3, 0.3); mat.roughness = 0.95; mat.metalness = 0.02; mat.flatShading = true; mat.vertexColors = true; mat.needsUpdate = true;
  for (const t of previous) t?.dispose?.();
  const facets = {};
  SURFACE_NAMES.forEach((name, i) => { facets[name] = kinds[i]; });
  // facetKind: the surface kind of each triangle, in mesh order (an index into kindNames).
  return { triangles: geometry.userData.facets.triangles, facets, facetKind, kindNames: SURFACE_NAMES, dispose() { grid.geo.dispose(); } };
}

/** Grass blades belong to meadows, woodland and the oasis: remove the owner's scatter grass from snow, sand, water and bare peaks. */
export function trimGrassToBiomes(THREE, world) {
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  let removed = 0;
  for (const mesh of world.scatterGroup.children) {
    if (!mesh.isInstancedMesh || !String(mesh.name).startsWith("atlas-natural-grass-")) continue;
    let kept = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const x = matrix.elements[12], z = matrix.elements[14], y = world.getTerrainHeight(x, z);
      const b = biomeAt(x, z, y);
      if (b === "snow" || b === "desert" || b === "water" || y > 40) { removed++; continue; }
      if (kept !== i) {
        mesh.setMatrixAt(kept, matrix);
        if (mesh.instanceColor) { mesh.getColorAt(i, color); mesh.setColorAt(kept, color); }
      }
      kept++;
    }
    if (kept !== mesh.count) {
      mesh.count = kept; mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingBox(); mesh.computeBoundingSphere();
    }
  }
  return { removed };
}
