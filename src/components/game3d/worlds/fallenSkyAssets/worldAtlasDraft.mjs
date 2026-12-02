import { sampleA37MountainRelief } from "./a37MountainProfile.mjs";

const WORLD_HALF = 4000;
const STREAM_CELL = 64;
const CELLS_PER_AXIS = (WORLD_HALF * 2) / STREAM_CELL;
const TERRAIN_SCALE = STREAM_CELL / 4;

export const FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO = Object.freeze({
  id: "fallen-sky-world-atlas-draft-v1",
  title: "Fallen Sky · 8 km modular world draft",
  status: "isolated-authoring-proposal",
  coordinateSystem: "meters; Y up; +Z north; X east",
  source: "A01–A70 module prompts, MAP01–MAP03 assembly contract, and existing Fallen Sky story locations",
  extentMeters: Object.freeze({ width: WORLD_HALF * 2, depth: WORLD_HALF * 2 }),
  openingSurveyMeters: Object.freeze({ width: 2000, depth: 2000 }),
  planningCellMeters: 250,
  streamingChunkMeters: STREAM_CELL,
  terrainCellMeters: STREAM_CELL,
  terrainTileCount: CELLS_PER_AXIS * CELLS_PER_AXIS,
  proposedLocations: Object.freeze([
    Object.freeze({ id: "opening-road", map: "MAP02", title: "Opening forest road", x: 0, z: 0 }),
    Object.freeze({ id: "lunar-clearing", map: "MAP03", title: "Lunar clearing", x: 0, z: -26 }),
    Object.freeze({ id: "west-root-crypt", map: "MAP06", title: "West Root woodland and crypt", x: -700, z: 260 }),
    Object.freeze({ id: "wolfveil-town", map: "MAP05", title: "Wolfveil town and Oath Tree", x: 560, z: 360 }),
    Object.freeze({ id: "city-evacuation", map: "MAP04", title: "Original city evacuation", x: 1320, z: 1080 }),
    Object.freeze({ id: "sunken-temple", map: "MAP23", title: "Sunken Temple and lake", x: 2700, z: -760 }),
    Object.freeze({ id: "snow-ridge", map: "MAP38", title: "Snow ridge and plateau", x: -1700, z: 2840 }),
    Object.freeze({ id: "desert-escarpment", map: "MAP37", title: "Eastern marsh and desert escarpment", x: 2550, z: -1950 }),
    Object.freeze({ id: "coastal-shoulder", map: "MAP39", title: "Coastal shoulder", x: 3500, z: 300 }),
  ]),
  authoringSystems: Object.freeze(["A68 prop anchoring", "A69 biome painting and scatter", "A70 chunk streaming"]),
  deferredStoryGatedModules: Object.freeze(["A40 hidden sky mountain", "A65 severance cave", "A66 paired reality environment"]),
  caveat: "Only MAP02/MAP03 dimensions are taken from their opening prompts. Every atlas location and macro elevation is proposed for authoring review; this draft adds no quest actors, dialogue triggers, or production spawn.",
});

const hash = (x, z, salt = 0) => {
  const value = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453123;
  return value - Math.floor(value);
};

const entrySeed = (x, z, uploadId) => (1037 + Math.floor(
  hash(Math.round(x * 0.1), Math.round(z * 0.1), uploadId.charCodeAt(1)) * 0x7fffffff,
)) >>> 0;

