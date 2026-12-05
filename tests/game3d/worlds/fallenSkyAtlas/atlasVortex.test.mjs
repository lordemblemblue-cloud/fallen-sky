import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument } from "./canvasStub.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import { createWaterSurfaceIndex } from "../../../../src/components/game3d/axe/world/game3dWaterSurface.mjs";
import {
  ATLAS_OVERWORLD,
  ATLAS_VORTEX_SOURCE,
  ATLAS_WATER_GROTTO,
  ATLAS_WHIRLPOOL,
  stepAtlasWhirlpool,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/vortex/atlasVortexTravel.mjs";
import {
  createOwnerLagoonVortex,
  ownerFunnelDepth,
  ownerVortexSurface,
  whirlpoolCutRect,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/vortex/ownerLagoonVortex.mjs";
import { FS2_WATER, fs2ReturnLanding, fs2TravelAllowed, isFS2Dungeon } from "../../../../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs";

const W = ATLAS_WHIRLPOOL;
const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document: atlasCanvasDocument });
const world = runtime.world;
const fullIndexCount = world.waterMesh.geometry.index.count;
const vortex = createOwnerLagoonVortex({ THREE, world, createCanvas: () => atlasCanvasDocument.createElement("canvas") });

const centroids = (mesh) => {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry, p = g.attributes.position, idx = g.index, v = new THREE.Vector3(), out = [];
  for (let t = 0; t < idx.count; t += 3) {
    let x = 0, z = 0;
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, idx.getX(t + k)).applyMatrix4(mesh.matrixWorld); x += v.x; z += v.z; }
    out.push({ x: x / 3, z: z / 3 });
  }
  return out;
};

test("the vortex sits where the atlas puts its ocean vortex, in deep enough water", () => {
  const ocean = world.activeVortices.find((o) => o.id === "ocean");
  assert.ok(ocean, "the atlas has an ocean vortex");
  assert.equal(world.getTerrainHeight(W.x, W.z) < W.waterY - 4.2, true, "the eye's floor is below the funnel's full depth");
  assert.equal(ocean.baseRing.visible, false, "the atlas ink ring under it is hidden");
});

test("only the atlas water cells under the vortex are cut out", () => {
  const rect = whirlpoolCutRect(world.waterMesh.geometry);
  assert.deepEqual([rect.x0, rect.x1, rect.z0, rect.z1], [906.25, 968.75, 125, 218.75]);
  const cellsAcross = (rect.x1 - rect.x0) / rect.cell, cellsDown = (rect.z1 - rect.z0) / rect.cell;
  assert.equal(vortex.cutTriangles, cellsAcross * cellsDown * 2);
  assert.equal(world.waterMesh.geometry.index.count, fullIndexCount - vortex.cutTriangles * 3);
  for (const c of centroids(world.waterMesh)) {
    assert.ok(!(c.x > rect.x0 && c.x < rect.x1 && c.z > rect.z0 && c.z < rect.z1), "no atlas water left in the cut");
  }
  // the disc reaches every side, so the fill only covers the corners and the margins
  assert.ok(W.x - W.discRadius >= rect.x0 && W.x + W.discRadius <= rect.x1);
  assert.ok(W.z - W.discRadius >= rect.z0 && W.z + W.discRadius <= rect.z1);
});

test("the fill and the disc rim meet the atlas water flat, at its height", () => {
  const fp = vortex.fill.geometry.attributes.position;
  for (let i = 0; i < fp.count; i++) assert.equal(fp.getY(i), Math.fround(W.waterY));
  vortex.update(1 / 60, 12.3, { x: W.x + 5, y: W.waterY, z: W.z });
  const dp = vortex.disc.geometry.attributes.position;
  let rimWorst = 0, eyeLowest = Infinity;
  for (let i = 0; i < dp.count; i++) {
    const r = Math.hypot(dp.getX(i) - W.x, dp.getZ(i) - W.z);
    if (r > W.discRadius - 1e-3) rimWorst = Math.max(rimWorst, Math.abs(dp.getY(i) - W.waterY));
    if (r < 1) eyeLowest = Math.min(eyeLowest, dp.getY(i));
  }
  assert.ok(rimWorst < 1e-5, `rim off the atlas water by ${rimWorst}`);
  assert.ok(eyeLowest < W.waterY - 3, "the eye is a deep funnel");
  // the fill's outer edge lies on the cut's square
  const rect = vortex.rect;
  for (let i = 1; i < fp.count; i += 2) {
    const x = fp.getX(i), z = fp.getZ(i);
    const onEdge = [Math.abs(x - rect.x0), Math.abs(x - rect.x1), Math.abs(z - rect.z0), Math.abs(z - rect.z1)].some((d) => d < 1e-3);
    assert.ok(onEdge, `fill vertex ${x},${z} is on the cut`);
  }
});

