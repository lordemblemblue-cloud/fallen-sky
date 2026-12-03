import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  FALLEN_SKY_PLAY_CHUNK_METERS,
  FALLEN_SKY_PLAY_REGION,
  FALLEN_SKY_PLAY_START,
  FALLEN_SKY_PLAY_WORLD_HALF_METERS,
  collectFallenSkyPlayBlockers,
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
  getFallenSkyA37SiteRegister,
  sampleFallenSkyWorldDraftBaseHeight,
  sampleFallenSkyWorldDraftHeight,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/worldAtlasDraft.mjs";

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
  assert.ok(groundCells.every((entry) => entry.uploadId === "A14"), "every biome uses the same continuous ground adapter");
  assert.equal(carvedMountains.length, FALLEN_SKY_A37_MOUNTAIN_SITES.length);
  const openingMountains = FALLEN_SKY_A37_MOUNTAIN_SITES.filter((site) => site.region === "map02");
  assert.equal(openingMountains.length, 5);
  assert.ok(carvedMountains.filter((entry) => entry.instanceId.startsWith("map02:opening-mountain:")).length >= 5, "the opening should use repeated A37 relief to shape the surrounding terrain");
  assert.ok(openingMountains.every((site) => Math.hypot(site.x, site.z) < 220),
    "A37 source profiles should frame the opening within visible range rather than sit hundreds of meters away");
  assert.ok(carvedMountains.every((entry) => entry.uploadId === "A37"));

  const registers = FALLEN_SKY_A37_MOUNTAIN_SITES.map((_, index) => getFallenSkyA37SiteRegister(index));
  for (const [index, site] of FALLEN_SKY_A37_MOUNTAIN_SITES.entries()) {
    const register = registers[index];
    const peak = register.uvToWorld(register.peakNormUV.u, register.peakNormUV.v);
    const ownRise = register.sampleRelief(peak.wx, peak.wz);
    const allRise = registers.reduce((sum, item) => sum + item.sampleRelief(peak.wx, peak.wz), 0);
    const sculptedPeak = sampleFallenSkyWorldDraftHeight(peak.wx, peak.wz);
    const unsculptedGround = sampleFallenSkyWorldDraftBaseHeight(peak.wx, peak.wz);
    const entry = carvedMountains.find((item) => item.position.x === site.x && item.position.z === site.z);
    const prominence = (register.state.summitY - register.state.baseY) * register.state.transform.scale;

    assert.equal(register.state.presetClass, site.presetClass, "each site is one of the owner's A37 presets");
    assert.ok(ownRise > 20, "A37 contributes a visible mountain rise");
    assert.ok(Math.abs(ownRise - prominence) < 1e-6, "the register's peak reaches its summit exactly");
    assert.ok(Math.abs((sculptedPeak - unsculptedGround) - allRise) < 1e-6,
      "the terrain is the base ground plus the owner's A37 register relief");
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) {
      const edge = register.uvToWorld(u, v);
      assert.equal(register.sampleRelief(edge.wx, edge.wz), 0, "the footprint border meets the ground with no step");
    }
    assert.equal(entry?.state.seed, site.seed, "the placed module and sculpted terrain share a deterministic seed");
  }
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
    const blockerBounds = collectFallenSkyPlayBlockers(runtime);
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
    assert.ok(blockerBounds.shapes.length > 0, "nearby map props must expose blocking collision");
    const obstacle = blockerBounds.shapes.find((shape) => shape.maxY - shape.minY > 1);
    assert.ok(obstacle, "a head-high prop must be in the stream window");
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
    assert.ok(foundationCount > 0, "each loaded terrain cell has a non-colliding soil foundation below it");
  } finally {
    runtime.dispose();
  }

  assert.equal(root.children.length, 0, "disposing the streamed map must release module roots");
});

