// What the atlas sounds like where the player is (owner, 2026-12-06 21:19 EST: "When you walk on the plant, there
// should be a sound effect ... The trees, when they blow, they should have a sound effect too. When you walk on the
// ground, to grass, to sand, that should have a sound effect as well ... When you're high up in the air, you should
// hear wind. When you're above the clouds, you should really hear no wind at all"). Pure logic, no Web Audio:
//   - atlasSurfaceAt: the surface under a foot, from what the game's ground probe hits (terrain, a road, a floor)
//     and the atlas's own land map (landscaping/atlasBiomeLandscape.mjs biomeAt: forest, meadow, desert, snow ...);
//   - altitudeHearing: how loud the open wind is at a height: stronger the higher above the lowlands and the ground
//     (and stronger in fact: wind speed grows with height), a little sheltered under the forest canopy, and fading
//     to nothing above the atlas's cloud layer (its clouds float 135 to 225 m up, ownerAtlasWorld.mjs);
//   - createPointIndex: plants and trees by area, for "is the player in a bush" and "how many trees are around";
//   - createFootPlantDetector: a foot lands when its bone comes down to the ground after a lift (the steps keep time
//     with the animation, walk, run or strafe);
//   - createNatureDirector: each frame, from the player's motion, it plays the footsteps (by surface), a landing, the
//     rustle of plants pushed aside, the trees in the wind and the rush of air when flying or falling fast.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The atlas's cloud layer (m): the page's clouds float between 135 and 225 m; above `quiet` the wind is gone. */
export const ATLAS_CLOUD_LAYER = Object.freeze({ base: 135, top: 240, quiet: 285 });

/**
 * How the open wind is heard at the feet `y`, over terrain `terrainY` (the atlas ground under the player, not a sky
 * land's floor), `forest` 0-1 (the canopy shelters the ground). Returns
 *   exposure: the wind bed's loudness factor (1 on open lowland, up to about 3 high up; 0 above the clouds);
 *   mphScale: the wind speed the ear hears (winds aloft blow harder: a brighter, stronger wind);
 *   precip: 0-1, rain or hail heard (none above the clouds: it falls from them);
 *   birds: 0-1, the ground's nature bed (birds keep near the ground and the trees);
 *   aboveClouds, inCloud.
 */
export function altitudeHearing({ y = 0, terrainY = 0, forest = 0, layer = ATLAS_CLOUD_LAYER } = {}) {
  const yy = Number.isFinite(y) ? y : 0, ground = Number.isFinite(terrainY) ? terrainY : 0;
  const aboveGround = Math.max(0, yy - ground);
  const height = clamp((yy - 20) / 200), lift = clamp(aboveGround / 120);
  const clear = 1 - smooth(yy, layer.top, layer.quiet); // 1 under the cloud tops, 0 above the clouds
  const shelter = 0.4 * clamp(forest) * (1 - lift);
  const exposure = Math.max(0, (1 + 1.3 * height + 1.1 * lift - shelter) * clear);
  return {
    exposure,
    mphScale: 1 + 0.5 * height + 0.4 * lift,
    precip: 1 - smooth(yy, layer.base, layer.top),
    birds: (1 - smooth(aboveGround, 8, 60)) * clear,
    aboveClouds: yy >= layer.quiet,
    inCloud: yy > layer.base && yy < layer.top + 20,
    aboveGround,
  };
}

/**
 * The surface under a foot. hit: what the game's ground probe found ({ object, point } or null: a sky land's floor,
 * a cave); biomeAt(x, z, y), biomeWeights(x, z) and terrainHeight(x, z): the atlas's land map; skyLand: the key of
 * the sky land the player is on, if any; water: the water surface over this point (m) or null.
 * Returns one of natureSynth SURFACES: grass, forest, dirt, gravel, sand, snow, rock, stone, wood, water.
 */
