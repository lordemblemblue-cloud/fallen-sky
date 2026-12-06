// The weather director (owner, 2026-12-06: "the environment system for like the weather. The rain needs to look more
// realistic. The snow needs to look more realistic. The rains, thunderstorms, if they're not there, needs to be there.
// The wind storms, or with hurricane weather ... The trees should show what direction the wind is pushing in ...
// Depends on if it's blowing at miles per hour they're blowing ... If there's any tornadoes that would spawn or
// happen, that needs to be added ... We don't want to necessarily do earthquakes with this. It wouldn't be a bad
// thing to add into the game, so we might as well").
//
// Pure (no three.js): one place decides what the sky is doing, from the world clock's weather (WorldEnvironmentSystem:
// the live forecast or its climate model) plus severe episodes it rolls itself:
//   - wind with a speed in mph and a direction, gusting, on the Beaufort scale; it drives the trees, the grass, the
//     rain's slant, the snow's drift and the debris;
//   - rain and thunderstorms with lightning (cloud-to-ground strikes and in-cloud flashes) and thunder that arrives
//     after the flash at the speed of sound;
//   - snow, and blizzards when snow meets a gale;
//   - windstorms (gales of 40-60 mph) and hurricanes (Saffir-Simpson category 1-2 winds, sideways rain, the wind
//     turning as the storm passes);
//   - tornadoes spawned by thunderstorms (Enhanced Fujita EF0-EF3), each a Rankine vortex that travels with the storm;
//   - earthquakes: a magnitude from the Gutenberg-Richter law, P-wave jolt then S-wave shaking, felt intensity by
//     distance, and aftershocks that thin out by Omori's law.
// Deterministic given its seed and the inputs; everything that happens is in the returned state for the renderer,
// the audio and the player.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const MPH = 0.44704; // m/s per mph

/** Beaufort scale: [upper mph, number, name]. */
export const BEAUFORT = Object.freeze([
  [1, 0, "Calm"], [3, 1, "Light air"], [7, 2, "Light breeze"], [12, 3, "Gentle breeze"], [18, 4, "Moderate breeze"],
  [24, 5, "Fresh breeze"], [31, 6, "Strong breeze"], [38, 7, "Near gale"], [46, 8, "Gale"], [54, 9, "Strong gale"],
  [63, 10, "Storm"], [72, 11, "Violent storm"], [Infinity, 12, "Hurricane force"],
]);
export function beaufort(mph) {
  for (const [top, n, name] of BEAUFORT) if (mph <= top) return { number: n, name };
  return { number: 12, name: "Hurricane force" };
}

/** The severe episodes: how often they may roll, how long they last, their winds. */
export const EPISODES = Object.freeze({
  thunderstorm: Object.freeze({ label: "Thunderstorm", minutes: [7, 14], wind: [18, 32], gust: [35, 55], precip: "rain", intensity: 1, sky: "storm" }),
  windstorm: Object.freeze({ label: "Windstorm", minutes: [5, 10], wind: [38, 52], gust: [55, 72], precip: null, intensity: 0, sky: "cloudy" }),
  hurricane: Object.freeze({ label: "Hurricane", minutes: [9, 15], wind: [78, 98], gust: [100, 125], precip: "rain", intensity: 1, sky: "storm" }),
  blizzard: Object.freeze({ label: "Blizzard", minutes: [6, 12], wind: [35, 48], gust: [50, 62], precip: "snow", intensity: 1, sky: "snow" }),
});

/** Enhanced Fujita ratings used here: share of spawned tornadoes, peak wind (mph), core radius (m). */
export const EF_SCALE = Object.freeze([
  Object.freeze({ ef: 0, share: 0.48, mph: 78, core: 9, damage: "light" }),
  Object.freeze({ ef: 1, share: 0.3, mph: 100, core: 14, damage: "moderate" }),
  Object.freeze({ ef: 2, share: 0.16, mph: 125, core: 21, damage: "considerable" }),
  Object.freeze({ ef: 3, share: 0.06, mph: 152, core: 30, damage: "severe" }),
]);

