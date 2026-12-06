import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument } from "../canvasStub.mjs";
import { buildOwnerAtlasWorld } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasWorld.mjs";
import {
  PAGE_DEFAULTS, PAGE_LAYERS, SAND_WEATHER, STORM_CLEARING, STORM_PLACEMENT, STORM_PRESETS, STORM_SCHEDULES,
} from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormPresets.mjs";
import {
  createBiomeMap, depthInside, isSandGround, isSnowGround, nearCameraThinning, nextSandstormIn, sandstormAt,
  sandstormInSlot, stormCycleSeconds, stormPhaseAt, stormTarget, stormTimeFor,
} from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormLogic.mjs";
import { STORM_BODY, createAtlasStormRuntime } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormRuntime.mjs";

// One build of the owner's atlas for the file.
const world = buildOwnerAtlasWorld(THREE, { document: atlasCanvasDocument });
const heightAt = (x, z) => world.getTerrainHeight(x, z);
const sandMap = createBiomeMap("sand", heightAt);
const snowMap = createBiomeMap("snow", heightAt);
const MAP = Object.fromEntries(world.MAPS_DATA.map((m) => [m.code, m]));
const seeded = (seed = 7) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
// The sandstorm runs on real time and the world clock: a fixed moment keeps the tests repeatable.
const BASE = Date.UTC(2026, 11, 5, 12, 0, 0);
const firstWhere = (from, wanted, env = {}) => { for (let t = from; ; t += 10000) if (wanted(sandstormAt(t, env))) return t; };
const CALM_NOW = firstWhere(BASE, (p) => !p.active);

test("the page's four presets, layer counts and sliders are ported as written", () => {
  assert.deepEqual(Object.keys(STORM_PRESETS), ["sahara", "haboob", "blizzard", "frost"]);
  assert.deepEqual(Object.values(STORM_PRESETS).map((p) => p.mode), ["sand", "sand", "snow", "snow"]);
  assert.deepEqual(STORM_PRESETS.sahara.smokeColors, ["#e6b472", "#d4954c", "#c27e38", "#f0ca92", "#b56e2b"]);
  assert.equal(STORM_PRESETS.frost.grainSolidHex, "#e0f2fe");
  assert.equal(PAGE_LAYERS.SMOKE_PUFF_COUNT, 240);
  assert.equal(PAGE_LAYERS.MOTE_COUNT, 4200);
  assert.equal(PAGE_LAYERS.GRAIN_COUNT, 950);
  assert.deepEqual(PAGE_DEFAULTS, { density: 0.8, wind: 0.68, turbulence: 0.6 });
  assert.deepEqual(STORM_SCHEDULES.sand.presets, ["sahara", "haboob"]);
  assert.deepEqual(STORM_SCHEDULES.snow.presets, ["blizzard", "frost"]);
});

test("the winter storm keeps its cycle: calm, rolls in, peaks, blows over, and comes again", () => {
  const s = STORM_SCHEDULES.snow;
  const cycle = stormCycleSeconds(s);
  assert.equal(cycle, s.calm + s.rollIn + s.peak + s.blowOver);
  assert.equal(stormPhaseAt(0, s).phase, "calm");
  assert.equal(stormPhaseAt(239, s).intensity, 0);
  assert.equal(stormPhaseAt(241, s).phase, "rollIn");
  let last = -1;
  for (let t = 240; t <= 240 + s.rollIn; t += 1) {
    const p = stormPhaseAt(t, s);
    assert.ok(p.intensity >= last, "intensity only rises while it rolls in");
    assert.ok(p.travel <= 0 && p.travel >= -1, "still upwind while rolling in");
    last = p.intensity;
  }
  const peak = stormPhaseAt(stormTimeFor("peak", s, { into: 10 }), s);
  assert.deepEqual([peak.phase, peak.intensity, peak.travel], ["peak", 1, 0]);
  const going = stormPhaseAt(stormTimeFor("blowOver", s, { into: s.blowOver / 2 }), s);
  assert.equal(going.phase, "blowOver");
  assert.ok(going.intensity > 0 && going.intensity < 1 && going.travel > 0);
  assert.equal(stormPhaseAt(stormTimeFor("calm", s, { cycleIndex: 1, into: 5 }), s).intensity, 0);
  assert.equal(stormPhaseAt(stormTimeFor("peak", s, { cycleIndex: 0 }), s).preset, "blizzard");
  assert.equal(stormPhaseAt(stormTimeFor("peak", s, { cycleIndex: 1 }), s).preset, "frost");
});

