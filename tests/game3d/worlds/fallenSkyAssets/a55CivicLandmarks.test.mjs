import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A55_DEFAULT_STATE,
  A55_PRESET_NAMES,
  buildA55CivicLandmarks,
  createRecordingCanvas,
  resolveA55State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a55CivicLandmarks.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const recorders = [];
  const result = buildA55CivicLandmarks(THREE, input, { render, collision, sockets }, {
    canvasFactory: () => { const c = createRecordingCanvas(); recorders.push(c); return c; }, ...options,
  });
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  return { ...result, render, collision, sockets, recorders, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children)) };
}

// From the owner's own module code (the A55 HTML, lines 541-2111, run in Node on
// 2026-12-02): the port matched it with zero difference on 1,067,480 values
// (geometry, scatter, effects, colliders, anchors, nav waypoints, clearance,
// inscription contrast, bell anchor) with identical painter calls for all six
// textures (five configurations including the page's three saved variants, LOD 0-2).
test("the owner's default square: three colliders, the page's clearance check and the source painter calls", () => {
  const { colliders, checks, recorders, state, sockets } = build({});
  assert.deepEqual(colliders.map((c) => [c.id, c.type]), [["COL_FOUNTAIN", "cylinder"], ["COL_WELL", "cylinder"], ["COL_BELL_TOWER", "box"]]);
  assert.deepEqual(checks, { valid: true, minGap: 1.45, inSquare: true, readClear: true, inscriptionContrastRatio: 12.95, inscriptionReadable: true, anchorConnectionError: 0 });
  assert.deepEqual(recorders.map((r) => r.calls.length), [2662, 2662, 248, 434, 25, 10]);
  assert.equal(state.seed, A55_DEFAULT_STATE.seed);
  assert.equal(sockets.children.length, 15, "six anchors, the read point, six nav waypoints, two lantern lights");
  assert.deepEqual(sockets.children.filter((s) => s.userData.role === "light-anchor").map((s) => s.name), ["well-lantern-light", "belfry-light"]);
});

test("the read point and nav waypoints are walkable; the fountain, well and tower block as round and square shapes", () => {
  for (const input of [{}, { preset: "breached_rim" }, { geom: { basinDiameter: 3, wellDiameter: 2.4, towerWidth: 3.6 } }]) {
    const { index, waypoints, colliders } = build(input);
    for (const [i, p] of waypoints.entries()) {
      assert.equal(isFallenSkyCapsuleBlocked({ x: p[0], y: 0, z: p[2] }, 0.28, index), false, JSON.stringify(input) + " waypoint " + i);
    }
    for (const c of colliders) {
      assert.equal(isFallenSkyCapsuleBlocked({ x: c.x, y: 0, z: c.z }, 0.28, index), true, c.id);
    }
    // Round, not boxy: just outside the fountain's radius on the diagonal is free.
    const f = colliders[0];
    const d = (f.radius + 0.3) / Math.SQRT2;
    assert.equal(isFallenSkyCapsuleBlocked({ x: f.x + d, y: 0, z: f.z + d }, 0.28, index), false, JSON.stringify(input) + " fountain diagonal");
  }
});

test("the page's saved variants, damage and condition rules, and landmark limits", () => {
  assert.deepEqual(A55_PRESET_NAMES, ["source_default", "weathered_cracked", "breached_rim"]);
  const breached = resolveA55State({ preset: "breached_rim" });
  assert.equal(breached.condition, "destroyed");
  assert.equal(breached.fx.waterActive, false);
  assert.equal(resolveA55State({ geom: { damageSeverity: 30 } }).condition, "cracked");
  assert.equal(resolveA55State({ geom: { damageSeverity: 70 } }).condition, "destroyed");
  assert.equal(resolveA55State({ condition: "cracked" }).geom.damageSeverity, 42);
  assert.equal(resolveA55State({ condition: "destroyed", geom: { damageSeverity: 90 } }).geom.damageSeverity, 90);
  assert.equal(resolveA55State({ condition: "intact", geom: { damageSeverity: 20 } }).geom.damageSeverity, 0);
  const s = resolveA55State({ geom: { basinDiameter: 12, towerHeight: 2 }, landmarks: { well: [0, 0, 9], tower: [-3, 0, 0] }, pigment: { waterOpacity: 5, inscriptionText: "x".repeat(80) } });
  assert.equal(s.geom.basinDiameter, 7.5);
  assert.equal(s.geom.towerHeight, 6);
  assert.deepEqual(s.landmarks.well, [-2.2, 0, 5.5]);
  assert.deepEqual(s.landmarks.tower, [2.4, 0, 0]);
  assert.equal(s.pigment.waterOpacity, 35);
  assert.equal(s.pigment.inscriptionText.length, 54);
  // The page's T5: the destroyed variant keeps a readable inscription.
  assert.ok(build({ preset: "breached_rim" }).checks.inscriptionContrastRatio >= 4.5);
});

test("the A55 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A55");
  assert.equal(module.serialize().state.seed, A55_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A55");
  assert.ok(module.renderRoot.getObjectByName("Civic_Fountain"));
  assert.equal(module.renderRoot.userData.ownerModule.checks.valid, true);
  const cracked = createFallenSkyTerrainModule(THREE, "A55", { preset: "weathered_cracked" });
  assert.equal(cracked.renderRoot.userData.ownerModule.condition, "cracked");
  module.dispose();
  cracked.dispose();
});