export const WEATHER_RULES = Object.freeze({
  rollEvery: [1500, 3000],          // seconds between severe-weather rolls (25-50 min of play)
  firstRollAfter: 420,              // the first roll comes after 7 minutes
  chance: Object.freeze({           // per roll, by what the sky is already doing (season multipliers below)
    thunderstorm: Object.freeze({ clear: 0.06, cloudy: 0.18, rain: 0.5, storm: 0.9, snow: 0, fog: 0.04, hail: 0.6 }),
    windstorm: Object.freeze({ clear: 0.08, cloudy: 0.12, rain: 0.06, storm: 0.02, snow: 0.05, fog: 0.02, hail: 0.02 }),
    hurricane: Object.freeze({ clear: 0.0, cloudy: 0.015, rain: 0.04, storm: 0.05, snow: 0, fog: 0, hail: 0 }),
    blizzard: Object.freeze({ clear: 0, cloudy: 0.02, rain: 0, storm: 0, snow: 0.42, fog: 0, hail: 0 }),
  }),
  season: Object.freeze({
    thunderstorm: Object.freeze({ spring: 1.2, summer: 1.4, autumn: 0.8, winter: 0.25 }),
    windstorm: Object.freeze({ spring: 1, summer: 0.6, autumn: 1.4, winter: 1.3 }),
    hurricane: Object.freeze({ spring: 0.2, summer: 1.3, autumn: 1.6, winter: 0 }),
    blizzard: Object.freeze({ spring: 0.3, summer: 0, autumn: 0.4, winter: 1.4 }),
  }),
  tornado: Object.freeze({ perStormMinute: 0.035, perHurricaneMinute: 0.05, spawnDistance: [260, 480], speed: [7, 13], life: [110, 220] }),
  lightning: Object.freeze({ meanGap: [5, 12], ground: 0.6, nearShare: 0.08, near: [35, 90], far: [120, 1100] }),
  earthquake: Object.freeze({ perHour: 0.12, bValue: 1, minMag: 3, maxMag: 6.6, distanceKm: [3, 45], aftershockHours: 1.2 }),
  ramp: 75,                         // seconds an episode takes to build and to die away
  baseWind: Object.freeze({ clear: 6, cloudy: 10, rain: 13, storm: 22, snow: 11, fog: 4, hail: 20 }),
  soundMps: 343,                    // the speed of sound: thunder arrives distance / 343 s after the flash
});

// ---- small deterministic RNG -------------------------------------------------------------------------------------
export function createRng(seed = 1) {
  let s = seed >>> 0 || 1;
  const next = () => { s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0; s ^= s >>> 13; s = Math.imul(s, 3266489909) >>> 0; return ((s ^ (s >>> 16)) >>> 0) / 4294967296; };
  return { next, range: (a, b) => a + (b - a) * next(), pick: (list) => list[Math.floor(next() * list.length)] };
}

/** A magnitude from the Gutenberg-Richter law (truncated): many small quakes, few large. */
export function gutenbergRichter(u, { bValue = 1, minMag = 3, maxMag = 6.6 } = {}) {
  const span = 1 - Math.pow(10, -bValue * (maxMag - minMag));
  return minMag - Math.log10(1 - u * span) / bValue;
}
/**
 * Felt shaking (0-1) for a magnitude at a distance (km): peak ground acceleration from a simple attenuation law
 * (log10 PGA[g] = 0.31 M - 1.34 log10(R + 10) - 0.82, roughly Campbell-type), mapped so ~0.4 g is violent.
 */
export function quakeShaking(mag, km) {
  const pga = Math.pow(10, 0.31 * mag - 1.34 * Math.log10(km + 10) - 0.82);
  return clamp(Math.sqrt(pga / 0.4));
}
/** Seconds of strong shaking for a magnitude (rupture duration grows ~ 10^(M/2)). */
export function quakeDuration(mag) { return clamp(Math.pow(10, 0.5 * mag - 1.6), 3, 60); }

/**
 * Rankine-type vortex wind of a tornado at a point (m/s, world x/z and up): solid rotation inside the core, falling as
 * r^-0.6 outside; inflow toward the core near the ground; updraft in the core.
 */
export function tornadoWindAt(t, x, z) {
  const dx = x - t.x, dz = z - t.z, r = Math.hypot(dx, dz) + 1e-6, R = t.core, vmax = t.mph * MPH * t.strength;
  const vt = r < R ? vmax * r / R : vmax * Math.pow(R / r, 0.6);
  const inflow = (r < R ? 0.15 : 0.38) * vt;
  const ux = dx / r, uz = dz / r;
  // anticlockwise from above (the Northern Hemisphere's usual cyclonic turn)
  return { x: -uz * vt - ux * inflow, z: ux * vt - uz * inflow, up: r < R * 1.4 ? vmax * 0.55 * (1 - r / (R * 1.4)) : 0, speed: vt, r };
}

