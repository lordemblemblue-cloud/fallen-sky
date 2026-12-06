import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument } from "./canvasStub.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import { createWaterSurfaceIndex } from "../../../../src/components/game3d/axe/world/game3dWaterSurface.mjs";
import {
  ATLAS_SAND_EXIT,
  ATLAS_SAND_PIT,
  createOwnerSandPit,
  stepAtlasSandPit,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/vortex/ownerSandPit.mjs";
import { orbitYawFacing } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/vortex/atlasDungeonExits.mjs";
import { FS2_OVERWORLD, FS2_SAND, fs2ReturnLanding, fs2TravelAllowed } from "../../../../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs";
import { collectFallenSkyBlockerShapes, createFallenSkyBlockerIndex } from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";
import { isFallenSkyPlayFootprintBlocked } from "../../../../src/components/game3d/worlds/fallenSkyAssets/playWorld.mjs";

// The owner (2026-12-05): "The desert will be different. It'll be an opening somewhere close to the dungeon where
// you'll be able to get out and resume your adventure. There should be a sand pit. The sand pit allows you to
// teleport to that particular area." The pit in the atlas desert takes the player down to the Sand-Fall Cavern; the
// cave mouth beside it is where the cavern's exit brings them back.
const P = ATLAS_SAND_PIT;
const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document: atlasCanvasDocument });
const world = runtime.world;
const terrainIndex = world.terrainMesh.geometry.index;
const terrainBefore = world.terrainMesh.geometry.attributes.position.array.slice();
const waterIndexBefore = world.waterMesh.geometry.index?.count ?? null;
const pit = createOwnerSandPit({ THREE, world });
scene.updateMatrixWorld(true);
const ray = new THREE.Raycaster();
const groundY = (x, z) => {
  ray.set(new THREE.Vector3(x, 1500, z), new THREE.Vector3(0, -1, 0));
  ray.far = 3000;
  return ray.intersectObject(world.terrainMesh, true)[0]?.point.y ?? null;
};

test("the pit is a funnel in open desert, flush with the terrain around it", () => {
  // since 2026-12-06 the atlas ground is the sculpted, indexed mesh (atlasTerrainSculpt.mjs); the facets before it
  // were unindexed. Either way the pit takes the ground's own triangles out over its square.
  assert.ok(terrainIndex === null || !!world.terrainMesh.geometry.userData.sculpt, "the atlas terrain is the facets or the sculpted ground");
  assert.ok(pit.removedTriangles > 0, "the terrain's own triangles over the pit are folded away");
  const eye = groundY(P.x, P.z), rim = groundY(P.x + P.radius, P.z), out = world.getTerrainHeight(P.x + P.patchHalf + 1, P.z);
  assert.ok(eye < rim - 4, `a deep funnel (eye ${eye.toFixed(2)}, rim ${rim.toFixed(2)})`);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const edge = P.patchHalf - 0.01;
    const inside = groundY(P.x + dx * edge, P.z + dz * edge), terrain = world.getTerrainHeight(P.x + dx * (edge + 0.02), P.z + dz * (edge + 0.02));
    assert.ok(Math.abs(inside - terrain) < 0.05, `no step at the patch edge (${inside.toFixed(3)} / ${terrain.toFixed(3)})`);
  }
  assert.ok(Math.abs(rim - out) < 1.5, "the rim meets the desert");
  const water = createWaterSurfaceIndex();
  water.addMesh(world.waterMesh);
  assert.equal(water.surfaceAt(P.x, P.z), null, "no sea shows in the pit");
  assert.equal(water.surfaceAt(ATLAS_SAND_EXIT.x, ATLAS_SAND_EXIT.z), null, "the way out is dry desert");
});