export const FALLEN_SKY_A37_MOUNTAIN_SITES = Object.freeze([
  { x: -2920, z: 3110, scale: 1.55 },
  { x: -1700, z: 2840, scale: 1.4 },
  { x: -420, z: 3160, scale: 1.5 },
  { x: 1120, z: 3040, scale: 1.6 },
  // Repeated A37 profiles overlap into a sculpted horseshoe ridge around the MAP02 opening.
  // Each source peak shapes the shared heightfield; the south-facing valley stays open for exploration.
  { id: "opening-west-south", region: "map02", x: -260, z: 180, scale: 3.8 },
  { id: "opening-east-south", region: "map02", x: 260, z: 180, scale: 3.8 },
  { id: "opening-west-entry", region: "map02", x: -320, z: 20, scale: 3.8 },
  { id: "opening-east-entry", region: "map02", x: 320, z: 20, scale: 3.8 },
  { id: "opening-west-heart", region: "map02", x: -340, z: -140, scale: 3.8 },
  { id: "opening-east-heart", region: "map02", x: 340, z: -140, scale: 3.8 },
  { id: "opening-west-north", region: "map02", x: -320, z: -300, scale: 3.8 },
  { id: "opening-east-north", region: "map02", x: 320, z: -300, scale: 3.8 },
  { id: "opening-west-back", region: "map02", x: -260, z: -460, scale: 3.8 },
  { id: "opening-east-back", region: "map02", x: 260, z: -460, scale: 3.8 },
  { id: "opening-northwest-ridge", region: "map02", x: -160, z: -600, scale: 4.2 },
  { id: "opening-north-ridge", region: "map02", x: 0, z: -650, scale: 4.4 },
  { id: "opening-northeast-ridge", region: "map02", x: 160, z: -600, scale: 4.2 },

].map((site) => Object.freeze({ ...site, seed: entrySeed(site.x, site.z, "A37") })));

const smoothValueNoise = (x, z, cellSize, salt) => {
  const gx = x / cellSize, gz = z / cellSize;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx0 = gx - ix, fz0 = gz - iz;
  const fx = fx0 * fx0 * (3 - 2 * fx0), fz = fz0 * fz0 * (3 - 2 * fz0);
  const a = hash(ix, iz, salt), b = hash(ix + 1, iz, salt);
  const c = hash(ix, iz + 1, salt), d = hash(ix + 1, iz + 1, salt);
  return ((a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz) * 2 - 1;
};

const BIOME_REGIONS = Object.freeze({
  snow: Object.freeze({ x: -1500, z: 2860, rx: 2600, rz: 1180 }),
  desert: Object.freeze({ x: 2550, z: -1920, rx: 1740, rz: 1260 }),
  marsh: Object.freeze({ x: 3180, z: 1240, rx: 980, rz: 980 }),
  ash: Object.freeze({ x: -2780, z: -1770, rx: 1040, rz: 1390 }),
});

// Repeat the source terrain families across the atlas instead of painting every biome from A14.
const TERRAIN_MODULE_BY_BIOME = Object.freeze({
  forest: "A14",
  marsh: "A14",
  snow: "A36",
  desert: "A30",
  ash: "A35",
});

const smoothstep = (edge0, edge1, value) => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

function distanceToSegment(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const lengthSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / lengthSq));
  return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
}

function distanceToPath(x, z, path) {
  let distance = Infinity;
  for (let index = 0; index < path.length - 1; index++) {
    distance = Math.min(distance, distanceToSegment(x, z, path[index], path[index + 1]));
  }
  return distance;
}

