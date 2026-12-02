import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A56_DEFAULT_STATE,
  A56_PRESET_VARIANTS,
  A56_SHELL_WINDING_FIX,
  buildA56CaveEntrance,
  resolveA56State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a56CaveEntrance.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA56CaveEntrance(THREE, input, { render, collision, sockets }, options);
  return { ...result, render, collision, sockets };
}

// Triangle counts and position sums from the owner's own build code (the
// A56 HTML, lines 538-1463, run in Node on 2026-12-02): the port produced the
// same triangles, with zero difference on 60,152 compared values before the
// shell winding fix and the same vertex sets after it.
const SOURCE_GOLDEN = {
  standard_portal: { triangles: 536, sumX: -201.52, sumY: 3448.75 },
  gothic_fissure: { triangles: 464, sumX: -216.135, sumY: 3358.318 },
  mossy_grotto: { triangles: 680, sumX: -273.281, sumY: 4665.683 },
  sloped_descent: { triangles: 392, sumX: -167.01, sumY: 2427.99 },
};

test("every A56 preset builds the owner's geometry and passes the owner's acceptance checks", () => {
  assert.equal(A56_SHELL_WINDING_FIX, true);
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const { render, metrics, checks, state } = build({ preset });
    const mesh = render.getObjectByName("CaveEntranceAndLeftWallMesh");
    const p = mesh.geometry.attributes.position.array;
    let sx = 0, sy = 0;
    for (let i = 0; i < p.length; i += 3) { sx += p[i]; sy += p[i + 1]; }
    assert.equal(metrics.triangles, golden.triangles, preset);
    assert.ok(Math.abs(sx - golden.sumX) < 0.01 && Math.abs(sy - golden.sumY) < 0.01, preset + " positions");
    assert.deepEqual(checks, { seamDeltaMm: 0, anchorsPass: true, walkPass: true, normalsPass: true }, preset);
    assert.equal(state.seed, A56_PRESET_VARIANTS[preset].seed);
    assert.ok(render.getObjectByName("scatter").children.length === 3, "moss, crystals and scree");
  }
});

test("the opening is walkable and the left wall and jamb are solid", () => {
  const { collision } = build({});
  const scene = new THREE.Scene();
  scene.add(collision);
  scene.updateMatrixWorld(true);
  const solid = [], ground = [];
  collision.traverse((object) => {
    if (!object.isMesh) return;
    if (object.userData.role === "collider") solid.push(object);
    if (object.userData.role === "walkable-collider" && object.userData.groundProxy) ground.push(object);
  });
  assert.equal(solid.length, 3, "left wall, right jamb, arch crown");
  assert.equal(ground.length, 1, "the walk-in corridor");
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(solid));
  for (let z = 3.4; z >= -2.5; z -= 0.25) {
    assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z }, 0.56 / 2, index), false, "walk in at z=" + z.toFixed(2));
  }
  assert.equal(isFallenSkyCapsuleBlocked({ x: -2.8, y: 0, z: 0 }, 0.28, index), true, "integrated left wall");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 2.4, y: 0, z: 0 }, 0.28, index), true, "right jamb");
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 10, 0), new THREE.Vector3(0, -1, 0));
  assert.ok(Math.abs(ray.intersectObjects(ground)[0].point.y - 0.02) < 1e-6, "corridor ground at the floor");
});

test("orientation, slope follow and base height move geometry, colliders and seams together", () => {
  const { render, collision, sockets } = build({ preset: "sloped_descent", params: { orientation: 90 } }, { baseY: 1.5 });
  const names = sockets.children.map((socket) => socket.name);
  assert.deepEqual(names, ["a58-floor-threshold", "a57-right-wall-seam", "daylight-mouth", "cavern-interior"]);
  const mouth = sockets.getObjectByName("daylight-mouth").position;
  assert.ok(Math.abs(mouth.x - 2) < 1e-9 && Math.abs(mouth.z) < 1e-9 && Math.abs(mouth.y - 1.5) < 1e-9,
    "mouth faces +X after a 90 degree turn");
  const interior = sockets.getObjectByName("cavern-interior").position;
  assert.ok(interior.y < 1.5, "the sloped descent goes down into the cave");
  assert.equal(render.children[0].rotation.y, collision.children[0].rotation.y);
  assert.equal(render.children[0].position.y, 1.5);
});

test("presets, edits and clamping follow the owner's inspector bounds", () => {
  const state = resolveA56State({ preset: "gothic_fissure", params: { entranceWidth: 99, rockFacets: 3.4, mouthShape: "round" }, material: { wetness: -1 } });
  assert.equal(state.params.entranceWidth, 5.5);
  assert.equal(state.params.rockFacets, 6);
  assert.equal(state.params.mouthShape, "gothic");
  assert.equal(state.material.wetness, 0);
  assert.equal(resolveA56State({ preset: "nope" }).preset, "standard_portal");
  const a = build({ seed: 1 }).render.getObjectByName("CaveEntranceAndLeftWallMesh").geometry.attributes.position.array;
  const b = build({ seed: 2 }).render.getObjectByName("CaveEntranceAndLeftWallMesh").geometry.attributes.position.array;
  assert.notDeepEqual(Array.from(a.slice(0, 60)), Array.from(b.slice(0, 60)), "seed changes the rock facets");
});

test("the A56 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A56");
  assert.equal(module.serialize().state.seed, A56_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A56");
  assert.ok(module.renderRoot.getObjectByName("CaveEntranceAndLeftWallMesh"));
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "a58-floor-threshold"));
  const preset = createFallenSkyTerrainModule(THREE, "A56", { preset: "mossy_grotto", seed: 78312 });
  assert.equal(preset.renderRoot.userData.ownerModule.preset, "mossy_grotto");
  module.dispose();
  preset.dispose();
});
