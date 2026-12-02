import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A54_DEFAULT_STATE,
  buildA54TownMarket,
  createRecordingCanvas,
  resolveA54State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a54TownMarket.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const recorders = [];
  const result = buildA54TownMarket(THREE, input, { render, collision, sockets }, {
    canvasFactory: () => { const c = createRecordingCanvas(); recorders.push(c); return c; }, ...options,
  });
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  return { ...result, render, collision, sockets, recorders, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children)) };
}

// From the owner's own module code (the A54 HTML, lines 406-1481, run in Node on
// 2026-12-02): the port matched it with zero difference on 217,491 values
// (geometry, scatter, effects, colliders, lane check) with identical painter
// calls for all eight textures (three configurations, LOD 0-2).
test("the owner's default market: 13 colliders, a clear NPC lane and the source painter calls", () => {
  const { colliders, checks, recorders, state } = build({});
  assert.equal(colliders.length, 13, "stall, cart, laundry post, 5 crates on the ground, 5 barrels");
  assert.deepEqual(checks, { clear: true, collisions: [], laneWidth: 1.6 });
  assert.deepEqual(recorders.map((r) => r.calls.length), [260, 2, 228, 209, 258, 514, 19, 9]);
  assert.equal(state.seed, A54_DEFAULT_STATE.seed);
});

test("walk the NPC lane end to end; the stall, cart and barrels block", () => {
  for (const placement of [{}, { npcLaneWidth: 1.2, cartOffset: 0.2 }, { npcLaneWidth: 2.8, clusterSpread: 1.4 }]) {
    const { index, colliders } = build({ placement });
    for (let z = -4.5; z <= 4.5; z += 0.25) {
      assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z }, 0.28, index), false, JSON.stringify(placement) + " lane at z=" + z);
    }
    for (const id of ["COL_MARKET_STALL", "COL_MARKET_CART", "COL_BARREL_0"]) {
      const c = colliders.find((col) => col.id === id);
      assert.equal(isFallenSkyCapsuleBlocked({ x: (c.min[0] + c.max[0]) / 2, y: 0, z: (c.min[2] + c.max[2]) / 2 }, 0.28, index), true, id);
    }
  }
});

test("the page's presets set theme, fabric colour and pattern; edits clamp to its sliders", () => {
  assert.deepEqual(resolveA54State({ preset: "indigo" }).pigment, { theme: "indigo", fabricColor: "#2f506e", fabricPattern: "sumi_wave", woodWear: 42 });
  assert.equal(resolveA54State({ preset: "ash" }).pigment.fabricPattern, "solid");
  const state = resolveA54State({ geom: { stallWidth: 9, damage: -5 }, placement: { npcLaneWidth: 0.4 }, pigment: { theme: "neon" } });
  assert.equal(state.geom.stallWidth, 4);
  assert.equal(state.geom.damage, 0);
  assert.equal(state.placement.npcLaneWidth, 1.2);
  assert.equal(state.pigment.theme, "autumn");
  const { sockets } = build({});
  assert.deepEqual(sockets.children.map((s) => s.name), ["ANCHOR_MARKET_SIGN", "ANCHOR_NPC_LANE_AXIS", "stall-lantern-light"]);
});

test("the A54 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A54");
  assert.equal(module.serialize().state.seed, A54_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A54");
  assert.ok(module.renderRoot.getObjectByName("Instanced_Crates"));
  const indigo = createFallenSkyTerrainModule(THREE, "A54", { preset: "indigo" });
  assert.equal(indigo.renderRoot.userData.ownerModule.theme, "indigo");
  module.dispose();
  indigo.dispose();
});
