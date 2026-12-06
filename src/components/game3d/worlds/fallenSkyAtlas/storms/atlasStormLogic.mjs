// Pure storm rules (no three.js): which ground is desert or snow, when a storm blows, where its
// body sits and how much it thins near the camera. Tested in tests/game3d/worlds/fallenSkyAtlas/storms.
import { SAND_WEATHER, STORM_CLEARING, STORM_PLACEMENT, STORM_SCHEDULES } from "./atlasStormPresets.mjs";

// ---- biomes, from the owner's atlas page ---------------------------------------------------------------------
// The atlas colours its terrain by these rules (rebuildTerrainVerticesAndColors in ownerAtlasWorld.mjs, in that
// order): water below 0.2 m; golden sand where x > 340, z < -120 and the ground is under 20 m (the eastern desert
// with MAP37 Desert Escarpment and MAP40 Desert Observatory); tan ground where x > 260, z > 140 under 24 m;
// snow above 52 m, or west of x -360 and north of z 580 above 36 m (MAP38 Snow Ridge & Plateau and the north
// peaks). A storm's biome is the ground that page paints as sand or snow.
// 2026-12-04 (re-landscaping): the desert now has crescent dunes up to about 45 m, so sand is sand up
// to SAND_CEILING there (the page's 20 m only kept its grey rock colour off the flat sand).
export const SAND_CEILING = 60;
export function isSandGround(x, z, h) {
  return h >= 0.2 && x > 340 && z < -120 && h < SAND_CEILING;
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
  return schedule.calm + schedule.rollIn + schedule.peak + schedule.blowOver;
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
  if (s < schedule.calm) return out("calm", s / schedule.calm, 0, -1);
  s -= schedule.calm;
  if (s < schedule.rollIn) { const p = s / schedule.rollIn; return out("rollIn", p, smooth(p), p - 1); }
  s -= schedule.rollIn;
  if (s < schedule.peak) return out("peak", s / schedule.peak, 1, 0);
  s -= schedule.peak;
  const p = Math.min(1, s / schedule.blowOver);
  return out("blowOver", p, 1 - smooth(p), p);
}

/**
 * One storm's phase `s` seconds after it starts rolling in (`storm`: { rollIn, peak, blowOver }), in stormPhaseAt's
 * shape; `phase: "done"` once it has blown over (and before it starts: "calm").
 */
export function stormWindowPhase(s, storm, { cycleIndex = 0, preset = null } = {}) {
  const out = (phase, progress, intensity, travel) => ({ phase, progress, intensity, travel, cycleIndex, preset, active: intensity > 0 });
  if (!(s >= 0)) return out("calm", 0, 0, -1);
  if (s < storm.rollIn) { const p = s / storm.rollIn; return out("rollIn", p, smooth(p), p - 1); }
  s -= storm.rollIn;
  if (s < storm.peak) return out("peak", s / storm.peak, 1, 0);
  s -= storm.peak;
  if (s < storm.blowOver) { const p = s / storm.blowOver; return out("blowOver", p, 1 - smooth(p), p); }
  return out("done", 1, 0, 1);
}

