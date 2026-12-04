// Where the owner's trees and plants stand on the atlas. Pure functions of the atlas world (its height
// sampler, roads, map data and pieces): the same world always gives the same layout.
//
// Biomes are the atlas's own: the page colours its terrain by these rules (rebuildTerrainVerticesAndColors),
// and each tree goes where the ground is painted for it (owner, 2026-12-03: "These trees belong in their
// respective environments. Two types of trees for each type of environment").
//   water   y < 0.2
//   desert  sand: x > 340, z < -120, y < 20 (MAP37 / MAP40 / MAP41 desert), and the tan ground x > 260,
//           z > 140, y < 24 (the Tameri side; painted sand too: owner question 1)
//   lunar   the Lunar Clearing's blue grass (within 38 m of -75, -330): its own grass, no trees
//   snow    y > 52, or x < -360, z > 580, y > 36 (MAP38 Snow Ridge side)
//   alpine  y > 26: the grey rock band between grass and snow (winter trees: owner question 2)
//   grass   everything else
export const ATLAS_BIOMES = Object.freeze(["water", "desert", "lunar", "snow", "alpine", "grass"]);

/** The owner's six trees by species index (the botanical page's order) and the biome each belongs to. */
export const OWNER_TREE_SPECIES = Object.freeze([
  Object.freeze({ index: 0, key: "desert-snag", biome: "desert", trunk: { radius: 0.94, height: 3.1 } }),
  Object.freeze({ index: 1, key: "scrub-acacia", biome: "desert", trunk: { radius: 0.86, height: 6.4 } }),
  Object.freeze({ index: 2, key: "sumi-e-oak", biome: "grass", trunk: { radius: 1.05, height: 6.8 } }),
  Object.freeze({ index: 3, key: "sumi-e-sakura", biome: "grass", trunk: { radius: 0.92, height: 6.2 } }),
  Object.freeze({ index: 4, key: "tree-snowman", biome: "snow", trunk: { radius: 0.88, height: 10.6 } }),
  Object.freeze({ index: 5, key: "alpine-pine", biome: "snow", trunk: { radius: 0.9, height: 11.4 } }),
]);
const TREES_FOR = { desert: [0, 1], grass: [2, 3], snow: [4, 5], alpine: [4, 5] };

/** FloraForge species by biome (SPECIES_LIST ids). The dry-ground ones go to the desert: owner question 3. */
export const PLANTS_FOR = Object.freeze({
  grass: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
  desert: Object.freeze([14, 9, 10]),
});

// Settlements: their whole map footprint stays clear of landscaping (the towns session publishes real
// footprints in the shared notes; until then these atlas maps stand for the towns).
export const ATLAS_TOWN_TYPES = Object.freeze(["wolfveil_hub", "siege_city", "family_homes", "neutral_hall", "border_town",
  "depot_store", "abandoned_quarter", "village_mill", "storm_cliff", "tameri_canal", "marsh_fort", "twelve_precinct"]);

export const ROAD_HALF_WIDTH = 3.2; // the page's dirt road halfW
export const TREE_ROAD_CLEARANCE = ROAD_HALF_WIDTH + 2.8; // trunk, root flare and a shoulder off the road
export const PLANT_ROAD_CLEARANCE = ROAD_HALF_WIDTH + 0.6;
export const PIECE_CLEARANCE_TREE = 2.0; // from any atlas piece (house, wall, prop, NPC marker)
export const PIECE_CLEARANCE_PLANT = 0.4;

// The atlas page's own hash (its scatter uses it), so tree sites follow the page's scatter.
function atlasHash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function atlasBiomeAt(world, x, z) {
  const y = world.getTerrainHeight(x, z);
  if (y < 0.2) return "water";
  if (x > 340 && z < -120 && y < 20) return "desert";
  if (x > 260 && z > 140 && y < 24) return "desert";
  if (Math.hypot(x + 75, z + 330) < 38) return "lunar";
  if (y > 52 || (x < -360 && z > 580 && y > 36)) return "snow";
  if (y > 26) return "alpine";
  return "grass";
}