// Owner 2026-12-05: "it shouldn't always be there. It should go away and only appear every so often. It should be
// rare. Kind of like how we got a time and date and a night cycle and a season cycle. It could rain."
const DAY = 86400000;
/** Every sandstorm over `days` days from BASE, with a world clock that runs with real time (hour 0 at BASE). */
function sandstormsOver(days, seasonId, { hourAtBase = 0 } = {}) {
  const storms = [];
  let active = 0, inStorm = null;
  for (let t = BASE; t < BASE + days * DAY; t += 10000) {
    const env = { seasonId, time: (hourAtBase + (t - BASE) / 3600000) % 24 };
    const p = sandstormAt(t, env);
    if (p.active) { active += 10; if (!inStorm) storms.push(inStorm = { start: t, end: t, hour: env.time }); else inStorm.end = t; }
    else inStorm = null;
  }
  return { storms, activeShare: active / (days * 86400) };
}

test("the sandstorm is weather: rare, a few minutes long, never back to back, most in the windy seasons and afternoons", () => {
  assert.equal(STORM_SCHEDULES.sand.weather, "sand");
  assert.deepEqual(STORM_SCHEDULES.sand.presets, ["sahara", "haboob"]);
  const year = {};
  for (const season of ["spring", "summer", "autumn", "winter"]) {
    const { storms, activeShare } = sandstormsOver(20, season);
    year[season] = storms.length / 20;
    // a few percent of the time, not a third of it (the old cycle blew 2 min 10 s of every 6 min 10 s)
    assert.ok(activeShare > 0.005 && activeShare < 0.06, `${season}: storm ${(activeShare * 100).toFixed(1)} % of the time`);
    for (let i = 0; i < storms.length; i++) {
      const length = (storms[i].end - storms[i].start) / 1000;
      assert.ok(length >= 140 && length <= 250, `${season}: a storm of ${length} s (160-250 s, sampled every 10 s)`);
      if (i) assert.ok((storms[i].start - storms[i - 1].end) / 60000 > 25, `${season}: storms ${((storms[i].start - storms[i - 1].end) / 60000).toFixed(0)} min apart`);
    }
  }
  assert.ok(year.spring > year.winter * 1.4 && year.summer > year.winter * 1.4, JSON.stringify(year));
  // every day sees some, but not many: about one every few hours of play
  for (const [season, perDay] of Object.entries(year)) assert.ok(perDay >= 2 && perDay <= 12, `${season}: ${perDay} storms a day`);
  // afternoons blow more than nights
  const { storms } = sandstormsOver(40, "summer");
  const afternoon = storms.filter((s) => s.hour >= 13 && s.hour < 19).length / 6;
  const night = storms.filter((s) => s.hour < 6).length / 6;
  assert.ok(afternoon > night * 2.5, `per hour: afternoon ${afternoon}, night ${night}`);
});

