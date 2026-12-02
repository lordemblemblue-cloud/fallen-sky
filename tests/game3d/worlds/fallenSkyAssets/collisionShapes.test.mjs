import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  FALLEN_SKY_STEP_HEIGHT,
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  fallenSkyCapsuleContacts,
  isFallenSkyCapsuleBlocked,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";
import { isFallenSkyPlayFootprintBlocked } from "../../../../src/components/game3d/worlds/fallenSkyAssets/playWorld.mjs";
import { createFallenSkyTerrainModule } from "../../../../src/components/game3d/worlds/fallenSkyAssets/terrainModules.mjs";

function indexFor(...meshes) {
  const scene = new THREE.Scene();
  for (const mesh of meshes) scene.add(mesh);
  scene.updateMatrixWorld(true);
  return createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(meshes));
}

function box(w, h, d, x = 0, y = 0, z = 0, rotY = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  return mesh;
}

test("a rotated plank blocks only along its length, not across its world bounding box", () => {
  // 4 m plank, waist to head height, turned 45 degrees: runs along the (1, -1) diagonal.
  const index = indexFor(box(4, 1, 0.3, 0, 1, 0, Math.PI / 4));
  assert.equal(isFallenSkyCapsuleBlocked({ x: 1, y: 0, z: -1 }, 0.3, index), true, "on the plank");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 1.2, y: 0, z: 1.2 }, 0.3, index), false,
    "inside the old world box but 1.7 m from the plank");
  const [shape] = index.shapes;
  assert.equal(isFallenSkyPlayFootprintBlocked({ x: 1.2, y: 0, z: 1.2 }, 0.3, [{
    minX: shape.minX, maxX: shape.maxX, minY: shape.minY, maxY: shape.maxY, minZ: shape.minZ, maxZ: shape.maxZ,
  }]), true, "the old world-box test was the invisible wall");
});

test("an arch blocks at its legs and leaves its opening open", () => {
  // Half torus standing upright: legs at x = +-2.5, crown 2.2 m inside.
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.3, 8, 24, Math.PI));
  const index = indexFor(arch);
  assert.ok(index.shapes.length >= 8, "the arc is split into segments");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z: 0 }, 0.6, index), false, "walk through the middle");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0.6, y: 0, z: 0 }, 0.6, index), false, "and off-centre");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 2.4, y: 0, z: 0 }, 0.3, index), true, "the leg is solid");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 1.2, z: 0 }, 0.3, index), true,
    "a head through the crown is stopped");
});

test("pieces below step height never stop the feet; taller ones do", () => {
  const curb = indexFor(box(2, FALLEN_SKY_STEP_HEIGHT - 0.1, 2, 0, (FALLEN_SKY_STEP_HEIGHT - 0.1) / 2, 0));
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0.5, y: 0, z: 0 }, 0.5, curb), false);
  const ledge = indexFor(box(2, 0.7, 2, 0, 0.35, 0));
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0.5, y: 0, z: 0 }, 0.5, ledge), true);
  assert.equal(isFallenSkyCapsuleBlocked({ x: 1.7, y: 0, z: 0 }, 0.5, ledge), false, "beside it is clear");
  assert.equal(fallenSkyCapsuleContacts({ x: 1.45, y: 0, z: 0 }, 0.5, ledge).length, 1, "touching its side");
  const lintel = indexFor(box(3, 0.4, 0.5, 0, 1.8 + 0.2, 0));
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0, z: 0 }, 0.6, lintel), false, "a beam above the head is clear");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0, y: 0.2, z: 0 }, 0.6, lintel), true, "until the feet rise under it");
});

test("scaled and rotated colliders measure distance in metres", () => {
  const post = box(1, 1, 1, 0, 1, 0);
  post.scale.set(0.2, 2, 0.2); // a 0.2 m post, 2 m tall
  const index = indexFor(post);
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0.45, y: 0, z: 0 }, 0.3, index), false, "0.35 m from the post");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0.35, y: 0, z: 0 }, 0.3, index), true, "0.25 m from the post");
});

test("walkable pieces' collision copies are ground, solid pieces stay solid", () => {
  const roles = (module) => {
    const out = {};
    module.getCollider().traverse((object) => {
      if (!object.isMesh) return;
      out[object.userData.role] = (out[object.userData.role] || 0) + 1;
    });
    return out;
  };
  const stair = createFallenSkyTerrainModule(THREE, "A12");
  assert.equal(roles(stair).collider || 0, 0, "stair treads are not walls");
  assert.ok(roles(stair)["walkable-collider"] >= 6);
  const bridge = createFallenSkyTerrainModule(THREE, "A08");
  assert.ok(roles(bridge)["walkable-collider"] >= 12, "deck planks are ground");
  assert.ok(roles(bridge).collider >= 2, "rails and posts still block");
  const pavement = createFallenSkyTerrainModule(THREE, "A06");
  assert.equal(roles(pavement).collider || 0, 0, "paving slabs are ground");
  for (const module of [stair, bridge, pavement]) {
    assert.equal(module.getCollider().visible, false, "collision copies are never drawn");
    module.dispose();
  }
});

test("collision roles survive a rebuild", () => {
  const stair = createFallenSkyTerrainModule(THREE, "A12");
  stair.update({ seed: 99, relief: 0.3 });
  let walls = 0;
  stair.getCollider().traverse((object) => { if (object.isMesh && object.userData.role === "collider") walls++; });
  assert.equal(walls, 0);
  stair.dispose();
});

test("upright pillars and cones stay round; tilted ones fall back to an oriented box", () => {
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3, 7));
  pillar.position.set(0, 1.5, 0);
  const index = indexFor(pillar);
  assert.equal(index.shapes[0].kind, "cylinder");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 1.2, y: 0, z: 0 }, 0.28, index), true, "touching the side");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 1.3, y: 0, z: 0 }, 0.28, index), false, "just clear of the side");
  // A box around the pillar would reach 1.41 m along the diagonal; the drawn pillar reaches 1 m.
  assert.equal(isFallenSkyCapsuleBlocked({ x: 0.95, y: 0, z: 0.95 }, 0.28, index), false, "no square corner");
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 4, 8));
  cone.position.set(10, 2, 0);
  const coneIndex = indexFor(cone);
  assert.equal(isFallenSkyCapsuleBlocked({ x: 11.1, y: 0, z: 0 }, 0.28, coneIndex), true, "wide foot of the cone");
  assert.equal(isFallenSkyCapsuleBlocked({ x: 11.1, y: 3, z: 0 }, 0.28, coneIndex), false, "narrow top of the cone");
  const leaning = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 3));
  leaning.position.set(20, 1.5, 0);
  leaning.rotation.z = 0.3;
  assert.equal(indexFor(leaning).shapes[0].kind, "obb");
  assert.equal(isFallenSkyPlayFootprintBlocked({ x: 1.2, y: 0, z: 0 }, 0.28, index.shapes), true, "shape arrays with cylinders");
});
