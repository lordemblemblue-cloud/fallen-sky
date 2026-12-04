import test from "node:test";
import assert from "node:assert/strict";
import { FROSTGATE_FOUNDATION as F, SNOW_UPDRAFT_SITE as S, createFrostgateTerrainGrade, inspectSnowUpdraftSite, excludeFrostgateBackdrop } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/frostgateTerrainCorrection.mjs";

test("entire town and neighboring grid vertices share one elevation",()=>{
  const raw=(x,z)=>80+0.1*(x-F.x)+0.02*(z-F.z);
  const grade=createFrostgateTerrainGrade(raw);
  for(let x=-F.halfWidth-F.gridStep;x<=F.halfWidth+F.gridStep;x+=2)
    for(let z=-F.halfDepth-F.gridStep;z<=F.halfDepth+F.gridStep;z+=2)
      assert.equal(grade.heightAt(F.x+x,F.z+z),grade.elevation);
  assert.equal(grade.elevation,80);
});
test("smooth transition preserves outside terrain",()=>{
  const raw=()=>90;
  const grade=createFrostgateTerrainGrade(raw);
  const boundary=F.x+F.halfWidth+grade.plateauPadding+F.feather;
  assert.equal(grade.heightAt(boundary,F.z,120),120);
  assert.equal(grade.heightAt(boundary+1,F.z,120),120);
  assert.ok(Math.abs(grade.heightAt(boundary-0.01,F.z,120)-120)<0.001);
  assert.equal(grade.heightAt(F.x,F.z,120),90);
});
test("snow updraft is half a mile away and inside bounds",()=>{
  const result=inspectSnowUpdraftSite(()=>60,(_x,_z,h)=>h>52);
  assert.equal(result.valid,true);
  assert.ok(result.distanceError<0.1);
  assert.ok(Math.abs(S.z)+S.baseClearance<=S.worldLimit);
});
test("rejects any non-snow part of the activation footprint",()=>{
  const result=inspectSnowUpdraftSite((x)=>x>S.x+10?30:60,(_x,_z,h)=>h>52);
  assert.equal(result.valid,false);
});
test("hidden tile backdrop is also removed from walkable surfaces",()=>{
  const ground={visible:true,userData:{role:"walkable-surface"}},other={};
  assert.deepEqual(excludeFrostgateBackdrop(ground,[ground,other]),[other]);
  assert.equal(ground.visible,false);
  assert.equal(ground.userData.role,undefined);
});