test("the sandstorm rolls in, peaks and blows over inside its slot, the same for everyone and after a reload", () => {
  const stormy = firstWhere(BASE, (p) => p.phase === "rollIn", { seasonId: "spring", time: 15 });
  const p0 = sandstormAt(stormy, { seasonId: "spring", time: 15 });
  const slotStorm = sandstormInSlot(p0.cycleIndex, 15 - ((stormy / 1000) % (SAND_WEATHER.SLOT_MINUTES * 60)) / 3600, "spring");
  assert.ok(slotStorm && slotStorm.start + slotStorm.rollIn + slotStorm.peak + slotStorm.blowOver <= SAND_WEATHER.SLOT_MINUTES * 60);
  let last = -1, t = stormy;
  for (; sandstormAt(t, { seasonId: "spring", time: 15 + (t - stormy) / 3600000 }).phase === "rollIn"; t += 1000) {
    const p = sandstormAt(t, { seasonId: "spring", time: 15 + (t - stormy) / 3600000 });
    assert.ok(p.intensity >= last && p.travel <= 0); last = p.intensity;
  }
  const peak = sandstormAt(t + 5000, { seasonId: "spring", time: 15 + (t + 5000 - stormy) / 3600000 });
  assert.deepEqual([peak.phase, peak.intensity, peak.travel], ["peak", 1, 0]);
  assert.ok(["sahara", "haboob"].includes(peak.preset));
  // a clock nudged by a paused tab (or a reload that reads it again) gets the same storm
  for (const nudge of [-20, 20]) {
    const p = sandstormAt(t + 5000, { seasonId: "spring", time: 15 + (t + 5000 - stormy + nudge * 1000) / 3600000 });
    assert.deepEqual([p.phase, p.preset, p.cycleIndex], [peak.phase, peak.preset, peak.cycleIndex]);
  }
  // the next storm is announced for the debug hook: 0 while one blows, some minutes away otherwise
  assert.equal(nextSandstormIn(t + 5000, { seasonId: "spring", time: 15 }), 0);
  const calmNext = nextSandstormIn(CALM_NOW, {});
  assert.ok(calmNext > 0 && calmNext < 48 * 3600);
});

test("biome gating: sand is the atlas's painted desert, snow its painted snow", () => {
  for (const code of ["MAP37", "MAP40"]) assert.ok(sandMap.contains(MAP[code].x, MAP[code].z), `${code} is desert`);
  assert.ok(snowMap.contains(MAP.MAP38.x, MAP.MAP38.z), "MAP38 Snow Ridge is snow");
  for (const code of ["MAP05", "MAP38"]) assert.ok(!sandMap.contains(MAP[code].x, MAP[code].z), `${code} is not desert`);
  for (const code of ["MAP05", "MAP37", "MAP40"]) assert.ok(!snowMap.contains(MAP[code].x, MAP[code].z), `${code} is not snow`);
  // the page's own colour rules
  assert.ok(isSandGround(600, -400, 8) && !isSandGround(600, -400, 0.1) && !isSandGround(300, -400, 8));
  assert.ok(isSnowGround(-500, 700, 40) && isSnowGround(0, 800, 60) && !isSnowGround(0, 800, 30));
  assert.ok(sandMap.cellCount > 1000 && snowMap.cellCount > 1000);
});

test("a storm follows the player on its ground and stands beyond the edge otherwise", () => {
  const box = { halfX: STORM_BODY.halfX, halfZ: STORM_BODY.halfZ };
  const inDesert = { x: MAP.MAP37.x, z: MAP.MAP37.z };
  const t = stormTarget(sandMap, inDesert, box);
  assert.deepEqual([t.x, t.z, t.followsPlayer], [inDesert.x, inDesert.z, true]);
  for (const outside of [{ x: 0, z: -14 }, { x: 250, z: -300 }, { x: 300, z: -80 }]) {
    assert.ok(!sandMap.contains(outside.x, outside.z));
    const o = stormTarget(sandMap, outside, box);
    assert.equal(o.followsPlayer, false);
    assert.ok(depthInside(outside, o, box) < 0, "the player outside the desert is outside the storm body");
    const edge = sandMap.nearest(outside.x, outside.z);
    assert.ok(Math.abs(depthInside(edge, o, box)) < 1, "the body's near face stands on the desert's edge");
  }
});

