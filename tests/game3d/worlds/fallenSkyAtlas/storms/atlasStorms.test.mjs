import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument } from "../canvasStub.mjs";
import { buildOwnerAtlasWorld } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasWorld.mjs";
import {
  PAGE_DEFAULTS, PAGE_LAYERS, STORM_CLEARING, STORM_PLACEMENT, STORM_PRESETS, STORM_SCHEDULES,
} from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormPresets.mjs";
import {
  createBiomeMap, depthInside, isSandGround, isSnowGround, nearCameraThinning, stormCycleSeconds, stormPhaseAt,
  stormTarget, stormTimeFor,
} from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormLogic.mjs";
import { STORM_BODY, createAtlasStormRuntime } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormRuntime.mjs";

// One build of the owner's atlas for the file.
const world = buildOwnerAtlasWorld(THREE, { document: atlasCanvasDocument });
const heightAt = (x, z) => world.getTerrainHeight(x, z);
const sandMap = createBiomeMap("sand", heightAt);
const snowMap = createBiomeMap("snow", heightAt);
const MAP = Object.fromEntries(world.MAPS_DATA.map((m) => [m.code, m]));
const seeded = (seed = 7) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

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

test("schedule: calm, then the storm rolls in, peaks, blows over, and comes again", () => {
  const s = STORM_SCHEDULES.sand;
  const cycle = stormCycleSeconds(s);
  assert.equal(cycle, s.calm + s.rollIn + s.peak + s.blowOver);
  // the first sandstorm starts rolling in 90 s after the world loads
  assert.equal(stormPhaseAt(0, s).phase, "calm");
  assert.equal(stormPhaseAt(89, s).intensity, 0);
  assert.equal(stormPhaseAt(91, s).phase, "rollIn");
  let last = -1;
  for (let t = 90; t <= 90 + s.rollIn; t += 1) {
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
  const gone = stormPhaseAt(stormTimeFor("calm", s, { cycleIndex: 1, into: 5 }), s);
  assert.equal(gone.intensity, 0);
  // presets take turns, one per storm
  assert.equal(stormPhaseAt(stormTimeFor("peak", s, { cycleIndex: 0 }), s).preset, "sahara");
  assert.equal(stormPhaseAt(stormTimeFor("peak", s, { cycleIndex: 1 }), s).preset, "haboob");
  // over an hour a storm blows a share (peak + ramps) of the time, never most of it
  let stormy = 0;
  for (let t = 0; t < 3600; t += 1) if (stormPhaseAt(t, s).active) stormy++;
  assert.ok(stormy > 900 && stormy < 1500, `storm seconds in an hour: ${stormy}`);
  // the winter storm's first blow is later, so the two never start together
  assert.equal(stormPhaseAt(239, STORM_SCHEDULES.snow).intensity, 0);
  assert.equal(stormPhaseAt(241, STORM_SCHEDULES.snow).phase, "rollIn");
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

function makeRuntime() {
  const scene = new THREE.Scene();
  const runtime = createAtlasStormRuntime(THREE, scene, world, { document: atlasCanvasDocument, random: seeded() });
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