function samplePath(path, spacing) {
  const samples = [];
  for (let index = 0; index < path.length - 1; index++) {
    const a = path[index], b = path[index + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    const count = Math.max(1, Math.ceil(length / spacing));
    for (let step = 0; step < count; step++) {
      const t = step / count;
      samples.push({
        x: a[0] + dx * t,
        z: a[1] + dz * t,
        yaw: Math.atan2(dx, dz) * 180 / Math.PI,
      });
    }
  }
  return samples;
}

const RIVER_PATH = Object.freeze([
  [-3920, 2600], [-3000, 1840], [-1960, 1120], [-920, 500], [-400, 0], [0, 0], [400, -5],
  [920, -420], [1940, -860], [2920, -1320], [3920, -1860],
]);

const MAIN_ROUTE = Object.freeze([
  [0, -45.5], [100, -60], [260, 15], [420, 175], [560, 360], [800, 500],
  [1060, 720], [1320, 1080], [1720, 1240],
]);

const OPENING_ROAD_PATH = Object.freeze([[0, 14], [0, -10]]);
const OPENING_CONNECTOR_PATH = Object.freeze([[0, -12], [0, -45.5]]);

const WORLD_ROUTES = Object.freeze([
  Object.freeze({ id: "opening-connector", path: OPENING_CONNECTOR_PATH }),
  Object.freeze({ id: "trade-road", path: MAIN_ROUTE }),
  Object.freeze({ id: "west-root-trail", path: [[-12, -26], [-180, 20], [-370, 110], [-560, 190], [-700, 260]] }),
  Object.freeze({ id: "northern-switchback", path: [[1320, 1080], [900, 1420], [280, 1840], [-520, 2200], [-1180, 2540], [-1700, 2840]] }),
  Object.freeze({ id: "desert-approach", path: [[1320, 1080], [1640, 560], [1900, -120], [2200, -960], [2550, -1950]] }),
  Object.freeze({ id: "coastal-road", path: [[1320, 1080], [2050, 980], [2780, 760], [3500, 300]] }),
  Object.freeze({ id: "ashland-trail", path: [[-12, -26], [-420, -240], [-940, -620], [-1760, -1260], [-2780, -1770]] }),
]);

const DISTANCE_ROUTES = [...WORLD_ROUTES.map(({ path }) => path), OPENING_ROAD_PATH];

function baseWorldHeight(x, z) {
  const gaussian = (value, center, spread) => Math.exp(-Math.pow((value - center) / spread, 2));
  const northernRidge = 96 * gaussian(z, 2920, 900) * (0.82 + 0.18 * Math.cos(x / 760));
  const westernHighland = 34 * gaussian(x, -2800, 780) * gaussian(z, 450, 1900);
  const easternShoulder = 24 * gaussian(x, 2800, 1000) * gaussian(z, 700, 2400);
  const riverValley = -14 * Math.exp(-Math.pow((z - (180 - x * 0.45)) / 260, 2));
  const openingBasin = -7 * gaussian(x, 0, 330) * gaussian(z, -135, 420);
  const lowRolling = 6.5 * Math.sin(x / 390) * Math.cos(z / 470);
  const broadLandform = 11.5 * smoothValueNoise(x, z, 820, 41)
    + 4.5 * smoothValueNoise(x, z, 270, 97)
    + 1.8 * smoothValueNoise(x, z, 92, 127);
  const biomes = sampleFallenSkyWorldDraftBiomeWeights(x, z);
  const dunes = 4.8 * Math.sin((x + z * 0.32) / 155) + 2.3 * Math.sin((x - z * 0.18) / 67)
    + 2.5 * smoothValueNoise(x, z, 96, 307);
  const marshUndulation = 3 * smoothValueNoise(x, z, 115, 401)
    - 7 * Math.pow(Math.max(0, smoothValueNoise(x, z, 240, 419)), 2);
  const ashBadlands = 10 * Math.abs(smoothValueNoise(x, z, 210, 503))
    + 2 * smoothValueNoise(x, z, 74, 521);
  const snowShoulder = 7 * smoothValueNoise(x, z, 360, 613) + 2 * Math.sin(x / 240);
  return northernRidge + westernHighland + easternShoulder + riverValley + openingBasin
    + lowRolling + broadLandform + biomes.desert * dunes
    + biomes.marsh * marshUndulation + biomes.ash * ashBadlands + biomes.snow * snowShoulder;
}

function smoothMaximum(a, b, softness = 9) {
  if (a <= 0) return b;
  if (b <= 0) return a;
  const blend = Math.max(softness - Math.abs(a - b), 0) / softness;
  return Math.max(a, b) + blend * blend * softness * 0.25;
}

function worldHeight(x, z) {
  const mountainRelief = FALLEN_SKY_A37_MOUNTAIN_SITES.reduce((height, site) => {
    const localX = (x - site.x) / site.scale;
    const localZ = (z - site.z) / site.scale;
    const sourcePeak = Math.max(0, sampleA37MountainRelief(localX, localZ, site.seed)) * site.scale;
    const skirtRadius = Math.hypot(localX / 74, localZ / 62);
    const sourceSkirt = 6 * site.scale * (1 - smoothstep(0.76, 1.28, skirtRadius));
    return smoothMaximum(height, Math.max(sourcePeak, sourceSkirt));
  }, 0);
  return baseWorldHeight(x, z) + mountainRelief;
}

export function sampleFallenSkyWorldDraftBaseHeight(x, z) {
  return baseWorldHeight(Number(x) || 0, Number(z) || 0);
}

export function sampleFallenSkyWorldDraftHeight(x, z) {
  return worldHeight(Number(x) || 0, Number(z) || 0);
}

function biomeAt(x, z) {
  const ellipse = (region) => Math.pow((x - region.x) / region.rx, 2) + Math.pow((z - region.z) / region.rz, 2);
  if (ellipse(BIOME_REGIONS.snow) < 1) return "snow";
  if (ellipse(BIOME_REGIONS.desert) < 1) return "desert";
  if (ellipse(BIOME_REGIONS.marsh) < 1) return "marsh";
  if (ellipse(BIOME_REGIONS.ash) < 1) return "ash";
  return "forest";
}

export function sampleFallenSkyWorldDraftBiomeWeights(x, z) {
  const weights = {};
  for (const [biome, region] of Object.entries(BIOME_REGIONS)) {
    const normalizedRadius = Math.sqrt(Math.pow((x - region.x) / region.rx, 2) + Math.pow((z - region.z) / region.rz, 2));
    weights[biome] = 1 - smoothstep(0.76, 1.18, normalizedRadius);
  }
  weights.forest = Math.max(0, 1 - Math.max(weights.snow, weights.desert, weights.marsh, weights.ash));
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0) || 1;
  for (const biome of Object.keys(weights)) weights[biome] /= total;
  return weights;
}

