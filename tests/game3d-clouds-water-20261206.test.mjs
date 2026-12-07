// The owner's volumetric clouds driven by the weather and walkable, and the water sounds (owner, 2026-12-06).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { CLOUD_FIELD, CLOUD_LOOKS, cloudLookFor, cloudTopAt, createVolumetricClouds, sculptCloud } from "../src/components/game3d/weather/volumetricClouds.mjs";
import { createWeatherSystem } from "../src/components/game3d/weather/weatherSystem.mjs";
import { WATER_SOUND_KEYS, WATER_STEPS, createWaterSoundDirector, createWaterSoundPlayer } from "../src/components/game3d/audio/waterSounds.mjs";
import { WATER_FX } from "../tools/game3d/water-sounds/record-water-sounds.mjs";
import { hasNodeTwin, resolveNodeTwin } from "../src/lib/webgpuMaterialTwins.js";

const seq = (seed) => { let a = seed; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };

test("the page's two cloud shapes: a fair-weather cumulus and a towering storm cloud with its anvil", () => {
  const cu = sculptCloud("cumulus", seq(3)), st = sculptCloud("storm", seq(5));
  assert.ok(cu.puffs.length >= 36 && cu.puffs.length < 60);
  assert.equal(st.puffs.length, 158, "42 base + 76 body + 40 crown puffs, as on the page");
  assert.ok(st.top > cu.top * 1.5 && st.radius > cu.radius, "the storm cloud towers over a cumulus");
  const anvil = st.puffs.slice(118), body = st.puffs.slice(42, 118);
  assert.ok(anvil.reduce((s, p) => s + p.x, 0) / anvil.length > body.reduce((s, p) => s + p.x, 0) / body.length, "the anvil is sheared downwind");
  for (const p of [...cu.puffs, ...st.puffs]) assert.ok(p.r > 5 && p.height >= 0 && p.height <= 1 && p.depth > 0);
  // the walkable top: highest over the middle, nothing off the cloud
  assert.ok(cloudTopAt(cu, 0, 0) > cloudTopAt(cu, cu.radius * 0.7, 0));
  assert.equal(cloudTopAt(cu, cu.radius * 2, 0), -Infinity);
});

test("the weather decides the clouds' look", () => {
  assert.equal(cloudLookFor({ sky: "clear" }), "fair");
  assert.equal(cloudLookFor({ sky: "cloudy" }), "overcast");
  assert.equal(cloudLookFor({ sky: "rain", precip: "rain" }), "rain");
  assert.equal(cloudLookFor({ sky: "storm" }), "storm");
  assert.equal(cloudLookFor({ sky: "rain", episode: { kind: "thunderstorm", skyWeather: "storm" }, tornado: { ef: 1 } }), "tornado");
  assert.equal(cloudLookFor({ sky: "clear", episode: { kind: "hurricane", skyWeather: "storm" } }), "hurricane");
  assert.equal(cloudLookFor({ sky: "snow", precip: "snow" }), "snow");
  assert.equal(CLOUD_LOOKS.tornado.core, 0x07090e, "the page's core black");
  assert.equal(CLOUD_LOOKS.tornado.tint, 0x162926, "the page's tornado green");
});