function compassFrom(deg) {
  const names = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return names[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}
function parseCompass(dir) {
  const map = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 };
  if (typeof dir === "string" && dir.trim().toUpperCase() in map) return map[dir.trim().toUpperCase()];
  return Number.isFinite(dir) ? dir : null;
}
function parseMph(v) {
  if (Number.isFinite(v)) return v;
  if (typeof v === "string") { const n = v.match(/\d+(\.\d+)?/g); if (n) return Math.max(...n.map(Number)); }
  return null;
}

/**
 * The director. update(dt, env, player) -> state. env: the environment's getState() (weather, intensity, windMph,
 * windDir, seasonId); player: { x, z } (where strikes and tornadoes are placed). force(kind) starts an episode or
 * event now ("thunderstorm", "windstorm", "hurricane", "blizzard", "tornado", "earthquake", or "clear" to end them).
 */
export function createWeatherDirector({ seed = 20261206, rules = WEATHER_RULES } = {}) {
  const rng = createRng(seed);
  let time = 0, nextRoll = rules.firstRollAfter;
  let episode = null;             // { kind, start, end, wind, gust, turn }
  let tornado = null;             // { x, z, vx, vz, ef, mph, core, start, end, strength }
  let quake = null;               // { mag, km, start, pPhase, duration, shaking, aftershock }
  let quakeClock = 600 + rng.next() * 1800, lastMainShock = null;
  let lightningIn = 3;
  const strikes = [];            // strikes this frame (consumed by the renderer)
  const alerts = [];             // messages this frame
  const wind = { fromDeg: 225, mph: 8, gustMph: 10, gust: 0, dirX: 0, dirZ: 0, beaufort: 0, name: "Light breeze", compass: "SW" };
  let baseFrom = 225, gustPhase = rng.next() * 100;

  function startEpisode(kind) {
    const E = EPISODES[kind]; if (!E) return null;
    const minutes = rng.range(E.minutes[0], E.minutes[1]);
    episode = { kind, label: E.label, start: time, end: time + minutes * 60, wind: rng.range(E.wind[0], E.wind[1]), gust: rng.range(E.gust[0], E.gust[1]),
      turn: kind === "hurricane" ? (rng.next() < 0.5 ? -1 : 1) * rng.range(70, 130) : 0, precip: E.precip, sky: E.sky };
    alerts.push({ kind, text: kind === "hurricane" ? `Hurricane warning: sustained winds near ${Math.round(episode.wind)} mph` :
      kind === "windstorm" ? `High wind warning: gusts to ${Math.round(episode.gust)} mph` :
      kind === "blizzard" ? "Blizzard warning: heavy snow and whiteout" : "Severe thunderstorm warning" });
    return episode;
  }
  function startTornado(player, near = false) {
    let u = rng.next(), pick = EF_SCALE[0];
    for (const e of EF_SCALE) { if (u < e.share) { pick = e; break; } u -= e.share; }
    // Spawned upwind of the player and carried by the storm toward them, passing at some distance (or straight over).
    const from = (wind.fromDeg + rng.range(-35, 35)) * Math.PI / 180;
    const dist = near ? rng.range(110, 170) : rng.range(rules.tornado.spawnDistance[0], rules.tornado.spawnDistance[1]);
    const sx = player.x + Math.sin(from) * dist, sz = player.z + Math.cos(from) * dist; // upwind; north is +z (liveWind convention)
    const miss = (rng.next() < 0.25 ? 0 : rng.range(40, 160)) * (rng.next() < 0.5 ? -1 : 1);
    const tx = player.x + Math.cos(from) * miss, tz = player.z - Math.sin(from) * miss;
    const speed = rng.range(rules.tornado.speed[0], rules.tornado.speed[1]), l = Math.hypot(tx - sx, tz - sz) || 1;
    tornado = { x: sx, z: sz, vx: (tx - sx) / l * speed, vz: (tz - sz) / l * speed, ef: pick.ef, mph: pick.mph, core: pick.core, damage: pick.damage,
      start: time, end: time + rng.range(rules.tornado.life[0], rules.tornado.life[1]), strength: 0, wander: rng.next() * 10 };
    alerts.push({ kind: "tornado", text: `Tornado warning: an EF${pick.ef} tornado on the ground, ${Math.round(dist)} m away` });
    return tornado;
  }
  function startQuake(aftershockOf = null) {
    const Q = rules.earthquake;
    const mag = aftershockOf ? clamp(aftershockOf.mag - 1.2 - rng.next() * 1.3, 2.5, aftershockOf.mag - 0.5)
      : gutenbergRichter(rng.next(), { bValue: Q.bValue, minMag: Q.minMag, maxMag: Q.maxMag });
    const km = aftershockOf ? aftershockOf.km + rng.range(-3, 3) : rng.range(Q.distanceKm[0], Q.distanceKm[1]);
    const shaking = quakeShaking(mag, Math.max(1, km)), duration = quakeDuration(mag);
    const pLead = clamp(km * (1 / 3.5 - 1 / 6), 0.6, 6); // the P wave (~6 km/s) outruns the S wave (~3.5 km/s)
    quake = { mag, km, start: time, pLead, duration, shaking, end: time + pLead + duration + 4, aftershock: !!aftershockOf };
    if (!aftershockOf) lastMainShock = { mag, km, time };
    if (shaking > 0.08) alerts.push({ kind: "earthquake", text: `${aftershockOf ? "Aftershock" : "Earthquake"}: magnitude ${mag.toFixed(1)}, ${Math.round(km)} km away` });
    return quake;
  }

  function force(kind, player = { x: 0, z: 0 }) {
    if (kind === "clear") { episode = null; tornado = null; quake = null; return true; }
    if (kind === "tornado") { if (!episode || (episode.kind !== "thunderstorm" && episode.kind !== "hurricane")) startEpisode("thunderstorm"); startTornado(player, true); return true; }
    if (kind === "earthquake") { startQuake(); return true; }
    return !!startEpisode(kind);
  }

  function update(dt, env = {}, player = { x: 0, z: 0 }) {
    const step = clamp(Number(dt) || 0, 0, 0.25);
    time += step; strikes.length = 0;
    const sky = env.weather || "clear", season = env.seasonId || "summer";

    // Rolls for a severe episode.
    if (!episode && time >= nextRoll) {
      nextRoll = time + rng.range(rules.rollEvery[0], rules.rollEvery[1]);
      for (const kind of ["hurricane", "blizzard", "thunderstorm", "windstorm"]) {
        const p = (rules.chance[kind][sky] ?? 0) * (rules.season[kind][season] ?? 1);
        if (rng.next() < p) { startEpisode(kind); break; }
      }
    }
    if (episode && time >= episode.end) { alerts.push({ kind: "ended", text: `${episode.label} has passed` }); episode = null; }
    const ep = episode, rise = ep ? smooth(time - ep.start, 0, rules.ramp) * (1 - smooth(time - (ep.end - rules.ramp), 0, rules.ramp)) : 0;

    // Wind: the forecast's (or the sky's usual), then the episode's on top; gusts on incommensurate sines.
    const fromForecast = parseCompass(env.windDir), mphForecast = parseMph(env.windMph);
    if (fromForecast != null) baseFrom = fromForecast;
    let mph = mphForecast ?? rules.baseWind[sky] ?? 8, gustTop = mph * 1.45 + 3, from = baseFrom;
    if (ep) {
      mph = lerp(mph, ep.wind, rise); gustTop = lerp(gustTop, ep.gust, rise);
      if (ep.turn) from = baseFrom + ep.turn * clamp((time - ep.start) / (ep.end - ep.start)); // the hurricane's wind veers or backs as it passes
    }
    gustPhase += step;
    const raw = 0.5 + 0.5 * (Math.sin(gustPhase * 0.31 + 1.3) * 0.5 + Math.sin(gustPhase * 0.83 + 0.4) * 0.3 + Math.sin(gustPhase * 2.07) * 0.2);
    const gust = clamp(Math.pow(raw, 1.7) * 1.25);
    wind.mph = mph + (gustTop - mph) * gust * 0.85;
    wind.gustMph = gustTop; wind.gust = gust; wind.baseMph = mph;
    const swing = Math.sin(gustPhase * 0.17) * (4 + mph * 0.12); // the direction wanders a few degrees
    wind.fromDeg = ((from + swing) % 360 + 360) % 360;
    const rad = wind.fromDeg * Math.PI / 180;
    wind.dirX = -Math.sin(rad); wind.dirZ = -Math.cos(rad); // the way it blows toward (north +z)
    const b = beaufort(wind.mph); wind.beaufort = b.number; wind.name = b.name; wind.compass = compassFrom(wind.fromDeg);

    // Precipitation.
    let precip = null, intensity = 0;
    if (sky === "rain" || sky === "storm") { precip = "rain"; intensity = env.intensity ?? 1; }
    else if (sky === "snow") { precip = "snow"; intensity = env.intensity ?? 1; }
    else if (sky === "hail") { precip = "hail"; intensity = env.intensity ?? 1; }
    if (ep?.precip) { const want = ep.precip; if (!precip || precip === want) { precip = want; intensity = Math.max(intensity, rise * (ep.kind === "hurricane" ? 1 : 0.9)); } }
    const thunder = sky === "storm" || (ep && (ep.kind === "thunderstorm" || ep.kind === "hurricane") && rise > 0.35);

    // Lightning: strikes and in-cloud flashes, more often as the storm peaks; thunder after distance / 343 s.
    if (thunder) {
      lightningIn -= step;
      if (lightningIn <= 0) {
        const L = rules.lightning, strength = ep ? rise : (env.intensity ?? 1);
        lightningIn = rng.range(L.meanGap[0], L.meanGap[1]) / Math.max(0.35, strength);
        const near = rng.next() < L.nearShare, d = near ? rng.range(L.near[0], L.near[1]) : rng.range(L.far[0], L.far[1]), a = rng.next() * Math.PI * 2;
        const ground = rng.next() < L.ground;
        strikes.push({ x: player.x + Math.cos(a) * d, z: player.z + Math.sin(a) * d, distance: d, ground, thunderDelay: d / rules.soundMps,
          loudness: clamp(1.15 - Math.log10(d / 30) * 0.42), seed: Math.floor(rng.next() * 1e9) });
      }
    } else lightningIn = Math.max(lightningIn, 2);

    // Tornadoes: thunderstorms and hurricanes spawn them now and then.
    if (!tornado && ep && (ep.kind === "thunderstorm" || ep.kind === "hurricane") && rise > 0.6) {
      const perMin = ep.kind === "hurricane" ? rules.tornado.perHurricaneMinute : rules.tornado.perStormMinute;
      if (rng.next() < perMin * step / 60) startTornado(player);
    }
    if (tornado) {
      const t = tornado;
      t.wander += step;
      t.x += (t.vx + Math.sin(t.wander * 0.21) * 2.2) * step; t.z += (t.vz + Math.cos(t.wander * 0.17) * 2.2) * step;
      t.strength = smooth(time - t.start, 0, 18) * (1 - smooth(time - (t.end - 25), 0, 25));
      if (time >= t.end) { alerts.push({ kind: "ended", text: "The tornado has lifted" }); tornado = null; }
    }

    // Earthquakes: rare main shocks anywhere, aftershocks after a big one.
    quakeClock -= step;
    if (!quake && quakeClock <= 0) {
      quakeClock = rng.range(0.5, 1.5) * 3600 / Math.max(0.01, rules.earthquake.perHour);
      startQuake();
    }
    if (!quake && lastMainShock && lastMainShock.mag >= 4.5) {
      const hours = (time - lastMainShock.time) / 3600;
      if (hours < rules.earthquake.aftershockHours) {
        const rate = 0.9 * Math.pow(10, lastMainShock.mag - 5) / Math.pow(hours * 60 + 1, 1.1); // Omori-Utsu, per minute
        if (rng.next() < rate * step / 60) startQuake(lastMainShock);
      }
    }
    let shake = 0, quakePhase = null;
    if (quake) {
      const q = quake, since = time - q.start;
      if (since < q.pLead) { shake = q.shaking * 0.28 * smooth(since, 0, 0.4); quakePhase = "P"; }
      else if (since < q.pLead + q.duration) { const s = since - q.pLead; shake = q.shaking * smooth(s, 0, 1.2) * (0.75 + 0.25 * Math.sin(s * 3.1)); quakePhase = "S"; }
      else { shake = q.shaking * 0.4 * (1 - smooth(since - q.pLead - q.duration, 0, 4)); quakePhase = "coda"; }
      if (time >= q.end) quake = null;
    }

    // The tornado's own wind where the player stands.
    let local = null;
    if (tornado) {
      const tw = tornadoWindAt(tornado, player.x, player.z);
      local = { ...tw, mph: tw.speed / MPH };
    }
    return {
      time, sky, season,
      episode: ep ? { kind: ep.kind, label: ep.label, rise, remaining: ep.end - time, skyWeather: ep.sky } : null,
      precip, intensity: clamp(intensity), thunder,
      wind: { ...wind },
      strikes: strikes.slice(), alerts: alerts.splice(0, alerts.length), // alerts raised since the last frame (force() too)
      tornado: tornado ? { ...tornado, local } : null,
      quake: quake ? { mag: quake.mag, km: quake.km, phase: quakePhase, shake, aftershock: quake.aftershock } : null,
      shake,
    };
  }
  return { update, force, get time() { return time; } };
}
