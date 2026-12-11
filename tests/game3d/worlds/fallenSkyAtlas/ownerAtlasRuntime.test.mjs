import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument } from "./canvasStub.mjs";
import {
  OWNER_ATLAS_CELL_METERS,
  createOwnerAtlasRuntime,
  isInsideOwnerAtlasBounds,
  ownerAtlasStart,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import { isOwnerAtlasMapEnabled } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/atlasMode.mjs";
import {
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  fallenSkyCapsuleContacts,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

// One build for the whole file (the owner's world is 2,600 lines of page code).
const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document: atlasCanvasDocument });
const world = runtime.world;
scene.updateMatrixWorld(true);
const FLAT = new Set(["PlaneGeometry", "RingGeometry", "CircleGeometry", "ShapeGeometry"]);
const ray = new THREE.Raycaster();
const groundAt = (x, z, refY) => {
  ray.set(new THREE.Vector3(x, 1500, z), new THREE.Vector3(0, -1, 0));
  const hits = ray.intersectObjects(runtime.getWalkableSurfaces(), true);
  return (hits.find((h) => h.point.y <= refY + 1.1) ?? hits.at(-1))?.point.y ?? null;
};

test("the owner's atlas is built as written: 2000 m, 45 maps, four vortices, studio overlays hidden", () => {
  assert.equal(world.WORLD_SIZE, 2000);
  assert.equal(world.MAPS_DATA.length, 45);
  assert.deepEqual([world.MAPS_DATA[0].code, world.MAPS_DATA.at(-1).code], ["MAP01", "MAP45"]);
  assert.equal(world.activeVortices.length, 4);
  assert.equal(world.root.name, "FallenSky_OwnerAtlas");
  assert.equal(world.root.parent, scene);
  assert.equal(world.gridOverlayGroup.visible, false, "250 m planning grid hidden");
  assert.equal(world.portalsGroup.visible, false, "portal graph lines hidden");
  assert.equal(world.collisionGroup.visible, false, "the page's planning boxes hidden");
  assert.equal(world.landmarksGroup.visible, true);
  assert.equal(world.npcMarkersGroup.visible, false, "owner removed the planning mannequins");
  for (const code of ["MAP01", "MAP45", "MAP07", "MAP03"]) {
    const legacy = world.landmarksGroup.children.find(g => g.userData?.data?.code === code);
    assert.ok(legacy, code + " metadata retained");
    assert.equal(legacy.visible, false, code + " obsolete visuals hidden");
  }
  assert.ok(world.moonSanctum?.root, "replacement sanctuary exists");
  assert.doesNotThrow(() => world.animate(0.016, 1.5), "the page's world motion runs");
});

test("ground: the terrain and the dirt roads are walkable; the player starts on the hub road, clear", () => {
  assert.equal(world.terrainMesh.userData.role, "walkable-surface");
  assert.ok(world.compactedRoadSegments.length > 0);
  for (const road of world.compactedRoadSegments) assert.equal(road.userData.role, "walkable-surface");
  const start = ownerAtlasStart(world);
  assert.deepEqual([start.x, start.z], [0, -14]);
  assert.equal(start.y, world.getTerrainHeight(0, -14) + 0.08);
  runtime.updateFocus(start);
  const y = groundAt(start.x, start.z, start.y);
  assert.ok(Math.abs(y - start.y) < 0.3, `ground ${y} under the start ${start.y}`);
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
  assert.deepEqual(fallenSkyCapsuleContacts({ x: start.x, y, z: start.z }, 0.62, index, { height: 1.7 }), []);
});

