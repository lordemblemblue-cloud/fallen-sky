import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A61_DEFAULT_STATE,
  A61_PRESET_VARIANTS,
  A61_RETURN_DOOR_FIX,
  buildA61HiddenChamber,
  resolveA61State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a61HiddenChamber.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA61HiddenChamber(THREE, input, { render, collision, sockets }, options);
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  const solid = [], ground = [];
  collision.traverse((object) => object.isMesh && object.userData.role === "collider" && solid.push(object));
  render.traverse((object) => object.isMesh && object.userData.role === "walkable-surface" && ground.push(object));
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(solid));
  return { ...result, render, collision, sockets, solid, ground, index };
}
const blocked = (index, x, z, y = 0) => isFallenSkyCapsuleBlocked({ x, y, z }, 0.28, index);
const groundAt = (ground, x, z) => {
  const hit = new THREE.Raycaster(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0)).intersectObjects(ground)[0];
  return hit ? hit.point.y : null;
};

// From the owner's own build code (the A61 HTML, lines 622-1878, run in Node on
// 2026-12-02): the port matched it with zero difference on 3,623,613 values
// (chamber, false wall rig, pigment, textures, scatter, glint and motes; four
// presets, LOD 0-2, false wall 0 / 60 / 100 % open), with A61_RETURN_DOOR_FIX off.
// `page` = the owner's geometry; `fixed` = with the return doorway correction.
const SOURCE_GOLDEN = {
  octagonal_sanctuary: { triangles: 318, solids: 19, fixed: [318, 19], ground: 3, bounds: { x: 13.45, y: 5.15, z: 11.95 } },
  vaulted_cavern: { triangles: 486, solids: 28, fixed: [510, 30], ground: 8, bounds: { x: 15.45, y: 6.15, z: 15.05 } },
  rectangular_crypt: { triangles: 306, solids: 15, fixed: [306, 15], ground: 6, bounds: { x: 11.95, y: 5.15, z: 13.9 } },
  circular_rotunda: { triangles: 474, solids: 32, fixed: [450, 30], ground: 3, bounds: { x: 19.45, y: 7.55, z: 18.1 } },
};

test("every A61 preset builds the owner's chamber and passes the owner's acceptance checks", () => {
  assert.equal(A61_RETURN_DOOR_FIX, true);
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const page = build({ preset }, { returnDoorFix: false });
    let pageTriangles = 0;
    page.render.traverse((object) => { if (object.isMesh && object.geometry.index) pageTriangles += object.geometry.index.count / 3; });
    assert.equal(pageTriangles, golden.triangles, preset + " (page)");
    assert.equal(page.solid.length, golden.solids, preset + " (page) solids are the drawn walls, slab and dais");
    const { render, solid, ground, checks, measuredBounds, state } = build({ preset });
    let triangles = 0;
    render.traverse((object) => { if (object.isMesh && object.geometry.index) triangles += object.geometry.index.count / 3; });
    assert.deepEqual([triangles, solid.length], golden.fixed, preset + " (with the doorway correction)");
    assert.equal(ground.length, golden.ground, preset + " floors, sill, steps, bypass floor");
    assert.deepEqual(measuredBounds, golden.bounds, preset);
    assert.ok(checks.visibilityPass && checks.pivotClearPass && checks.returnCheckpointPass && checks.questIsolatedPass, preset);
    assert.equal(checks.sightlinesBlocked, 16, preset + " sealed chamber hides its inside");
    assert.equal(checks.seamDeltaMm, 0);
    assert.equal(state.seed, A61_PRESET_VARIANTS[preset].seed);
    assert.equal(render.getObjectByName("HiddenChamberCeilingRoof").visible, true, "the ceiling is drawn in the game");
  }
});

test("the false wall seals the doorway and every opening mode clears it", () => {
  for (const preset of ["octagonal_sanctuary", "rectangular_crypt", "circular_rotunda"]) {
    const mode = A61_PRESET_VARIANTS[preset].params.falseWallMode;
    const thick = A61_PRESET_VARIANTS[preset].params.falseWallThick;
    assert.equal(blocked(build({ preset }).index, 0, -thick / 2), true, `${preset} (${mode}) sealed at 0 %`);
    assert.equal(blocked(build({ preset, params: { revealProgress: 100 } }).index, 0, -thick / 2), false, `${preset} (${mode}) open at 100 %`);
  }
});

