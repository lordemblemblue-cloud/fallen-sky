import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A62_DEFAULT_STATE,
  A62_PRESET_VARIANTS,
  buildA62BossArena,
  createRecordingCanvas,
  evaluateFloorHeight,
  resolveA62State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a62BossArena.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA62BossArena(THREE, input, { render, collision, sockets }, { canvas: createRecordingCanvas(), ...options });
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  const ground = [];
  render.traverse((object) => object.isMesh && object.userData.role === "walkable-surface" && ground.push(object));
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children));
  return { ...result, render, collision, sockets, ground, index };
}

// From the owner's own module script (the A62 HTML, lines 519-1322, run in Node
// on 2026-12-02): the port matched it with zero difference on 551,781 values and
// made the same 2D drawing calls for the ritual markings (three presets, the
// three hazard patterns, 1 and 4 safe lanes, LOD 0-2).
const SOURCE_GOLDEN = {
  Standard_Boss_Arena_34m: { vertices: 637, sumY: -47.3647, pillars: 4, paintCalls: 2026, bounds: [35.2, 1.375, 40.4] },
  Opening_Clearing_28m: { vertices: 637, sumY: -61.861, pillars: 2, paintCalls: 2026, bounds: [29.2, 1.225, 34.4] },
  Grand_Ritual_Sanctum_46m: { vertices: 637, sumY: -28.5093, pillars: 6, paintCalls: 2020, bounds: [47.2, 1.575, 52.4] },
};

test("every A62 preset builds the owner's arena, paints its markings and passes the owner's checks", () => {
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const { render, collision, canvas, checks, bounds } = build({ preset });
    const p = render.getObjectByName("ArenaFloorAndSafeEdge").geometry.attributes.position.array;
    let sumY = 0;
    for (let i = 1; i < p.length; i += 3) sumY += p[i];
    assert.equal(p.length / 3, golden.vertices, preset);
    assert.ok(Math.abs(sumY - golden.sumY) < 1e-3, preset + " floor " + sumY);
    assert.equal(collision.children.length, golden.pillars, preset + " obstacle colliders");
    assert.equal(canvas.calls.length, golden.paintCalls, preset + " painter calls");
    assert.deepEqual([bounds.x, bounds.y, bounds.z].map((v) => Number(v.toFixed(3))), golden.bounds, preset);
    assert.ok(checks.bossHitboxPass && checks.cameraBoundsPass && checks.checkpointExitPass && checks.propSeatPass, preset);
  }
});

test("the arena floor and both connectors are ground; only the obstacle pillars block, and they block round", () => {
  const { ground, index, state, collision } = build({});
  const outerR = state.diameter / 2;
  const groundAt = (x, z) => new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObjects(ground)[0]?.point.y ?? null;
  for (let z = outerR + 3; z >= -(outerR + 3); z -= 0.5) {
    assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z }, 0.28, index), false, "the north-south safe lane at z=" + z);
    assert.notEqual(groundAt(0, z), null, "ground at z=" + z);
  }
  assert.ok(Math.abs(groundAt(0, 0) - evaluateFloorHeight(state, 0, 0)) < 0.02, "the dish centre");
  for (const pillar of collision.children) {
    assert.equal(pillar.userData.role, "collider");
    const { x, z } = pillar.position, r = pillar.geometry.parameters.radiusTop;
    assert.equal(isFallenSkyCapsuleBlocked({ x, y: 0, z }, 0.28, index), true, "into a pillar");
    const d = (r + 0.3) / Math.SQRT2;
    assert.equal(isFallenSkyCapsuleBlocked({ x: x + d, y: 0, z: z + d }, 0.28, index), false, "past the pillar's diagonal");
  }
});

test("the story anchors are sockets and the embers rise while drawn", () => {
  const { sockets, render } = build({});
  assert.deepEqual(sockets.children.map((socket) => socket.name), ["entrance-checkpoint", "boss-core", "exit-gate", "camera-bounds"]);
  assert.ok(sockets.getObjectByName("entrance-checkpoint").position.z > 0 && sockets.getObjectByName("exit-gate").position.z < 0);
  const embers = render.getObjectByName("A62-rising-embers");
  const before = Array.from(embers.geometry.attributes.position.array);
  embers.onBeforeRender();
  const realNow = performance.now;
  try {
    const t = realNow.call(performance);
    performance.now = () => t + 40;
    embers.onBeforeRender();
  } finally {
    performance.now = realNow;
  }
  const after = embers.geometry.attributes.position.array;
  assert.ok(after.some((y, i) => i % 3 === 1 && y !== before[i]), "embers moved");
});

test("presets, edits and clamping follow the owner's inspector ranges", () => {
  const state = resolveA62State({ preset: "Opening_Clearing_28m", diameter: 80, obstacleSlots: 9.6, hazardPattern: "spiral", ritualPigment: "blue" });
  assert.equal(state.diameter, 52);
  assert.equal(state.obstacleSlots, 8);
  assert.equal(state.hazardPattern, "radial");
  assert.equal(state.ritualPigment, "#d97706");
  assert.equal(resolveA62State({ preset: "nope" }).preset, "Standard_Boss_Arena_34m");
  assert.equal(build({ obstacleSlots: 0 }).collision.children.length, 0);
  const a = build({ seed: 1 }).canvas.calls, b = build({ seed: 2 }).canvas.calls;
  assert.notDeepEqual(a.slice(0, 40), b.slice(0, 40), "seed changes the painted stone");
});

test("the A62 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A62");
  assert.equal(module.serialize().state.seed, A62_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A62");
  assert.ok(module.renderRoot.getObjectByName("RitualMarkingsOverlay"));
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "boss-core"));
  const clearing = createFallenSkyTerrainModule(THREE, "A62", { preset: "Opening_Clearing_28m" });
  assert.equal(clearing.renderRoot.userData.ownerModule.checks.obstacles, 2);
  assert.equal(Object.keys(A62_PRESET_VARIANTS).length, 3);
  module.dispose();
  clearing.dispose();
});