export function sampleFallenSkyWorldDraftRoadWeight(x, z) {
  const distance = DISTANCE_ROUTES.reduce((nearest, path) => Math.min(nearest, distanceToPath(x, z, path)), Infinity);
  return 1 - smoothstep(2.5, 11, distance);
}

function makeEntry(entries, instanceId, uploadId, x, z, options = {}) {
  const scale = Number(options.scale ?? 1);
  const y = Number(options.y ?? worldHeight(x, z));
  const seed = entrySeed(x, z, uploadId);
  entries.push({
    instanceId,
    uploadId,
    position: { x, y, z },
    state: {
      seed,
      density: options.density ?? 0,
      relief: options.relief ?? 0,
      slopeNS: options.slopeNS ?? 0,
      slopeEW: options.slopeEW ?? 0,
      worldTerrainCell: Boolean(options.worldTerrainCell),
      worldMountainCarve: Boolean(options.worldMountainCarve),
      worldRouteSurface: Boolean(options.worldRouteSurface || instanceId.startsWith("route:") || instanceId.startsWith("map02:opening-road:")),
      transform: { posX: x, posY: y, posZ: z, rotY: options.yaw ?? 0, scale },
    },
  });
}

function addTerrain(entries) {
  const origin = -WORLD_HALF + STREAM_CELL / 2;
  for (let iz = 0; iz < CELLS_PER_AXIS; iz++) {
    for (let ix = 0; ix < CELLS_PER_AXIS; ix++) {
      const x = origin + ix * STREAM_CELL;
      const z = origin + iz * STREAM_CELL;
      const biome = biomeAt(x, z);
      const terrainModule = TERRAIN_MODULE_BY_BIOME[biome] || "A14";
      makeEntry(entries, `terrain:${biome}:${ix}:${iz}`, terrainModule, x, z, {
        scale: TERRAIN_SCALE,
        density: 0,
        worldTerrainCell: true,
      });
    }
  }
}