test("with the wall open, the corridor walks straight into the sanctuary on its floor", () => {
  const { index, ground, state } = build({ params: { revealProgress: 100 } });
  const centreZ = -state.params.falseWallThick - state.params.roomDepth * 0.5;
  for (let z = 1.2; z >= centreZ; z -= 0.25) {
    assert.equal(blocked(index, 0, z), false, "walk in at z=" + z.toFixed(2));
    if (z < -0.1) assert.ok(Math.abs(groundAt(ground, 0, z)) < 1e-6, "ground under the feet at z=" + z.toFixed(2));
  }
  assert.equal(blocked(index, -2.6, -0.3), true, "the front wall beside the door");
  assert.equal(blocked(index, 0, centreZ - state.params.roomDepth * 0.5 - 0.1), true, "the back wall");
});

test("the return bypass leaves the chamber on its own floor (with the doorway correction; sealed on the page)", () => {
  for (const preset of Object.keys(A61_PRESET_VARIANTS)) {
    const fixed = build({ preset }), page = build({ preset }, { returnDoorFix: false });
    const exitZ = fixed.sockets.getObjectByName("return-exit").position.z;
    const y = fixed.state.params.floorOffset, end = fixed.state.params.roomWidth * 0.5 + 2.6;
    let pageClear = true;
    for (let x = 0; x <= end; x += 0.1) {
      for (const dz of [-0.3, 0, 0.3]) assert.equal(blocked(fixed.index, x, exitZ + dz, y), false, `${preset}: out along the corridor at x=${x.toFixed(1)}, dz=${dz}`);
      assert.ok(Math.abs(groundAt(fixed.ground, x, exitZ) - y) < 1e-6, `${preset}: ground at x=${x.toFixed(1)}`);
      if (blocked(page.index, x, exitZ, y)) pageClear = false;
    }
    assert.equal(pageClear, false, preset + ": the page's own doorway does not reach the corridor");
  }
  const { index, sockets } = build({});
  const checkpoint = sockets.getObjectByName("checkpoint").position;
  assert.equal(blocked(index, checkpoint.x, checkpoint.z), true, "the checkpoint dais is solid");
  const names = sockets.children.map((socket) => socket.name);
  assert.deepEqual(names, ["corridor-threshold", "reveal-trigger", "quest-trigger", "checkpoint", "return-exit"]);
});

test("a sunken chamber is reached by the owner's transition steps", () => {
  const { ground, state } = build({ preset: "vaulted_cavern", params: { revealProgress: 100 } });
  const steps = ground.filter((mesh) => mesh.name.startsWith("FloorTransitionStep_"));
  assert.equal(steps.length, Math.round(1.2 / 0.22));
  let previous = 0;
  for (let z = -state.params.falseWallThick - 0.1; z > -state.params.falseWallThick - 1.65; z -= 0.15) {
    const y = groundAt(ground, 0, z);
    assert.ok(y <= previous + 1e-6 && previous - y <= 0.4, "steps go down by less than a step height at z=" + z.toFixed(2));
    previous = y;
  }
});

test("presets, edits and clamping follow the owner's inspector ranges", () => {
  const state = resolveA61State({ preset: "circular_rotunda", params: { roomWidth: 40, falseWallMode: "spin", revealProgress: 33.6 }, material: { roughness: 0 } });
  assert.equal(state.params.roomWidth, 24);
  assert.equal(state.params.falseWallMode, "drop");
  assert.equal(state.params.revealProgress, 34);
  assert.equal(state.material.roughness, 0.15);
  assert.equal(state.cutawayCeiling, false);
  assert.equal(resolveA61State({ cutawayCeiling: true }).cutawayCeiling, true);
  assert.equal(resolveA61State({ preset: "nope" }).preset, "octagonal_sanctuary");
});

test("the A61 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A61");
  assert.equal(module.serialize().state.seed, A61_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A61");
  assert.ok(module.renderRoot.getObjectByName("FalseWallSecretSlab"));
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "quest-trigger"));
  const open = createFallenSkyTerrainModule(THREE, "A61", { params: { revealProgress: 100 } });
  assert.ok(Math.abs(open.renderRoot.getObjectByName("FalseWallKinematicRig").rotation.y + 95 * Math.PI / 180) < 1e-9);
  module.dispose();
  open.dispose();
});
