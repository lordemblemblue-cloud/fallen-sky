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
import {
  FALLEN_SKY_A37_MOUNTAIN_SITES,
  FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO,
  createFallenSkyWorldAtlasDraftManifest,
  sampleFallenSkyWorldDraftBaseHeight,
  sampleFallenSkyWorldDraftHeight,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/worldAtlasDraft.mjs";
import { sampleA37MountainRelief } from "../../../../src/components/game3d/worlds/fallenSkyAssets/a37MountainProfile.mjs";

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
  assert.equal(ids.filter((id) => id.startsWith("map02:road:")).length, 6, "the source-sized A01 opening trail should be included in Play");
  assert.ok(ids.some((id) => id.startsWith("map02:canopy:")), "opening canopy modules should be in the Play manifest");
  assert.ok(ids.filter((id) => id.startsWith("map02:canopy:") || id.startsWith("map02:canopy-cluster:")).length >= 36, "the opening should load a closer, layered A20/A21 forest edge");
  const openingConnector = manifest.entries
    .filter((entry) => entry.instanceId.startsWith("route:opening-connector:"))
    .sort((a, b) => b.position.z - a.position.z);
  assert.equal(openingConnector.length, 7, "the modular opening road should connect the pilot trail to the trade road");
  for (let index = 1; index < openingConnector.length; index++) {
    const gap = openingConnector[index - 1].position.z - openingConnector[index].position.z;
    assert.ok(gap > 4.7 && gap <= 4.8,
      "A01 connector tiles should touch with only a small overlap");
  }
  const tradeRoadStart = manifest.entries.find((entry) => entry.instanceId === "route:trade-road:0");
  const tradeRoadGap = openingConnector.at(-1).position.z - tradeRoadStart.position.z;
  assert.ok(tradeRoadGap > 4.7 && tradeRoadGap <= 4.8,
    "the connector should meet the first overland road module");
  const pilotRoadEnd = manifest.entries.find((entry) => entry.instanceId === "map02:road:6");
  assert.ok(pilotRoadEnd.position.z - openingConnector[0].position.z <= 4.8,
    "the connector should meet the end of the source-sized opening trail");
  assert.ok(ids.filter((id) => id.startsWith("map02:forest-detail:")).length >= 12, "the opening should include A16/A17/A18 ground detail");
  assert.ok(ids.includes("map03:boss-arena"));
});

