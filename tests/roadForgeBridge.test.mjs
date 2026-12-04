import test from "node:test";
import assert from "node:assert/strict";
import {planRoadForgeBridge} from "../src/components/game3d/worlds/fallenSkyAtlas/roadForgeBridge.mjs";
test("bridge sockets span the full water width with contiguous equal modules",()=>{
 const a={x:42,y:2,z:0},b={x:106,y:3,z:0};
 const p=planRoadForgeBridge(a,b);
 assert.equal(p.length,64); assert.equal(p.count*p.tileLength,64);
 assert.ok(Math.abs(p.tiles[0].x-p.tileLength/2-a.x)<1e-9);
 assert.ok(Math.abs(p.tiles.at(-1).x+p.tileLength/2-b.x)<1e-9);
 assert.equal(p.yaw,Math.PI/2);assert.ok(p.pitch<0);
});
test("reject unsafe approaches and invalid dimensions",()=>{
 assert.throws(()=>planRoadForgeBridge({x:0,y:0,z:0},{x:5,y:5,z:0}),RangeError);
 assert.throws(()=>planRoadForgeBridge({x:0,y:0,z:0},{x:5,y:0,z:0},0),TypeError);
});
test("reversing direction preserves module count and length",()=>{
 const a={x:1,y:1,z:2},b={x:31,y:1,z:42};
 const p=planRoadForgeBridge(a,b),q=planRoadForgeBridge(b,a);
 assert.equal(p.count,q.count);assert.equal(p.length,q.length);
 for (const axis of ['x','y','z']) assert.ok(Math.abs(p.tiles[0][axis]-q.tiles.at(-1)[axis]) < 1e-9);
});
