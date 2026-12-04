// Whole-map biome landscaping for the owner's atlas (owner, 2026-12-04: "do landscaping for the full
// sky map ... a snow land, a land for the desert, a land for like a forest, a mountain area ... the
// gated town is supposed to be placed on the ground, and the terrain is supposed to be placed around it,
// so that way it sits evenly on the ground").
//
// Two passes on the existing atlas terrain mesh; no map, landmark, quest, road or story site moves.
//   installBiomeTerrain  (heights, before roads/bridges/towns are indexed):
//     - mountain massifs and a mountain rim where the atlas has open wilderness, feathered away from
//       every map footprint, road, river, lake, waterfall, vortex and the lunar sanctum;
//     - flat plateaus under the three gated towns, so each town sits evenly on the ground;
//     - the page's studio wire overlay (the triangle grid drawn over the land) is hidden.
//   installBiomeSurface  (colours, after the Stage 03/04 surface pass, before grass and trees):
//     - one biome palette for the whole map: meadow, woodland floor, dry steppe, desert sand, snow,
//       alpine rock on steep slopes and peaks, shore sand and lake beds;
//     - the review's dirt mask reduced to small natural patches (it covered half of every meadow);
//     - the review's sand mask without the rectangular holes it left at map footprints;
//     - natural lake and river water.
// The biome borders follow the same rules the storms use (atlasStormLogic.mjs): desert east of
// x 340 and south of z -120; snow west of x -360 and north of z 580, and above about 52 m.
import { fbm, sandTintFactor } from "./atlasSurfaceReview.mjs";
import { smoothReliefDelta } from "./atlasReliefReview.mjs";
import { readAtlasRoadSections } from "./landscapeGeometry.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------------------------------
// Biomes (pure, deterministic). Borders are warped by low-frequency noise so they read as natural
// edges instead of straight lines.
// ---------------------------------------------------------------------------------------------------
export function biomeWeights(x, z) {
  const wx = x + (fbm(x * 0.0045, z * 0.0045, 3, 501) - 0.5) * 90;
  const wz = z + (fbm(x * 0.0045 + 7, z * 0.0045 - 3, 3, 777) - 0.5) * 90;
  const desert = smooth(wx, 320, 375) * smooth(-wz, 100, 155);
  const steppe = (1 - desert) * smooth(wx, 235, 300) * smooth(wz, 115, 180);
  const snow = smooth(-wx, 300, 400) * smooth(wz, 530, 620);
  const westWood = smooth(-wx, 130, 230) * (1 - smooth(wz, 430, 530));
  const southWood = smooth(-wz, 165, 260) * (1 - smooth(wx, 240, 340));
  const forest = Math.max(westWood, southWood) * (1 - snow) * (1 - desert);
  const ocean = smooth(x, 770, 820);
  return { desert, steppe, snow, forest, ocean };
}

/** The dominant biome name at a point (for placement rules). */
export function biomeAt(x, z, y = 0) {
  const w = biomeWeights(x, z);
  if (y < 0.2) return "water";
  if (w.desert > 0.5 && y < 20) return "desert";
  if (w.snow > 0.5 || y > snowLine(x, z)) return "snow";
  if (y > 34) return "alpine";
  if (w.steppe > 0.5) return "steppe";
  if (w.forest > 0.5) return "forest";
  return "meadow";
}

/**
 * Snow line: low in the north-west snowlands, high elsewhere so the new rim and massif peaks carry
 * snow caps over forested and rocky flanks instead of turning white from the foot up. Noisy.
 */
export function snowLine(x, z) {
  const w = biomeWeights(x, z);
  return lerp(108, 30, w.snow) + (fbm(x * 0.012, z * 0.012, 2, 911) - 0.5) * 16;
}