function addForestScatter(entries) {
  for (let iz = 0; iz < CELLS_PER_AXIS; iz++) {
    for (let ix = 0; ix < CELLS_PER_AXIS; ix++) {
      const x = -WORLD_HALF + STREAM_CELL / 2 + ix * STREAM_CELL;
      const z = -WORLD_HALF + STREAM_CELL / 2 + iz * STREAM_CELL;
      const biome = biomeAt(x, z);
      const scatter = hash(ix, iz, 901);
      const nearRoad = DISTANCE_ROUTES.some((path) => distanceToPath(x, z, path) < 18);
      const nearRiver = distanceToPath(x, z, RIVER_PATH) < 16;
      const nearClearing = Math.hypot(x, z + 26) < 30;
      if (!nearRoad && !nearRiver && !nearClearing && biome === "forest" && scatter < 0.82) {
        const treeCount = scatter < 0.16 ? 4 : scatter < 0.4 ? 3 : 2;
        for (let localIndex = 0; localIndex < treeCount; localIndex++) {
          const treeId = hash(ix, iz, 902 + localIndex * 17) < 0.62 ? "A21" : "A20";
          const tx = x + (hash(ix, iz, 903 + localIndex * 19) - 0.5) * 46;
          const tz = z + (hash(ix, iz, 904 + localIndex * 23) - 0.5) * 46;
          const scale = 1.35 + hash(ix, iz, 905 + localIndex * 29) * 0.95;
          makeEntry(entries, `forest-tree:${ix}:${iz}:${localIndex}`, treeId, tx, tz, { scale });
          if (localIndex === 0 && scatter < 0.2) {
            makeEntry(entries, `forest-understory:${ix}:${iz}`, "A23", tx + 5, tz - 4, { scale: 1.2 });
          }
        }
      } else if (!nearRoad && biome === "desert" && scatter < 0.15) {
        const moduleId = hash(ix, iz, 905) < 0.4 ? "A32" : "A33";
        makeEntry(entries, `desert-marker:${ix}:${iz}`, moduleId, x + 10, z - 8, { scale: 1.8 + scatter * 5 });
      } else if (biome === "ash" && scatter < 0.13) {
        makeEntry(entries, `ash-deadwood:${ix}:${iz}`, "A22", x - 8, z + 7, { scale: 1.4 });
      } else if (biome === "snow" && scatter < 0.1) {
        makeEntry(entries, `snow-pine:${ix}:${iz}`, "A21", x + 8, z - 10, { scale: 1.4 });
      }
      if ((biome === "marsh" || nearRiver) && hash(ix, iz, 906) < 0.13) {
        makeEntry(entries, `water-reeds:${ix}:${iz}`, "A24", x + 8, z - 7, { density: 0.55, scale: 1.4 });
      }
    }
  }
}

