import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A63_DEFAULT_STATE,
  A63_PRESET_VARIANTS,
  buildA63MoonSanctuary,
  createRecordingCanvas,
  resolveA63State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a63MoonSanctuary.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA63MoonSanctuary(THREE, input, { render, collision, sockets }, { canvas: createRecordingCanvas(), ...options });
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  const ground = [], solid = [];
  render.traverse((object) => object.isMesh && object.userData.role === "walkable-surface" && ground.push(object));
  collision.traverse((object) => object.isMesh && object.userData.role === "collider" && solid.push(object));
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(solid));
  return { ...result, render, collision, sockets, ground, solid, index };
}

// From the owner's own module script (the A63 HTML, lines 461-1154, run in Node
// on 2026-12-02): the port matched it with zero difference on 212,970 values and
// made the same 2D drawing calls for the sigil wash (three presets, 3 / preset /
// 12 sockets, LOD 0-2).
const SOURCE_GOLDEN = {
  Source_Hexagonal_Sanctuary: { solids: 13, paintCalls: 1777, sockets: 9, bounds: [14.1, 4.07, 14.22] },
  High_Lunar_Convergence: { solids: 17, paintCalls: 1803, sockets: 11, bounds: [18.1, 4.07, 18.22] },
  Compact_Sealed_Shrine: { solids: 9, paintCalls: 1751, sockets: 7, bounds: [10.7, 4.07, 10.82] },
};

test("every A63 preset builds the owner's sanctuary and passes the owner's checks", () => {
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const { solid, canvas, sockets, bounds, checks, state } = build({ preset });
    assert.equal(solid.length, golden.solids, preset + " sockets, monoliths and obelisk");
    assert.equal(canvas.calls.length, golden.paintCalls, preset + " painter calls");
    assert.equal(sockets.children.length, golden.sockets, preset);
    assert.deepEqual([bounds.x, bounds.y, bounds.z].map((v) => Number(v.toFixed(3))), golden.bounds, preset);
    assert.equal(checks.seals, state.barrierSockets);
    assert.ok(checks.sealBarrierPass && checks.safeStagingPass && checks.propSeatPass, preset);
  }
  assert.equal(build({ preset: "Compact_Sealed_Shrine", barrierSockets: 12 }).checks.sealBarrierPass, false, "the page's spacing rule");
});

test("the dais is walked onto over its two low steps and across to the goddess anchor", () => {
  const { ground, index, state, sockets } = build({});
  const groundAt = (x, z) => new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObjects(ground)[0]?.point.y ?? 0;
  let previous = 0;
  // From the south (+Z, away from the north obelisk) along a line between monoliths.
  const angle = Math.PI / state.barrierSockets; // half way between seal 1 and seal 2
  for (let r = state.daisRadius + 1.5; r >= 0; r -= 0.1) {
    const x = Math.cos(Math.PI / 2 + angle) * r, z = Math.sin(Math.PI / 2 + angle) * r;
    const y = groundAt(x, z);
    assert.ok(y - previous <= 0.4 + 1e-9, "each rise is below a step at r=" + r.toFixed(1));
    assert.equal(isFallenSkyCapsuleBlocked({ x, y, z }, 0.28, index), false, "clear at r=" + r.toFixed(1));
    previous = y;
  }
  assert.ok(Math.abs(previous - state.daisHeight) < 1e-6, "on the dais top");
  assert.ok(sockets.getObjectByName("goddess-focal-anchor").position.distanceTo(new THREE.Vector3(0, state.daisHeight, 0)) < 1e-9);
});

test("seal stones, barrier sockets and the north obelisk are solid; the barrier panels are not", () => {
  const { index, render, sockets, state } = build({});
  const obelisk = render.getObjectByName("PrimaryNorthLunarAnchor").position;
  assert.equal(isFallenSkyCapsuleBlocked({ x: obelisk.x, y: 0, z: obelisk.z }, 0.28, index), true, "obelisk");
  const socketMesh = render.getObjectByName("A63-barrier-socket").position;
  assert.equal(isFallenSkyCapsuleBlocked({ x: socketMesh.x, y: state.daisHeight, z: socketMesh.z }, 0.28, index), true, "barrier socket");
  const monolith = render.getObjectByName("A63-sigil-monolith").position;
  assert.equal(isFallenSkyCapsuleBlocked({ x: monolith.x, y: state.daisHeight, z: monolith.z }, 0.28, index), true, "monolith");
  const panel = render.getObjectByName("A63-barrier-energy-panel").position;
  assert.equal(isFallenSkyCapsuleBlocked({ x: panel.x, y: state.daisHeight, z: panel.z }, 0.28, index), false, "barrier panel is drawn, not solid");
  const ring = sockets.getObjectByName("barrier-ring").userData;
  assert.equal(ring.role, "encounter-barrier");
  assert.ok(Math.abs(ring.radius - state.daisRadius * 0.88) < 1e-9);
});

test("presets, edits and clamping follow the owner's inspector ranges", () => {
  const state = resolveA63State({ preset: "High_Lunar_Convergence", daisRadius: 20, barrierSockets: 2, cyanAccent: "cyan" });
  assert.equal(state.daisRadius, 12);
  assert.equal(state.barrierSockets, 3);
  assert.equal(state.cyanAccent, "#67e8f9");
  assert.equal(resolveA63State({ preset: "nope" }).preset, "Source_Hexagonal_Sanctuary");
  const a = build({ seed: 1 }).canvas.calls, b = build({ seed: 2 }).canvas.calls;
  assert.notDeepEqual(a.slice(0, 40), b.slice(0, 40), "seed changes the ink wash");
});

test("the A63 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A63");
  assert.equal(module.serialize().state.seed, A63_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A63");
  assert.ok(module.renderRoot.getObjectByName("SanctuaryUpperDais"));
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "goddess-focal-anchor"));
  const shrine = createFallenSkyTerrainModule(THREE, "A63", { preset: "Compact_Sealed_Shrine" });
  assert.equal(shrine.renderRoot.userData.ownerModule.checks.seals, 4);
  assert.equal(Object.keys(A63_PRESET_VARIANTS).length, 3);
  module.dispose();
  shrine.dispose();
});