// ---------------------------------------------------------------------------------------------------
// Mountains
// ---------------------------------------------------------------------------------------------------
function ridged(x, z, octaves, seed) {
  let v = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(fbm(x * freq, z * freq, 1, seed + i * 31) * 2 - 1);
    v += n * n * amp; norm += amp; freq *= 2.07; amp *= 0.5;
  }
  return v / norm;
}
function ellipse(x, z, cx, cz, rx, rz, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), dx = x - cx, dz = z - cz;
  const u = (dx * c + dz * s) / rx, v = (-dx * s + dz * c) / rz;
  return smooth(1 - Math.hypot(u, v), 0, 0.65);
}
// Open wilderness the atlas leaves between its maps: the world's north, west and south rims, and
// massifs in the north-east, the northern highlands, the north-west snowlands, the western woodland
// hills and the south-west forest. Amplitude in metres above the existing ground before protection.
export const MOUNTAIN_MASSIFS = Object.freeze([
  Object.freeze({ name: "north-east range", x: 610, z: 700, rx: 260, rz: 230, rot: 0.35, height: 125 }),
  Object.freeze({ name: "northern highlands", x: 330, z: 790, rx: 190, rz: 150, rot: -0.2, height: 105 }),
  Object.freeze({ name: "snowland peaks", x: -720, z: 590, rx: 240, rz: 280, rot: 0.25, height: 130 }),
  Object.freeze({ name: "frost spine", x: -380, z: 880, rx: 230, rz: 110, rot: 0.1, height: 95 }),
  Object.freeze({ name: "western woodland hills", x: -690, z: 230, rx: 150, rz: 220, rot: 0, height: 70 }),
  Object.freeze({ name: "south-west forest hills", x: -700, z: -700, rx: 260, rz: 240, rot: 0.6, height: 60 }),
  Object.freeze({ name: "north-central crag", x: -120, z: 610, rx: 95, rz: 70, rot: 0.4, height: 60 }),
]);
export function mountainShape(x, z) {
  const rimN = smooth(z, 770, 965), rimW = smooth(-x, 650, 950), rimS = smooth(-z, 830, 975) * 0.55;
  let mask = Math.max(rimN, rimW, rimS), amp = 105 * Math.max(rimN, rimW) + 60 * rimS;
  for (const m of MOUNTAIN_MASSIFS) {
    const e = ellipse(x, z, m.x, m.z, m.rx, m.rz, m.rot);
    if (e > 0) { mask = Math.max(mask, e); amp = Math.max(amp, m.height * e); }
  }
  if (mask <= 0) return 0;
  const ridge = ridged(x * 0.0052 + 11, z * 0.0052 - 4, 4, 1234);
  const broad = fbm(x * 0.0021 + 3, z * 0.0021, 3, 4321);
  return mask * (amp * (0.28 + 0.72 * ridge) * (0.7 + 0.6 * broad));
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

/** 0 where nothing may be raised (maps, roads, water, vortices, the sanctum), 1 in open wilderness. */
export function buildMountainProtection(world) {
  const bins = new Map(), unit = 100, key = (x, z) => Math.floor(x / unit) + "," + Math.floor(z / unit);
  const add = (x0, z0, x1, z1, f) => {
    for (let iz = Math.floor(z0 / unit); iz <= Math.floor(z1 / unit); iz++)
      for (let ix = Math.floor(x0 / unit); ix <= Math.floor(x1 / unit); ix++) {
        const k = ix + "," + iz; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(f);
      }
  };
  for (const m of world.MAPS_DATA) {
    if (m.code === "MAP01" || m.code === "MAP45") continue;
    const hw = m.w / 2, hd = m.d / 2, near = 30, far = 120;
    add(m.x - hw - far, m.z - hd - far, m.x + hw + far, m.z + hd + far, (x, z) => smooth(rectDistance(x, z, m.x, m.z, hw, hd), near, far));
  }
  for (const { a, b, halfWidth } of readAtlasRoadSections(world.compactedRoadSegments)) {
    const far = halfWidth + 130;
    add(Math.min(a.x, b.x) - far, Math.min(a.z, b.z) - far, Math.max(a.x, b.x) + far, Math.max(a.z, b.z) + far,
      (x, z) => smooth(segDistance(x, z, a, b), halfWidth + 22, far));
  }
  const vortices = (world.activeVortices || []).map((v) => ({ x: v.group?.position?.x ?? v.x, z: v.group?.position?.z ?? v.z }));
  const sanctum = world.MAPS_DATA.find((m) => m.code === "MAP03");
  return (x, z) => {
    let w = 1;
    if (z < 500) w = Math.min(w, smooth(Math.abs(x - world.getRiverCenterX(z)), 55, 160));
    w = Math.min(w, smooth(Math.hypot((x - 330) / 75, (z + 310) / 58), 1.7, 2.8));
    w = Math.min(w, smooth(Math.hypot(x + 215, z + 245), 105, 180));
    w = Math.min(w, smooth(Math.hypot(x - 256, z - 943), 45, 120)); // snow updraft site
    if (sanctum) w = Math.min(w, smooth(Math.hypot(x - sanctum.x, z - sanctum.z), 150, 250));
    for (const v of vortices) w = Math.min(w, smooth(Math.hypot(x - v.x, z - v.z), 60, 150));
    w = Math.min(w, 1 - smooth(x, 700, 790)); // keep the eastern coast and ocean shelf as they are
    for (const f of bins.get(key(x, z)) || []) { w = Math.min(w, f(x, z)); if (!w) return 0; }
    return w;
  };
}

function gridOf(world) {
  const geo = world.terrainMesh.geometry, p = geo.attributes.position, side = Math.round(Math.sqrt(p.count));
  if (side * side !== p.count) throw new Error("Unexpected atlas terrain grid");
  return { geo, p, side, n: side - 1, size: world.WORLD_SIZE };
}

/** Heights pass. Run after installAtlasReliefReview and before towns, bridges and roads are built. */
export function installBiomeTerrain(THREE, world) {
  if (world.inkWireMesh) world.inkWireMesh.visible = false;
  let grid;
  try { grid = gridOf(world); } catch { return { skipped: "unexpected-terrain-grid" }; }
  const { geo, p, side } = grid;
  let protect;
  try { protect = buildMountainProtection(world); } catch { return { skipped: "road-guard-unavailable" }; }

  // 1. Mountains: protected, then smoothed so feathered edges stay soft.
  const raw = new Float32Array(p.count), weights = new Float32Array(p.count);
  const aerialCaps = world.MAPS_DATA.filter((m) => m.yOverride !== undefined)
    .map((m) => ({ x: m.x, z: m.z, r: Math.max(m.w, m.d) / 2 + 90, cap: m.yOverride - 25 }));
  // The sky islands (windGlider.mjs) float beside their vortex at the vortex top, the sand island to
  // the west and the others to the east, up to ~420 m across with their underside up to ~80 m below
  // the landing. Keep new mountains 40 m under that.
  const islandCaps = (world.activeVortices || []).filter((v) => v.id !== "ocean" && v.group && Number.isFinite(v.height)).map((v) => {
    const dir = v.id === "sand" ? -1 : 1, x0 = v.group.position.x - dir * 60, x1 = v.group.position.x + dir * 540;
    return { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: v.group.position.z - 260, maxZ: v.group.position.z + 260, cap: v.group.position.y + v.height - 120 };
  });
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), base = p.getY(i);
    const w = protect(x, z) * smooth(base, 0.6, 3);
    weights[i] = w;
    if (!w) continue;
    let add = mountainShape(x, z) * w;
    // Never lift the ground into a floating aerial map (MAP20, MAP42).
    for (const a of aerialCaps) if (Math.hypot(x - a.x, z - a.z) < a.r) add = Math.min(add, Math.max(0, a.cap - base));
    for (const a of islandCaps) if (x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ) add = Math.min(add, Math.max(0, a.cap - base));
    raw[i] = add;
  }
  const delta = smoothReliefDelta(raw, weights, side, 2);

  // 2. Town plateaus (after the mountains, so the feather blends into the final ground).
  const towns = [];
  for (const t of TOWN_PLATEAUS) {
    const m = world.MAPS_DATA.find((d) => d.code === t.code);
    if (!m || !Number.isFinite(m.computedY)) continue;
    towns.push({ ...t, x: m.x, z: m.z, target: m.computedY + t.lift - TOWN_SINK });
  }
  let mountainVertices = 0, townVertices = 0, maxRaise = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), base = p.getY(i);
    let h = base + delta[i];
    if (delta[i] > 0.05) { mountainVertices++; maxRaise = Math.max(maxRaise, delta[i]); }
    for (const t of towns) {
      const d = rectDistance(x, z, t.x, t.z, t.halfX, t.halfZ);
      if (d >= t.feather) continue;
      if (base < 0.4 && d > 0) continue; // never fill the river or a lake beside a town
      const k = smooth(d, 0, t.feather);
      h = t.target + (h - t.target) * k;
      townVertices++;
    }
    delta[i] = h - base;
  }
  for (let i = 0; i < p.count; i++) if (delta[i]) p.setY(i, p.getY(i) + delta[i]);
  p.needsUpdate = true;
  geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();

  // 3. Keep the owner's scatter (rocks, trunks, bamboo, flowers, grass) on the reshaped ground.
  // world.getTerrainHeight already reads this mesh (installAtlasReliefReview), so it follows.
  const matrix = new THREE.Matrix4(); let regrounded = 0;
  const deltaAt = (x, z) => {
    const { n, size } = grid, gx = clamp((x + size / 2) * n / size, 0, n), gz = clamp((z + size / 2) * n / size, 0, n);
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
  return { mountainVertices, townVertices, maxRaise, regrounded, towns, deltaAt };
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
// Surface colours
// ---------------------------------------------------------------------------------------------------
const PALETTE = {
  meadowA: "#557f2c", meadowB: "#6a9435", meadowC: "#46722a", meadowDry: "#8c9445", flowerTint: "#7fa23e",
  forestA: "#3b5d2d", forestB: "#4a6b31", forestMoss: "#314f26", forestLitter: "#5e5636",
  steppeA: "#a39656", steppeB: "#b6a263", steppeC: "#86834a", ochre: "#9b7752",
  sandTrough: "#a66c2e", sandMid: "#dba154", sandCrest: "#f5d08a",
  snow: "#eef3f8", snowShade: "#cfdbe6", snowBlue: "#dfe8f2",
  rock: "#7d7a74", rockLight: "#9a958b", rockDark: "#5b5953", scree: "#8a8277",
  alpine: "#6c8746",
  shore: "#c7b48a", wetShore: "#8f805f", lakeBed: "#3f5b52", deepBed: "#2a403f",
  townForest: "#4d7a34", townWinter: "#e6eef6", townDesert: "#d6ad74",
};

export function installBiomeSurface(THREE, world, { towns = [] } = {}) {
  let grid;
  try { grid = gridOf(world); } catch { return { skipped: "unexpected-terrain-grid" }; }
  const { geo, p } = grid;
  const c = geo.attributes.color, nrm = geo.attributes.normal;
  if (!c || !nrm) return { skipped: "terrain-colour-unavailable" };
  const C = {}; for (const [k, v] of Object.entries(PALETTE)) C[k] = new THREE.Color(v);
  const col = new THREE.Color(), tmp = new THREE.Color();
  const mix = (target, color, t) => { if (t > 0) target.lerp(color, clamp(t)); };
  const dirtAttr = geo.attributes.reviewDirtMask, sandAttr = geo.attributes.reviewSandMask;
  const dirt = dirtAttr?.array, sand = sandAttr?.array;
  const counts = { meadow: 0, forest: 0, steppe: 0, desert: 0, snow: 0, rock: 0, water: 0, town: 0, dirt: 0 };
  const waterY = Number.isFinite(world.waterMesh?.position?.y) ? world.waterMesh.position.y : -0.35;
  const townAreas = towns.map((t) => ({ ...t, color: C[t.theme === "winter" ? "townWinter" : t.theme === "desert" ? "townDesert" : "townForest"] }));

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = nrm.getY(i);
    const slope = 1 - clamp(up); // 0 flat, ~0.3 steep, 1 vertical
    const w = biomeWeights(x, z);
    const n1 = fbm(x * 0.018, z * 0.018, 3, 61), n2 = fbm(x * 0.055 + 9, z * 0.055 - 4, 2, 73), n3 = fbm(x * 0.006, z * 0.006, 2, 97);

    // Meadow: three greens drifting at two scales, a dry tone on south-facing knolls.
    col.copy(C.meadowC).lerp(C.meadowA, smooth(n1, 0.3, 0.6)).lerp(C.meadowB, smooth(n2, 0.45, 0.8) * 0.7);
    mix(col, C.meadowDry, smooth(n3, 0.55, 0.8) * 0.45);
    // Woodland floor.
    tmp.copy(C.forestMoss).lerp(C.forestA, smooth(n1, 0.25, 0.6)).lerp(C.forestB, smooth(n2, 0.5, 0.85) * 0.6);
    tmp.lerp(C.forestLitter, smooth(n2, 0.72, 0.95) * 0.5);
    mix(col, tmp, w.forest);
    // Dry steppe (north-east): golden grass with ochre rock.
    tmp.copy(C.steppeC).lerp(C.steppeA, smooth(n1, 0.3, 0.6)).lerp(C.steppeB, smooth(n2, 0.5, 0.85) * 0.6);
    mix(col, tmp, w.steppe);
    // Desert: the review's own dune tints (trough, mid, crest).
    const st = sandTintFactor(x, z);
    if (st < 0.5) tmp.copy(C.sandTrough).lerp(C.sandMid, st * 2); else tmp.copy(C.sandMid).lerp(C.sandCrest, (st - 0.5) * 2);
    const desertW = w.desert * (1 - smooth(y, 18, 22));
    mix(col, tmp, desertW);
    // Highland: alpine grass above 30 m, rock on steep slopes and above the tree line.
    const alpineW = smooth(y, 28, 40) * (1 - w.desert);
    mix(col, C.alpine, alpineW * 0.6);
    const rockW = Math.max(smooth(slope, 0.22, 0.4), smooth(y, 70, 95) * 0.8) * (1 - desertW * 0.6);
    tmp.copy(C.rockDark).lerp(C.rock, smooth(n2, 0.3, 0.7)).lerp(C.rockLight, smooth(n1, 0.6, 0.9) * 0.6);
    if (w.steppe > 0.3) tmp.lerp(C.ochre, 0.45 * w.steppe);
    mix(col, tmp, rockW);
    // Snow: the snowlands, and peaks above the snow line; steep faces stay rock.
    const sl = snowLine(x, z);
    const snowW = Math.max(w.snow * smooth(y, 6, 14), smooth(y, sl - 4, sl + 6)) * (1 - smooth(slope, 0.42, 0.6) * 0.85) * (1 - desertW);
    tmp.copy(C.snowShade).lerp(C.snow, smooth(up, 0.8, 0.97)).lerp(C.snowBlue, smooth(n2, 0.6, 0.9) * 0.4);
    mix(col, tmp, snowW);
    // Shores and lake beds (the water is see-through): a narrow beach just above the water line, wet
    // sand at it, then the bed darkening with depth.
    if (y < waterY + 0.9) {
      const shoreW = (1 - smooth(y, waterY + 0.35, waterY + 0.9)) * (1 - snowW);
      mix(col, C.shore, shoreW * 0.75);
      if (y < waterY + 0.12) { col.copy(C.wetShore).lerp(C.lakeBed, smooth(waterY - y, 0, 1.2)).lerp(C.deepBed, smooth(waterY - y, 1.2, 5)); counts.water++; }
    }
    // Town plateaus: each town's own ground tone, feathered into its surroundings.
    for (const t of townAreas) {
      const d = rectDistance(x, z, t.x, t.z, t.halfX, t.halfZ);
      if (d < 22) { mix(col, t.color, 1 - smooth(d, 0, 22)); if (d <= 0) counts.town++; }
    }
    c.setXYZ(i, col.r, col.g, col.b);

    // Dirt: small natural patches in meadows and woodland only (was half of every meadow).
    if (dirt) {
      const field = fbm(x * 0.045 + 5, z * 0.045 - 7, 3, 4041) * 0.75 + fbm(x * 0.012, z * 0.012, 2, 4043) * 0.25;
      const grassy = (1 - w.desert) * (1 - w.snow) * (1 - snowW) * (1 - smooth(y, 30, 40)) * (1 - smooth(slope, 0.2, 0.35)) * smooth(y, 0.8, 1.6);
      let d = smooth(field, 0.64, 0.7) * grassy * (1 - w.steppe * 0.7);
      for (const t of townAreas) if (rectDistance(x, z, t.x, t.z, t.halfX, t.halfZ) < 25) d = 0;
      dirt[i] = d; if (d >= 0.5) counts.dirt++;
    }
    // Sand texture (normal/roughness) wherever the colour is desert, holes at footprints removed.
    if (sand) sand[i] = desertW * smooth(y, 0.2, 1.2);

    if (y < waterY + 0.12) continue;
    if (snowW > 0.5) counts.snow++; else if (rockW > 0.5) counts.rock++; else if (desertW > 0.5) counts.desert++;
    else if (w.steppe > 0.5) counts.steppe++; else if (w.forest > 0.5) counts.forest++; else counts.meadow++;
  }
  c.needsUpdate = true;
  if (dirtAttr) dirtAttr.needsUpdate = true;
  if (sandAttr) sandAttr.needsUpdate = true;

  // Softer ground micro-relief: the page's ridge normal map read as zig-zag stripes on snow and sand.
  if (world.terrainMat?.normalScale) world.terrainMat.normalScale.set(0.3, 0.3);
  // Natural lake and river water instead of the page's bright teal.
  const water = world.waterMat;
  if (water?.color) {
    water.color.set("#2b6f86");
    water.opacity = 0.82; water.transparent = true;
    if ("roughness" in water) water.roughness = 0.12;
    if ("metalness" in water) water.metalness = 0.15;
    if (water.emissive) water.emissive.set("#0b2a36");
    water.needsUpdate = true;
  }
  return counts;
}

/** Grass blades belong to meadows and woodland: remove the owner's scatter grass from snow, sand and bare rock. */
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
