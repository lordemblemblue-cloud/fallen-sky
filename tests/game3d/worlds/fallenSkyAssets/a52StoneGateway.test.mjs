import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A52_DEFAULT_STATE,
  buildA52StoneGateway,
  createRecordingCanvas,
  evalArchPoint,
  resolveA52State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a52StoneGateway.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const recorders = [];
  const result = buildA52StoneGateway(THREE, input, { render, collision, sockets }, {
    canvasFactory: () => { const c = createRecordingCanvas(); recorders.push(c); return c; }, ...options,
  });
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  return { ...result, render, collision, sockets, recorders, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children)) };
}

// From the owner's own module code (the A52 long-version HTML, lines 380-1266,
// run in Node on 2026-12-02): the port matched it on 384,642 values (largest
// difference 6.7e-8, float rounding) with identical granite / bronze painter
// calls (three shapes, LOD 0-2).
test("the owner's default gateway: dimensions, three colliders, a clear portal, the source painter calls", () => {
  const { dimensions, checks, colliders, recorders, state } = build({});
  assert.deepEqual(dimensions, { w: 5.86, h: 5.5, d: 1.34 });
  assert.deepEqual(colliders.map((c) => c.id), ["COL_LEFT_JAMB", "COL_RIGHT_JAMB", "COL_UPPER_ARCH"]);
  assert.deepEqual(checks, { traversable: true, hits: 0, colliderCount: 3 });
  assert.deepEqual(recorders.map((r) => r.calls.length), [3481, 274, 3474, 506, 506], "granite col / rough / bump, bronze col / rough");
  assert.equal(state.seed, A52_DEFAULT_STATE.seed);
});

test("walk through the opening in every shape; the jambs block, the arch is above head height", () => {
  for (const params of [{}, { archCurvature: 1, openingWidth: 5, openingHeight: 6 }, { archCurvature: 0.15, openingWidth: 3, openingHeight: 3, supportWidth: 0.5 }]) {
    const { index, colliders, state } = build({ params });
    for (let z = -2.5; z <= 2.5; z += 0.25) {
      for (const x of [-0.8, 0, 0.8]) {
        assert.equal(isFallenSkyCapsuleBlocked({ x: x * (state.params.openingWidth / 2 - 0.3) / 0.8, y: 0, z }, 0.28, index), false, JSON.stringify(params) + " through at z=" + z);
      }
    }
    const jamb = colliders[0].center;
    assert.equal(isFallenSkyCapsuleBlocked({ x: jamb[0], y: 0, z: 0 }, 0.28, index), true, "left jamb");
    assert.ok(colliders[2].center[1] - colliders[2].size[1] / 2 >= 1.8, "the arch box starts at the spring line");
  }
});

test("the arch intrados blends segmental, round and pointed as on the page", () => {
  assert.equal(evalArchPoint(0, 2, 1, 0.3).y, 1);
  assert.equal(evalArchPoint(1, 2, 1, 0.3).y, 0);
  assert.ok(evalArchPoint(0.5, 2, 1, 1).y < evalArchPoint(0.5, 2, 1, 0.3).y, "pointed shoulders sit lower");
  const state = resolveA52State({ params: { openingWidth: 9, columnBlocks: 1, carving: -1 }, layers: { pigment: { graniteHex: "grey", inkWash: 3 } } });
  assert.equal(state.params.openingWidth, 5);
  assert.equal(state.params.columnBlocks, 3);
  assert.equal(state.params.carving, 0);
  assert.equal(state.layers.pigment.graniteHex, "#7d848d");
  assert.equal(state.layers.pigment.inkWash, 1);
});

test("the join anchors and portal threshold are sockets", () => {
  const { sockets, state } = build({});
  const names = sockets.children.map((socket) => socket.name);
  assert.deepEqual(names, ["ANCHOR_LEFT_JOIN", "ANCHOR_RIGHT_JOIN", "ANCHOR_PORTAL_CENTER"]);
  const outer = state.params.openingWidth / 2 + state.params.supportWidth;
  assert.ok(Math.abs(sockets.getObjectByName("ANCHOR_RIGHT_JOIN").position.x - outer) < 1e-9);
});

test("the A52 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A52");
  assert.equal(module.serialize().state.seed, A52_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A52");
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "ANCHOR_PORTAL_CENTER"));
  module.dispose();
});
