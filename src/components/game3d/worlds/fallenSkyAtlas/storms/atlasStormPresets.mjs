// The owner's storm page, `3d_volumetric_sand_smoke_storm_viewer.html` (2026-12-03), as data:
// its four presets, layer counts, bounds and default slider values, copied as written.
// The page's UI-only fields (icons, panel titles, labels, CSS vignettes) are left out.

/** The page's STORM_PRESETS (colours as written). */
export const STORM_PRESETS = Object.freeze({
  sahara: Object.freeze({
    mode: "sand",
    name: "Sandstorm (Sahara)",
    smokeColors: Object.freeze(["#e6b472", "#d4954c", "#c27e38", "#f0ca92", "#b56e2b"]),
    grainHex: "#fde68a",
    grainSolidHex: "#eab364",
    lightHex: "#fff3d6",
    ambientHex: "#d99b52",
  }),
  haboob: Object.freeze({
    mode: "sand",
    name: "Sandstorm (Haboob)",
    smokeColors: Object.freeze(["#c98444", "#9e5c24", "#824717", "#dba063", "#6e3a10"]),
    grainHex: "#f5b971",
    grainSolidHex: "#d98236",
    lightHex: "#ffedd5",
    ambientHex: "#b87335",
  }),
  blizzard: Object.freeze({
    mode: "snow",
    name: "Snowstorm (Blizzard)",
    smokeColors: Object.freeze(["#f8fafc", "#e2e8f0", "#cbd5e1", "#f1f5f9", "#bae6fd"]),
    grainHex: "#ffffff",
    grainSolidHex: "#f1f5f9",
    lightHex: "#ffffff",
    ambientHex: "#94a3b8",
  }),
  frost: Object.freeze({
    mode: "snow",
    name: "Snowstorm (Whiteout)",
    smokeColors: Object.freeze(["#ffffff", "#e0f2fe", "#dbeafe", "#f8fafc", "#93c5fd"]),
    grainHex: "#f0f9ff",
    grainSolidHex: "#e0f2fe",
    lightHex: "#ffffff",
    ambientHex: "#7dd3fc",
  }),
});

/** The page's layer sizes and bounds (its scene units are metres here). */
export const PAGE_LAYERS = Object.freeze({
  SMOKE_PUFF_COUNT: 240,
  SMOKE_TEXTURE_SEEDS: Object.freeze([17, 43, 89]),
  BOUNDS_X: 34,
  BOUNDS_Y: 16,
  BOUNDS_Z: 28,
  MOTE_COUNT: 4200,
  MOTE_POINT_SIZE: 0.22, // PointsMaterial size (attenuated)
  GRAIN_COUNT: 950,
  GRAIN_BOUNDS_X: 22, // grains wrap at x +-22, fall to y -10, z spread 34
  SAND_GRAIN_RADIUS: 0.052, // TetrahedronGeometry(0.052, 0)
  SNOW_FLAKE_RADIUS: 0.068, // OctahedronGeometry(0.068, 0)
  CAMERA_FOV: 52,
});

/** The page's slider defaults: density 80 %, gale wind 68 %, vortex turbulence 60 %. */
export const PAGE_DEFAULTS = Object.freeze({ density: 0.8, wind: 0.68, turbulence: 0.6 });

/**
 * Game placement (not on the page; owner questions in docs/game3d/modular-map/STORMS_20261203.md).
 * SMOKE_SCALE: the smoke layer's ground spread and puff sizes are the page's times this, so a storm
 *   is a 136 x 101 m body you can see coming; SMOKE_VERTICAL_SCALE keeps the page's height spread
 *   (about 26 m), so the puffs stay around eye level; the motes and grains stay at the page's size
 *   and travel with the camera inside the storm.
 * SMOKE_OPACITY_GAIN: the page's puff opacity is set for a 13.5 m view of a small box; seen from
 *   the ground across a game-sized storm it reads as a thin haze, so each puff's opacity is the
 *   page's times this (live-checked 2026-12-03), which makes the storm a wall from about 25 m.
 * MOTE_QUAD_SIZE: a camera-facing square the same size on screen as the page's 0.22 points
 *   (WebGPU draws points one pixel wide, so the motes are quads in both renderers).
 */
export const STORM_PLACEMENT = Object.freeze({
  SMOKE_SCALE: 2,
  SMOKE_VERTICAL_SCALE: 1,
  SMOKE_OPACITY_GAIN: 2.5,
  MOTE_QUAD_SIZE: 0.11,
  GRAIN_GLOW: 0.6, // stands in for the page's own storm lights on the grains (see the runtime)
  GROUND_CLEARANCE: 4, // the lowest puffs start this far below the ground under the storm
  VIEW_RANGE: 450, // the storm is drawn while its centre is this close to the player
  FOLLOW_SPEED: 30, // m/s: how fast the storm body slides to its new place
  BIOME_CELL: 16, // metres: the biome map's cell
});

/**
 * Inside the storm: puffs near the camera or the player thin to FLOOR of their opacity, so the
 * player sees their character and the ground around them; beyond CLEAR_RADIUS + FADE they are
 * whole again, the wall you cannot see through.
 */
export const STORM_CLEARING = Object.freeze({
  CLEAR_RADIUS: 8,
  FADE: 14,
  FLOOR: 0.3,
  PUFF_REACH: 0.35, // a puff's own reach, as a share of its height, counts towards the distance
  INSIDE_DEPTH: 12, // metres inside the storm body before the clearing is complete
});

/**
 * Storms come every so often: calm, roll in, peak, blow over (seconds of play).
 * `offset` places the first storm: the first sandstorm starts rolling in 90 s after the world
 * loads, the first winter storm 240 s after.
 */
export const STORM_SCHEDULES = Object.freeze({
  sand: Object.freeze({ calm: 240, rollIn: 25, peak: 75, blowOver: 30, offset: 150, presets: Object.freeze(["sahara", "haboob"]), windYaw: 0 }),
  snow: Object.freeze({ calm: 240, rollIn: 25, peak: 75, blowOver: 30, offset: 0, presets: Object.freeze(["blizzard", "frost"]), windYaw: 0 }),
});
