import test from 'node:test';
import assert from 'node:assert/strict';
import {WOLFVEIL_SIDE_SCENERY_KINDS,wolfveilSideSceneryShape,wolfveilSideSceneryInstances} from '../src/components/game3d/wolfveil/WolfveilSideSceneryShapes.mjs';

test('low-poly outer-region scenery reduces triangles for every kind',()=>{
  for(const kind of WOLFVEIL_SIDE_SCENERY_KINDS){
    const full=wolfveilSideSceneryShape(kind);
    const low=wolfveilSideSceneryShape(kind,{lowPoly:true});
    assert.ok(low.triangles>0 && low.triangles<full.triangles,kind);
    assert.equal(low.position.length,low.triangles*9);
    assert.equal(low.color.length,low.position.length);
    assert.ok(low.position.every(Number.isFinite),kind);
    assert.ok(low.color.every(Number.isFinite),kind);
    assert.equal(low.doubleSided,full.doubleSided);
    assert.equal(wolfveilSideSceneryShape(kind),full);
    assert.equal(wolfveilSideSceneryShape(kind,{lowPoly:true}),low);
  }
});

test('low-poly variants leave placement transforms unchanged',()=>{
  const placements=WOLFVEIL_SIDE_SCENERY_KINDS.map((kind,i)=>({kind,x:i*10,z:15,height:4,yaw:0.7}));
  const before=wolfveilSideSceneryInstances(placements,{heightAt:()=>8});
  for(const kind of WOLFVEIL_SIDE_SCENERY_KINDS)wolfveilSideSceneryShape(kind,{lowPoly:true});
  assert.deepEqual(wolfveilSideSceneryInstances(placements,{heightAt:()=>8}),before);
});