test("terrain cells share one sculpted heightfield and A37 peaks shape the range", () => {
  const manifest = createFallenSkyWorldAtlasDraftManifest();
  const groundCells = manifest.entries.filter((entry) => entry.state.worldTerrainCell);
  const carvedMountains = manifest.entries.filter((entry) => entry.state.worldMountainCarve);

  assert.equal(groundCells.length, FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO.terrainTileCount);
  const terrainModuleByBiome = { forest: "A14", marsh: "A14", snow: "A36", desert: "A30", ash: "A35" };
  for (const cell of groundCells) {
    const biome = cell.instanceId.split(":")[1];
    assert.equal(cell.uploadId, terrainModuleByBiome[biome], biome + " terrain should repeat its matching source family");
  }
  assert.deepEqual(new Set(groundCells.map((entry) => entry.uploadId)), new Set(["A14", "A30", "A35", "A36"]));
  assert.equal(carvedMountains.length, FALLEN_SKY_A37_MOUNTAIN_SITES.length);
  assert.ok(manifest.entries.filter((entry) => entry.instanceId.startsWith("forest-tree:")).length > 6000,
    "the 8 km forest should have layered tree dressing beyond the opening ring");
  const openingMountains = FALLEN_SKY_A37_MOUNTAIN_SITES.filter((site) => site.region === "map02");
  assert.equal(openingMountains.length, 13);
  assert.equal(carvedMountains.filter((entry) => entry.instanceId.startsWith("map02:opening-mountain:")).length, 13, "the opening should use overlapping A37 relief profiles to shape its valley");
  assert.ok(openingMountains.every((site) => Math.hypot(site.x, site.z) < 700),
    "A37 source profiles should form a continuous near ridge around the opening valley");
  const valleyRelief = sampleFallenSkyWorldDraftHeight(0, -140) - sampleFallenSkyWorldDraftBaseHeight(0, -140);
  const westPeakX = -340 + 22 * 2.6, westPeakZ = -140 - 5 * 2.6;
  const eastPeakX = 340 - 26 * 2.6, eastPeakZ = -140 + 12 * 2.6;
  const westPeakRelief = sampleFallenSkyWorldDraftHeight(westPeakX, westPeakZ) - sampleFallenSkyWorldDraftBaseHeight(westPeakX, westPeakZ);
  const eastPeakRelief = sampleFallenSkyWorldDraftHeight(eastPeakX, eastPeakZ) - sampleFallenSkyWorldDraftBaseHeight(eastPeakX, eastPeakZ);
  assert.ok(westPeakRelief > valleyRelief + 30 && eastPeakRelief > valleyRelief + 20,
    "fused A37 ridges should rise clearly above the open walkable valley floor");
  assert.ok(carvedMountains.every((entry) => entry.uploadId === "A37"));

  for (const site of FALLEN_SKY_A37_MOUNTAIN_SITES) {
    const peakX = site.x + 22 * site.scale;
    const peakZ = site.z - 5 * site.scale;
    const sourcePeak = sampleA37MountainRelief(22, -5, site.seed) * site.scale;
    const sculptedPeak = sampleFallenSkyWorldDraftHeight(peakX, peakZ);
    const unsculptedGround = sampleFallenSkyWorldDraftBaseHeight(peakX, peakZ);
    const entry = carvedMountains.find((item) => item.position.x === site.x && item.position.z === site.z);

    assert.ok(sourcePeak > 20, "A37 contributes a visible mountain rise");
    if (site.region === "map02") assert.ok(sourcePeak > 45, "the opening A37 peaks should be large enough to frame the road and clearing");
    assert.ok((sculptedPeak - unsculptedGround) >= sourcePeak - 1e-6,
      "the shared terrain retains the A37 source peak while smoothly fusing overlaps");
    assert.equal(entry?.state.seed, site.seed, "the placed module and sculpted terrain share a deterministic seed");
    assert.equal(entry?.position.y, sampleFallenSkyWorldDraftBaseHeight(site.x, site.z),
      "the visible A37 mountain is anchored at the unraised foundation, not floated at its sculpted peak");
  }
});

test("biome landforms add visible dunes and local relief to the base terrain", () => {
  const desertHeights = [-200, -100, 0, 100, 200].map((offset) =>
    sampleFallenSkyWorldDraftBaseHeight(2550 + offset, -1920));
  assert.ok(Math.max(...desertHeights) - Math.min(...desertHeights) > 5,
    "the desert should contain rolling dune relief instead of a flat color-only region");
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
    chunkRadius: 4,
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

    runtime.updateFocus({ x: -3232, y: 0, z: -3232 });
    scene.updateMatrixWorld(true);
    const seamRay = new THREE.Raycaster(
      new THREE.Vector3(-3232, 500, -3232),
      new THREE.Vector3(0, -1, 0),
    );
    const seamHits = seamRay.intersectObjects(runtime.getWalkableSurfaces(), true)
      .filter((hit) => hit.object.name === "fallen-sky-continuous-biome-ground");
    const seamTileIds = new Set(seamHits.map((hit) => hit.object.parent?.parent?.userData?.instanceId));
    const seamHeights = seamHits.map((hit) => hit.point.y);

    assert.ok(seamTileIds.size >= 4, "all neighboring terrain tiles meet at the seam");
    assert.ok(Math.max(...seamHeights) - Math.min(...seamHeights) < 0.005,
      "adjacent terrain tiles agree on the seam height");
    assert.ok(Math.abs(seamHeights[0] - sampleFallenSkyWorldDraftHeight(-3232, -3232)) < 0.005,
      "the assembled mesh uses the shared world height sample");
    let foundationCount = 0;
    root.traverse((object) => {
      if (object.name === "fallen-sky-terrain-foundation") foundationCount += 1;
    });
    assert.equal(foundationCount, 0, "streamed terrain cells must not create overlapping duplicate foundations");
  } finally {
    runtime.dispose();
  }

  assert.equal(root.children.length, 0, "disposing the streamed map must release module roots");
});

