import test from 'node:test';
import assert from 'node:assert/strict';
import { HALF, exteriorRoute, gateRoutes, samplePath, crossSection, sampleAtlasMesh } from '../../../../src/components/game3d/worlds/fallenSkyAtlas/siroccoRoad.mjs';

const inTown = (x,z) => x>605 && x<715 && z>-327.5 && z<-232.5;
test('MAP37 exterior road is continuous, narrow, and outside the town',()=>{
  for(const start of [[600,-190],[620,-188],[645,-185]]){
    const rows=samplePath(exteriorRoute(start));
    assert.deepEqual([rows[0].x,rows[0].z],start);
    assert.deepEqual([rows.at(-1).x,rows.at(-1).z],[635,-390]);
    for(let i=0;i<rows.length;i++){
      if(i) assert.ok(Math.hypot(rows[i].x-rows[i-1].x,rows[i].z-rows[i-1].z)<=1.000001);
      const half=HALF+(3.2-HALF)*Math.max(0,1-rows[i].distance/12);
      for(const [x,z] of crossSection(rows,i,half))assert.ok(!inTown(x,z));
    }
  }
  assert.equal(HALF*2,3.6);
});
test('gate approaches touch both town edges but do not enter the interior',()=>{
  const routes=gateRoutes();
  assert.deepEqual(routes.map(r=>r.at(-1)),[[660,-232.5],[660,-327.5]]);
  for(const path of routes){
    const rows=samplePath(path);
    for(let i=0;i<rows.length;i++)for(const [x,z] of crossSection(rows,i))assert.ok(!inTown(x,z));
  }
});
test('road elevation sampler follows actual rendered terrain triangles',()=>{
  const fake={terrainMesh:{geometry:{parameters:{widthSegments:1},attributes:{position:{
    getX:i=>[0,1,0,1][i],getZ:i=>[0,0,1,1][i],getY:i=>[0,2,4,10][i]
  }}}}};
  assert.equal(sampleAtlasMesh(fake,.25,.25),1.5);
  assert.equal(sampleAtlasMesh(fake,.75,.75),6.5);
  assert.equal(sampleAtlasMesh(fake,1,1),10);
});
