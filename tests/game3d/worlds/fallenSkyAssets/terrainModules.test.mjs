import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  FALLEN_SKY_ASSET_CATALOG,
  FALLEN_SKY_ASSET_COVERAGE,
  getFallenSkyAssetRecord,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/catalog.mjs";
import {
  createFallenSkyTerrainModule,
  isFallenSkyTerrainModuleAvailable,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";

const implemented = FALLEN_SKY_ASSET_COVERAGE.runtimeAdapters;

test("asset catalog keeps the A01-A70 crosswalk and reports source gaps", () => {
  assert.equal(FALLEN_SKY_ASSET_CATALOG.length, 70);
  assert.deepEqual(
    FALLEN_SKY_ASSET_CATALOG.map((record) => record.uploadId),
    Array.from({ length: 70 }, (_, index) => "A" + String(index + 1).padStart(2, "0")),
  );
  assert.equal(FALLEN_SKY_ASSET_COVERAGE.sourceAvailable, 69);
  assert.deepEqual(FALLEN_SKY_ASSET_COVERAGE.missingSourceIds, ["A57"]);
  assert.deepEqual(FALLEN_SKY_ASSET_COVERAGE.runtimeAdapters, implemented);
  assert.equal(getFallenSkyAssetRecord("A04").masterTargetsProposed[0], "A12");
  assert.equal(getFallenSkyAssetRecord("A66").sourceAvailable, true);
});

test("native terrain modules expose geometry, collision, sockets and restorable state", () => {
  for (const id of implemented) {
    assert.equal(isFallenSkyTerrainModuleAvailable(id), true);
    const module = createFallenSkyTerrainModule(THREE, id, { seed: 34, density: 0.35 });
    const scene = new THREE.Scene();
    scene.add(module.root);
    assert.equal(module.root.userData.moduleId, id);
    assert.equal(module.getBounds().isEmpty(), false);
    assert.ok(module.getCollider() instanceof THREE.Group);
    assert.ok(module.getAnchors().length > 0);
    module.update({ transform: { posX: 3, rotY: 90 } });
    const snapshot = module.serialize();
    const restored = createFallenSkyTerrainModule(THREE, id);
    restored.restore(snapshot);
    assert.deepEqual(restored.state, module.state);
    module.dispose();
    restored.dispose();
    assert.equal(module.root.parent, null);
    assert.throws(() => module.update({ seed: 2 }), /disposed/);
  }
});

test("seeded road geometry is stable and unimplemented modules fail closed", () => {
  const first = createFallenSkyTerrainModule(THREE, "A03", { seed: 401, variation: 2 });
  const second = createFallenSkyTerrainModule(THREE, "A03", { seed: 401, variation: 2 });
  const positionsA = Array.from(first.renderRoot.children[0].geometry.attributes.position.array);
  const positionsB = Array.from(second.renderRoot.children[0].geometry.attributes.position.array);
  assert.deepEqual(positionsA, positionsB);
  assert.equal(FALLEN_SKY_ASSET_COVERAGE.runtimeAdapters.length, 69);
  assert.equal(isFallenSkyTerrainModuleAvailable("A70"), true);
  assert.equal(isFallenSkyTerrainModuleAvailable("A57"), false);
  assert.throws(() => createFallenSkyTerrainModule(THREE, "A57"), /Missing source/);
  assert.throws(() => createFallenSkyTerrainModule(THREE, "A71"), /Unknown Fallen Sky asset ID/);
  first.dispose();
  second.dispose();
});