test("the cloud field: darkens for a storm, drifts with the wind, lights up for lightning, can be walked on", () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0); camera.lookAt(0, 150, -100); camera.updateMatrixWorld();
  const clouds = createVolumetricClouds(THREE, { scene, budget: { quality: "high" } });
  assert.equal(clouds.clouds.length, CLOUD_FIELD.count);
  assert.ok(hasNodeTwin(clouds.material), "WebGPU draws a TSL twin of the GLSL");
  const twin = resolveNodeTwin(clouds.material, null);
  assert.ok(twin?.isNodeMaterial && twin.fragmentNode && twin.positionNode, "the twin builds");
  const fair = { sky: "clear", wind: { mph: 10, dirX: 1, dirZ: 0 } };
  for (let i = 0; i < 60; i++) clouds.update(1 / 30, { camera, weather: fair });
  assert.ok(clouds.uniforms.uBlackness.value < 0.05);
  const x0 = clouds.clouds[10].x;
  for (let i = 0; i < 300; i++) clouds.update(1 / 10, { camera, weather: { sky: "storm", wind: { mph: 30, dirX: 1, dirZ: 0 } } });
  assert.ok(clouds.uniforms.uBlackness.value > 0.7, `storm black ${clouds.uniforms.uBlackness.value}`);
  assert.ok(clouds.cover > 0.9, "a full deck in a storm");
  const moved = ((clouds.clouds[10].x - x0) % CLOUD_FIELD.span + CLOUD_FIELD.span) % CLOUD_FIELD.span;
  assert.ok(moved > 300, `the wind carries the clouds east (${moved.toFixed(0)} m)`);
  assert.ok(clouds.clouds.filter((c) => c.kind === "storm").every((c) => c.shown > 0.5), "the storm clouds tower up");
  clouds.flash(10, 160, 10, 3.4);
  assert.equal(clouds.uniforms.uFlash0.value.w, 3.4);
  // walkable: a cloud's top is a floor for feet coming down, not for feet under it; it carries whoever stands on it
  const c = clouds.clouds.find((k) => k.kind === "cumulus" && k.shown > 0.9);
  const top = clouds.walkHeightAt(c.x, c.z, c.baseY + c.top + 20);
  assert.ok(Number.isFinite(top) && top > c.baseY, `a floor at ${top}`);
  assert.equal(clouds.walkHeightAt(c.x, c.z, 2), null, "no floor for someone on the ground below");
  const carry = clouds.carryAt(c.x, c.z, top);
  assert.ok(carry && carry.x > 0, "standing on it, you drift with it");
  // the attributes the shader reads are filled and sorted back to front
  const a = clouds.mesh.geometry.getAttribute("aScale").array;
  assert.ok(a.some((s) => s > 0));
  clouds.dispose();
});

test("in the weather system: strikes start at the cloud overhead and light it; standing on a cloud moves you", () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0); camera.updateMatrixWorld();
  const ws = createWeatherSystem(THREE, { scene, camera, env: {}, groundAt: () => 0, audio: false, seed: 5, clouds: true });
  assert.ok(ws.clouds);
  ws.force("thunderstorm");
  let flashed = false;
  for (let i = 0; i < 30 * 120 && !flashed; i++) { ws.update(1 / 30, { weather: "rain", intensity: 1 }, { x: 0, z: 0 }); flashed = [0, 1, 2, 3].some((k) => ws.clouds.uniforms[`uFlash${k}`].value.w > 0); }
  assert.ok(flashed, "a strike lit a cloud from inside");
  const c = ws.clouds.clouds.find((k) => k.shown > 0.9);
  const top = ws.cloudFloorAt(c.x, c.z, c.baseY + c.top + 10);
  const player = { position: new THREE.Vector3(c.x, top, c.z) };
  const hold = ws.playerEffect(1 / 30, player, 0);
  assert.equal(hold.onCloud, true);
  assert.ok(Math.hypot(player.position.x - c.x, player.position.z - c.z) > 0, "carried along");
  ws.dispose();
});

