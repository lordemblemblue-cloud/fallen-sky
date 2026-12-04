// Pure storm rules (no three.js): which ground is desert or snow, when a storm blows, where its
// body sits and how much it thins near the camera. Tested in tests/game3d/worlds/fallenSkyAtlas/storms.
import { STORM_CLEARING, STORM_PLACEMENT, STORM_SCHEDULES } from "./atlasStormPresets.mjs";

// ---- biomes, from the owner's atlas page ---------------------------------------------------------------------
// The atlas colours its terrain by these rules (rebuildTerrainVerticesAndColors in ownerAtlasWorld.mjs, in that
// order): water below 0.2 m; golden sand where x > 340, z < -120 and the ground is under 20 m (the eastern desert
// with MAP37 Desert Escarpment and MAP40 Desert Observatory); tan ground where x > 260, z > 140 under 24 m;
// snow above 52 m, or west of x -360 and north of z 580 above 36 m (MAP38 Snow Ridge & Plateau and the north
// peaks). A storm's biome is the ground that page paints as sand or snow.
export function isSandGround(x, z, h) {
  return h >= 0.2 && x > 340 && z < -120 && h < 20;
}
export function isSnowGround(x, z, h) {
  if (h < 0.2 || isSandGround(x, z, h)) return false;
  if (x > 260 && z > 140 && h < 24) return false;
  return h > 52 || (x < -360 && z > 580 && h > 36);
}
export const BIOME_TESTS = Object.freeze({ sand: isSandGround, snow: isSnowGround });

/**
 * A cell map of one biome over the atlas (2000 m, cells of STORM_PLACEMENT.BIOME_CELL), from the terrain height.
 * contains(x, z): the player's cell is that biome. nearest(x, z): the centre of the closest biome cell.
 */
export function createBiomeMap(biome, heightAt, { worldSize = 2000, cell = STORM_PLACEMENT.BIOME_CELL } = {}) {
  const test = BIOME_TESTS[biome];
  if (!test) throw new Error(`unknown storm biome ${biome}`);
  const side = Math.ceil(worldSize / cell), half = worldSize / 2;
  const grid = new Uint8Array(side * side);
  const cells = [];
  for (let iz = 0; iz < side; iz++) for (let ix = 0; ix < side; ix++) {
    const x = -half + (ix + 0.5) * cell, z = -half + (iz + 0.5) * cell;
    if (test(x, z, heightAt(x, z))) { grid[iz * side + ix] = 1; cells.push(x, z); }
  }
  const indexOf = (x, z) => {
    const ix = Math.floor((x + half) / cell), iz = Math.floor((z + half) / cell);
    return ix < 0 || iz < 0 || ix >= side || iz >= side ? -1 : iz * side + ix;
  };
  return {
    biome,
    cellCount: cells.length / 2,
    contains(x, z) { const i = indexOf(x, z); return i >= 0 && grid[i] === 1; },
    nearest(x, z) {
      let best = Infinity, bx = NaN, bz = NaN;
      for (let i = 0; i < cells.length; i += 2) {
        const d = (cells[i] - x) ** 2 + (cells[i + 1] - z) ** 2;
        if (d < best) { best = d; bx = cells[i]; bz = cells[i + 1]; }
      }
      return Number.isFinite(bx) ? { x: bx, z: bz, distance: Math.sqrt(best) } : null;
    },
  };
}

// ---- schedule ------------------------------------------------------------------------------------------------
const smooth = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
export const smoothstep = (a, b, x) => smooth((x - a) / (b - a));

export function stormCycleSeconds(schedule) {
  return schedule.slotSeconds || schedule.calm + schedule.rollIn + schedule.peak + schedule.blowOver;
}

