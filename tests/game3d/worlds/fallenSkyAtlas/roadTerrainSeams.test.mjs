import test from "node:test";
import assert from "node:assert/strict";
import { drapeRoadTriangles, ROAD_GROUND_CLEARANCE, roadForgeProfile } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/roadForge/roadForgeTerrain.mjs";

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8, `${actual} != ${expected}`);
function triangle(points,height,offset=()=>ROAD_GROUND_CLEARANCE){
 return {pos:points.flatMap(([x,z])=>[x,height(x,z)+offset(x,z),z]),uv:points.flatMap(([x,z])=>[x+1,z+1]),idx:[0,1,2]};
}
function check(g,height,offset,expectedArea){
 let area=0;
 for(let i=0;i<g.idx.length;i+=3){
  const ids=g.idx.slice(i,i+3);
  const v=ids.map(k=>g.pos.slice(k*3,k*3+3));
  area+=Math.abs((v[1][0]-v[0][0])*(v[2][2]-v[0][2])-(v[1][2]-v[0][2])*(v[2][0]-v[0][0]))/2;
  for(const weights of [[1/3,1/3,1/3],[.7,.2,.1],[.1,.7,.2]]){
   const [x,y,z]=[0,1,2].map(j=>v.reduce((s,p,k)=>s+p[j]*weights[k],0));
   close(y,height(x,z)+offset(x,z));
  }
  for(const k of ids){close(g.uv[k*2],g.pos[k*3]+1);close(g.uv[k*2+1],g.pos[k*3+2]+1);}
 }
 close(area,expectedArea);
}
test("dry road shoulders have no raised profile",()=>{
 for(let i=0;i<=100;i++)close(roadForgeProfile(i/50-1),0);
 close(ROAD_GROUND_CLEARANCE,.02);
});
test("draping splits diagonal ridges without changing footprint or UVs",()=>{
 const h=(x,z)=>Math.max(0,2*(x+z));
 const g=triangle([[-1,-1],[1,-1],[1,1]],h);
 drapeRoadTriangles(g,2,2,h);
 assert.ok(g.idx.length>3);
 check(g,h,()=>.02,2);
});
test("draping crosses multiple grid cells and keeps bridge approach offsets",()=>{
 const h=(x,z)=>Math.abs(x)+Math.abs(z)+Math.max(0,x+z-1);
 const offset=(x,z)=>.2+.1*x+.05*z;
 const g=triangle([[-1,-1],[1,-1],[1,1]],h,offset);
 drapeRoadTriangles(g,2,3,h);
 check(g,h,offset,2);
});
test("already conforming triangles retain their original index buffer contents",()=>{
 const h=(x,z)=>x+z;
 const g=triangle([[-.9,-.9],[-.6,-.9],[-.9,-.6]],h);
 drapeRoadTriangles(g,2,2,h);
 assert.deepEqual(g.idx,[0,1,2]);
 assert.equal(g.pos.length,9);
});

import { clipTownGatewayRoadIndices } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";

test("town gateway clipping preserves earlier gaps and unaffected road triangles",()=>{
 const position={count:25,getX:()=>0,getZ:i=>Math.floor(i/5)*50};
 const original=[5,6,10,10,11,15,15,16,20];
 const clipped=clipTownGatewayRoadIndices(position,original,{x:0,z:125,halfLength:10});
 assert.deepEqual(clipped,{kept:[5,6,10,15,16,20],removedTriangles:1});
 assert.deepEqual(clipTownGatewayRoadIndices(position,clipped.kept,{x:0,z:125,halfLength:10}),{kept:clipped.kept,removedTriangles:0});
});

import { makeRenderedReliefHeight } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasReliefReview.mjs";

test("runtime ground height matches actual triangles on a non-planar hillside",()=>{
 const position={count:4,getY:i=>[0,2,4,12][i]};
 const h=makeRenderedReliefHeight(position,2,()=>99);
 assert.deepEqual([h(-1,-1),h(0,0),h(.5,.5),h(1,1),h(2,0)],[0,3,7.5,12,99]);
});

import { makeRoadClearanceGuard } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/landscapeGeometry.mjs";

test("road junction clearance includes the full prop footprint and spatial bin boundaries",()=>{
 const blocked=makeRoadClearanceGuard([
  {a:{x:60,z:0},b:{x:70,z:0},halfWidth:3},
  {a:{x:65,z:-15},b:{x:65,z:15},halfWidth:2},
 ]);
 assert.deepEqual([blocked(65,0),blocked(62,5,1),blocked(62,5,.5),blocked(73,0),blocked(74,0,.9),blocked(74,0,1)],[true,true,false,true,false,true]);
 assert.equal(blocked(NaN,0,1),true);
});

import { desertRelief, smoothReliefDelta } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasReliefReview.mjs";

test("desert relief forms a capped crescent without changing protected vertices",()=>{
 const x=520-Math.sin(.3)*67,z=-660+Math.cos(.3)*67;
 assert.ok(Math.abs(desertRelief(x,z,8,1)-7)<1e-8);
 assert.equal(desertRelief(x,z,8,0),0);
 assert.equal(desertRelief(x,z,17,1),.5);
 assert.equal(desertRelief(0,0,8,1),0);
});
test("relief smoothing reduces isolated peaks and preserves protected ground",()=>{
 const raw=new Float32Array([0,0,0,0,8,0,0,0,0]),weights=new Float32Array([0,0,0,0,1,0,0,0,0]);
 const result=smoothReliefDelta(raw,weights,3);
 assert.ok(result[4]>0&&result[4]<8);
 assert.ok(result.every((v,i)=>i===4||v===0));
 assert.equal(raw[4],8);
});

import { classifyGroundContact } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasEnvironmentAudit.mjs";
test("rock ground-contact audit distinguishes hovering, buried and embedded objects",()=>{
 assert.equal(classifyGroundContact(2,4,0),"floating-candidate");
 assert.equal(classifyGroundContact(-4,-2,0),"buried-candidate");
 assert.equal(classifyGroundContact(-.3,1,0),"contact");
 assert.equal(classifyGroundContact(NaN,1,0),"invalid");
});

import { vegetationRangeVisible } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBotanicalReview.mjs";
test("vegetation detail remains stable near the viewing distance boundary",()=>{
 assert.equal(vegetationRangeVisible(149,false,145,155),false);
 assert.equal(vegetationRangeVisible(149,true,145,155),true);
 assert.equal(vegetationRangeVisible(155,true,145,155),false);
 assert.equal(vegetationRangeVisible(144,false,145,155),true);
 assert.equal(vegetationRangeVisible(NaN,true,145,155),false);
});
