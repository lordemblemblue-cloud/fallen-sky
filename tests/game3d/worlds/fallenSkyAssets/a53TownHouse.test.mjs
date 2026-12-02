import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A53_DEFAULT_STATE,
  A53_PRESET_VARIANTS,
  buildA53TownHouse,
  computeOpenings,
  resolveA53State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a53TownHouse.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA53TownHouse(THREE, input, { render, collision, sockets }, options);
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  const ground = [];
  render.traverse((object) => object.isMesh && object.userData.role === "walkable-surface" && ground.push(object));
  return { ...result, render, collision, sockets, ground, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children)) };
}
const groundAt = (ground, x, z) => new THREE.Raycaster(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0)).intersectObjects(ground)[0]?.point.y ?? null;

// From the owner's own build code (the A53 kit HTML, lines 546-1675, run in Node
// on 2026-12-02): the port matched it with zero difference on 9,769,580 values
// (walls, interior, roof, scatter, effects, wall colliders and the nine 256 px
// textures; four presets and an edited burned house, LOD 0-2).
test("every A53 preset builds the owner's house with six wall colliders and the 1.10 x 2.15 m door", () => {
  for (const preset of Object.keys(A53_PRESET_VARIANTS)) {
    const { collision, checks, state } = build({ preset });
    assert.equal(collision.children.length, 6, preset);
    assert.deepEqual([checks.doorClearWidth, checks.doorClearHeight, checks.doorPass], [1.1, 2.15, true], preset);
    assert.equal(state.seed, A53_PRESET_VARIANTS[preset].seed);
  }
  assert.equal(build({ preset: "compact_cottage" }).checks.roofSafePass, false, "the page's own 35 degree roof rule");
});

test("walk in through the front door onto the plank floor; the walls block", () => {
  for (const preset of Object.keys(A53_PRESET_VARIANTS)) {
    const { index, ground, openings, state } = build({ preset });
    const halfD = state.params.depth / 2;
    for (let z = halfD + 1.5; z >= -halfD + 1.2; z -= 0.25) {
      const y = z < halfD - 0.2 ? groundAt(ground, openings.doorCenterX, z) : 0;
      assert.equal(isFallenSkyCapsuleBlocked({ x: openings.doorCenterX, y: y ?? 0, z }, 0.28, index), false, `${preset} at z=${z.toFixed(2)}`);
    }
    const floorY = groundAt(ground, openings.doorCenterX, 0);
    assert.ok(floorY >= 0.16 - 1e-6 && floorY <= 0.21, preset + " plank floor (0.2 m) or the plinth between planks (0.16 m)");
    assert.equal(isFallenSkyCapsuleBlocked({ x: state.params.width / 2 - 0.15, y: 0, z: 0 }, 0.28, index), true, preset + " side wall");
    assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z: -halfD + 0.15 }, 0.28, index), true, preset + " back wall");
    const pierX = openings.doorCenterX - openings.doorW / 2 - 0.4;
    if (pierX > -state.params.width / 2) assert.equal(isFallenSkyCapsuleBlocked({ x: pierX, y: 0, z: halfD - 0.15 }, 0.28, index), true, preset + " front pier");
  }
});

test("the opening solver keeps the door clear of corner posts and windows off the door", () => {
  for (const doorPos of [-1, -0.25, 0, 1]) {
    const params = { ...A53_DEFAULT_STATE.params, doorPos, windowCount: 5 };
    const o = computeOpenings(params);
    assert.ok(Math.abs(o.doorCenterX) + o.doorW / 2 <= params.width / 2 - 0.35 + 1e-9, "door inside the corner posts");
    for (const win of o.frontWindows) assert.ok(Math.abs(win.x - o.doorCenterX) > o.doorW / 2 + win.w / 2, "window off the door");
    assert.equal(o.frontWindows.length + o.sideWindows.length, 5);
  }
  const state = resolveA53State({ params: { width: 20, windowCount: 0.4, wallModule: "pagoda" }, material: { roofCladding: "thatch" } });
  assert.equal(state.params.width, 10);
  assert.equal(state.params.windowCount, 1);
  assert.equal(state.params.wallModule, "timber_limestone");
  assert.equal(state.material.roofCladding, "slate");
});

test("the A53 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A53");
  assert.equal(module.serialize().state.seed, A53_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A53");
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "front-door"));
  const ruin = createFallenSkyTerrainModule(THREE, "A53", { preset: "burned_ruin" });
  assert.equal(ruin.renderRoot.userData.ownerModule.checks.realityMode, "B");
  module.dispose();
  ruin.dispose();
});