test("near-camera thinning: see-through near the player inside, a whole wall from outside", () => {
  const c = STORM_CLEARING;
  assert.ok(Math.abs(nearCameraThinning(0, 1) - c.FLOOR) < 1e-9);
  assert.ok(Math.abs(nearCameraThinning(c.CLEAR_RADIUS, 1) - c.FLOOR) < 1e-9);
  assert.equal(nearCameraThinning(c.CLEAR_RADIUS + c.FADE, 1), 1);
  assert.equal(nearCameraThinning(200, 1), 1);
  let last = 0;
  for (let d = 0; d < 60; d += 2) { const k = nearCameraThinning(d, 1); assert.ok(k >= last); last = k; }
  for (const d of [0, 5, 20, 80]) assert.equal(nearCameraThinning(d, 0), 1, "outside the storm nothing thins");
  assert.ok(nearCameraThinning(0, 0.5) > c.FLOOR && nearCameraThinning(0, 0.5) < 1);
});

function makeRuntime({ now = () => CALM_NOW, environment } = {}) {
  const scene = new THREE.Scene();
  const runtime = createAtlasStormRuntime(THREE, scene, world, { document: atlasCanvasDocument, random: seeded(), now, environment });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  const at = (x, z) => {
    const player = { x, y: heightAt(x, z), z };
    camera.position.set(x, player.y + 3, z + 6);
    camera.lookAt(x, player.y + 1.5, z);
    camera.updateMatrixWorld(true);
    return player;
  };
  return { scene, runtime, camera, at };
}

test("runtime: calm at the start, a sandstorm on the player in the desert, thin near them, whole far off", () => {
  const { scene, runtime, camera, at } = makeRuntime();
  const player = at(MAP.MAP37.x, MAP.MAP37.z);
  runtime.update(1 / 60, camera, player);
  assert.equal(runtime.state().sand.visible, false, "no storm in the calm");
  runtime.force("sand", { preset: "haboob" });
  for (let i = 0; i < 30; i++) runtime.update(1 / 30, camera, player);
  const st = runtime.state().sand;
  assert.deepEqual([st.phase, st.preset, st.visible, st.followsPlayer], ["peak", "haboob", true, true]);
  assert.equal(st.inside, 1);
  assert.equal(runtime.state().snow.visible, false, "no snow over the desert");
  const storm = runtime.storms.sand;
  const near = [], far = [];
  for (const p of storm.puffs) {
    const d = Math.min(Math.hypot(p.wx - camera.position.x, p.wy - camera.position.y, p.wz - camera.position.z), Math.hypot(p.wx - player.x, p.wy - player.y, p.wz - player.z)) - p.scaleY * STORM_CLEARING.PUFF_REACH;
    (d < STORM_CLEARING.CLEAR_RADIUS - 2 ? near : d > STORM_CLEARING.CLEAR_RADIUS + STORM_CLEARING.FADE + 2 ? far : []).push(p.alpha / p.baseOpacity);
  }
  assert.ok(near.length > 0 && far.length > 0);
  assert.ok(Math.max(...near) <= Math.min(...far) * STORM_CLEARING.FLOOR + 1e-9, "puffs by the player are thinned to a see-through veil");
  // the haboob's colours are on the puffs, the grains are tetrahedra (sand)
  const colour = new THREE.Color();
  storm.smokeMeshes[0].mesh.getColorAt(0, colour);
  const haboob = STORM_PRESETS.haboob.smokeColors.map((h) => new THREE.Color(h).getHex());
  assert.ok(haboob.includes(colour.getHex()));
  assert.equal(storm.grainMesh.geometry.type, "TetrahedronGeometry");
  assert.equal(runtime.storms.snow.grainMesh.geometry.type, "OctahedronGeometry");
  // nothing in it is ground or a wall, and its cost is five draws per storm
  const meshes = [];
  storm.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 5);
  assert.ok(meshes.every((m) => m.userData.role === "weather" && m.material.depthWrite === false));
  const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * m.count, 0);
  assert.ok(tris < 15000, `storm triangles ${tris}`);
  runtime.dispose();
  assert.equal(scene.children.length, 0);
});

