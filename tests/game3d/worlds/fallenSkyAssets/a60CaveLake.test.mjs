import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import * as WGPU from "three/webgpu";
import { resolveNodeTwin } from "../../../../src/lib/webgpuMaterialTwins.js";
import {
  A60_DEFAULT_STATE,
  A60_PRESET_VARIANTS,
  buildA60CaveLake,
  evaluateBasinHeight,
  evaluateSharedWaveHeight,
  resolveA60State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/owner/a60CaveLake.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";

function build(input = {}, options = {}) {
  const render = new THREE.Group(), collision = new THREE.Group(), sockets = new THREE.Group();
  const result = buildA60CaveLake(THREE, input, { render, collision, sockets }, options);
  return { ...result, render, collision, sockets };
}

// From the owner's own module script (the A60 HTML, lines 507-1365, run in Node
// on 2026-12-02): the port matched it with zero difference on 439,398 values
// (water tiles, basin, scatter, mist, motes, uniforms, measurements, and 6 s of
// drips and splash rings; three presets, LOD 0-2). The vertex shader is the
// owner's text; the fragment shader differs only by uBasinCentre.
const SOURCE_GOLDEN = {
  Default_Cave_Pool: { vertices: 625, sumY: -257.15, height: 3.92, slope: 22, depth: 2.4, swimmable: true },
  Deep_Submerged_Sanctuary: { vertices: 625, sumY: -1499.6108, height: 4.706, slope: 26, depth: 5.25, swimmable: true },
  Shallow_Steep_Warning_Case: { vertices: 625, sumY: 417.3445, height: 2.64, slope: 16.7083, depth: 0.3, swimmable: false },
};

test("every A60 preset builds the owner's basin, tiles and scatter and reports the owner's checks", () => {
  for (const [preset, golden] of Object.entries(SOURCE_GOLDEN)) {
    const { render, checks, bounds } = build({ preset });
    const shell = render.getObjectByName("CaveBasinShell");
    const p = shell.geometry.attributes.position.array;
    let sumY = 0;
    for (let i = 1; i < p.length; i += 3) sumY += p[i];
    assert.equal(p.length / 3, golden.vertices, preset);
    assert.ok(Math.abs(sumY - golden.sumY) < 1e-3, preset + " basin " + sumY);
    assert.ok(Math.abs(bounds.y - golden.height) < 1e-3 && Math.abs(bounds.x - 14.4) < 1e-6, preset + " bounds");
    assert.ok(Math.abs(checks.exitSlopeDeg - golden.slope) < 1e-3, preset + " exit slope");
    assert.ok(Math.abs(checks.waterDepth - golden.depth) < 1e-9, preset + " depth");
    assert.equal(checks.swimmablePass, golden.swimmable, preset + " swimmable");
    assert.ok(checks.shorelineExitPass && checks.waveSeamPass, preset);
    assert.equal(render.getObjectByName("Layer_Water").children.length, 9, "3 x 3 water tiles of 4 m");
    assert.equal(shell.userData.role, "walkable-surface", "the basin is the ground");
  }
});

test("the lake has no walls, its tiles are water, and the safe exit climbs out at the owner's slope", () => {
  const { collision, render, sockets, state } = build({});
  let solid = 0;
  collision.traverse((object) => { if (object.isMesh) solid++; });
  assert.equal(solid, 0, "the page has no solid colliders");
  for (const tile of render.getObjectByName("Layer_Water").children) assert.equal(tile.userData.role, "water-surface");
  const exit = sockets.getObjectByName("north-safe-exit").position;
  assert.ok(Math.abs(exit.z + 7.2) < 1e-9 && exit.y > state.waterLevel, "the north exit leaves the water at the basin edge");
  const ramp = [];
  for (let z = -5.4; z <= -2.7; z += 0.3) ramp.push(evaluateBasinHeight(state, 0, z, 6.6));
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i - 1] >= ramp[i] - 1e-9, "the exit corridor only climbs going north");
});

