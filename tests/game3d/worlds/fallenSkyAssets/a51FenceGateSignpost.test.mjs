import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A51_DEFAULT_STATE,
  buildA51FenceGateSignpost,
  createRecordingCanvas,
  resolveA51State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a51FenceGateSignpost.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const recorders = [];
  const result = buildA51FenceGateSignpost(THREE, input, { render, collision, sockets }, {
    canvasFactory: () => { const c = createRecordingCanvas(); recorders.push(c); return c; }, ...options,
  });
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  const solid = [];
  collision.traverse((object) => object.isMesh && object.userData.role === "collider" && solid.push(object));
  return { ...result, render, collision, sockets, recorders, solid, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(solid)) };
}

// From the owner's own build code (the A51 viewer HTML, lines 623-1580, run in
// Node on 2026-12-02): the port matched it with zero difference on 290,133
// values (geometry, ink edges, scatter, motes, every collider incl. the swinging
// gate leaf, gate clearance) and made the same drawing calls for the wood, bump
// and sign textures (four configurations, LOD 0-2).
test("the owner's default fence: 7 colliders, a closed gate and the source painter calls", () => {
  const { solid, recorders, gateOpenState, gatePassageClearM, bounds, checks, state } = build({});
  assert.equal(solid.length, 7, "4 posts, the fence span, the signpost and the gate leaf");
  assert.deepEqual(recorders.map((r) => r.calls.length), [953, 848, 541], "wood, bump and sign painter calls");
  assert.equal(gateOpenState, "BLOCKED");
  assert.equal(gatePassageClearM, 0);
  assert.deepEqual(bounds, { w: 5.05, h: 1.84, d: 1.35 });
  assert.ok(checks.fenceBoundsPass);
  assert.equal(state.seed, A51_DEFAULT_STATE.seed);
});

test("the closed gate blocks its portal; opened, the portal is clear; the fence always blocks", () => {
  const closed = build({}), open = build({ gateAngleDeg: 95 });
  const portal = closed.sockets.getObjectByName("gate-portal").position;
  for (const dz of [-0.6, 0, 0.6]) {
    assert.equal(isFallenSkyCapsuleBlocked({ x: portal.x, y: 0, z: dz }, 0.28, closed.index), dz === 0, "closed gate at dz=" + dz);
  }
  for (let z = -1.5; z <= 1.5; z += 0.1) {
    assert.equal(isFallenSkyCapsuleBlocked({ x: portal.x + 0.05, y: 0, z }, 0.28, open.index), false, "through the open gate at z=" + z.toFixed(1));
  }
  assert.equal(open.gateOpenState, "CLEAR");
  assert.ok(Math.abs(open.gatePassageClearM - 0.96) < 1e-9);
  assert.equal(isFallenSkyCapsuleBlocked({ x: -1, y: 0, z: 0 }, 0.28, open.index), true, "the fence span");
  assert.equal(isFallenSkyCapsuleBlocked({ x: -1, y: 0, z: 0.5 }, 0.28, open.index), false, "beside the fence");
});

test("the signpost stands on its own collider at its offset and yaw", () => {
  const { index, sockets, state } = build({ signOffsetX: -2.4, signOffsetZ: 1.2, signYawDeg: 40, signStyle: "roofed_kosatsu" });
  assert.equal(isFallenSkyCapsuleBlocked({ x: -2.4, y: 0, z: 1.2 }, 0.28, index), true, "signpost");
  const anchor = sockets.getObjectByName("sign-text-anchor");
  assert.equal(anchor.userData.text, state.signText);
  assert.ok(anchor.position.y > 1.4, "text anchor at the plaque height");
});

test("edits follow the owner's slider ranges and the page's material update", () => {
  const state = resolveA51State({ fenceLengthM: 9, railCount: 1.2, gateAngleDeg: 200, hingeSide: "up", palette: "x" });
  assert.equal(state.fenceLengthM, 4);
  assert.equal(state.railCount, 2);
  assert.equal(state.gateAngleDeg, 115);
  assert.equal(state.hingeSide, "left");
  assert.equal(state.palette, "aged_cedar");
  const plain = build({}), rusty = build({ rustPct: 100 });
  const ironOf = (b) => { let c = null; b.render.traverse((o) => { if (!c && o.isMesh && o.geometry.parameters?.width === 0.065) c = o.material.color.getHex(); }); return c; };
  assert.notEqual(ironOf(plain), ironOf(rusty), "rust edit tints the iron as on the page");
});

test("the A51 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A51");
  assert.equal(module.serialize().state.seed, A51_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A51");
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "gate-portal"));
  const open = createFallenSkyTerrainModule(THREE, "A51", { gateAngleDeg: 95 });
  assert.equal(open.renderRoot.userData.ownerModule.gate, "CLEAR");
  module.dispose();
  open.dispose();
});