test("solid pieces: opaque landmarks, trunks, bamboo and rocks; never flat, see-through, moving or road pieces", () => {
  assert.ok(runtime.solidCount > 2000, String(runtime.solidCount));
  const moving = new Set([...world.animatedSeals, ...world.animatedRotators.map((r) => r.mesh)]);
  const roads = new Set(world.compactedRoadSegments);
  const names = new Set();
  // Walk the focus over every map centre so every cell's pieces are looked at once.
  for (const m of world.MAPS_DATA) {
    runtime.updateFocus({ x: m.x, z: m.z });
    for (const piece of runtime.getBlockingColliders()) {
      if (piece.isMesh) {
        assert.ok(!FLAT.has(piece.geometry.type), piece.name);
        const mats = [piece.material].flat();
        assert.ok(mats.every((mat) => !mat.transparent && mat.opacity >= 1 && !mat.wireframe), piece.name);
        assert.ok(!moving.has(piece) && !roads.has(piece), piece.name);
        const id = piece.userData.ownerInstanceId;
        if (id === "atlas:moon-sanctum") {
          assert.ok(world.moonSanctum.colliders.includes(piece), "only authored sanctuary blockers");
        } else {
          assert.match(id, /^atlas(:map\d\d)?$/);
          assert.ok(!["atlas:map01", "atlas:map45", "atlas:map07", "atlas:map03"].includes(id),
            "hidden legacy geometry cannot retain blocking collision");
          for (let node = piece; node; node = node.parent) {
            assert.notEqual(node.visible, false, "hidden legacy mesh cannot block movement");
          }
        }
      } else {
        names.add(piece.name);
        assert.equal(piece.userData.ownerInstanceId, "atlas:scatter");
      }
    }
  }
  runtime.updateFocus(world.moonSanctum.site);
  for (const piece of world.moonSanctum.colliders) {
    assert.ok(runtime.getBlockingColliders().includes(piece), "sanctuary collider registered");
  }
  for (const floor of world.moonSanctum.floors) {
    assert.ok(runtime.getWalkableSurfaces().includes(floor), "sanctuary floor registered");
  }
  // Instanced scatter: only trunks, bamboo stems and rocks collide (crowns, bushes, flowers, grass do not).
  assert.deepEqual([...names].sort(), ["atlas-bamboo", "atlas-rock", "atlas-tree-trunk"]);
});

// Until the layout correction of 2026-12-05 this test stepped onto the gate fields yard, a 25 x 30 m slab
// of the page's stand-in kit that lay across road 2 with its top 0.84 m above the road. The stand-ins are
// gone (layoutCorrection.test.mjs): the slab is neither ground nor wall, and road 2 runs level across where it lay.
test("low pieces you can stand on are ground only; the gate fields yard no longer lies across road 2", () => {
  assert.ok(runtime.lowFloorCount > 20, String(runtime.lowFloorCount));
  const gateFields = world.landmarksGroup.children.find((g) => g.userData.data?.code === "MAP13");
  const yard = gateFields.children.find((o) => o.geometry?.parameters?.width === 25 && o.geometry.parameters.depth === 30);
  assert.equal(yard.visible, false, "the stand-in yard slab is hidden");
  runtime.updateFocus({ x: 222, z: 50 });
  assert.ok(!runtime.getWalkableSurfaces().includes(yard), "the hidden slab is not ground");
  assert.ok(!runtime.getBlockingColliders().includes(yard), "and not a wall");
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
  let y = groundAt(214, 49.5, world.getTerrainHeight(214, 49.5));
  for (let x = 214; x <= 236; x += 0.25) {
    const z = 49.5 + (x - 214) * (51.2 - 49.5) / 22;
    const g = groundAt(x, z, y);
    assert.ok(Math.abs(g - y) <= 0.3, `step ${g - y} at ${x}`);
    assert.deepEqual(fallenSkyCapsuleContacts({ x, y: g, z }, 0.62, index, { height: 1.7 }).map((c) => c.label), [], `at ${x}`);
    y = g;
  }
});