test("drips fall from the owner's emitters and ring the water where they land, wherever the lake is placed", () => {
  const holder = new THREE.Group();
  holder.position.set(-698.5, 12, 220);
  const { render, ticker, waterMaterial } = build({});
  holder.add(render);
  holder.updateMatrixWorld(true);
  for (let f = 1; f <= 360; f++) ticker.step(1 / 60, 50 + f / 60);
  const u = waterMaterial.uniforms;
  assert.deepEqual(u.uBasinCentre.value.toArray(), [-698.5, 220], "depth shading measured from the lake itself");
  const rings = u.uSplashPos.value.filter((ring) => ring.z > 50);
  assert.equal(rings.length, 4, "splash rings recorded");
  for (const ring of rings) assert.ok(Math.hypot(ring.x + 698.5, ring.y - 220) < 7.5, "rings land on this lake in world space");
  assert.equal(u.uTime.value, 56);
});

test("the water shader keeps the owner's wave field and has a WebGPU twin that builds WGSL", () => {
  const { waterMaterial, render } = build({});
  assert.equal(evaluateSharedWaveHeight(1, 2, 3, 0, 1.2), 0);
  assert.ok(Math.abs(evaluateSharedWaveHeight(-2.000001, 0.75, 1.25, 0.06, 1.2) - evaluateSharedWaveHeight(-1.999999, 0.75, 1.25, 0.06, 1.2)) < 1e-4);
  assert.match(waterMaterial.vertexShader, /float calcWave\(vec2 wp, float t\)/);
  assert.match(waterMaterial.fragmentShader, /length\(vWorldPos\.xz - uBasinCentre\)/);
  const twin = resolveNodeTwin(waterMaterial);
  assert.equal(twin?.isNodeMaterial, true);
  const renderer = new WGPU.WebGPURenderer({ canvas: {} });
  renderer.backend.device = { features: new Set(), limits: {} };
  const scene = new WGPU.Scene(), camera = new WGPU.PerspectiveCamera();
  const mesh = new WGPU.Mesh(render.getObjectByName("WaterTile_4m_0_0").geometry, twin);
  scene.add(mesh);
  const builder = renderer.backend.createNodeBuilder(mesh, renderer);
  Object.assign(builder, { scene, camera, material: twin, lightsNode: renderer.lighting.getNode(scene, camera) });
  builder.context.material = twin;
  builder.build();
  assert.doesNotMatch(builder.vertexShader, /\b(dpdx|dpdy|fwidth|textureSample)\s*\(/, "vertex stage");
  assert.match(builder.fragmentShader, /v_a60World/);
});

test("presets, edits and clamping follow the owner's inspector ranges", () => {
  const state = resolveA60State({ preset: "Deep_Submerged_Sanctuary", depth: 9, gridCount: 7.4, bankGradient: 1, deepTeal: "red" });
  assert.equal(state.depth, 6);
  assert.equal(state.gridCount, 5);
  assert.equal(state.bankGradient, 5);
  assert.equal(state.deepTeal, "#073944");
  assert.equal(resolveA60State({ preset: "nope" }).preset, "Default_Cave_Pool");
  assert.equal(build({ gridCount: 2 }).render.getObjectByName("Layer_Water").children.length, 4);
  const a = build({ seed: 1 }).render.getObjectByName("A60-drip-stalactite").position.toArray();
  const b = build({ seed: 2 }).render.getObjectByName("A60-drip-stalactite").position.toArray();
  assert.notDeepEqual(a, b, "seed moves the drip emitters");
  assert.deepEqual(build({ seed: 2 }).sockets.getObjectByName("drip-anchor").position.toArray().filter((_, i) => i !== 1), [0, -1.2], "the protected anchor stays");
});

test("the A60 map module is the owner's module with the owner's default seed", () => {
  const module = createFallenSkyTerrainModule(THREE, "A60");
  assert.equal(module.serialize().state.seed, A60_DEFAULT_STATE.seed);
  assert.equal(module.renderRoot.userData.ownerModule.id, "A60");
  assert.ok(module.renderRoot.getObjectByName("CaveBasinShell"));
  assert.ok(module.getAnchors().some((anchor) => anchor.name === "north-safe-exit"));
  const deep = createFallenSkyTerrainModule(THREE, "A60", { preset: "Deep_Submerged_Sanctuary" });
  assert.equal(deep.renderRoot.userData.ownerModule.checks.waterDepth, 5.25);
  assert.equal(Object.keys(A60_PRESET_VARIANTS).length, 3);
  module.dispose();
  deep.dispose();
});
