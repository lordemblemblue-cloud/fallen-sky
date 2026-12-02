import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A64_DEFAULT_STATE,
  A64_PRESET_VARIANTS,
  buildA64RitualRelic,
  createRecordingCanvas,
  resolveA64State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a64RitualRelic.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA64RitualRelic(THREE, input, { render, collision, sockets }, options);
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  return { ...result, render, collision, sockets, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children)) };
}

// From the owner's own build code (the A64 HTML, lines 597-1813, run in Node on
// 2026-12-02): with the same stand-in inscription mask on both sides, the port
// matched it with zero difference on 21,030,530 values (geometry, pigment,
// scatter, motes, bounds and all four 512 px textures; five presets, LOD 0-2),
// and drew the inscription with the same canvas calls.
const SOURCE_GOLDEN = {
  carved_tablet: { shape: "tablet", maskCalls: 73, bounds: { x: 0.6, y: 0.83, z: 0.22 } },
  interactable_runestone: { shape: "runestone", maskCalls: 89, bounds: { x: 0.54, y: 0.92, z: 0.4 } },
  ritual_sigil_disc: { shape: "sigil_disc", maskCalls: 92, bounds: { x: 0.71, y: 0.65, z: 0.19 } },
  carved_ancestral_root: { shape: "carved_root", maskCalls: 73, bounds: { x: 0.78, y: 0.86, z: 0.47 } },
  buried_sword_socket: { shape: "sword_socket", maskCalls: 87, bounds: { x: 0.83, y: 0.96, z: 0.55 } },
};

test("every A64 preset builds the owner's relic, inscription and hull", () => {
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const maskCanvas = createRecordingCanvas();
    const { state, bounds, collision, checks } = build({ preset }, { maskCanvas });
    assert.equal(state.params.shape, golden.shape, preset);
    assert.equal(maskCanvas.calls.length, golden.maskCalls, preset + " inscription drawing calls");
    assert.deepEqual(bounds, golden.bounds, preset);
    const hull = collision.getObjectByName("A64-relic-hull");
    assert.deepEqual(Object.values(hull.geometry.parameters).slice(0, 3), [bounds.x, bounds.y, bounds.z], preset + " hull = measured bounds");
    assert.ok(Math.abs(hull.position.y - bounds.y / 2) < 1e-9);
    assert.ok(checks.socketSeamPass && checks.colliderFitPass && checks.inventedRewardOrFlag === false, preset);
  }
});

test("the relic blocks where it stands; the interaction socket is in front of it", () => {
  const { index, sockets, bounds, state } = build({ preset: "buried_sword_socket" });
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z: 0 }, 0.28, index), true, "into the cairn");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z: bounds.z / 2 + 0.3 }, 0.28, index), false, "standing at its face");
  const socket = sockets.getObjectByName("interaction-socket");
  assert.equal(socket.userData.radius, state.params.socketRadius);
  assert.equal(socket.userData.flagPolicy, "NO_INVENTED_REWARD_OR_FLAG");
  assert.equal(socket.position.y, state.params.socketOffsetY);
});

test("an inscription drawn on a canvas carves its groove and glow into the textures", () => {
  const size = 512;
  const blankMask = createRecordingCanvas();
  const full = new Uint8ClampedArray(size * size * 4);
  for (let i = 3; i < full.length; i += 4) full[i] = 255;
  const carved = createRecordingCanvas(full);
  const a = build({ preset: "ritual_sigil_disc" }, { maskCanvas: blankMask });
  const b = build({ preset: "ritual_sigil_disc" }, { maskCanvas: carved });
  const mat = (r) => r.render.getObjectByName("RitualSigilDiscBody").material;
  const sum = (data) => data.reduce((s, v, i) => (i % 4 === 3 ? s : s + v), 0);
  assert.equal(sum(mat(a).emissiveMap.image.data), 0, "no inscription, no glow");
  assert.ok(sum(mat(b).emissiveMap.image.data) > 0, "highlighted inscription glows");
  assert.notDeepEqual(Array.from(mat(a).map.image.data.slice(0, 400)), Array.from(mat(b).map.image.data.slice(0, 400)), "groove darkens the albedo");
});

test("presets, edits and clamping follow the owner's inspector ranges", () => {
  const state = resolveA64State({ preset: "carved_ancestral_root", params: { width: 3, shape: "obelisk" }, material: { weathering: -1, inscriptionPreset: "x" } });
  assert.equal(state.params.width, 1.2);
  assert.equal(state.params.shape, "carved_root");
  assert.equal(state.material.weathering, 0);
  assert.equal(state.material.inscriptionPreset, "warning");
  assert.equal(resolveA64State({ preset: "nope" }).preset, "carved_tablet");
  const tall = build({ params: { width: 1.2 } }, { maskCanvas: createRecordingCanvas() });
  assert.ok(tall.bounds.x > 1.2 && tall.checks.socketSeamPass, "still inside the 1.35 m pedestal span");
});

test("the A64 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A64");
  assert.equal(module.serialize().state.seed, A64_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A64");
  assert.equal(module.renderRoot.userData.ownerModule.shape, "tablet");
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "interaction-socket"));
  const sword = createFallenSkyTerrainModule(THREE, "A64", { preset: "buried_sword_socket" });
  assert.ok(sword.renderRoot.getObjectByName("BuriedSwordHiltAnchor"));
  assert.equal(Object.keys(A64_PRESET_VARIANTS).length, 5);
  module.dispose();
  sword.dispose();
});