test("runtime: from outside the desert the storm is a whole wall beyond the edge", () => {
  const { runtime, camera, at } = makeRuntime();
  const edge = sandMap.nearest(300, -80);
  const player = at(edge.x - 30, edge.z + 30);
  assert.ok(!sandMap.contains(player.x, player.z));
  runtime.force("sand");
  for (let i = 0; i < 10; i++) runtime.update(1 / 30, camera, player);
  const st = runtime.state().sand;
  assert.equal(st.visible, true);
  assert.equal(st.followsPlayer, false);
  assert.equal(st.inside, 0);
  assert.ok(st.depth < 0, "the player stands outside the body");
  const storm = runtime.storms.sand;
  const pageAlpha = (0.35 + PAGE_DEFAULTS.density * 0.95) * STORM_PLACEMENT.SMOKE_OPACITY_GAIN;
  for (const p of storm.puffs) assert.ok(Math.abs(p.alpha - p.baseOpacity * pageAlpha) < 1e-9, "no puff thinned");
  runtime.dispose();
});

test("runtime: the winter storm blows on the snow ridge and rolls in from upwind", () => {
  const { runtime, camera, at } = makeRuntime();
  const player = at(MAP.MAP38.x, MAP.MAP38.z);
  runtime.force("snow", { preset: "frost", phase: "rollIn", into: 2 });
  runtime.update(1 / 30, camera, player);
  const st = runtime.state().snow;
  assert.deepEqual([st.phase, st.preset, st.visible, st.followsPlayer], ["rollIn", "frost", true, true]);
  assert.ok(st.body.x < player.x - STORM_BODY.halfX, "still a body length upwind of the player");
  assert.ok(st.inside === 0);
  runtime.force("snow", { phase: "peak" });
  for (let i = 0; i < 10; i++) runtime.update(1 / 30, camera, player);
  assert.equal(runtime.state().snow.inside, 1);
  assert.equal(runtime.storms.snow.grainMesh.geometry.type, "OctahedronGeometry");
  runtime.dispose();
});

test("runtime: the sandstorm comes and goes with the world clock, and the rain lays it", () => {
  const env = { seasonId: "summer", time: 14, weather: "clear" };
  const peakAt = firstWhere(BASE, (p) => p.phase === "peak", env);
  let nowMs = CALM_NOW;
  const { runtime, camera, at } = makeRuntime({ now: () => nowMs, environment: { getState: () => env } });
  const player = at(MAP.MAP37.x, MAP.MAP37.z);
  for (let i = 0; i < 10; i++) runtime.update(1 / 30, camera, player);
  assert.equal(runtime.state().sand.visible, false, "calm between storms");
  assert.ok(runtime.state().sand.nextInSeconds > 0);
  nowMs = peakAt;
  for (let i = 0; i < 10; i++) runtime.update(1 / 30, camera, player);
  assert.deepEqual([runtime.state().sand.phase, runtime.state().sand.visible], ["peak", true]);
  // rain starts: the storm dies down over WET_FADE seconds (the world's weather is read once a second)
  env.weather = "rain";
  const steps = Math.ceil((SAND_WEATHER.WET_FADE + 2) * 10);
  for (let i = 0; i < steps; i++) runtime.update(0.1, camera, player);
  assert.equal(runtime.state().sand.visible, false, "no sandstorm in the rain");
  assert.equal(runtime.state().sand.dry, 0);
  env.weather = "clear";
  for (let i = 0; i < 40; i++) runtime.update(0.1, camera, player);
  assert.ok(runtime.state().sand.dry > 0.2, "the sand dries again");
  // a forced storm (debug hook) blows once, then the weather has the desert again
  nowMs = CALM_NOW;
  runtime.force("sand", { preset: "sahara", phase: "blowOver", into: SAND_WEATHER.BLOW_OVER - 1 });
  runtime.update(1 / 30, camera, player);
  assert.equal(runtime.state().sand.phase, "blowOver");
  for (let i = 0; i < 30; i++) runtime.update(0.1, camera, player);
  assert.equal(runtime.state().sand.visible, false, "blown over, calm again");
  runtime.dispose();
});
