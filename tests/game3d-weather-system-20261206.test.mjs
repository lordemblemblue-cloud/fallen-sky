// The weather (owner, 2026-12-06: realistic rain and snow, thunderstorms, wind storms and hurricanes with the trees
// showing the wind's direction and speed, tornadoes, and earthquakes).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import {
  BEAUFORT, EF_SCALE, beaufort, createWeatherDirector, gutenbergRichter, quakeDuration, quakeShaking, tornadoWindAt,
} from "../src/components/game3d/weather/severeWeather.mjs";
import { createWeatherSystem } from "../src/components/game3d/weather/weatherSystem.mjs";
import { floraOffset, floraSteadyLean, FLORA_PROFILES } from "../src/components/game3d/worlds/fallenSkyAtlas/landscaping/floraMotion.mjs";

const run = (director, seconds, env, player = { x: 0, z: 0 }, dt = 1 / 10) => {
  let st; const strikes = [], alerts = [];
  for (let t = 0; t < seconds; t += dt) { st = director.update(dt, env, player); strikes.push(...st.strikes); alerts.push(...st.alerts); }
  return { st, strikes, alerts };
};

test("Beaufort scale, Gutenberg-Richter magnitudes, felt shaking and quake durations", () => {
  assert.equal(beaufort(0.5).number, 0);
  assert.equal(beaufort(20).name, "Fresh breeze");
  assert.equal(beaufort(50).number, 9);
  assert.equal(beaufort(90).name, "Hurricane force");
  assert.equal(BEAUFORT.length, 13);
  // many small quakes, few large: with b = 1 about ten times as many M>=3 as M>=4
  let over4 = 0, over5 = 0; const n = 20000;
  for (let i = 0; i < n; i++) { const m = gutenbergRichter((i + 0.5) / n); if (m >= 4) over4++; if (m >= 5) over5++; }
  assert.ok(Math.abs(over4 / n - 0.1) < 0.02 && Math.abs(over5 / n - 0.01) < 0.005, `${over4}, ${over5}`);
  assert.ok(quakeShaking(6, 5) > quakeShaking(6, 40) && quakeShaking(6, 20) > quakeShaking(4, 20), "stronger near and for bigger quakes");
  assert.ok(quakeShaking(3, 40) < 0.15 && quakeShaking(6.5, 5) > 0.7);
  assert.ok(quakeDuration(6) > quakeDuration(4));
});

test("a tornado is a Rankine vortex: solid rotation in the core, falling off outside, with inflow and an updraft", () => {
  const t = { x: 0, z: 0, core: 20, mph: 125, strength: 1 };
  const at = (r) => tornadoWindAt(t, r, 0);
  assert.ok(at(10).speed < at(20).speed, "rising to the core's edge");
  assert.ok(at(60).speed < at(20).speed && at(200).speed < at(60).speed, "falling off outside");
  assert.ok(Math.abs(at(20).speed - 125 * 0.44704) < 0.01, "peak wind at the core's edge");
  assert.ok(at(60).x < 0, "the inflow draws toward the core");
  assert.ok(at(60).z > 0, "it turns anticlockwise seen from above");
  assert.ok(at(5).up > 0 && at(200).up === 0, "the core lifts");
  assert.ok(EF_SCALE.reduce((s, e) => s + e.share, 0) > 0.99);
});

