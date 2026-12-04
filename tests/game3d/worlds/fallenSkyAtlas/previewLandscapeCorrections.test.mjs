import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { removeMap08RoadPlatform } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/map08RoadPlatform.mjs";
import { legacyAuthoredTreeKind } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBotanicalReview.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import { atlasCanvasDocument } from "./canvasStub.mjs";

test("remove only the MAP08 road slab, not the adjacent gate or another site's slab",()=>{
 const limestone=new THREE.MeshStandardMaterial();
 const world={MAT:{limestone},landmarksGroup:new THREE.Group()};
 const site=code=>{const g=new THREE.Group();g.userData.data={code};world.landmarksGroup.add(g);return g;};
 const slab=()=>{const m=new THREE.Mesh(new THREE.BoxGeometry(42,.8,42),limestone);m.position.y=.4;return m;};
 const a=site("MAP08"),b=site("MAP06"),target=slab(),other=slab(),gate=new THREE.Mesh(new THREE.BoxGeometry(10.5,1.8,3),limestone);
 a.add(target,gate);b.add(other);
 assert.equal(removeMap08RoadPlatform(world).removed,1);
 assert.equal(target.visible,false);assert.equal(gate.visible,true);assert.equal(other.visible,true);
});
test("legacy authored tree recognition is geometry-specific",()=>{
 const mat=new THREE.MeshStandardMaterial(),world={MAT:{foliageOath:mat}},g=new THREE.Group();
 g.add(new THREE.Mesh(new THREE.CylinderGeometry(.35,.55,4.2,6),mat),new THREE.Mesh(new THREE.DodecahedronGeometry(3.2,0),mat));
 assert.equal(legacyAuthoredTreeKind(g,world),2);
 g.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),mat));assert.equal(legacyAuthoredTreeKind(g,world),null);
});
test("actual owner preview runtime installs supplied scatter and authored trees and excludes the road slab",()=>{
 const parent=new THREE.Group(),runtime=createOwnerAtlasRuntime(THREE,parent,{document:atlasCanvasDocument});
 try{
  const w=runtime.world;
  assert.equal(w.map08RoadPlatform.removed,1);
  const slab=w.map08RoadPlatform.platform;
  runtime.updateFocus({x:-210,z:95,y:w.getTerrainHeight(-210,95)});
  assert.ok(!runtime.getBlockingColliders().includes(slab));
  assert.ok(!runtime.getWalkableSurfaces().includes(slab));
  assert.ok(w.botanicalReview.trees>0,JSON.stringify(w.botanicalReview.skipped));
  assert.ok(w.botanicalReview.authoredTrees>=18,"all 18 perimeter trees plus authored atlas trees");
  const visibleLegacy=[];
  w.landmarksGroup.traverse(o=>{for(let p=o;p;p=p.parent)if(p.visible===false)return;if(legacyAuthoredTreeKind(o,w)!==null)visibleLegacy.push(o);});
  assert.equal(visibleLegacy.length,0);
  assert.equal(w.scatterGroup.children.filter(m=>m.isInstancedMesh&&m.geometry?.type==="DodecahedronGeometry"&&m.geometry.parameters.radius===2.9).length,0);
  assert.equal(w.WORLD_SIZE,2000);assert.equal(w.MAPS_DATA.length,45);assert.equal(w.activeVortices.length,4);
 }finally{runtime.dispose();}
});
