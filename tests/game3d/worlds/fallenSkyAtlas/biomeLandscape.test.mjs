// Whole-map biome landscaping (2026-12-04): biomes, mountains, town plateaus, surface, forests.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { atlasCanvasDocument as document } from "./canvasStub.mjs";
import { buildOwnerAtlasWorld } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasWorld.mjs";
import { installAtlasReliefReview } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasReliefReview.mjs";
import { readAtlasRoadSections } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/landscapeGeometry.mjs";
import {
  biomeAt, biomeWeights, installBiomeTerrain, mountainShape, TOWN_PLATEAUS,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs";
import {
  buildLowPolyTreeData, forestDensity, rootedBase, FOREST_LAYOUT,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasLowPolyForest.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";

test("biomes: desert south-east, snow north-west, woodland west and south, steppe north-east, meadow at the hub", () => {
  assert.equal(biomeAt(660, -280, 4), "desert");
  assert.equal(biomeAt(-600, 760, 60), "snow");
  assert.equal(biomeAt(-320, -60, 6), "forest");
  assert.equal(biomeAt(80, -420, 6), "forest");
  assert.equal(biomeAt(520, 300, 8), "steppe");
  assert.equal(biomeAt(0, -14, 2), "meadow");
  assert.equal(biomeAt(0, 0, -1), "water");
  // The desert follows the storms' sand rule (x > 340, z < -120) away from its warped edge.
  for (const [x, z] of [[500, -400], [700, -700], [450, -200]]) assert.ok(biomeWeights(x, z).desert > 0.9, `${x},${z}`);
  for (const [x, z] of [[100, 0], [-100, -100], [200, 300]]) assert.equal(biomeWeights(x, z).desert, 0, `${x},${z}`);
});

test("mountains rise only in the wilderness shapes", () => {
  assert.equal(mountainShape(0, 0), 0);
  assert.equal(mountainShape(300, -300), 0);
  assert.ok(mountainShape(0, 950) > 20, "north rim");
  assert.ok(mountainShape(-960, 0) > 20, "west rim");
  assert.ok(mountainShape(610, 700) > 40, "north-east range");
});

function reliefWorld() {
  const world = buildOwnerAtlasWorld(THREE, { document });
  installAtlasReliefReview(THREE, world);
  return world;
}

test("terrain pass: mountains in the open, maps and roads untouched, towns on flat plateaus", () => {
  const world = reliefWorld();
  const before = (x, z) => world.getTerrainHeight(x, z);
  // MAP07 (the old archive placeholder) stands inside the hub town and is hidden by the runtime.
  const maps = world.MAPS_DATA.filter((m) => !["MAP01", "MAP45", "MAP07"].includes(m.code) && !TOWN_PLATEAUS.some((t) => t.code === m.code));
  const mapSamples = maps.flatMap((m) => [[m.x, m.z], [m.x + m.w / 2, m.z], [m.x, m.z - m.d / 2]].map(([x, z]) => [x, z, before(x, z), m.code]));
  // Roads through a town are re-laid on its plateau (RoadForge drapes them later); all others stay.
  const inTown = (x, z) => TOWN_PLATEAUS.some((t) => {
    const m = world.MAPS_DATA.find((d) => d.code === t.code);
    return Math.abs(x - m.x) < t.halfX + t.feather && Math.abs(z - m.z) < t.halfZ + t.feather;
  });
  const roadSamples = readAtlasRoadSections(world.compactedRoadSegments).filter((s, i) => i % 7 === 0 && !inTown(s.a.x, s.a.z))
    .map(({ a }) => [a.x, a.z, before(a.x, a.z)]);
  assert.ok(roadSamples.length > 30);
  const result = installBiomeTerrain(THREE, world);
  assert.equal(world.inkWireMesh.visible, false, "the studio wire grid is hidden");
  assert.ok(result.maxRaise > 60, `max raise ${result.maxRaise}`);
  for (const [x, z, h, code] of mapSamples) assert.ok(Math.abs(world.getTerrainHeight(x, z) - h) < 0.02, `${code} moved at ${x},${z}`);
  for (const [x, z, h] of roadSamples) assert.ok(Math.abs(world.getTerrainHeight(x, z) - h) < 0.02, `road moved at ${x},${z}`);
  // Water stays water: the river beside the hub and the lake are not filled.
  assert.ok(world.getTerrainHeight(world.getRiverCenterX(0), 0) < 0, "river beside the hub");
  assert.ok(world.getTerrainHeight(330, -310) < 0, "sunken temple lake");
  for (const t of result.towns) {
    const heights = [];
    for (let dx = -0.9; dx <= 0.9; dx += 0.3) for (let dz = -0.9; dz <= 0.9; dz += 0.3) heights.push(world.getTerrainHeight(t.x + dx * t.halfX, t.z + dz * t.halfZ));
    assert.ok(Math.max(...heights) - Math.min(...heights) < 0.01, `${t.code} plateau is flat`);
    assert.ok(Math.abs(heights[0] - t.target) < 0.01, `${t.code} plateau at the town's level`);
  }
});

test("studio trees: three archetypes plus the frosted pine, roots reach below the base", () => {
  for (const species of ["pine", "oak", "maple", "frostPine"]) {
    for (const lod of ["near", "far"]) {
      const { bark, foliage } = buildLowPolyTreeData(THREE, species, lod);
      assert.ok(bark.positions.length > 0 && foliage.positions.length > 0, `${species} ${lod}`);
      assert.equal(foliage.colors.length, foliage.positions.length);
    }
    const near = buildLowPolyTreeData(THREE, species, "near");
    let minY = Infinity; for (let i = 1; i < near.bark.positions.length; i += 3) minY = Math.min(minY, near.bark.positions[i]);
    assert.ok(minY < 0, `${species} roots dip below the base`);
  }
});

test("tree sites: rooted at the lowest ground under the spread; no trees on sand, water or steep rock", () => {
  const slope = (x, z) => 0.3 * x + 1;
  const base = rootedBase(slope, 0, 0, 1);
  assert.ok(Math.abs(base.y - 0.7) < 1e-9);
  assert.ok(Math.abs(base.slope - 0.3) < 1e-9);
  assert.equal(forestDensity(600, -500, 5, 0.05).density, 0, "desert");
  assert.equal(forestDensity(0, 0, -1, 0).density, 0, "water");
  assert.equal(forestDensity(-320, -60, 6, 0.8).density, 0, "steep");
  assert.ok(forestDensity(-320, -60, 6, 0.05).density > 0.05, "woodland");
});

test("runtime: towns seated, natural water, forests rooted and collidable, grass off snow and sand", () => {
  const scene = new THREE.Scene();
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
  const world = runtime.world;
  try {
    assert.equal(runtime.territoryTowns.townGrounds.length, 0, "the town ground squares are retired");
    for (const placement of ["MAP05", "MAP37", "MAP38"]) {
      const group = world.landmarksGroup.children.find((g) => g.userData?.data?.code === placement);
      const town = group.children.find((c) => c.userData?.role === "territory-town");
      const sheet = town.children.find((c) => c.isMesh && c.geometry?.type === "PlaneGeometry");
      assert.equal(sheet.visible, false, placement);
      const y = sheet.getWorldPosition(new THREE.Vector3()).y;
      assert.ok(Math.abs(world.getTerrainHeight(group.position.x + 20, group.position.z - 10) - y) < 0.05, `${placement} town meets its ground`);
    }
    assert.notEqual(world.waterMat.color.getHexString(), "14b8a6", "water is no longer bright teal");
    const forest = world.lowPolyForest;
    assert.ok(forest.trees.length > 3000, `trees ${forest.trees.length}`);
    for (const s of ["pine", "oak", "maple", "frostPine"]) assert.ok(forest.counts[s] > 50, `${s} ${forest.counts[s]}`);
    const sanctum = world.moonSanctum.site;
    const spreads = { pine: 0.48, frostPine: 0.48, oak: 0.62, maple: 0.52 };
    for (const t of forest.trees) {
      const spread = spreads[t.species] * t.s;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, gx = t.x + Math.cos(a) * spread, gz = t.z + Math.sin(a) * spread;
        assert.ok(t.y - 0.04 * t.s <= world.getTerrainHeight(gx, gz) + 1e-6, `root tip floats at ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
      }
      assert.ok(!world.roadClearance(t.x, t.z, 1), `tree on a road at ${t.x},${t.z}`);
      assert.ok(Math.hypot(t.x - sanctum.x, t.z - sanctum.z) >= FOREST_LAYOUT.sanctumClearing);
      assert.notEqual(biomeAt(t.x, t.z, world.getTerrainHeight(t.x, t.z)), "desert");
    }
    // Trunk colliders are indexed: standing in a trunk is blocked near a tree.
    const t = forest.trees.find((tree) => tree.species === "oak");
    runtime.updateFocus({ x: t.x, z: t.z });
    const box = new THREE.Box3(), probe = new THREE.Vector3(t.x, t.y + 1, t.z);
    const hit = runtime.getBlockingColliders().some((c) => {
      if (c.name !== "atlas-tree-trunk") return false;
      box.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld);
      return box.containsPoint(probe);
    });
    assert.ok(hit, "tree trunk is a blocker");
    // Grass is not left on snow or sand.
    const m = new THREE.Matrix4();
    for (const mesh of world.scatterGroup.children) {
      if (!mesh.isInstancedMesh || !String(mesh.name).startsWith("atlas-natural-grass-")) continue;
      for (let i = 0; i < mesh.count; i += 7) {
        mesh.getMatrixAt(i, m);
        const x = m.elements[12], z = m.elements[14], b = biomeAt(x, z, world.getTerrainHeight(x, z));
        assert.ok(b !== "snow" && b !== "desert", `grass on ${b} at ${x},${z}`);
      }
    }
  } finally {
    runtime.dispose();
  }
});

test("sky islands keep clear air above the new mountains", async () => {
  const hadDocument = "document" in globalThis, previous = globalThis.document;
  globalThis.document = document; // the island assets draw canvas textures
  const { createAtlasWindGlider } = await import("../../../../src/components/game3d/worlds/fallenSkyAtlas/vortex/windGlider.mjs");
  const scene = new THREE.Scene();
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
  const world = runtime.world, glider = createAtlasWindGlider(THREE, world);
  try {
    for (const v of world.activeVortices.filter((vortex) => vortex.id !== "ocean")) {
      glider.updateFocus({ x: v.group.position.x, y: v.group.position.y, z: v.group.position.z });
      const island = world.worldRoot.children.find((c) => c.name === "owner-atlas-sky-destinations")?.children[0];
      assert.ok(island, `${v.id} island loads`);
      const box = new THREE.Box3().setFromObject(island);
      let ground = -Infinity;
      for (let x = box.min.x; x <= box.max.x; x += 10) for (let z = box.min.z; z <= box.max.z; z += 10) ground = Math.max(ground, world.getTerrainHeight(x, z));
      assert.ok(box.min.y - ground >= 30, `${v.id} island underside ${box.min.y.toFixed(1)} over ground ${ground.toFixed(1)}`);
      glider.updateFocus({ x: 5000, y: 0, z: 5000 });
    }
  } finally {
    glider.dispose(); runtime.dispose();
    if (hadDocument) globalThis.document = previous; else delete globalThis.document;
  }
});
