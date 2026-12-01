import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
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
import {
  createFallenSkySceneRuntime,
  FALLEN_SKY_WORLD_SCALE_PROPOSAL,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/sceneRuntime.mjs";

const implemented = FALLEN_SKY_ASSET_COVERAGE.runtimeAdapters;

test("world editor components compile and target the injected scene runtime", async (t) => {
  const esbuild = await import("esbuild").catch(() => null);
  if (!esbuild) {
    t.skip("esbuild is not installed in this local checkout; the locked CI install includes it.");
    return;
  }
  const files = [
    "FallenSkyWorldEditor.jsx",
    "FallenSkyWorldEditorField.jsx",
    "FallenSkyWorldEditorPalette.jsx",
    "FallenSkyWorldEditorInstances.jsx",
    "FallenSkyWorldEditorInspector.jsx",
    "FallenSkyWorldEditorActions.jsx",
  ];
  const root = "../../../../src/components/game3d/worlds/fallenSkyAssets/";
  const compiled = [];
  for (const file of files) {
    const source = await readFile(new URL(root + file, import.meta.url), "utf8");
    compiled.push((await esbuild.transform(source, { loader: "jsx", format: "esm", target: "es2022", jsx: "automatic" })).code);
  }
  assert.match(compiled[0], /World editor/);
  assert.match(compiled[0], /FallenSkyWorldEditorPalette/);
});

test("asset catalog keeps the A01-A70 crosswalk and reports source gaps", () => {
  assert.equal(FALLEN_SKY_ASSET_CATALOG.length, 70);
  assert.deepEqual(
    FALLEN_SKY_ASSET_CATALOG.map((record) => record.uploadId),
    Array.from({ length: 70 }, (_, index) => "A" + String(index + 1).padStart(2, "0")),
  );
  assert.equal(FALLEN_SKY_ASSET_COVERAGE.sourceAvailable, 69);
  assert.deepEqual(FALLEN_SKY_ASSET_COVERAGE.missingSourceIds, ["A57"]);
  assert.deepEqual(FALLEN_SKY_ASSET_COVERAGE.promptDerivedAdapters, ["A57"]);
  assert.deepEqual(FALLEN_SKY_ASSET_COVERAGE.runtimeAdapters, implemented);
  assert.equal(FALLEN_SKY_ASSET_COVERAGE.runtimeAdapters.length, 70);
  assert.equal(getFallenSkyAssetRecord("A04").masterTargetsProposed[0], "A12");
  assert.equal(getFallenSkyAssetRecord("A66").sourceAvailable, true);
  assert.equal(getFallenSkyAssetRecord("A57").sourceAvailable, false);
  assert.equal(getFallenSkyAssetRecord("A57").promptDerived, true);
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

test("A57 exposes editable prompt-derived cave geometry and protects its topology", () => {
  const cave = createFallenSkyTerrainModule(THREE, "A57", { seed: 57, variation: 2 });
  const keys = cave.getEditorControls().map((control) => control.key);
  for (const key of ["width", "passageWidth", "height", "overhang", "ceilingCurve", "mineralLayers", "pigment"]) {
    assert.ok(keys.includes(key), "missing A57 editor control " + key);
  }
  assert.equal(cave.getValidation().valid, true);
  assert.equal(cave.root.userData.promptDerived, true);
  assert.equal(cave.renderRoot.userData.hasBakedGround, false);
  assert.ok(cave.getCollider().children.length >= 10);
  assert.ok(cave.getAnchors().filter((anchor) => anchor.promptDerived).every((anchor) => anchor.locked));
  assert.equal(cave.getValidation({ passageWidth: 2 }).valid, false);
  assert.equal(cave.getValidation({ anchors: [] }).valid, false);
  const colliderChildren = cave.getCollider().children.slice();
  cave.update({ pigment: "#6a625b" });
  assert.deepEqual(cave.getCollider().children, colliderChildren, "pigment edits must not rebuild collision");
  assert.equal(cave.renderRoot.getObjectByName("A57-right-wall-interior").material.color.getHexString(), "6a625b");
  assert.equal(cave.state.pigment, "#6a625b");
  assert.equal(cave.saveAsVariant("A57 Test Variant").variantName, "A57 Test Variant");
  assert.throws(() => cave.update({ passageWidth: 2 }), /Invalid A57 edit/);
  assert.equal(cave.state.passageWidth, 4);
  cave.reset();
  assert.equal(cave.state.pigment, "#575b60");
  cave.dispose();
});

test("scene runtime streams chunks and supports save, restore, undo and redo", () => {
  const scene = new THREE.Scene();
  const manifest = {
    schemaVersion: 1,
    entries: [
      { instanceId: "road-west", uploadId: "A01", position: { x: 0, y: 0, z: 0 }, state: { seed: 5 } },
      { instanceId: "tree-east", uploadId: "A21", position: { x: 70, y: 0, z: 0 }, state: { seed: 9 } },
    ],
  };
  const runtime = createFallenSkySceneRuntime(THREE, scene, manifest, { chunkRadius: 0 });
  assert.equal(runtime.chunkSize, 64);
  assert.deepEqual(runtime.loadedInstanceIds, ["road-west"]);
  assert.equal(FALLEN_SKY_WORLD_SCALE_PROPOSAL.status, "proposed-not-approved-canon");
  assert.equal(runtime.selectModule("tree-east").uploadId, "A21");
  assert.deepEqual(runtime.loadedInstanceIds, ["road-west", "tree-east"]);
  const before = runtime.getState("tree-east");
  runtime.updateModule("tree-east", { variation: 4 });
  assert.equal(runtime.getState("tree-east").variation, 4);
  assert.equal(runtime.undo(), true);
  assert.deepEqual(runtime.getState("tree-east"), before);
  assert.equal(runtime.redo(), true);
  assert.equal(runtime.getState("tree-east").variation, 4);
  assert.ok(runtime.getColliderRoots().length >= 2);
  runtime.updateModule("tree-east", { transform: { posX: 130 } });
  assert.deepEqual(runtime.getLoadedChunkIds(), ["0,0", "2,0"]);
  const saved = runtime.serialize();
  assert.equal(saved.entries.length, 2);
  assert.equal(saved.entries.find((entry) => entry.instanceId === "tree-east").position.x, 130);
  runtime.updateFocus({ x: 192, z: 0 });
  assert.deepEqual(runtime.loadedInstanceIds, []);
  runtime.restore(saved);
  assert.deepEqual(runtime.loadedInstanceIds, []);
  runtime.updateFocus({ x: 0, z: 0 });
  assert.deepEqual(runtime.loadedInstanceIds, ["road-west"]);
  assert.equal(runtime.getState("tree-east").variation, 4);
  runtime.dispose();
  assert.equal(scene.children.length, 0);
});

test("material tint updates preserve collider objects and restore the base color", () => {
  const road = createFallenSkyTerrainModule(THREE, "A01", { seed: 11 });
  const surface = road.renderRoot.children.find((child) => child.material?.color);
  const baseColor = surface.material.color.getHexString();
  const colliders = road.getCollider().children.slice();
  road.update({ materialTint: "#8090a0" });
  assert.equal(surface.material.color.getHexString(), "8090a0");
  assert.deepEqual(road.getCollider().children, colliders);
  road.update({ materialTint: "#ffffff" });
  assert.equal(surface.material.color.getHexString(), baseColor);
  road.dispose();
});

test("world editor runtime places, duplicates, removes and undoes module instances", () => {
  const scene = new THREE.Scene();
  const runtime = createFallenSkySceneRuntime(THREE, scene, {
    schemaVersion: 1,
    entries: [],
  }, { chunkRadius: 0 });
  const first = runtime.addModule({ uploadId: "A03", position: { x: 0, y: 0, z: 0 }, state: { seed: 31 } });
  assert.equal(first.instanceId, "a03-1");
  assert.deepEqual(runtime.loadedInstanceIds, ["a03-1"]);
  assert.equal(runtime.getEditorControls(first.instanceId).length, 0);
  const copy = runtime.duplicateModule(first.instanceId, { offset: { x: 4, z: 0 } });
  assert.equal(copy.uploadId, "A03");
  assert.equal(runtime.serialize().entries.length, 2);
  assert.equal(runtime.removeModule(copy.instanceId), true);
  assert.equal(runtime.serialize().entries.length, 1);
  assert.equal(runtime.undo(), true);
  assert.equal(runtime.serialize().entries.length, 2);
  assert.equal(runtime.redo(), true);
  assert.equal(runtime.serialize().entries.length, 1);
  assert.equal(runtime.undo(), true);
  assert.equal(runtime.undo(), true);
  assert.equal(runtime.undo(), true);
  assert.equal(runtime.serialize().entries.length, 0);
  assert.equal(runtime.redo(), true);
  assert.equal(runtime.serialize().entries.length, 1);
  runtime.dispose();
  assert.equal(scene.children.length, 0);
});

test("seeded road geometry is stable and unknown modules fail closed", () => {
  const first = createFallenSkyTerrainModule(THREE, "A03", { seed: 401, variation: 2 });
  const second = createFallenSkyTerrainModule(THREE, "A03", { seed: 401, variation: 2 });
  const positionsA = Array.from(first.renderRoot.children[0].geometry.attributes.position.array);
  const positionsB = Array.from(second.renderRoot.children[0].geometry.attributes.position.array);
  assert.deepEqual(positionsA, positionsB);
  assert.equal(FALLEN_SKY_ASSET_COVERAGE.runtimeAdapters.length, 70);
  assert.equal(isFallenSkyTerrainModuleAvailable("A70"), true);
  assert.equal(isFallenSkyTerrainModuleAvailable("A57"), true);
  assert.throws(() => createFallenSkyTerrainModule(THREE, "A71"), /Unknown Fallen Sky asset ID/);
  first.dispose();
  second.dispose();
});