export function atlasSurfaceAt({ x, z, y, hit = null, biomeAt = null, biomeWeights = null, terrainHeight = null, skyLand = null, water = null } = {}) {
  if (Number.isFinite(water) && water > y + 0.04) return 'water';
  if (skyLand) return { aethelgard: 'grass', kazehana: 'snow', sirocco: 'sand', cloudborne: 'stone' }[skyLand] || 'stone';
  const name = String(hit?.object?.name || '');
  const mat = hit?.object?.material, matName = String((Array.isArray(mat) ? mat[0] : mat)?.name || '');
  if (name && name !== 'atlas-terrain') {
    if (/^roadforge-desert/.test(name)) return 'sand';
    if (/^roadforge-|road|path|trail/i.test(name)) return 'gravel';
    if (/room-floor|plank|deck|dock|pier|bridge|wood|boards|tread/i.test(name + ' ' + matName)) return 'wood';
    if (/sand/i.test(name + ' ' + matName)) return 'sand';
    if (/snow|ice/i.test(name + ' ' + matName)) return 'snow';
    return 'stone'; // plinths, steps, plazas, walls' tops and the towns' built floors
  }
  if (!biomeAt) return 'dirt';
  const biome = biomeAt(x, z, y);
  if (biome === 'water') return 'water';
  if (biome === 'desert') return 'sand';
  if (biome === 'snow') return 'snow';
  const slope = terrainHeight ? (() => {
    const a = terrainHeight(x + 0.8, z), b = terrainHeight(x - 0.8, z), c = terrainHeight(x, z + 0.8), d = terrainHeight(x, z - 0.8);
    return [a, b, c, d].every(Number.isFinite) ? Math.hypot(a - b, c - d) / 1.6 : 0;
  })() : 0;
  if (biome === 'alpine') return slope > 0.45 ? 'rock' : 'gravel';
  if (slope > 0.9) return 'rock';
  // the sea's beaches
  const w = biomeWeights ? biomeWeights(x, z) : null;
  if (w && w.ocean > 0.3 && y < 2.2) return 'sand';
  if (biome === 'oasis') return y < 1.4 ? 'sand' : 'grass';
  if (biome === 'forest') return 'forest';
  if (biome === 'steppe') return 'dirt';
  return 'grass';
}

/**
 * Points (plants or trees) by area: near(x, z, reach) gives a 0-1 closeness to the nearest one (1 inside it),
 * density(x, z, radius, full) the weighted number around, divided by `full`. Each point: { x, z, r } (r: its own
 * radius, m).
 */
export function createPointIndex(points = [], { cell = 6 } = {}) {
  const grid = new Map();
  let count = 0, maxR = 0;
  for (const p of points) {
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z)) continue;
    const key = Math.floor(p.x / cell) + ',' + Math.floor(p.z / cell);
    let list = grid.get(key);
    if (!list) { list = []; grid.set(key, list); }
    const r = Number.isFinite(p.r) ? p.r : 0.5;
    list.push(p.x, p.z, r);
    maxR = Math.max(maxR, r);
    count++;
  }
  const each = (x, z, radius, fn) => {
    const reach = radius + maxR, x0 = Math.floor((x - reach) / cell), x1 = Math.floor((x + reach) / cell);
    const z0 = Math.floor((z - reach) / cell), z1 = Math.floor((z + reach) / cell);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const list = grid.get(gx + ',' + gz);
      if (list) for (let i = 0; i < list.length; i += 3) fn(list[i], list[i + 1], list[i + 2]);
    }
  };
  return {
    count,
    /** 1 inside a point's own radius, falling to 0 at `reach` m beyond it. */
    near(x, z, reach = 0.5) {
      let best = 0;
      each(x, z, reach, (px, pz, r) => { const d = Math.hypot(px - x, pz - z) - r; best = Math.max(best, d <= 0 ? 1 : 1 - d / reach); });
      return clamp(best);
    },
    /** The points within `radius`, each weighted by (1 - d/radius)^2, over `full`. */
    density(x, z, radius = 28, full = 6) {
      let sum = 0;
      each(x, z, radius, (px, pz) => { const d = Math.hypot(px - x, pz - z); if (d < radius) sum += (1 - d / radius) ** 2; });
      return clamp(sum / full);
    },
  };
}

