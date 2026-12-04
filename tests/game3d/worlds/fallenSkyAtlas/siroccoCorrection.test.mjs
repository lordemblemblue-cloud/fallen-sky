import test from 'node:test';
import assert from 'node:assert/strict';
import { createSiroccoGrade, townEdgeDistance, SIROCCO_DRAGON, SIROCCO_VORTEX } from '../../../../src/components/game3d/worlds/fallenSkyAtlas/siroccoCorrection.mjs';
import { createOccasionalSandSchedule, stormPhaseAt, stormTimeFor } from '../../../../src/components/game3d/worlds/fallenSkyAtlas/storms/atlasStormLogic.mjs';
test('MAP37 foundation is level with mesh padding, and other land is preserved',()=>{
 const raw=(x,z)=>9+4*Math.sin(x*.045+z*.025);
 const grade=createSiroccoGrade(raw), y=grade(660,-280);
 for(let x=588;x<=732;x+=1)for(let z=-344;z<=-216;z+=1)if(townEdgeDistance(x,z)<=17)assert.equal(grade(x,z),y);
 assert.equal(grade(465,-420),raw(465,-420));
 assert.ok(townEdgeDistance(SIROCCO_DRAGON.x,SIROCCO_DRAGON.z)>100);
 assert.ok(townEdgeDistance(SIROCCO_VORTEX.x,SIROCCO_VORTEX.z)>75);
});
test('sandstorms vary in timing, start clear, and have long clear intervals',()=>{
 const s=createOccasionalSandSchedule(()=>.47); let lastEnd=0;const starts=new Set();
 for(let i=0;i<25;i++){
  const start=stormTimeFor('rollIn',s,{cycleIndex:i}), end=start+65;
  starts.add(start-i*900);assert.ok(start-lastEnd>=300); assert.equal(stormPhaseAt(start-1,s).active,false);
  assert.equal(stormPhaseAt(start+20,s).phase,'peak');
  assert.equal(stormPhaseAt(end,s).active,false);lastEnd=end;
 }
 assert.ok(starts.size>1);assert.equal(stormPhaseAt(0,s).active,false);
});