// One randomly timed, bounded sandstorm per 15-minute slot; deterministic for a
// given session seed, independent of frame rate. At least 300 s clear between events.
export function createOccasionalSandSchedule(random = Math.random) {
  return Object.freeze({ ...STORM_SCHEDULES.sand, calm: 300, rollIn: 15, peak: 35, blowOver: 15,
    offset: 0, slotSeconds: 900, seed: Math.floor(random() * 4294967296) >>> 0 });
}
function calmForCycle(schedule, cycleIndex) {
  if (!schedule.slotSeconds) return schedule.calm;
  let x = (schedule.seed ^ Math.imul(cycleIndex + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  x = (x ^ (x >>> 15)) >>> 0;
  return schedule.calm + (x % 536);
}

/**
 * The storm at `seconds` of play: phase (calm | rollIn | peak | blowOver), progress through it (0-1), intensity
 * (0 calm, eased up while it rolls in, 1 at the peak, eased down as it blows over), the preset of this cycle, and
 * `travel`: where the body is along the wind, -1 (a full body length upwind, still coming) to +1 (gone downwind).
 */
export function stormPhaseAt(seconds, schedule = STORM_SCHEDULES.sand) {
  const cycle = stormCycleSeconds(schedule);
  const t = Math.max(0, Number(seconds) || 0) + (schedule.offset || 0);
  const cycleIndex = Math.floor(t / cycle);
  let s = t - cycleIndex * cycle;
  const presets = schedule.presets || [];
  const preset = presets.length ? presets[cycleIndex % presets.length] : null;
  const out = (phase, progress, intensity, travel) => ({ phase, progress, intensity, travel, cycleIndex, preset, active: intensity > 0 });
  const calm = calmForCycle(schedule, cycleIndex);
  if (s < calm) return out("calm", s / calm, 0, -1);
  s -= calm;
  if (s < schedule.rollIn) { const p = s / schedule.rollIn; return out("rollIn", p, smooth(p), p - 1); }
  s -= schedule.rollIn;
  if (s < schedule.peak) return out("peak", s / schedule.peak, 1, 0);
  s -= schedule.peak;
  if (s >= schedule.blowOver && schedule.slotSeconds) return out("calm", 1, 0, 1);
  const p = Math.min(1, s / schedule.blowOver);
  return out("blowOver", p, 1 - smooth(p), p);
}

/** Seconds of play at which `phase` of cycle `cycleIndex` begins (+ `into` seconds): for tests and the debug hook. */
export function stormTimeFor(phase, schedule, { cycleIndex = 0, into = 0 } = {}) {
  const calm = calmForCycle(schedule, cycleIndex);
  const starts = { calm: 0, rollIn: calm, peak: calm + schedule.rollIn, blowOver: calm + schedule.rollIn + schedule.peak };
  if (!(phase in starts)) throw new Error(`unknown storm phase ${phase}`);
  const cycle = stormCycleSeconds(schedule);
  let t = cycleIndex * cycle + starts[phase] + into - (schedule.offset || 0);
  while (t < 0) t += cycle;
  return t;
}

// ---- where the body sits ---------------------------------------------------------------------------------------
/** Distance from the storm body's centre to its edge along the horizontal direction (dx, dz) in the storm's frame. */
export function boxReach(halfX, halfZ, dx, dz) {
  const ax = Math.abs(dx), az = Math.abs(dz);
  return Math.min(ax > 1e-6 ? halfX / ax : Infinity, az > 1e-6 ? halfZ / az : Infinity);
}

/**
 * Where the storm wants to be: on the player while they are on its ground (it follows them there); otherwise
 * beyond the nearest edge of its ground, its near face on that edge, so from outside it is a wall across the
 * border and the player is not inside it. Returns { x, z, followsPlayer, distance } or null (no such ground).
 */
export function stormTarget(biomeMap, player, { halfX, halfZ, yaw = 0 }) {
  if (biomeMap.contains(player.x, player.z)) return { x: player.x, z: player.z, followsPlayer: true, distance: 0 };
  const near = biomeMap.nearest(player.x, player.z);
  if (!near) return null;
  const len = near.distance || 1;
  const dx = (near.x - player.x) / len, dz = (near.z - player.z) / len;
  // the direction in the storm's own frame (rotated by -yaw about +Y)
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const reach = boxReach(halfX, halfZ, lx, lz);
  return { x: near.x + dx * reach, z: near.z + dz * reach, followsPlayer: false, distance: near.distance };
}

/** How deep (metres) the point is inside the body's horizontal footprint; negative outside. */
export function depthInside(point, centre, { halfX, halfZ, yaw = 0 }) {
  const dx = point.x - centre.x, dz = point.z - centre.z;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.min(halfX - Math.abs(lx), halfZ - Math.abs(lz));
}

/** 0 outside the body, rising to 1 once the player is STORM_CLEARING.INSIDE_DEPTH metres inside it. */
export function insideFactor(depth, clearing = STORM_CLEARING) {
  return smoothstep(0, clearing.INSIDE_DEPTH, depth);
}

/**
 * The share of a puff's opacity kept at `distance` metres from the camera or player (its own reach already
 * taken off): FLOOR within CLEAR_RADIUS, whole beyond CLEAR_RADIUS + FADE. `inside` (0-1) blends it in, so
 * from outside the storm nothing thins and the wall stays whole.
 */
export function nearCameraThinning(distance, inside = 1, clearing = STORM_CLEARING) {
  const near = clearing.FLOOR + (1 - clearing.FLOOR) * smoothstep(clearing.CLEAR_RADIUS, clearing.CLEAR_RADIUS + clearing.FADE, distance);
  const k = Math.min(1, Math.max(0, inside));
  return 1 + (near - 1) * k;
}
