import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A59_DEFAULT_STATE,
  A59_PRESET_VARIANTS,
  buildA59CaveFormation,
  resolveA59State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a59CaveFormations.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA59CaveFormation(THREE, input, { render, collision, sockets }, options);
  return { ...result, render, collision, sockets };
}

// From the owner's own build code (the A59 HTML, lines 516-1438, run in Node on
// 2026-12-02): the port matched it with zero difference on 66,964 values (all
// layers, materials, shard instances, hull size and centre; four presets, LOD 0-2).
const SOURCE_GOLDEN = {
  default_shelf: { vertices: 288, sumY: 107.897, shards: 27, bounds: [1.1058, 1.4395, 1.4505], colliders: 1 },
  deep_stalactite: { vertices: 160, sumY: -79.0412, shards: 15, bounds: [1.0353, 1.5878, 0.9859], colliders: 1 },
  fractured_spire: { vertices: 512, sumY: 221.4347, shards: 48, bounds: [1.2863, 1.3616, 1.7229], colliders: 1 },
  micro_vein: { vertices: 192, sumY: 16.648, shards: 18, bounds: [0.4705, 0.489, 0.4399], colliders: 0 },
};

test("every A59 preset builds the owner's formation, shards and hull", () => {
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const { render, collision, checks, bounds, state } = build({ preset });
    const p = render.getObjectByName("A59-primary-formation").geometry.attributes.position.array;
    let sumY = 0;
    for (let i = 1; i < p.length; i += 3) sumY += p[i];
    assert.equal(p.length / 3, golden.vertices, preset);
    assert.ok(Math.abs(sumY - golden.sumY) < 1e-3, preset + " heights " + sumY);
    assert.equal(render.getObjectByName("A59-secondary-shards").count, golden.shards, preset + " shards");
    assert.deepEqual([bounds.x, bounds.y, bounds.z].map((v) => Number(v.toFixed(4))), golden.bounds, preset + " bounds");
    assert.equal(checks.colliderCount, golden.colliders, preset + " hull only from 0.65 m");
    const hull = collision.getObjectByName("A59-formation-hull");
    assert.equal(Boolean(hull), golden.colliders === 1);
    if (hull) assert.equal(hull.userData.role, "collider");
    assert.equal(state.seed, A59_PRESET_VARIANTS[preset].seed);
    assert.equal(state.archetype, A59_PRESET_VARIANTS[preset].archetype);
  }
});

test("the formation blocks where it stands and nowhere else", () => {
  const { collision } = build({});
  const scene = new THREE.Scene();
  scene.add(collision);
  scene.updateMatrixWorld(true);
  const solid = [];
  collision.traverse((object) => object.isMesh && object.userData.role === "collider" && solid.push(object));
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(solid));
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z: 0 }, 0.28, index), true, "into the cluster");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 1.2, y: 0, z: 0 }, 0.28, index), false, "beside it");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z: 1.3 }, 0.28, index), false, "behind it");
});

test("the owner's head-clearance, glow and anchor rules are reported", () => {
  assert.deepEqual(build({ preset: "deep_stalactite" }).checks, {
    colliderCount: 1, headClearanceMeters: 0.1499999999999998, clearancePass: false, glowPass: true, anchorPass: true,
  }, "the page's own deep stalactite hangs below 1.85 m in its reference room");
  // The page's rule: (1.15 - length x scaleY) + 0.85 >= 1.85, so even the shortest 0.2 m stalactite fails at scale 1.
  assert.equal(build({ preset: "deep_stalactite", params: { length: 0.2 } }).checks.clearancePass, false);
  assert.equal(build({ preset: "deep_stalactite", params: { length: 0.2 }, transform: { scale: [1, 0.5, 1] } }).checks.clearancePass, true);
  assert.equal(build({ params: { glow: 0.9 } }).checks.glowPass, false);
  assert.equal(build({ transform: { pos: [0.5, 0, 0] } }).checks.anchorPass, false);
  const { sockets } = build({ preset: "deep_stalactite" }, { baseY: 4 });
  const anchor = sockets.getObjectByName("formation-anchor");
  assert.equal(anchor.position.y, 4);
  assert.equal(anchor.userData.hanging, true);
});

test("presets, edits and clamping follow the owner's inspector bounds", () => {
  const state = resolveA59State({ preset: "micro_vein", params: { length: 9, clusterDensity: 30.4, glow: -1 }, pigments: { stone: "x" } });
  assert.equal(state.params.length, 2);
  assert.equal(state.params.clusterDensity, 24);
  assert.equal(state.params.glow, 0);
  assert.equal(state.pigments.stone, "limestone_wash");
  assert.equal(resolveA59State({ archetype: "stalagmite" }).archetype, "stalagmite");
  assert.equal(resolveA59State({ archetype: "nope" }).archetype, "shelf_cluster");
  const a = build({ seed: 1 }).render.getObjectByName("A59-primary-formation").geometry.attributes.position.array;
  const b = build({ seed: 2 }).render.getObjectByName("A59-primary-formation").geometry.attributes.position.array;
  assert.notDeepEqual(Array.from(a.slice(0, 90)), Array.from(b.slice(0, 90)), "seed changes the formation");
  const off = build({ layers: { effects: false } });
  assert.equal(off.render.getObjectByName("Layer_Effects").visible, false);
  assert.equal(off.render.getObjectByName("A59-primary-formation").material.emissiveIntensity, 0, "glow off with effects");
});

test("the A59 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A59");
  assert.equal(module.serialize().state.seed, A59_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A59");
  assert.ok(module.renderRoot.getObjectByName("A59-primary-formation"));
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "formation-anchor"));
  const hanging = createFallenSkyTerrainModule(THREE, "A59", { preset: "deep_stalactite", seed: 88214 });
  assert.equal(hanging.renderRoot.userData.ownerModule.archetype, "stalactite");
  module.dispose();
  hanging.dispose();
});
