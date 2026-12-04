import test from "node:test";
import assert from "node:assert/strict";
import {findWaterRuns,planSpan} from "../src/components/game3d/worlds/fallenSkyAtlas/bridgeKit/waterCrossings.mjs";
const row=(x,y=1,z=0)=>({x,y,z});
test("detect water between original road vertices",()=>{
 const rows=[row(0),row(10),row(20),row(30)];
 assert.deepEqual(findWaterRuns(rows,x=>x>12&&x<13),[{start:1,end:2}]);
});
test("preserve dry and clipped sections",()=>{
 const rows=[row(0),row(10),row(20),row(30)];
 assert.deepEqual(findWaterRuns(rows,()=>false),[]);
 assert.deepEqual(findWaterRuns(rows,()=>true,i=>i!==1),[{start:0,end:1},{start:2,end:3}]);
});
test("extend water-bound road endpoint onto a dry bank",()=>{
 const wet=x=>x>0&&x<15;
 const p=planSpan([row(5),row(10),row(20)],{start:0,end:2},()=>1,wet);
 assert.ok(p);assert.equal(p[0].x,0);assert.equal(p.at(-1).x,20);
 assert.ok(p.every(q=>q.y>0));
});
test("reject inaccessible or continuously wet bank",()=>{
 assert.equal(planSpan([row(0),row(5)],{start:0,end:1},()=>0,()=>true),null);
 assert.equal(planSpan([row(0),row(5,10)],{start:0,end:1},()=>1,()=>false),null);
});