/**
 * A foot lands when its bone comes back down to its lowest height after lifting. Heights: the bone's height over
 * the character's feet (m). It learns each foot's lowest height as it goes (rigs differ), so it needs no setup.
 */
export function createFootPlantDetector({ lift = 0.06, plant = 0.025 } = {}) {
  const feet = new Map();
  return {
    update(heights, dt = 1 / 60) {
      const events = [];
      for (const [foot, h] of Object.entries(heights || {})) {
        if (!Number.isFinite(h)) continue;
        let f = feet.get(foot);
        if (!f) { f = { base: h, armed: false }; feet.set(foot, f); }
        f.base = Math.min(f.base + dt * 0.02, h); // the lowest height, slowly forgetting
        if (h > f.base + lift) f.armed = true;
        else if (f.armed && h < f.base + plant) { f.armed = false; events.push(foot); }
      }
      return events;
    },
    reset() { feet.clear(); },
  };
}

/** The player's speeds (AXEPlayerTraversalConfig: walk 4 m/s, run 9 m/s): above `run` the steps are running ones. */
export const STEP_SPEED = Object.freeze({ walk: 4, run: 6, full: 9 });
/** A step's loudness from the speed: the share of a full run, 0-1 (never quite silent while the feet move). */
export function stepIntensity(speed) { return clamp((Number(speed) || 0) / STEP_SPEED.full, 0.12, 1); }

/**
 * The stream: near and far levels (0-1) at a point from the atlas river (its centre line, south of z 460) and the
 * falls west of the hub. riverX(z) is the world's getRiverCenterX.
 */
export const ATLAS_FALLS = Object.freeze({ x: -215, z: -245 });
export function atlasStreamLevels(x, z, riverX = null) {
  let near = 0, far = 0;
  if (typeof riverX === 'function' && z < 480) {
    const d = Math.abs(x - riverX(z)), south = 1 - smooth(z, 440, 480);
    near = (1 - smooth(d, 8, 30)) * south;
    far = (1 - smooth(d, 22, 110)) * south;
  }
  const df = Math.hypot(x - ATLAS_FALLS.x, z - ATLAS_FALLS.z);
  near = Math.max(near, 1 - smooth(df, 25, 75));
  far = Math.max(far, 1 - smooth(df, 50, 230));
  return { near, far };
}

/** Surfaces with no footfall sound: a cloud top (PR #757's walkable volumetric clouds) is soft fluff. */
export const SILENT_SURFACES = Object.freeze(new Set(['cloud']));

/**
 * The director. sound: natureSoundscape (footstep, landing, leafBrush, setBeds). Each frame, update(dt, frame) with
 *   position {x, y, z}; feet: { left, right } bone heights over the feet, or null (then the steps follow the distance
 *   walked); footAt(foot): that foot's world {x, z} (or the body's); grounded; mode: 'walk' | 'swim' | 'glide' |
 *   'ride' | 'dead' | 'menu'; surfaceAt(x, z): the surface under that point; plants(x, z): 0-1 in a plant;
 *   trees(x, z): 0-1 tree density around; wind: { mph, gust }; hearing: altitudeHearing(...); stream: { near, far }
 *   (atlasStreamLevels).
 */