test("the swim surface follows the still funnel and the atlas water round it", () => {
  const index = createWaterSurfaceIndex();
  index.addMesh(world.waterMesh);
  for (const m of vortex.swimMeshes) assert.ok(index.addMesh(m) > 0);
  assert.ok(Math.abs(index.surfaceAt(W.x - 200, W.z) - W.waterY) < 1e-6, "open sea");
  assert.ok(Math.abs(index.surfaceAt(W.x + 28, W.z + 28) - W.waterY) < 1e-5, "fill corner");
  const eye = index.surfaceAt(W.x + 0.3, W.z + 0.2);
  assert.ok(eye < W.waterY - 3.5, `the eye is deep: ${eye}`);
  const at10 = index.surfaceAt(W.x + 10, W.z);
  const expect = W.waterY - ownerFunnelDepth(10 / W.scale, W.waterY - world.getTerrainHeight(W.x + 10, W.z));
  assert.ok(Math.abs(at10 - expect) < 0.25, `10 m out: ${at10} vs ${expect}`);
  // no hole anywhere on the way in
  for (let r = 0.5; r < 60; r += 0.5) assert.ok(Number.isFinite(index.surfaceAt(W.x - r, W.z + r * 0.3)), `water at ${r} m`);
});

test("the page's surface: at the eye it is the funnel alone, 4.14 m deep at the page's default spin", () => {
  const s = ownerVortexSurface(0, 0, 0, 0, 0, 5, { spin: W.spin, wave: W.wave });
  const ring = ownerVortexSurface(2.3, 0, 2.3, 0, 0, 5, { spin: W.spin, wave: W.wave });
  assert.ok(Math.abs(s.y + ownerFunnelDepth(0, 5)) < 1e-12);
  assert.ok(Math.abs(ownerFunnelDepth(0, 5) - (1.4 + 0.72 * 3.8)) < 1e-12);
  assert.ok(Math.abs(ring.foamFactor - (0.35 + 0.72 * 0.65)) < 0.01, "full foam on the throat ring (r = 1.3 + spin x 1.4)");
});

test("the whirlpool swirls a swimmer counter-clockwise, draws it in and takes it at the throat", () => {
  const waterAt = () => W.waterY;
  assert.equal(stepAtlasWhirlpool({ x: W.x + 30, y: W.waterY, z: W.z }, 0.016, { waterAt }), null, "outside the pull");
  assert.equal(stepAtlasWhirlpool({ x: W.x + 10, y: W.waterY + 4, z: W.z }, 0.016, { waterAt }), null, "in the air");
  assert.equal(stepAtlasWhirlpool({ x: W.x + 10, y: W.waterY, z: W.z }, 0.016, { waterAt, blocked: true }), null, "mounted");
  const step = stepAtlasWhirlpool({ x: W.x + 10, y: W.waterY, z: W.z }, 0.1, { waterAt });
  assert.equal(step.captured, false);
  assert.ok(step.dx < 0, "drawn inward");
  assert.ok(step.dz > 0, "turned counter-clockwise (+x to +z)");
  const taken = stepAtlasWhirlpool({ x: W.x + 1, y: W.waterY - 3.9, z: W.z }, 0.016, { waterAt: () => W.waterY - 4 });
  assert.equal(taken.captured, true);
  assert.equal(taken.target, FS2_WATER, "down to the owner's Whirlpool Grotto that main already plays");
  // a swimmer that does nothing is taken within a minute from the edge of the pull
  const p = { x: W.x + W.pullRadius - 0.5, y: W.waterY, z: W.z };
  let t = 0, down = false;
  for (; t < 60 && !down; t += 1 / 30) {
    const s = stepAtlasWhirlpool(p, 1 / 30, { waterAt });
    if (s.captured) down = true; else { p.x += s.dx; p.z += s.dz; }
  }
  assert.ok(down, "taken down");
  assert.ok(t > 3, `not at once (${t.toFixed(1)} s)`);
});

test("travel uses main's grotto rules: down only by the capture, back up only by its exit or death", () => {
  assert.equal(isFS2Dungeon(ATLAS_WATER_GROTTO), true);
  assert.equal(fs2TravelAllowed(ATLAS_OVERWORLD, ATLAS_WATER_GROTTO, ATLAS_VORTEX_SOURCE), true);
  assert.equal(fs2TravelAllowed(ATLAS_OVERWORLD, ATLAS_WATER_GROTTO, "portal"), false);
  assert.equal(fs2TravelAllowed(ATLAS_WATER_GROTTO, ATLAS_OVERWORLD, "fallen-sky-2-exit"), true);
  assert.equal(fs2TravelAllowed(ATLAS_WATER_GROTTO, ATLAS_OVERWORLD, "death-respawn"), true);
  // The owner (2026-12-05): out of the grotto "inside the water, away from the vortex", to swim to the surface and
  // leave the water: the way back is under the sea, well clear of the pull, a short swim from the beach.
  const back = fs2ReturnLanding(ATLAS_WATER_GROTTO);
  assert.ok(Math.hypot(back.x - W.x, back.z - W.z) > W.pullRadius * 2, "the way back lands well outside the pull");
  const ground = world.getTerrainHeight(back.x, back.z);
  assert.ok(ground < W.waterY - 3, `under the sea (${ground.toFixed(2)})`);
  assert.ok(back.surfacing?.depth > 0 && back.surfacing.depth < W.waterY - ground, "the player starts under water, above the bed");
  let shore = null;
  for (let s = 0; s <= 60 && shore === null; s++) if (world.getTerrainHeight(back.x - s, back.z) > W.waterY) shore = s;
  assert.ok(shore !== null && shore <= 30, `a beach within a short swim (${shore} m)`);
});

test("dispose puts the atlas water back as it was", () => {
  vortex.dispose();
  assert.equal(world.waterMesh.geometry.index.count, fullIndexCount);
  assert.equal(world.activeVortices.find((o) => o.id === "ocean").baseRing.visible, true);
});