test("walking onto the sand is pulled in and taken down to the Sand-Fall Cavern; flying is not", () => {
  const actor = { x: P.x + 14, y: 0, z: P.z };
  actor.y = pit.surfaceAt(actor.x, actor.z);
  let captured = null;
  for (let i = 0; i < 1200 && !captured; i++) {
    const step = pit.step(actor, 1 / 30);
    assert.ok(step, "inside the funnel the sand always moves the player");
    if (step.captured) captured = step.target;
    else { actor.x += step.dx; actor.z += step.dz; actor.y = pit.surfaceAt(actor.x, actor.z); }
  }
  assert.equal(captured, FS2_SAND);
  assert.equal(fs2TravelAllowed(FS2_OVERWORLD, captured, "fallen-sky-2-capture"), true);
  assert.equal(pit.step({ x: P.x + 10, y: pit.surfaceAt(P.x + 10, P.z), z: P.z }, 1 / 30, { blocked: true }), null);
  assert.equal(pit.step({ x: P.x + 10, y: pit.surfaceAt(P.x + 10, P.z) + 6, z: P.z }, 1 / 30), null, "not from the air");
  assert.equal(pit.step({ x: P.x + P.radius + 3, y: 0, z: P.z }, 1 / 30), null);
  assert.equal(stepAtlasSandPit({ x: P.x, y: 0, z: P.z }, 1 / 30, { surfaceAt: () => 0 })?.captured, true);
});

test("the cave mouth is solid; the way out in front of it is free and faces the desert", () => {
  assert.ok(pit.solids.length >= 3);
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(pit.solids));
  const back = fs2ReturnLanding(FS2_SAND);
  assert.equal(back.exit, "sand-opening");
  assert.deepEqual([back.x, back.z], [ATLAS_SAND_EXIT.x, ATLAS_SAND_EXIT.z]);
  assert.ok(Math.hypot(back.x - P.x, back.z - P.z) > P.radius + 10, "well clear of the pit");
  const y = groundY(back.x, back.z);
  assert.ok(Number.isFinite(y));
  assert.equal(isFallenSkyPlayFootprintBlocked({ x: back.x, y, z: back.z }, 0.62, index), false);
  // the outcrop behind the mouth and its two pillars stand (the opening's own layout, turned to face the landing)
  const ox = ATLAS_SAND_EXIT.openingX, oz = ATLAS_SAND_EXIT.openingZ, turn = Math.atan2(back.x - ox, back.z - oz);
  const at = (lx, lz) => ({ x: ox + lx * Math.cos(turn) + lz * Math.sin(turn), z: oz - lx * Math.sin(turn) + lz * Math.cos(turn) });
  for (const [lx, lz, what] of [[0, -4.2, "outcrop"], [2.4, -0.6, "pillar"], [-2.4, -0.6, "pillar"]]) {
    const p = at(lx, lz);
    assert.equal(isFallenSkyPlayFootprintBlocked({ x: p.x, y: groundY(p.x, p.z), z: p.z }, 0.62, index), true, what);
  }
  // the camera's yaw puts the opening behind the player: walking on is walking away from it, onto open sand
  assert.equal(back.yaw, orbitYawFacing(back.x, back.z, 2 * back.x - ATLAS_SAND_EXIT.openingX, 2 * back.z - ATLAS_SAND_EXIT.openingZ));
  const forward = { x: -Math.sin(back.yaw), z: -Math.cos(back.yaw) };
  const toMouth = { x: ATLAS_SAND_EXIT.openingX - back.x, z: ATLAS_SAND_EXIT.openingZ - back.z };
  assert.ok(forward.x * toMouth.x + forward.z * toMouth.z < 0, "facing away from the mouth");
  for (let d = 1; d <= 12; d++) {
    const x = back.x + forward.x * d, z = back.z + forward.z * d, g = groundY(x, z);
    assert.equal(isFallenSkyPlayFootprintBlocked({ x, y: g, z }, 0.62, index), false, `open sand ${d} m on`);
  }
  assert.deepEqual(pit.exitLanding().yaw, back.yaw);
});

test("dispose gives the atlas its terrain and sea back", () => {
  pit.update(1 / 20, 0.5, { x: P.x, y: 0, z: P.z });
  pit.dispose();
  const now = world.terrainMesh.geometry.attributes.position.array;
  assert.equal(now.length, terrainBefore.length);
  assert.equal(world.terrainMesh.geometry.index?.count ?? null, terrainIndex?.count ?? null, "every triangle is back");
  let maxDiff = 0;
  for (let i = 0; i < now.length; i++) maxDiff = Math.max(maxDiff, Math.abs(now[i] - terrainBefore[i]));
  assert.equal(maxDiff, 0);
  assert.equal(world.waterMesh.geometry.index?.count ?? null, waterIndexBefore);
  assert.equal(scene.getObjectByName("atlas-sand-cavern-opening"), undefined);
});