test("the director: wind from the forecast, severe episodes with their winds, lightning with thunder at the speed of sound", () => {
  const d = createWeatherDirector({ seed: 7 });
  let { st } = run(d, 5, { weather: "clear", windMph: "5 to 10 mph", windDir: "NW", seasonId: "summer" });
  assert.ok(st.wind.mph > 6 && st.wind.mph < 20, `forecast wind ${st.wind.mph}`);
  assert.ok(Math.abs(((st.wind.fromDeg - 315 + 540) % 360) - 180) < 25, `from the north-west (${st.wind.fromDeg})`);
  assert.ok(st.wind.dirX > 0 && st.wind.dirZ < 0, "blowing toward the south-east");
  assert.equal(st.precip, null);
  // a hurricane: hurricane-force winds after it builds, rain, a dark sky; its wind turns as it passes
  d.force("hurricane");
  const early = run(d, 20, { weather: "clear", seasonId: "summer" }).st.wind.fromDeg;
  ({ st } = run(d, 200, { weather: "clear", seasonId: "summer" }));
  assert.equal(st.episode.kind, "hurricane");
  assert.ok(st.wind.mph > 70, `hurricane wind ${st.wind.mph}`);
  assert.equal(st.wind.beaufort, 12);
  assert.equal(st.precip, "rain");
  assert.equal(st.episode.skyWeather, "storm");
  assert.ok(Math.abs(((st.wind.fromDeg - early + 540) % 360) - 180) > 10, "the wind veers or backs");
  d.force("clear");
  // a thunderstorm: strikes, each with its thunder delay
  d.force("thunderstorm");
  const storm = run(d, 300, { weather: "rain", seasonId: "summer" });
  assert.ok(storm.strikes.length > 10, `strikes ${storm.strikes.length}`);
  for (const s of storm.strikes) assert.ok(Math.abs(s.thunderDelay - s.distance / 343) < 1e-9 && s.loudness >= 0 && s.loudness <= 1);
  assert.ok(storm.strikes.some((s) => s.ground) && storm.strikes.some((s) => !s.ground), "ground strikes and in-cloud flashes");
  assert.ok(storm.alerts.some((a) => /thunderstorm/i.test(a.text)));
  // a blizzard: snow and a gale
  d.force("clear"); d.force("blizzard");
  ({ st } = run(d, 150, { weather: "snow", seasonId: "winter" }));
  assert.equal(st.precip, "snow");
  assert.ok(st.wind.mph > 30, `blizzard wind ${st.wind.mph}`);
});

test("tornadoes travel with the storm and push the player; earthquakes shake in P then S waves and die away", () => {
  const d = createWeatherDirector({ seed: 11 });
  d.force("tornado", { x: 0, z: 0 });
  let st = d.update(0.1, { weather: "rain" }, { x: 0, z: 0 });
  assert.ok(st.tornado && st.tornado.ef >= 0 && st.tornado.core > 0);
  const start = { x: st.tornado.x, z: st.tornado.z };
  assert.ok(Math.hypot(start.x, start.z) > 100, "it touches down away from the player");
  ({ st } = run(d, 15, { weather: "rain" }));
  assert.ok(Math.hypot(st.tornado.x - start.x, st.tornado.z - start.z) > 60, "it travels");
  assert.ok(st.tornado.strength > 0.5 && st.tornado.local.mph > 0);
  d.force("clear"); d.force("earthquake");
  const phases = new Set(); let peak = 0;
  for (let t = 0; t < 90; t += 0.1) { st = d.update(0.1, { weather: "clear" }); if (st.quake) { phases.add(st.quake.phase); peak = Math.max(peak, st.shake); } }
  assert.ok(phases.has("P") && phases.has("S"), [...phases].join());
  assert.ok(peak > 0, "it shakes");
  assert.equal(st.quake, null, "and stops");
});

test("plants lean downwind and harder the faster it blows; an earthquake makes them tremble", () => {
  assert.equal(floraSteadyLean(5), 0);
  assert.ok(floraSteadyLean(40) > 1.5 && floraSteadyLean(90) > floraSteadyLean(60) && floraSteadyLean(60) > floraSteadyLean(40));
  const W = { x: 0, y: 6, z: 0 }, R = { x: 0, y: 0, z: 0 };
  const lean = (mph) => floraOffset(W, R, { wind: { time: 0.7, dirX: 1, dirZ: 0, strength: 1, gust: 0.3, sheet: 0, lean: floraSteadyLean(mph) }, profile: FLORA_PROFILES.tree });
  assert.ok(lean(80).x > lean(30).x && lean(30).x > lean(8).x - 0.05, "a tree bends further in a stronger wind");
  assert.ok(lean(80).x > 1, `a hurricane bends a 6 m tree top a metre or more (${lean(80).x.toFixed(2)} m)`);
  const src = readFileSync(new URL("../src/components/game3d/worlds/fallenSkyAtlas/landscaping/floraMotion.mjs", import.meta.url), "utf8");
  assert.match(src, /uniform float uFloraLean;/, "the classic shader reads the lean");
  assert.match(src, /uniformOf\(u\.uFloraLean, "float"\)/, "the WebGPU node graph reads the lean");
  assert.match(src, /setWeather/, "the weather system feeds the plants");
});