export function createNatureDirector(sound, { random = Math.random } = {}) {
  const detector = createFootPlantDetector();
  let last = null, speed = 0, vSpeed = 0, airTime = 0, minVy = 0, wasGrounded = true, sinceStep = 1, stride = 0;
  let brushCooldown = 0, inPlant = 0, lastSurface = 'grass';
  const step = (frame, foot, running, intensity) => {
    const at = frame.footAt?.(foot) || frame.position;
    const surface = frame.surfaceAt?.(at.x, at.z) || lastSurface;
    lastSurface = surface;
    if (!SILENT_SURFACES.has(surface)) sound.footstep(surface, { running, intensity, pan: foot === 'left' ? -0.12 : foot === 'right' ? 0.12 : 0 });
    sinceStep = 0;
    return surface;
  };
  return {
    update(dt, frame = {}) {
      const t = Math.max(1e-4, Math.min(0.1, Number(dt) || 0));
      const p = frame.position;
      if (!p || !Number.isFinite(p.x)) return null;
      if (last) {
        const h = Math.hypot(p.x - last.x, p.z - last.z) / t, v = (p.y - last.y) / t;
        if (h > 60 || Math.abs(v) > 120) { speed = 0; vSpeed = 0; } // a teleport
        else { speed += (h - speed) * Math.min(1, t / 0.12); vSpeed += (v - vSpeed) * Math.min(1, t / 0.08); }
      }
      last = { x: p.x, y: p.y, z: p.z };
      sinceStep += t;
      const mode = frame.mode || 'walk', grounded = !!frame.grounded, walking = mode === 'walk' && grounded;
      // the owner: a step's loudness follows the speed, 0-100% (a slow walk quiet, a full run at full)
      const running = speed > STEP_SPEED.run, intensity = stepIntensity(speed);
      const out = { steps: [], landing: null };
      // footsteps: with the feet when the rig shows them, else every stride
      if (walking && speed > 0.55) {
        if (frame.feet) {
          for (const foot of detector.update(frame.feet, t))
            if (sinceStep > 0.11) out.steps.push(step(frame, foot, running, intensity));
        } else {
          stride += speed * t;
          const length = clamp(0.62 + speed * 0.1, 0.7, 1.45);
          if (stride >= length) { stride = 0; out.steps.push(step(frame, null, running, intensity)); }
        }
      } else { stride = 0; if (!walking) detector.reset(); }
      // a landing after a real fall or jump
      if (!grounded && mode !== 'swim') { airTime += t; minVy = Math.min(minVy, vSpeed); }
      if (grounded && !wasGrounded && mode === 'walk' && airTime > 0.25 && minVy < -3.5) {
        const surface = frame.surfaceAt?.(p.x, p.z) || lastSurface;
        if (!SILENT_SURFACES.has(surface)) sound.landing(surface, { intensity: clamp(-minVy / 14, 0.5, 1.5) });
        out.landing = surface; sinceStep = 0;
      }
      if (grounded) { airTime = 0; minVy = 0; }
      wasGrounded = grounded;
      // through plants: a rustle that follows the pace, and a brush of leaves going in and now and then
      const plant = walking ? (frame.plants?.(p.x, p.z) ?? 0) : 0;
      const pace = clamp(speed / 3.5, 0, 1.3);
      brushCooldown -= t;
      if (plant > 0.35 && pace > 0.15 && (inPlant <= 0.35 || brushCooldown <= 0)) {
        sound.leafBrush({ intensity: clamp(plant * (0.5 + 0.6 * pace), 0.2, 1.2) });
        brushCooldown = 0.32 + random() * 0.3 / Math.max(0.4, pace);
      }
      inPlant = plant;
      // the trees in the wind (heard below their crowns), the open wind's own loudness is the weather's
      const hearing = frame.hearing || { exposure: 1, birds: 1, aboveGround: 0 };
      const mph = Math.max(0, frame.wind?.mph ?? 8), gust = clamp(frame.wind?.gust ?? 0.3);
      const windLevel = Math.pow(clamp((mph - 1.5) / 28), 0.8) * (0.6 + 0.4 * gust);
      const canopy = (frame.trees?.(p.x, p.z) ?? 0) * (1 - smooth(hearing.aboveGround ?? 0, 18, 45));
      const flying = !grounded && (mode === 'glide' || mode === 'walk');
      const air = flying ? Math.hypot(speed, vSpeed) : 0;
      const beds = {
        rustle: plant * pace * 0.9,
        leaves: canopy * (0.25 + windLevel),
        boughs: canopy * clamp((mph - 16) / 30),
        rush: Math.pow(clamp((air - 7) / 32), 1.4),
        rushSpeed: air,
        gust,
        // the stream by the river and the falls (fading as you leave the ground)
        streamNear: (frame.stream?.near ?? 0) * (1 - smooth(hearing.aboveGround ?? 0, 8, 40)),
        streamFar: (frame.stream?.far ?? 0) * (1 - smooth(hearing.aboveGround ?? 0, 15, 70)),
      };
      sound.setBeds(beds, t);
      return { ...out, beds, speed, grounded, mode };
    },
    reset() { last = null; speed = vSpeed = airTime = minVy = 0; stride = 0; detector.reset(); },
  };
}