function addOpeningAndLandmarks(entries) {
  // MAP02 opening trail and MAP03 lunar clearing remain within their source
  // dimensions. The terrain outside these measured spaces is still a proposal.
  for (let index = 0; index < 6; index++) {
    const z = 12 - index * 4;
    makeEntry(entries, `map02:opening-road:${index}`, "A01", 0, z, { y: worldHeight(0, z) + 0.05 });
  }
  makeEntry(entries, "map02:merchant-staging", "A54", -18, 0, { y: worldHeight(-18, 0) + 0.08, density: 0.65 });
  makeEntry(entries, "map02:road-lantern", "A50", -8, 8, { y: worldHeight(-8, 8), scale: 0.8 });
  makeEntry(entries, "map02:road-sign", "A51", 4, 16, { y: worldHeight(4, 16), yaw: 90 });

  // 8x8 source-sized lunar grass tiles make a 32x32 m clearing.
  let clearingIndex = 0;
  for (let z = -42; z <= -14; z += 4) {
    for (let x = -14; x <= 14; x += 4) {
      makeEntry(entries, `map03:lunar-clearing:${clearingIndex++}`, "A15", x, z, {
        y: worldHeight(x, z) + 0.06,
        density: 0.2,
        relief: 0,
      });
    }
  }
  makeEntry(entries, "map03:boss-arena", "A62", 0, -26, { y: worldHeight(0, -26) + 0.12, scale: 1.65 });
  makeEntry(entries, "map03:moon-sanctuary", "A63", 0, -26, { y: worldHeight(0, -26) + 0.14 });
  makeEntry(entries, "map03:ritual-clue", "A64", 13, -26, { y: worldHeight(13, -26) + 0.08 });
  makeEntry(entries, "map03:seal-vfx", "A67", 0, -26, { y: worldHeight(0, -26) + 0.18, scale: 0.8, density: 0.8 });

  // Proposed overland road connects the opening to the town and evacuation route.
  for (const route of WORLD_ROUTES) {
    for (const [index, sample] of samplePath(route.path, 4.8).entries()) {
      makeEntry(entries, `route:${route.id}:${index}`, "A01", sample.x, sample.z, {
        y: worldHeight(sample.x, sample.z) + 0.08,
        yaw: sample.yaw,
        scale: 1.2,
        relief: 0,
      });
    }
  }
  for (const [index, [x, z, id, yaw]] of [
    [260, 15, "A02", 18], [420, 175, "A03", -20], [560, 360, "A04", 0],
    [1320, 1080, "A05", 0], [-420, -240, "A13", 24], [1900, -120, "A02", 18],
  ].entries()) {
    makeEntry(entries, `route:transition-piece:${index}`, id, x, z, { y: worldHeight(x, z) + 0.1, yaw, scale: 1.2 });
  }
  for (const [index, sample] of samplePath(RIVER_PATH, 22).entries()) {
    makeEntry(entries, `river:main:${index}`, "A43", sample.x, sample.z, {
      y: worldHeight(sample.x, sample.z) - 1.3,
      yaw: sample.yaw,
      scale: 1,
    });
  }

  // Proposed town and city silhouettes, kept clear of the route and walk lanes.
  const town = { x: 560, z: 360 };
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = town.x + (col - 1.5) * 38;
      const z = town.z + (row - 1) * 34;
      makeEntry(entries, `map05:town-house:${row}:${col}`, "A53", x, z, { scale: 3.2 + hash(row, col, 51) * 0.8 });
    }
  }
  makeEntry(entries, "map05:oath-tree", "A20", town.x + 88, town.z + 42, { scale: 2.2 });
  makeEntry(entries, "map05:town-well", "A55", town.x, town.z - 16, { scale: 2.2 });
  makeEntry(entries, "map05:town-gateway", "A52", town.x, town.z - 100, { yaw: 0, scale: 2.5 });
  for (let index = 0; index < 6; index++) {
    const x = town.x + (index - 2.5) * 24;
    makeEntry(entries, `map05:market-lantern:${index}`, "A50", x, town.z + 72, { scale: 1 });
    makeEntry(entries, `map05:market-prop:${index}`, "A54", x, town.z + 62, { scale: 0.9, density: 0.65 });
  }

  const city = { x: 1320, z: 1080 };
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = city.x + (col - 1.5) * 30;
      const z = city.z + (row - 1) * 28;
      makeEntry(entries, `map04:evacuation-quarter:${row}:${col}`, "A53", x, z, { scale: 2.8 });
      makeEntry(entries, `map04:street-stone:${row}:${col}`, row % 2 ? "A06" : "A48", x + 14, z + 14, { scale: 3 });
      if ((row + col) % 2 === 0) makeEntry(entries, `map04:brick-street:${row}:${col}`, "A49", x - 14, z - 14, { scale: 2.5 });
    }
  }
  makeEntry(entries, "map04:brick-gate", "A07", city.x - 72, city.z - 70, { scale: 3 });
  makeEntry(entries, "map04:stone-gateway", "A10", city.x - 72, city.z - 104, { scale: 2 });

  // Optional West Root crypt branch; geometry only, with no hidden quest state.
  const cave = { x: -700, z: 260 };
  makeEntry(entries, "map06:crypt-entrance", "A56", cave.x, cave.z, { yaw: 90, scale: 2 });
  for (let index = 0; index < 8; index++) {
    const z = cave.z - 12 - index * 4;
    makeEntry(entries, `map06:crypt-floor:${index}`, index === 7 ? "A11" : "A58", cave.x, z, { y: worldHeight(cave.x, z) - 2 });
    if (index > 0 && index < 7) {
      makeEntry(entries, `map06:crypt-left-wall:${index}`, "A56", cave.x - 2.4, z, { y: worldHeight(cave.x, z) - 1.5, yaw: 90 });
      makeEntry(entries, `map06:crypt-right-wall:${index}`, "A57", cave.x + 2.4, z, { y: worldHeight(cave.x, z) - 1.5, yaw: -90 });
    }
  }
  makeEntry(entries, "map06:crypt-formations", "A59", cave.x + 0.7, cave.z - 27, { y: worldHeight(cave.x, cave.z - 27) - 1.7 });
  makeEntry(entries, "map06:crypt-stair", "A12", cave.x, cave.z - 38, { y: worldHeight(cave.x, cave.z - 38) - 1.8, yaw: 180 });
  makeEntry(entries, "map06:crypt-lake", "A60", cave.x + 1.5, cave.z - 40, { y: worldHeight(cave.x, cave.z - 40) - 1.8 });
  makeEntry(entries, "map06:hidden-annex", "A61", cave.x, cave.z - 46, { y: worldHeight(cave.x, cave.z - 46) - 2 });

  // Region dressing uses the source modules as distinct, editable pieces.
  makeEntry(entries, "map21:river-spring", "A44", 720, 760, { scale: 4 });
  makeEntry(entries, "map22:silent-waterfall", "A45", 860, 710, { scale: 2.2, yaw: 90 });
  makeEntry(entries, "map23:sunken-temple-lake", "A44", 2700, -760, { scale: 6 });
  makeEntry(entries, "map23:temple-gateway", "A52", 2700, -820, { scale: 4 });
  makeEntry(entries, "map23:trade-bridge", "A46", 1940, -860, { y: worldHeight(1940, -860) + 1, yaw: 22, scale: 1 });
  makeEntry(entries, "map23:wooden-bridge-entrance", "A08", 1932, -856, { y: worldHeight(1932, -856) + 0.8, yaw: 22, scale: 4 });
  makeEntry(entries, "map23:stone-culvert", "A47", 2920, -1320, { y: worldHeight(2920, -1320) + 1, yaw: 90, scale: 1.4 });
  for (const [index, site] of FALLEN_SKY_A37_MOUNTAIN_SITES.entries()) {
    const mountainId = site.region === "map02"
      ? `map02:opening-mountain:${site.id}`
      : `map38:mountain:${index + 1}`;
    makeEntry(entries, mountainId, "A37", site.x, site.z, {
      scale: site.scale,
      worldMountainCarve: true,
      y: baseWorldHeight(site.x, site.z),
    });
  }
  makeEntry(entries, "map38:snow-switchback", "A38", -1700, 2600, { scale: 1.3 });
  makeEntry(entries, "map38:high-ridge", "A41", -2310, 3220, { scale: 2.3 });
  makeEntry(entries, "map38:plateau-shelf", "A39", -1650, 2560, { scale: 1.8 });
  makeEntry(entries, "map38:wind-boundary", "A42", -1000, 3160, { scale: 1 });
  makeEntry(entries, "map37:desert-dune-west", "A31", 2210, -1740, { scale: 6 });
  makeEntry(entries, "map37:desert-dune-east", "A31", 2800, -2020, { scale: 5.5, yaw: 35 });
  makeEntry(entries, "map37:desert-stone-group", "A34", 2420, -2130, { scale: 4 });
  makeEntry(entries, "map39:coastal-lake", "A44", 3500, 300, { scale: 7 });
  makeEntry(entries, "map39:coastal-fall", "A45", 3650, 360, { scale: 1.7 });
  makeEntry(entries, "map25:cemetery-gate", "A51", -1660, 880, { scale: 3.2 });
  makeEntry(entries, "map24:woodland-arch", "A52", -450, 960, { scale: 1.4 });
  makeEntry(entries, "map26:inverted-cavern-entrance", "A56", -2600, 1900, { yaw: 90, scale: 2.4 });
  makeEntry(entries, "map29:marsh-fort-building", "A53", 3470, 1380, { scale: 3.5 });

  // Small editable details make the module families inspectable in context.
  for (const [index, [x, z, id, scale]] of [
    [-54, 48, "A16", 1.2], [-42, 64, "A17", 1.2], [-62, 76, "A18", 1.1],
    [-78, 42, "A19", 1.25], [-92, 15, "A09", 1], [42, -2, "A09", 1],
    [-740, 190, "A25", 2], [-750, 250, "A26", 1.4], [-790, 280, "A27", 1.2],
    [-820, 240, "A28", 2], [-1500, 2550, "A29", 4], [2640, -1880, "A33", 2.5],
    [3180, 1240, "A24", 3], [3320, 1170, "A24", 2.5], [3470, 1330, "A51", 1.7],
  ].entries()) {
    makeEntry(entries, `region-detail:${index}`, id, x, z, {
      scale,
      density: id === "A16" || id === "A25" || id === "A24" ? 0.7 : 0,
      y: worldHeight(x, z) + (id === "A16" || id === "A17" || id === "A18" || id === "A19" ? 0.08 : 0),
    });
  }
}

export function createFallenSkyWorldAtlasDraftManifest() {
  const entries = [];
  addTerrain(entries);
  addForestScatter(entries);
  addOpeningAndLandmarks(entries);
  return { schemaVersion: 1, units: "meters", chunkSize: STREAM_CELL, entries };
}