test("the weather system draws rain, snow, lightning, a tornado and quake dust, and holds on to the player", () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0); camera.updateMatrixWorld();
  const flashes = []; const skies = [];
  const env = { setSevereSky: (k) => skies.push(k), triggerLightningFlash: (f) => flashes.push(f) };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const ws = createWeatherSystem(THREE, { scene, camera, env, groundAt: () => 0, terrainMaterial: mat, audio: false, seed: 99 });
  const mesh = (name) => ws.root.getObjectByName(name);
  let st = ws.update(1 / 30, { weather: "rain", intensity: 1 }, { x: 0, z: 0 });
  assert.equal(st.precip, "rain");
  assert.ok(mesh("weather-rain").count > 1000, "rain streaks");
  for (let i = 0; i < 300; i++) ws.update(1 / 30, { weather: "rain", intensity: 1 }, { x: 0, z: 0 });
  assert.ok(mesh("weather-splashes").count > 0, "splashes where the drops land");
  assert.ok(mat.roughness < 0.8, "the ground is wet and glossy");
  ws.update(1 / 30, { weather: "snow", intensity: 1 }, { x: 0, z: 0 });
  assert.equal(mesh("weather-rain").count, 0);
  assert.ok(mesh("weather-snow").count > 1000, "snowflakes");
  ws.force("tornado", { x: 0, z: 0 });
  for (let i = 0; i < 1800; i++) st = ws.update(1 / 30, { weather: "rain", intensity: 1 }, { x: 0, z: 0 });
  assert.ok(skies.includes("storm"), "the storm darkens the sky");
  assert.ok(flashes.some((f) => f > 0.2), "lightning lights the sky");
  if (st.tornado) {
    assert.equal(mesh("weather-tornado").visible, true);
    assert.ok(mesh("weather-tornado-dust").count > 0 && mesh("weather-tornado-debris").count > 0);
    // standing in its winds, the player is pushed
    const player = { position: new THREE.Vector3(st.tornado.x + st.tornado.core * 2, 0, st.tornado.z) }, before = player.position.clone();
    const hold = ws.playerEffect(1 / 30, player, 0);
    assert.ok(player.position.distanceTo(before) > 0.001 && hold.shake > 0, "the tornado pushes and shakes the player");
    assert.equal(hold.lockMovement, false);
  }
  const fw = ws.floraWeather();
  assert.ok(fw.windMph > 0 && Number.isFinite(fw.windDirectionDeg));
  ws.force("clear"); ws.force("earthquake");
  let shook = 0;
  for (let i = 0; i < 400; i++) { st = ws.update(1 / 30, { weather: "clear" }, { x: 0, z: 0 }); shook = Math.max(shook, st.shake); }
  assert.ok(shook > 0);
  ws.dispose();
  assert.equal(mat.roughness, 0.95, "dispose gives the ground its look back");
  assert.equal(scene.getObjectByName("weather"), undefined);
});

test("the game uses the weather system on the atlas and the sky lets it draw the weather", () => {
  const game = readFileSync(new URL("../src/components/game3d/GameWorld3D.jsx", import.meta.url), "utf8");
  assert.match(game, /createWeatherSystem\(THREE,\{scene,camera,env:envSystem/);
  assert.match(game, /worldWeather\.playerEffect\(dt, ctx\.player, ctx\.groundY\)/);
  assert.match(game, /floraMotion\?\.setWeather\?\.\(worldWeather\.floraWeather\(\)\)/);
  const env = readFileSync(new URL("../src/components/game3d/WorldEnvironmentSystem.js", import.meta.url), "utf8");
  for (const api of ["setExternalWeather", "setSevereSky", "triggerLightningFlash"]) assert.match(env, new RegExp(`const ${api} = `));
  assert.match(env, /const weather = state\.severeSky \|\| state\.currentWeather;/);
});
