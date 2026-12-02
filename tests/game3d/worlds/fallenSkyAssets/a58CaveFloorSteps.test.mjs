import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A58_DEFAULT_STATE,
  A58_PRESET_VARIANTS,
  buildA58CaveFloorSteps,
  evaluateRampColliderHeight,
  evaluateTileSurface,
  resolveA58State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a58CaveFloorSteps.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA58CaveFloorSteps(THREE, input, { render, collision, sockets }, options);
  return { ...result, render, collision, sockets };
}

function groundMeshes(collision) {
  const ground = [], solid = [];
  collision.updateMatrixWorld(true);
  collision.traverse((object) => {
    if (!object.isMesh) return;
    if (object.userData.role === "walkable-collider" && object.userData.groundProxy) ground.push(object);
    if (object.userData.role === "collider") solid.push(object);
  });
  return { ground, solid };
}

const groundY = (meshes, x, z) => {
  const hit = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObjects(meshes)[0];
  return hit ? hit.point.y : null;
};

// From the owner's own build code (the A58 HTML, lines 512-1431, run in Node on
// 2026-12-02): the port matched it on 3,340,024 values (floor, skirts, textures,
// pebbles, crystals, damp glints, motes; four presets, LOD 0-2), largest
// difference 3.6e-15.
const SOURCE_GOLDEN = {
  default_6step: { vertices: 1575, sumY: 781.4002, slopeDeg: 17.6146 },
  worn_grotto: { vertices: 1575, sumY: 767.0265, slopeDeg: 16.9512 },
  steep_chasm: { vertices: 1575, sumY: 1114.6443, slopeDeg: 25.1148 },
  shallow_terrace: { vertices: 1575, sumY: 503.5787, slopeDeg: 12.9946 },
};

test("every A58 preset builds the owner's floor and passes the owner's seam and slope checks", () => {
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const { render, checks, state } = build({ preset });
    const p = render.getObjectByName("CaveFloorAndStepsMesh").geometry.attributes.position.array;
    let sumY = 0;
    for (let i = 1; i < p.length; i += 3) sumY += p[i];
    assert.equal(p.length / 3, golden.vertices, preset);
    assert.ok(Math.abs(sumY - golden.sumY) < 1e-3, preset + " heights " + sumY);
    assert.ok(Math.abs(checks.slopeDeg - golden.slopeDeg) < 1e-3, preset + " slope");
    assert.equal(checks.seamDeltaMm, 0, preset + " seams flush");
    assert.ok(checks.seamPass && checks.slopePass, preset);
    assert.equal(state.seed, A58_PRESET_VARIANTS[preset].seed);
    assert.equal(render.getObjectByName("Layer_Geometry").children.length, 5, "floor and four skirts");
    assert.equal(render.getObjectByName("Layer_Scatter").children.length, 2, "pebbles and crystals");
  }
});

test("the ramp the owner's walker uses is the ground; nothing on the tile blocks", () => {
  const { collision, state } = build({});
  const { ground, solid } = groundMeshes(collision);
  assert.equal(solid.length, 0, "a floor tile has no walls");
  assert.equal(ground.length, 1);
  for (let z = -1.95; z <= 1.95; z += 0.1) {
    for (const x of [-1.5, 0, 1.5]) {
      const y = groundY(ground, x, z);
      assert.ok(Math.abs(y - (evaluateRampColliderHeight(z, state.params) + 0.015)) < 1e-6, `ramp at ${x},${z.toFixed(2)}`);
    }
  }
});

test("stepped hull mode stands the feet on the owner's step boxes and the drawn landings", () => {
  const { collision, render, state } = build({ params: { collisionMode: "stepped_hull" } });
  const { ground, solid } = groundMeshes(collision);
  assert.equal(solid.length, 0);
  assert.equal(ground.length, state.params.count);
  for (const z of [-1.2, -0.7, 0.3, 0.9, 1.3]) {
    const surf = evaluateTileSurface(0, z, state.params, state.seed);
    assert.ok(surf.isTreadFlat, "mid-tread sample");
    assert.ok(Math.abs(groundY(ground, 0, z) - surf.baseY) < 1e-6, "box top is the drawn tread at z=" + z);
  }
  assert.equal(render.getObjectByName("CaveFloorAndStepsMesh").userData.role, "walkable-surface");
});

test("tiles chain: one tile's exit landing meets the next tile's entry with no step", () => {
  const params = resolveA58State({}).params;
  for (let x = -2; x <= 2; x += 0.25) {
    assert.equal(evaluateTileSurface(x, -2, params, 58091).y, 0, "entry edge flat at x=" + x);
    assert.equal(evaluateTileSurface(x, 2, params, 58091).y, params.rise, "exit edge at the rise, x=" + x);
  }
  const { sockets } = build({}, { baseY: 3, rotY: 90 });
  const names = sockets.children.map((socket) => socket.name);
  assert.deepEqual(names, ["entry-floor-seam", "exit-landing-seam", "left-wall-seam", "right-wall-seam"]);
  const exit = sockets.getObjectByName("exit-landing-seam").position;
  assert.ok(Math.abs(exit.x - 2) < 1e-9 && Math.abs(exit.z) < 1e-9 && Math.abs(exit.y - (3 + params.rise)) < 1e-9, "exit turns with the tile");
});

test("presets, edits and clamping follow the owner's inspector bounds", () => {
  const state = resolveA58State({ preset: "steep_chasm", params: { rise: 9, count: 3.6, collisionMode: "nope" }, material: { dust: 2, swatch: "x" } });
  assert.equal(state.params.rise, 1.8);
  assert.equal(state.params.count, 4);
  assert.equal(state.params.collisionMode, "hybrid_slope");
  assert.equal(state.material.dust, 1);
  assert.equal(state.material.swatch, "iron_ochre");
  assert.equal(resolveA58State({ preset: "nope" }).preset, "default_6step");
  const a = build({ seed: 1 }).render.getObjectByName("CaveFloorAndStepsMesh").geometry.attributes.position.array;
  const b = build({ seed: 2 }).render.getObjectByName("CaveFloorAndStepsMesh").geometry.attributes.position.array;
  assert.notDeepEqual(Array.from(a.slice(300, 400)), Array.from(b.slice(300, 400)), "seed changes the rock relief");
});

test("the A58 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A58");
  assert.equal(module.serialize().state.seed, A58_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A58");
  assert.ok(module.renderRoot.getObjectByName("CaveFloorAndStepsMesh"));
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "exit-landing-seam"));
  const grotto = createFallenSkyTerrainModule(THREE, "A58", { preset: "worn_grotto", seed: 71204 });
  assert.equal(grotto.renderRoot.userData.ownerModule.preset, "worn_grotto");
  module.dispose();
  grotto.dispose();
});