/**
 * The atlas's plants and trees as point indexes, from the built world (ownerAtlasRuntime's world): bushes, the studio
 * and botanical flowers, the forest floor's ferns, and (at half weight) the studio's grass tufts; the forest and
 * botanical trees. plants(x, z): 0-1, how far into a plant the body is; trees(x, z): 0-1, how many trees stand within
 * 28 m (four close ones is full: the middle of a wood is about 0.7).
 */
export function buildAtlasNatureIndex(world) {
  const list = (v) => (Array.isArray(v) ? v : []);
  const big = createPointIndex([
    ...list(world?.studioProps?.bushField?.bushes?.()).map((b) => ({ x: b.x, z: b.z, r: 0.3 + 0.45 * (b.s || 1) })),
    ...list(world?.studioProps?.plan?.flowers).map((f) => ({ x: f.x, z: f.z, r: 0.3 * (f.s || 1) })),
    ...list(world?.botanicalReview?.flowerPoints).map((f) => ({ x: f.x, z: f.z, r: 0.35 })),
    ...list(world?.forestFloor?.plan?.fern).map((f) => ({ x: f.x, z: f.z, r: 0.45 })),
  ], { cell: 4 });
  const tufts = createPointIndex(list(world?.studioProps?.plan?.grass).map((g) => ({ x: g.x, z: g.z, r: 0.18 * (g.s || 1) })), { cell: 4 });
  const trees = createPointIndex([
    ...list(world?.lowPolyForest?.trees).map((t) => ({ x: t.x, z: t.z, r: 0.5 })),
    ...list(world?.botanicalReview?.treePoints).map((t) => ({ x: t.x, z: t.z, r: 0.5 })),
  ], { cell: 14 });
  return {
    counts: { plants: big.count, tufts: tufts.count, trees: trees.count },
    plants: (x, z) => Math.max(big.near(x, z, 0.35), 0.5 * tufts.near(x, z, 0.25)),
    trees: (x, z) => trees.density(x, z, 28, 4),
  };
}

/** Which sky land (SKYLAND_PLACES key) a point stands on, when its floor is far above the atlas ground. */
export function skyLandKeyAt({ x, y, z }, places = {}) {
  let best = null, bestD = Infinity;
  for (const p of Object.values(places)) {
    if (!p?.key || !Number.isFinite(p.y)) continue;
    const d = Math.hypot(x - p.x, z - p.z) / 900 + Math.abs(y - p.y) / 250;
    if (d < bestD) { bestD = d; best = p.key; }
  }
  return bestD < 1.2 ? best : null;
}

/** How much a biome sounds of birds and life (the nature bed): woods and meadows full, desert and snow sparse. */
export const BIOME_BIRDS = Object.freeze({ forest: 1, meadow: 0.9, oasis: 0.85, steppe: 0.55, alpine: 0.3, desert: 0.15, snow: 0.1, water: 0.35 });