/** Points along the centre of every atlas road (0.5 m apart), in a grid for distance queries. */
export function createRoadIndex(world, cell = 8) {
  const grid = new Map();
  const key = (cx, cz) => cx + "," + cz;
  let count = 0;
  for (const road of world.compactedRoadSegments || []) {
    const pos = road.geometry.attributes.position, rows = pos.count / 5;
    for (let r = 0; r + 1 < rows; r++) {
      const a = r * 5 + 2, b = a + 5;
      const ax = pos.getX(a), az = pos.getZ(a), bx = pos.getX(b), bz = pos.getZ(b);
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let i = 0; i <= steps; i++) {
        const x = ax + (bx - ax) * i / steps, z = az + (bz - az) * i / steps;
        const k = key(Math.floor(x / cell), Math.floor(z / cell));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(x, z);
        count++;
      }
    }
  }
  return {
    count,
    /** Distance from (x, z) to the nearest road centre point, or Infinity beyond `limit`. */
    distance(x, z, limit = 16) {
      const r = Math.ceil(limit / cell), cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      let best = Infinity;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        const list = grid.get(key(cx + dx, cz + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i += 2) {
          const d = Math.hypot(list[i] - x, list[i + 1] - z);
          if (d < best) best = d;
        }
      }
      return best <= limit ? best : Infinity;
    },
  };
}

function isWholeWorldMap(map) { return map.w >= 1000 || map.d >= 1000; }

/** World XZ boxes of every visible atlas piece (landmarks and NPC markers, not roads or flat ground). */
export function createPieceIndex(THREE, world, cell = 16) {
  const grid = new Map();
  const key = (cx, cz) => cx + "," + cz;
  const roads = new Set(world.compactedRoadSegments || []);
  const box = new THREE.Box3();
  let count = 0;
  const add = (group) => group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || roads.has(o)) return;
    for (let p = o; p; p = p.parent) if (p.visible === false) return;
    box.setFromObject(o);
    if (box.isEmpty() || box.max.y - box.min.y < 0.05) return;
    const b = [box.min.x, box.min.z, box.max.x, box.max.z];
    for (let cx = Math.floor(b[0] / cell); cx <= Math.floor(b[2] / cell); cx++) {
      for (let cz = Math.floor(b[1] / cell); cz <= Math.floor(b[3] / cell); cz++) {
        const k = key(cx, cz);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(b);
      }
    }
    count++;
  });
  world.landmarksGroup.updateMatrixWorld(true);
  add(world.landmarksGroup);
  add(world.npcMarkersGroup);
  return {
    count,
    /** True when a circle at (x, z) of `radius` touches a piece's XZ box. */
    touches(x, z, radius) {
      const r = Math.ceil(radius / cell) + 1, cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        for (const b of grid.get(key(cx + dx, cz + dz)) || []) {
          const px = Math.max(b[0], Math.min(x, b[2])), pz = Math.max(b[1], Math.min(z, b[3]));
          if (Math.hypot(px - x, pz - z) < radius) return true;
        }
      }
      return false;
    },
  };
}

/** Town footprints: published ones (towns session, [{x, z, w, d}]) or the atlas's settlement maps. */
export function atlasTownFootprints(world, published = null) {
  if (Array.isArray(published) && published.length) return published.map((f) => ({ ...f }));
  return world.MAPS_DATA.filter((m) => ATLAS_TOWN_TYPES.includes(m.type) && !isWholeWorldMap(m))
    .map((m) => ({ code: m.code, x: m.x, z: m.z, w: m.w, d: m.d }));
}
export function insideTown(towns, x, z, margin = 0) {
  return towns.some((t) => Math.abs(x - t.x) <= t.w / 2 + margin && Math.abs(z - t.z) <= t.d / 2 + margin);
}

/**
 * Tree sites. The atlas page scatters its 1,100 generic trees with its hash over seeds 2..9000 (skipping
 * the hub, the river, the desert, water and ground above 46 m). These sites keep that same hash stream
 * over the same seeds, so grassland trees stand where the page put its trees; the desert and the snow
 * above 46 m, which the page leaves bare, get sites from the same stream at the same density.
 */
export function ownerTreeSites(world, { roads, pieces, towns }) {
  const sites = [];
  const rejected = { road: 0, piece: 0, town: 0, biome: 0 };
  let pagePlaced = 0;
  for (let seed = 2; seed < 9000 && pagePlaced < 1100; seed++) {
    const rx = (atlasHash(seed, 1.7) - 0.5) * 1880;
    const rz = (atlasHash(seed, 9.3) - 0.5) * 1880;
    const ry = world.getTerrainHeight(rx, rz);
    const hubOrRiver = Math.hypot(rx, rz) < 108 || Math.abs(rx - world.getRiverCenterX(rz)) < 26;
    const pageTree = !hubOrRiver && !(rx > 340 && rz < -110) && !(ry < 1.2 || ry > 46);
    if (pageTree) pagePlaced++;
    if (hubOrRiver || ry < 1.2) continue;
    const biome = atlasBiomeAt(world, rx, rz);
    const choices = TREES_FOR[biome];
    if (!choices) { rejected.biome++; continue; }
    const scale = 0.75 + atlasHash(seed, 4.2) * 0.85; // the page's own tree scale range
    const species = choices[Math.floor(atlasHash(seed, 6.6) * choices.length) % choices.length];
    const trunk = OWNER_TREE_SPECIES[species].trunk;
    if (roads.distance(rx, rz, 24) < TREE_ROAD_CLEARANCE + trunk.radius * scale) { rejected.road++; continue; }
    if (insideTown(towns, rx, rz, 4)) { rejected.town++; continue; }
    if (pieces.touches(rx, rz, PIECE_CLEARANCE_TREE + trunk.radius * scale)) { rejected.piece++; continue; }
    sites.push({ seed, x: rx, y: ry, z: rz, biome, species, scale: Math.min(1.1, scale), rotY: atlasHash(seed, 5.1) * Math.PI * 2, pageTree });
  }
  return { sites, rejected, pagePlaced };
}