// ---- the sandstorm as weather (owner 2026-12-05: rare, on the world's clock and calendar) --------------------
/** 0-1 from an integer and a salt: the same slot always rolls the same. */
export function slotHash(n, salt) {
  let h = Math.imul((n | 0) ^ Math.imul(salt | 0, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const SEASONS = new Set(["spring", "summer", "autumn", "winter"]);
const seasonOf = (env) => (SEASONS.has(env?.seasonId) ? env.seasonId : "summer");

/** True when the world's weather (WorldEnvironmentSystem's `weather`) wets the sand. */
export const isWetWeather = (weather, w = SAND_WEATHER) => w.WET.includes(weather);

/** The chance that slot `slot`, starting at world hour `hour` (0-24), rolls a sandstorm in `season`. */
export function sandstormChance(hour, season, w = SAND_WEATHER) {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return Math.min(0.9, (w.SEASON_CHANCE[season] ?? w.SEASON_CHANCE.summer) * (w.HOUR_FACTOR[h] ?? 1));
}

/**
 * The sandstorm of slot `slot` (world hour `hour` at its start, `season`), or null for a calm slot:
 * { slot, start (seconds into the slot it starts rolling in), rollIn, peak, blowOver, preset }.
 */
export function sandstormInSlot(slot, hour, season, w = SAND_WEATHER) {
  const rolls = (k, hr) => slotHash(k, 11) < sandstormChance(hr, season, w);
  if (!rolls(slot, hour) || rolls(slot - 1, hour - w.SLOT_MINUTES / 60)) return null; // never back to back
  const peak = w.PEAK[0] + slotHash(slot, 23) * (w.PEAK[1] - w.PEAK[0]);
  const length = w.ROLL_IN + peak + w.BLOW_OVER;
  const start = slotHash(slot, 37) * Math.max(0, w.SLOT_MINUTES * 60 - length);
  const preset = slotHash(slot, 53) < (w.HABOOB_CHANCE[season] ?? 0.35) ? "haboob" : "sahara";
  return { slot, start, rollIn: w.ROLL_IN, peak, blowOver: w.BLOW_OVER, preset };
}

/**
 * Where the clock is: the slot at real time `nowMs`, seconds into it, and the world hour at its start
 * (`env.time`, the world clock's hour now, wound back; rounded to the half hour so a clock nudged by a
 * paused tab cannot re-roll the slot). Without a clock, noon.
 */
export function sandWeatherClock(nowMs, env = {}, w = SAND_WEATHER) {
  const slotMs = w.SLOT_MINUTES * 60000;
  const slot = Math.floor(nowMs / slotMs);
  const into = (nowMs - slot * slotMs) / 1000;
  const hour = Number.isFinite(env?.time) ? Math.round((env.time - into / 3600) * 2) / 2 : 12;
  return { slot, into, hour: ((hour % 24) + 24) % 24, season: seasonOf(env) };
}

/**
 * The desert's sandstorm at real time `nowMs` under the world's clock and calendar `env`
 * (WorldEnvironmentSystem.getState(): time, seasonId), in stormPhaseAt's shape. Wet weather is the
 * runtime's to apply (it fades a blowing storm out). cycleIndex is the slot.
 */
export function sandstormAt(nowMs, env = {}, w = SAND_WEATHER) {
  const { slot, into, hour, season } = sandWeatherClock(nowMs, env, w);
  const storm = sandstormInSlot(slot, hour, season, w);
  if (!storm) return stormWindowPhase(-1, { rollIn: 1, peak: 1, blowOver: 1 }, { cycleIndex: slot, preset: null });
  const p = stormWindowPhase(into - storm.start, storm, { cycleIndex: slot, preset: storm.preset });
  return p.phase === "done" ? { ...p, phase: "calm", progress: 0, travel: -1 } : p;
}

/**
 * Seconds from `nowMs` until the next sandstorm starts rolling in (0 while one blows), looking up to
 * `hours` ahead with today's season; null if none is due in that time. For the debug hook and the tests.
 */
export function nextSandstormIn(nowMs, env = {}, { hours = 48 } = {}, w = SAND_WEATHER) {
  const { slot, into, hour, season } = sandWeatherClock(nowMs, env, w);
  const slotSeconds = w.SLOT_MINUTES * 60;
  for (let k = 0; k <= (hours * 60) / w.SLOT_MINUTES; k++) {
    const storm = sandstormInSlot(slot + k, hour + (k * w.SLOT_MINUTES) / 60, season, w);
    if (!storm) continue;
    const startIn = k * slotSeconds + storm.start - into;
    if (startIn + storm.rollIn + storm.peak + storm.blowOver > 0) return Math.max(0, startIn);
  }
  return null;
}

/** Seconds of play at which `phase` of cycle `cycleIndex` begins (+ `into` seconds): for tests and the debug hook. */
export function stormTimeFor(phase, schedule, { cycleIndex = 0, into = 0 } = {}) {
  const starts = { calm: 0, rollIn: schedule.calm, peak: schedule.calm + schedule.rollIn, blowOver: schedule.calm + schedule.rollIn + schedule.peak };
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