test("road gaps (owner, 'Open road gaps'): the hub's north and south walls and the siege city ruin open for the road", () => {
  assert.deepEqual(runtime.roadGaps.map((g) => [g.map, g.label]).sort(), [
    ["MAP04", "siege city ruin"], ["MAP05", "hub wall segment"], ["MAP05", "hub wall segment"],
  ]);
  const crossings = [[0, -78], [0, 78], [336, -45]];
  for (const [cx, cz] of crossings) {
    runtime.updateFocus({ x: cx, z: cz });
    const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
    for (const road of world.compactedRoadSegments) {
      const pos = road.geometry.attributes.position;
      for (let r = 0; r + 1 < pos.count / 5; r++) {
        const a = r * 5 + 2, b = a + 5;
        for (let t = 0; t < 1; t += 0.05) {
          const x = pos.getX(a) + (pos.getX(b) - pos.getX(a)) * t, z = pos.getZ(a) + (pos.getZ(b) - pos.getZ(a)) * t;
          if (Math.hypot(x - cx, z - cz) > 9) continue;
          const y = groundAt(x, z, pos.getY(a) + (pos.getY(b) - pos.getY(a)) * t);
          const hits = fallenSkyCapsuleContacts({ x, y, z }, 0.62, index, { height: 1.7 }).map((c) => c.label);
          assert.deepEqual(hits, [], `road at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }
      }
    }
  }
  // The rest of each wall stays: two pieces per hub wall, and the ruin keeps the part off the road.
  const hub = world.landmarksGroup.children.find((g) => g.userData.data?.code === "MAP05");
  assert.equal(hub.children.filter((o) => o.name === "road-gap-hub-wall-segment").length, 4);
});

test("pieces are kept by 64 m cell: only those within two cells of the player are handed out", () => {
  const at = { x: 610, z: -470 }; // MAP40 desert observatory
  runtime.updateFocus({ x: 0, z: 0 });
  assert.equal(runtime.updateFocus(at), true);
  assert.equal(runtime.updateFocus({ x: at.x + 1, z: at.z + 1 }), false, "same cell: no change");
  const cx = Math.floor(at.x / OWNER_ATLAS_CELL_METERS), cz = Math.floor(at.z / OWNER_ATLAS_CELL_METERS);
  const lo = { x: (cx - 2) * OWNER_ATLAS_CELL_METERS, z: (cz - 2) * OWNER_ATLAS_CELL_METERS };
  const hi = { x: (cx + 3) * OWNER_ATLAS_CELL_METERS, z: (cz + 3) * OWNER_ATLAS_CELL_METERS };
  const box = new THREE.Box3();
  const blockers = runtime.getBlockingColliders();
  assert.ok(blockers.length > 0);
  for (const piece of blockers) {
    if (piece.isMesh) box.setFromObject(piece);
    else { piece.geometry.computeBoundingBox(); box.copy(piece.geometry.boundingBox).applyMatrix4(piece.matrixWorld); }
    assert.ok(box.max.x >= lo.x && box.min.x <= hi.x && box.max.z >= lo.z && box.min.z <= hi.z, piece.name);
  }
  assert.ok(runtime.getWalkableSurfaces().includes(world.terrainMesh));
});

test("bounds follow the page's walker clamp (+-980 m); Fallen Sky 2 stays one switch away", () => {
  assert.equal(isInsideOwnerAtlasBounds(980, -980), true);
  assert.equal(isInsideOwnerAtlasBounds(980.5, 0), false);
  assert.equal(isInsideOwnerAtlasBounds(975, 0, 10), false);
  assert.equal(isInsideOwnerAtlasBounds(Number.NaN, 0), false);
  assert.equal(isOwnerAtlasMapEnabled(""), true);
  assert.equal(isOwnerAtlasMapEnabled("?character=x"), true);
  assert.equal(isOwnerAtlasMapEnabled("?fallenSkyMap=fs2"), false);
  assert.equal(isOwnerAtlasMapEnabled("?a=1&fallenSkyMap=fs2&b=2"), false);
  assert.equal(isOwnerAtlasMapEnabled("?fallenSkyMap=fs2y"), true);
});

test("dispose takes the atlas out of the scene once", () => {
  runtime.dispose();
  assert.equal(runtime.disposed, true);
  assert.equal(world.root.parent, null);
  assert.doesNotThrow(() => runtime.dispose());
});
