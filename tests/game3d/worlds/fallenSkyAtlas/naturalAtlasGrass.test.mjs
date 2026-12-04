import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeNaturalGrassGeometry, legacyGrassKind, installNaturalAtlasGrass } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/naturalAtlasGrass.mjs";

test("Stage 02 replaces only exact legacy meadow/lunar scatter shapes", () => {
  const mat = new THREE.MeshStandardMaterial();
  for (const [radius,height,segments,expected] of [[.18,1.15,3,"meadow"],[.28,1.35,4,"lunar"],[.32,.95,5,null],[.32,4.2,5,null]]) {
    const g = new THREE.ConeGeometry(radius,height,segments);
    const mesh = new THREE.InstancedMesh(g,mat,1);
    assert.equal(legacyGrassKind(mesh),expected);
    mesh.dispose(); g.dispose();
  }
  mat.dispose();
});
test("five curved blades stay low-poly and rooted", () => {
  const g = makeNaturalGrassGeometry(THREE);
  assert.equal(g.index.count / 3,30);
  assert.ok(g.boundingBox.min.y > -.1);
  assert.ok(g.boundingBox.max.y < .6);
  g.dispose();
});
test("current terrain identity and road identity are preserved; road grass is excluded", () => {
  const material = new THREE.MeshStandardMaterial();
  const legacy = new THREE.InstancedMesh(new THREE.ConeGeometry(.18,1.15,3),material,2);
  legacy.setMatrixAt(0,new THREE.Matrix4().makeTranslation(0,7,0));
  legacy.setMatrixAt(1,new THREE.Matrix4().makeTranslation(30,7,0));
  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute("position",new THREE.Float32BufferAttribute([-3,0,-20,-1,0,-20,0,0,-20,1,0,-20,3,0,-20,-3,0,20,-1,0,20,0,0,20,1,0,20,3,0,20],3));
  const road = new THREE.Mesh(roadGeometry,material);
  const scatterGroup = new THREE.Group(); scatterGroup.add(legacy);
  const terrainMesh = new THREE.Mesh(new THREE.PlaneGeometry(200,200),material);
  const world = {scatterGroup,terrainMesh,compactedRoadSegments:[road],WORLD_SIZE:2000,getTerrainHeight:()=>8};
  const r = installNaturalAtlasGrass(THREE,world);
  assert.equal(r.replaced,1); assert.equal(r.kept,1); assert.equal(r.excluded,1);
  assert.equal(world.terrainMesh,terrainMesh); assert.equal(world.compactedRoadSegments[0],road);
  assert.equal(scatterGroup.children.length,1);
  assert.equal(scatterGroup.children[0].count,1);
  const matrix=new THREE.Matrix4();scatterGroup.children[0].getMatrixAt(0,matrix);
  assert.ok(Math.abs(matrix.elements[13]-7.975)<.001);
  assert.equal(matrix.elements[12],30);
  const batch=scatterGroup.children[0];batch.geometry.dispose();batch.material.dispose();batch.dispose();
  terrainMesh.geometry.dispose();roadGeometry.dispose();material.dispose();
});
