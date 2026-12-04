import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument } from "./canvasStub.mjs";
import { MOON_FOUNDATION, createMoonSanctumFoundation, clipMoonSanctumRoadIndices } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/moonSanctumFoundation.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";

test("MAP03 foundation is flat, rejects sculpture intrusion, blends to untouched terrain", () => {
  const raw=(x,z)=>3+Math.sin(x*.1)*5+Math.cos(z*.1)*3;
  const grade=createMoonSanctumFoundation(raw);
  const {x,z,plateauRadius,feather}=MOON_FOUNDATION;
  for(let radius=0;radius<=44;radius+=2)for(let i=0;i<32;i++){
    const a=i*Math.PI/16;
    assert.equal(grade.heightAt(x+radius*Math.cos(a),z+radius*Math.sin(a),1000),grade.elevation);
  }
  assert.equal(grade.heightAt(x+plateauRadius+feather,z),raw(x+plateauRadius+feather,z));
  assert.ok(Math.abs(grade.heightAt(x+plateauRadius+feather/2,z,10)-(grade.elevation+10)/2)<1e-9);
});

test("road triangle crossing the sanctum is cut even when all vertices are outside",()=>{
  const vertices=[-125,0,-330,-25,0,-330,-75,0,-270,-10,0,-330,0,0,-320,0,0,-340];
  assert.deepEqual(clipMoonSanctumRoadIndices(vertices,[0,1,2,3,4,5]),[3,4,5]);
});

test("live atlas terrain raycasts agree with foundation and sanctum sits flush",()=>{
  const scene=new THREE.Scene();
  const runtime=createOwnerAtlasRuntime(THREE,scene,{document:atlasCanvasDocument});
  try{
    const w=runtime.world,{x,z,slabLift}=MOON_FOUNDATION;
    scene.updateMatrixWorld(true);
    const y=w.getTerrainHeight(x,z);
    assert.ok(Math.abs(w.moonSanctum.site.y-y-slabLift)<1e-6);
    const ray=new THREE.Raycaster();
    for(let radius=0;radius<=44;radius+=4)for(let i=0;i<16;i++){
      const a=i*Math.PI/8,px=x+radius*Math.cos(a),pz=z+radius*Math.sin(a);
      ray.set(new THREE.Vector3(px,1500,pz),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObject(w.terrainMesh,false)[0];
      assert.ok(hit && Math.abs(hit.point.y-y)<1e-4,"native terrain is flat beneath platform and perimeter");
      assert.ok(Math.abs(w.getTerrainHeight(px,pz)-y)<1e-6);
      if(radius<=32){
        assert.equal(ray.intersectObjects(w.compactedRoadSegments,false).length,0,"no road intersects arena");
      }
    }
    runtime.updateFocus({x,z});
    assert.ok(runtime.getWalkableSurfaces().includes(w.terrainMesh));
    assert.ok(runtime.getWalkableSurfaces().includes(w.moonSanctum.floors[0]));
  }finally{runtime.dispose();}
});