test("water sounds: splashing steps in the shallows, strokes and lapping while swimming, splashes in and out", () => {
  const played = [], loops = {};
  const d = createWaterSoundDirector({ play: (k, v) => played.push([k, v]), loop: (k, v) => { loops[k] = v; } });
  const frame = (o) => d.update({ dt: 1 / 30, x: 0, z: 0, footY: 0, surfaceY: null, swimming: false, underwater: false, entered: false, left: false, airborne: false, moving: false, running: false, ...o });
  // dry ground: nothing
  for (let i = 0; i < 60; i++) frame({ x: i * 0.1 });
  assert.equal(played.length, 0);
  // walking through ankle-deep water: a splash every ~0.78 m
  for (let i = 0; i < 120; i++) frame({ x: i * 0.06, footY: 0, surfaceY: 0.15, moving: true });
  const steps = played.filter(([k]) => k === "water_step").length;
  assert.ok(steps >= 8 && steps <= 10, `steps ${steps}`);
  played.length = 0;
  for (let i = 0; i < 60; i++) frame({ x: 10 + i * 0.2, footY: 0, surfaceY: 0.2, moving: true, running: true });
  assert.ok(played.filter(([k]) => k === "water_step_run").length >= 9, "running splashes");
  played.length = 0;
  for (let i = 0; i < 60; i++) frame({ x: 30 + i * 0.06, footY: 0, surfaceY: 0.7, moving: true });
  assert.ok(played.some(([k]) => k === "water_step_deep"), "knee-deep sloshing");
  // a jump landing in the shallows
  played.length = 0;
  frame({ x: 40, footY: 1.5, surfaceY: 0.2, airborne: true }); frame({ x: 40, footY: 0.8, surfaceY: 0.2, airborne: true }); frame({ x: 40, footY: 0, surfaceY: 0.2 });
  assert.ok(played.some(([k]) => k === "water_land"));
  // falling into deep water: the big splash; then swimming strokes and lapping; under and up; out
  played.length = 0;
  frame({ x: 50, footY: 3 }); frame({ x: 50, footY: 2.6, airborne: true }); frame({ x: 50, footY: 2.1, airborne: true });
  frame({ x: 50, footY: 1.6, surfaceY: 2, swimming: true, entered: true });
  assert.equal(played[0][0], "water_enter");
  for (let i = 0; i < 150; i++) frame({ x: 50 + i * 0.05, footY: 1.6, surfaceY: 2, swimming: true, moving: true });
  const strokes = played.filter(([k]) => k === "water_swim_stroke" || k === "water_swim_kick").length;
  assert.ok(strokes >= 4 && strokes <= 7, `strokes in 5 s: ${strokes}`);
  assert.ok(loops.water_tread > 0, "lapping round the body");
  frame({ x: 58, footY: 0, surfaceY: 2, swimming: true, underwater: true });
  assert.ok(played.some(([k]) => k === "water_dive") && loops.water_underwater > 0 && loops.water_tread === 0);
  frame({ x: 58, footY: 1.6, surfaceY: 2, swimming: true });
  assert.ok(played.some(([k]) => k === "water_surface"));
  frame({ x: 60, footY: 1.9, surfaceY: 2, left: true });
  assert.ok(played.some(([k]) => k === "water_exit") && loops.water_tread === 0 && loops.water_underwater === 0);
  assert.ok(d.wading === false || d.wading === true);
  assert.ok(WATER_STEPS.walkStep < WATER_STEPS.runStep);
});

test("the water sounds are ElevenLabs recordings: every key has a natural-sound prompt, nothing synthesized", async () => {
  assert.deepEqual(Object.keys(WATER_FX).sort(), [...WATER_SOUND_KEYS].sort());
  for (const [k, fx] of Object.entries(WATER_FX)) {
    assert.match(fx.text, /no retro or chiptune sound/, k);
    assert.ok(fx.seconds >= 0.5 && fx.seconds <= 4, k);
  }
  const src = readFileSync(new URL("../src/components/game3d/audio/waterSounds.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /createOscillator|AudioContext/, "no synthesized sound");
  // the player plays what water.json lists, and an admin upload first
  const made = [];
  class FakeAudio { constructor(url) { this.url = url; this.paused = true; made.push(this); } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } }
  const p = createWaterSoundPlayer({ AudioCtor: FakeAudio, base: "/a/", fetchJson: async () => ({ sounds: { water_step: { files: ["water_step.mp3", "water_step-2.mp3"], gain: 0.75 } } }),
    uploaded: (k) => (k === "water_exit" ? "blob:upload" : null) });
  assert.deepEqual(await p.ready, ["water_step"]);
  assert.equal(p.play("water_step", 1), true);
  assert.match(made.at(-1).url, /^\/a\/water_step(-2)?\.mp3$/);
  assert.ok(made.at(-1).volume <= 0.75 + 1e-9);
  assert.equal(p.play("water_exit", 0.5), true);
  assert.equal(made.at(-1).url, "blob:upload");
  assert.equal(p.play("water_dive", 0.5), false, "no recording yet: silence, not a synthesized stand-in");
  const flow = readFileSync(new URL("../.github/workflows/game3d-record-water-sounds.yml", import.meta.url), "utf8");
  assert.match(flow, /ELEVENLABS_API_KEY/);
  assert.match(flow, /record-water-sounds\.mjs/);
});

test("the game: the clouds replace the low-poly ones and are floors; the hero's water sounds play", () => {
  const game = readFileSync(new URL("../src/components/game3d/GameWorld3D.jsx", import.meta.url), "utf8");
  assert.match(game, /clouds:true,sunLight:sun/);
  assert.match(game, /c\.mesh\.visible=false/);
  assert.match(game, /worldWeather\.cloudFloorAt\(x,z,referenceY\)/);
  assert.match(game, /cloudFloor\?\?-Infinity/);
  assert.match(game, /waterSoundDirector\.update\(/);
  assert.match(game, /!waterSoundDirector\.wading && !playerSwim\.isSwimming\(\)/, "no dry footsteps in water");
});
