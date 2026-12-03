import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  A38_DEFAULT_PARAMS,
  A38_PRESETS,
  a38MicroBumpPixels,
  buildA38RidgeSwitchback,
  resolveA38State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a38RidgeSwitchback.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  fallenSkyCapsuleContacts,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA38RidgeSwitchback(THREE, input, { render, collision, sockets }, options);
  const scene = new THREE.Scene();
  scene.add(render, collision);
  scene.updateMatrixWorld(true);
  return { ...result, render, collision, sockets, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(collision.children)) };
}

// Walk the trail polyline (four steps per sample) with the game's player body (0.62 m, 1.7 m tall).
function trailContacts(built) {
  const m = built.module.root.matrixWorld, hits = new Map();
  const S = built.trailSamples;
  for (let i = 1; i < S.length; i++) for (let k = 0; k < 4; k++) {
    const t = k / 4, a = S[i - 1], c = S[i];
    const p = new THREE.Vector3(a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t, a.z + (c.z - a.z) * t).applyMatrix4(m);
    for (const contact of fallenSkyCapsuleContacts({ x: p.x, y: p.y, z: p.z }, 0.62, built.index, { height: 1.7 })) {
      hits.set(contact.label, (hits.get(contact.label) || 0) + 1);
    }
  }
  return Object.fromEntries(hits);
}

// From the owner's own module code (the A38 HTML, section 1 and sections 3-4, run in
// Node on 2026-12-02): the port matched it with zero difference on 2,347,618 values
// (ridge, aprons, scatter, mist, overlays, anchors, trail samples, audits, seam gap,
// micro-bump pixels) over the four presets and two edge setups, LOD 0-2.
test("the owner's default ridge: trail, seam and the page's own corridor audit", () => {
  const built = build({});
  assert.equal(built.trailSamples.length, 141);
  assert.equal(built.trailStats.totalLen.toFixed(1), "347.0");
  assert.equal(built.trailStats.elevGain.toFixed(2), "37.60");
  assert.equal(built.checks.continuousForward, true);
  assert.equal(built.checks.hairpinPinch, false);
  assert.ok(built.checks.maxSeamGap < 1e-5, "apron seams within the page's < 1 mm");
  // The page's audit (its acceptance test wants 0) reports 4 with the page's cairn placement
  // and 3 with the cairn fix; the rest are rocks it treats as circles of 1.1 x their scale,
  // whose real shapes stay off the trail (next test).
  assert.equal(build({}, { cairnClearanceFix: false }).checks.obstructed, 4);
  assert.equal(built.checks.obstructed, 3);
  assert.equal(built.collision.children.length, 56, "the cairn base and 55 outcrop rocks");
  assert.equal(built.sockets.children.length, 18, "three anchors and fifteen trail points");
  assert.equal(built.render.getObjectByName("A38-ridgeline").userData.role, "walkable-surface");
  assert.equal(a38MicroBumpPixels().length, 256 * 256 * 4);
});

test("the trail walks clear with the game's player body in every preset (cairn fix on)", () => {
  for (const preset of [undefined, "twin", "crest", "steep"]) {
    assert.deepEqual(trailContacts(build({ preset })), {}, String(preset));
  }
  // The page's placement: in High Crest Traverse its cairn sits where another leg of the trail
  // passes (the page's audit counts it too). A38_CAIRN_CLEARANCE_FIX moves it out.
  assert.deepEqual(trailContacts(build({ preset: "crest" }, { cairnClearanceFix: false })), { "A38-cairn-collider": 2 });
  const fixed = build({}).module.anchorCairn.localPos, page = build({}, { cairnClearanceFix: false }).module.anchorCairn.localPos;
  assert.equal(fixed.z, page.z, "same spot along the ridge");
  assert.ok(Math.abs(fixed.x) > Math.abs(page.x), "moved further out on the same side");
});

test("presets go through the page's update() clamps", () => {
  assert.deepEqual(Object.keys(A38_PRESETS), ["alpine", "twin", "crest", "steep"]);
  const twin = resolveA38State({ preset: "twin" }).params;
  assert.equal(twin.ridgeLength, 140);
  assert.equal(twin.crestCount, 2);
  const s = resolveA38State({ params: { ridgeLength: 999, trailWidth: 1, crestCount: 9.6, grade: 50, switchbackRadius: 1, shoulder: 9, ridgeDirection: -25 } }).params;
  assert.deepEqual([s.ridgeLength, s.trailWidth, s.crestCount, s.grade, s.switchbackRadius, s.shoulder, s.ridgeDirection], [400, 2, 6, 22, 2.5, 3, 335]);
  assert.equal(resolveA38State({ seed: 12 }).params.seed, 12);
  assert.equal(resolveA38State({ material: { grass: "red", inkWash: 4 } }).material.grass, "#4c6e46");
});

test("the A38 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A38");
  assert.equal(module.serialize().state.seed, A38_DEFAULT_PARAMS.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A38");
  assert.equal(module.renderRoot.userData.ownerModule.trailStats.totalLen.toFixed(1), "347.0");
  const ground = [];
  module.renderRoot.traverse((o) => { if (o.isMesh && o.userData.role === "walkable-surface") ground.push(o.name); });
  assert.deepEqual(ground, ["A38-ridgeline", "A38-south-apron", "A38-north-apron"]);
  module.dispose();
});