/**
 * Plant clusters: each 64 m cell gets up to `clustersPerCell` clusters (its own hash), each of 5 to 9 plants
 * of the biome's FloraForge species within 3.5 m, like the curated garden's clusters.
 */
export function ownerPlantSites(world, { roads, pieces, towns, cellMeters = 64, clustersPerCell = 4 }) {
  const plants = [];
  const half = 980;
  for (let cx = Math.floor(-half / cellMeters); cx < Math.ceil(half / cellMeters); cx++) {
    for (let cz = Math.floor(-half / cellMeters); cz < Math.ceil(half / cellMeters); cz++) {
      for (let k = 0; k < clustersPerCell; k++) {
        const h = (n) => atlasHash(cx * 7.31 + k * 13.7 + n, cz * 3.17 - k * 5.3 + n * 0.71);
        const x = (cx + h(1)) * cellMeters, z = (cz + h(2)) * cellMeters;
        const biome = atlasBiomeAt(world, x, z);
        const list = PLANTS_FOR[biome];
        if (!list || Math.hypot(x, z) < 75 || insideTown(towns, x, z, 2)) continue;
        if (biome === "desert" && h(3) > 0.45) continue; // sparse in the sand
        const count = 5 + Math.floor(h(4) * 5);
        const a = list[Math.floor(h(5) * list.length) % list.length];
        const b = list[Math.floor(h(6) * list.length) % list.length];
        for (let i = 0; i < count; i++) {
          const ang = h(10 + i) * Math.PI * 2, rad = Math.sqrt(h(20 + i)) * 3.5;
          const px = x + Math.cos(ang) * rad, pz = z + Math.sin(ang) * rad;
          if (atlasBiomeAt(world, px, pz) !== biome) continue;
          if (roads.distance(px, pz, 8) < PLANT_ROAD_CLEARANCE) continue;
          if (pieces.touches(px, pz, PIECE_CLEARANCE_PLANT)) continue;
          plants.push({ species: i % 3 === 2 ? b : a, x: px, y: world.getTerrainHeight(px, pz), z: pz,
            scale: 0.92 + h(30 + i) * 0.2, rotY: h(40 + i) * Math.PI * 2, biome });
        }
      }
    }
  }
  return plants;
}

/**
 * Garden sites for the FloraForge curated garden (its stone path and 47 plants, about 10 x 10 m): beside the
 * roads every ~170 m, alternating sides, in grassland, clear of the road, pieces and towns.
 */
export function ownerGardenSites(world, { roads, pieces, towns, spacing = 170, offset = 14, limit = 16 }) {
  const sites = [];
  for (const road of world.compactedRoadSegments || []) {
    const pos = road.geometry.attributes.position, rows = pos.count / 5;
    let run = spacing * 0.5, side = 1;
    for (let r = 0; r + 1 < rows && sites.length < limit; r++) {
      const a = r * 5 + 2, b = a + 5;
      const ax = pos.getX(a), az = pos.getZ(a), bx = pos.getX(b), bz = pos.getZ(b);
      const len = Math.hypot(bx - ax, bz - az);
      run += len;
      if (run < spacing) continue;
      run = 0;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const x = ax + nx * offset * side, z = az + nz * offset * side;
      side = -side;
      if (roads.distance(x, z, 16) < 10.5 || insideTown(towns, x, z, 6) || pieces.touches(x, z, 7)) continue;
      let ok = true;
      for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [0, 0]]) if (atlasBiomeAt(world, x + dx, z + dz) !== "grass") ok = false;
      if (!ok || sites.some((s) => Math.hypot(s.x - x, s.z - z) < 60)) continue;
      sites.push({ x, z, y: world.getTerrainHeight(x, z), rotY: Math.atan2(nx, nz) });
    }
  }
  return sites;
}
