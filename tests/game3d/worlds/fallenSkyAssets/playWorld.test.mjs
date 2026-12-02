import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  FALLEN_SKY_PLAY_CHUNK_METERS,
  FALLEN_SKY_PLAY_REGION,
  FALLEN_SKY_PLAY_START,
  FALLEN_SKY_PLAY_WORLD_HALF_METERS,
  createFallenSkyPlayableWorldManifest,
  isFallenSkyPlayFootprintBlocked,
  isFallenSkyPlayRegion,
  isInsideFallenSkyPlayBounds,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/playWorld.mjs";
import { createFallenSkySceneRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAssets/sceneRuntime.mjs";

test("the Play world manifest includes the streamed atlas and opening landmarks", () => {
  const manifest = createFallenSkyPlayableWorldManifest();
  const ids = manifest.entries.map((entry) => entry.instanceId);

  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.units, "meters");
  assert.equal(manifest.chunkSize, FALLEN_SKY_PLAY_CHUNK_METERS);
  assert.ok(manifest.entries.length > 20000);
  assert.equal(new Set(ids).size, ids.length, "world entry IDs must be unique");
  assert.ok(ids.some((id) => id.startsWith("terrain:forest:")));
  assert.ok(ids.includes("map02:merchant-staging"));
  assert.ok(ids.includes("map03:boss-arena"));
});

test("Play bounds and spawn are finite, centered, and inside the proposed atlas", () => {
  assert.equal(FALLEN_SKY_PLAY_REGION, "fallen-sky-world");
  assert.equal(isFallenSkyPlayRegion(FALLEN_SKY_PLAY_REGION), true);
  assert.equal(isFallenSkyPlayRegion("wolfveil"), false);
  assert.ok(Number.isFinite(FALLEN_SKY_PLAY_START.y));
  assert.ok(isInsideFallenSkyPlayBounds(FALLEN_SKY_PLAY_START.x, FALLEN_SKY_PLAY_START.z));
  assert.ok(isInsideFallenSkyPlayBounds(-FALLEN_SKY_PLAY_WORLD_HALF_METERS, 0));
  assert.equal(isInsideFallenSkyPlayBounds(FALLEN_SKY_PLAY_WORLD_HALF_METERS + 1, 0), false);
});

test("spawn has walkable ground and clear collision, and streaming follows the player", () => {
  const manifest = createFallenSkyPlayableWorldManifest();
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  const runtime = createFallenSkySceneRuntime(THREE, root, manifest, {
    chunkSize: FALLEN_SKY_PLAY_CHUNK_METERS,
    chunkRadius: 1,
    initialFocus: FALLEN_SKY_PLAY_START,
  });

  try {
    scene.updateMatrixWorld(true);
    const surfaces = runtime.getWalkableSurfaces();
    const blockers = runtime.getBlockingColliders();
    const blockerBounds = blockers.map((mesh) => {
      mesh.updateWorldMatrix(true, false);
      const box = new THREE.Box3().setFromObject(mesh);
      return { minX:box.min.x, maxX:box.max.x, minY:box.min.y, maxY:box.max.y, minZ:box.min.z, maxZ:box.max.z };
    });
    const ray = new THREE.Raycaster(
      new THREE.Vector3(FALLEN_SKY_PLAY_START.x, 1500, FALLEN_SKY_PLAY_START.z),
      new THREE.Vector3(0, -1, 0),
    );
    const ground = ray.intersectObjects(surfaces, true)[0]?.point;

    assert.ok(surfaces.length > 0, "initial stream window must expose walkable surfaces");
    assert.ok(Number.isFinite(ground?.y), "spawn ray must hit terrain");
    assert.ok(Math.abs(ground.y - FALLEN_SKY_PLAY_START.y) < 0.08, "spawn should start at the measured floor");
    const blockedAtSpawn = isFallenSkyPlayFootprintBlocked(FALLEN_SKY_PLAY_START, 0.62, blockerBounds);
    assert.equal(blockedAtSpawn, false, "spawn footprint must not overlap a blocking collider");
    assert.ok(blockerBounds.length > 0, "nearby map props must expose blocking collision");
    const obstacle = blockerBounds[0];
    assert.equal(isFallenSkyPlayFootprintBlocked({
      x:(obstacle.minX + obstacle.maxX) / 2,
      y:obstacle.minY,
      z:(obstacle.minZ + obstacle.maxZ) / 2,
    }, 0.1, [obstacle]), true, "a player footprint overlapping a prop collider must be rejected");

    const originalChunks = runtime.loadedChunkIds;
    runtime.updateFocus({ x: 96, y: 0, z: FALLEN_SKY_PLAY_START.z });
    scene.updateMatrixWorld(true);
    assert.notDeepEqual(runtime.loadedChunkIds, originalChunks);
    assert.ok(runtime.loadedChunkIds.includes("2,0"));
    assert.ok(runtime.getWalkableSurfaces().length > 0);
  } finally {
    runtime.dispose();
  }

  assert.equal(root.children.length, 0, "disposing the streamed map must release module roots");
});
