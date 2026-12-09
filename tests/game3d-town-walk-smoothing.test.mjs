import test from 'node:test';
import assert from 'node:assert/strict';
import { stairSupportLocal,sweepTownWalk,createTownHouse,INDOOR_BODY_RADIUS } from '../src/components/game3d/worlds/fallenSkyAtlas/towns/townHouses.mjs';

const routes=[
 {x:2.32,startY:.62,endY:3.7,startZ:1.85,endZ:-1.95,width:1.4},
 {x:1.92,startY:.62,endY:3.7,startZ:1.55,endZ:-1.75,width:1.32},
 {x:1.64,startY:.62,endY:3.7,startZ:1.80,endZ:-1.95,width:1.38},
];
test('all three authored staircase designs support continuous up and down movement',()=>{
 for(const r of routes){
  for(const reverse of [false,true]){
   let p={x:r.x,y:reverse?r.endY:r.startY,z:reverse?r.endZ:r.startZ};
   for(let i=1;i<=100;i++){
    const t=reverse?1-i/100:i/100,z=r.startZ+(r.endZ-r.startZ)*t;
    const y=stairSupportLocal(r,p.x,p.y,z);
    assert.ok(y!==null);assert.ok(Math.abs(y-p.y)<.04);p={...p,y,z};
   }
   assert.ok(Math.abs(p.y-(reverse?r.startY:r.endY))<1e-8);
  }
  assert.equal(stairSupportLocal(r,r.x,r.startY,r.endZ),null,'no teleport from below to upper floor');
  assert.equal(stairSupportLocal(r,r.x+r.width,r.startY,r.startZ),null,'no floor outside the stair');
  assert.equal(stairSupportLocal(r,r.x,r.startY,r.startZ+.5),null,'no invisible extension');
 }
});
test('sweep follows destination support, slides along a solid wall and cannot cross it',()=>{
 const from={x:0,y:0,z:0};
 const wall=(p,x,z)=>x>=.25?null:{x,y:p.y,z};
 const next=sweepTownWalk(from,1,1,wall);
 assert.ok(next.x<.25&&next.z>.99);
 const step=(p,x,z)=>{const y=x>.1?.22:0;return y>p.y+.48?null:{x,y,z};};
 const top=sweepTownWalk(from,.5,0,step);assert.ok(Math.abs(top.x-.5)<1e-9);assert.equal(top.y,.22);
 const base=sweepTownWalk(top,-.5,0,step);assert.equal(base.y,0);
 const blocked=sweepTownWalk(from,.7,0,(p,x,z)=>x>.3?null:{x,y:p.y,z});
 assert.ok(blocked.x<=.3&&blocked.x>.1);
});
test('rotated houses sample their actual transformed stair, not a world-axis ramp',()=>{
 const r=routes[0],root={matrixWorld:{elements:[0,0,-1,0,0,1,0,0,1,0,0,0,20,5,40,1]}};
 const h=createTownHouse({root,footprint:{minX:-4,maxX:4,minZ:-4,maxZ:4},stairRoute:r});
 const at=h.toWorld(r.x,r.startY,r.startZ);
 assert.ok(Math.abs(h.stairGroundAt(at.x,at.y,at.z)-at.y)<1e-9);
 const top=h.toWorld(r.x,r.endY,r.endZ);
 assert.equal(h.stairGroundAt(top.x,at.y,top.z),null);
 assert.ok(INDOOR_BODY_RADIUS<.34);
});
