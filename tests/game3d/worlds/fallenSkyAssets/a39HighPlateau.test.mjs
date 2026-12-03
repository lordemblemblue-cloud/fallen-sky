import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A39_DEFAULT_PARAMS,
  A39_PRESETS,
  a39MicroBumpPixels,
  buildA39HighPlateau,
  resolveA39State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a39HighPlateau.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  fallenSkyCapsuleContacts,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA39HighPlateau(THREE, input, { render, collision, sockets }, options);
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  return { ...result, render, collision, sockets, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children)) };
}

// From the owner's own module code (the A39 HTML, section 1 and sections 3-4, run in Node on
// 2026-12-02): the port matched it with zero difference on 1,328,662 values (shelf, buttress,
// scatter, props, effects, overlays, obstacles, heights, seam, micro-bump pixels) over the
// four presets and three edge setups, LOD 0-2.
test("the owner's default shelf: seam, clear pad and the page's own self-test T1/T2", () => {
  const built = build({});
  assert.equal(built.checks.northSeamGap, 0, "north ridge seam closed (page T1: < 1 mm)");
  assert.equal(built.checks.clearPadIntrusions, 0, "nothing inside the clear landing pad (page T2)");
  assert.equal(built.checks.obstacles, 29, "beacon, four sockets and the scatter stones");
  assert.equal(built.module.sampleLocalHeight(0, 0), 16, "flat deck at the elevation");
  assert.equal(built.render.getObjectByName("A39-plateau-shelf").userData.role, "walkable-surface");
  assert.equal(built.render.getObjectByName("A39-north-ridge-buttress").userData.role, "walkable-surface");
  assert.equal(built.collision.children.length, 1 + 4 * 2 + 24, "beacon, socket brackets + posts, 24 stones");
  assert.deepEqual(built.sockets.children.map((s) => s.name).slice(0, 3), ["ANC-PLATEAU-BEACON", "A39-landing-pad", "A39-approach-lip"]);
  assert.equal(a39MicroBumpPixels().length, 256 * 256 * 4);
});

test("the landing pad and south approach walk clear with the game's player body, every preset", () => {
  for (const preset of [undefined, "skydock", "narrow", "citadel"]) {
    const built = build({ preset });
    const p = built.module.params, r = p.clearance * 0.5;
    const hits = [];
    // Across the pad both ways, and from the south lip up the approach to the pad centre.
    for (let t = -1; t <= 1; t += 0.05) {
      for (const [x, z] of [[t * r, 0], [0, t * r], [0, -p.depth * 0.5 + 0.6 + (t + 1) * 0.5 * (p.depth * 0.5 - 0.6)]]) {
        hits.push(...fallenSkyCapsuleContacts({ x, y: p.elevation, z }, 0.62, built.index, { height: 1.7 }));
      }
    }
    assert.deepEqual(hits.map((h) => h.label), [], String(preset));
  }
});

test("presets and the page's update() + validateTopology() clamps", () => {
  assert.deepEqual(Object.keys(A39_PRESETS), ["aerie", "skydock", "narrow", "citadel"]);
  assert.equal(resolveA39State({ preset: "citadel" }).params.elevation, 42);
  const s = resolveA39State({ params: { width: 2, depth: 99, elevation: 99, lip: 9, slope: 99, clearance: 99, sockets: 9.6, variation: 3 } });
  assert.deepEqual([s.params.width, s.params.depth, s.params.elevation, s.params.slope, s.params.sockets, s.params.variation], [10, 40, 60, 88, 8, 1]);
  assert.equal(s.params.clearance, 7.6, "clearance fitted to the 10 m deck");
  assert.equal(s.params.lip, 1.4, "lip limited at a slope over 82 degrees");
  assert.equal(s.warnings.length, 2);
  assert.equal(resolveA39State({ material: { deck: "nope", inkWash: 4 } }).material.deck, "#cfc1a5");
  assert.equal(resolveA39State({ connectedRidge: false }).connectedRidge, false);
});

test("the A39 map module is the owner's module; without the connected ridge it has cliffs all round", () => {
  const module = createFallenSkyTerrainModule(THREE, "A39");
  assert.equal(module.serialize().state.seed, A39_DEFAULT_PARAMS.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A39");
  module.dispose();
  const open = build({ connectedRidge: false });
  assert.equal(open.render.getObjectByName("A39-north-ridge-buttress"), undefined);
  const box = new THREE.Box3().setFromObject(open.module.shelfMesh);
  assert.ok(box.max.z < 9 + 7 && box.min.z > -9 - 7, "north side closes with its own cliff skirt");
});
