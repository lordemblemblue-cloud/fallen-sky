import test from "node:test";
import assert from "node:assert/strict";
import {roadForgeTerritory,roadForgeProfile,roadRowsPresent,contiguousRoadRuns} from "../src/components/game3d/worlds/fallenSkyAtlas/roadForge/roadForgeTerrain.mjs";
test("forest, desert and snow use geographical territories",()=>{
 assert.equal(roadForgeTerritory(0,0,2),"forest");
 assert.equal(roadForgeTerritory(660,-280,10),"desert");
 assert.equal(roadForgeTerritory(-520,730,25),"winter");
 assert.equal(roadForgeTerritory(100,300,60),"winter");
});
test("RoadForge crown, ruts and shoulders retain the source profile",()=>{
 assert.ok(roadForgeProfile(0)>roadForgeProfile(.2832));
 assert.ok(roadForgeProfile(1)>roadForgeProfile(0));
 assert.equal(roadForgeProfile(-.5),roadForgeProfile(.5));
});
test("never recreate sections removed for bridges or sanctuary",()=>{
 assert.deepEqual(contiguousRoadRuns(6,new Set([0,1,3,4])),[[0,2],[3,5]]);
 assert.deepEqual([...roadRowsPresent([0,1,5,15,16,20])],[0,3]);
 assert.deepEqual(contiguousRoadRuns(5,new Set()),[]);
});
