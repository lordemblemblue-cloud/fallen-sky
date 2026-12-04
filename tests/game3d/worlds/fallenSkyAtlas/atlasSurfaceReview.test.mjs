import test from "node:test";
import assert from "node:assert/strict";
import { meadowField, sandWeight, sandTintFactor, atlasLandscapeProtection } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasSurfaceReview.mjs";

test("review sand is limited to the two existing desert regions",()=>{
 assert.equal(sandWeight(500,-300,10),1);
 assert.equal(sandWeight(500,300,10),1);
 for(const args of [[0,0,3],[500,-300,-1],[-500,700,55],[500,-300,24]])assert.equal(sandWeight(...args),0);
 assert.equal(sandWeight(340,-300,10),0);
});
test("the review meadow field is deterministic and nonuniform",()=>{
 const points=Array.from({length:100},(_,i)=>meadowField(i*10,-123));
 assert.ok(points.every(x=>x>=0&&x<=1));assert.ok(Math.max(...points)-Math.min(...points)>.1);
 assert.equal(meadowField(30,50),meadowField(30,50));
 for(let i=0;i<100;i++)assert.ok(sandTintFactor(i*10,-300)>=0&&sandTintFactor(i*10,-300)<=1);
});
test("actual road shoulders and story map footprints remain protected",()=>{
 const v=[[-3,-20],[-1,-20],[0,-20],[1,-20],[3,-20],[-3,20],[-1,20],[0,20],[1,20],[3,20]];
 const p={count:v.length,getX:i=>v[i][0],getY:()=>0,getZ:i=>v[i][1]};
 const blocked=atlasLandscapeProtection({compactedRoadSegments:[{geometry:{attributes:{position:p}}}],MAPS_DATA:[{code:"MAP05",x:100,z:100,w:40,d:40},{code:"MAP01",x:0,z:0,w:2000,d:2000}]});
 assert.equal(blocked(0,0),true);assert.equal(blocked(12,0),true);assert.equal(blocked(50,0),false);assert.equal(blocked(120,120),true);assert.equal(blocked(160,160),false);
});
