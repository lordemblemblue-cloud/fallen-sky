import test from "node:test";
import assert from "node:assert/strict";
import {ATLAS_ISOLATED_ZONES,desiredAtlasZone,createAtlasZoneController,zoneBounds} from "../src/components/game3d/worlds/fallenSkyAtlas/isolatedZones/zonePolicy.mjs";
test("all six settlement entries and sanctum are distinct",()=>{
 assert.equal(ATLAS_ISOLATED_ZONES.length,7);
 for(const z of ATLAS_ISOLATED_ZONES)assert.equal(desiredAtlasZone(z)?.id,z.id);
});
test("town boundary hysteresis avoids repeated transitions",()=>{
 const z=ATLAS_ISOLATED_ZONES[0];
 assert.equal(desiredAtlasZone({x:86,z:0}),null);
 assert.equal(desiredAtlasZone({x:86,z:0},z),z);
 assert.equal(desiredAtlasZone({x:91,z:0},z),null);
});
test("sanctum radius leaves space beyond 40m combat leash",()=>{
 const z=ATLAS_ISOLATED_ZONES.find(z=>z.id==="MAP03");
 assert.equal(desiredAtlasZone({x:z.x+40,z:z.z}),z);
 assert.equal(desiredAtlasZone({x:z.x+61,z:z.z}),null);
 assert.equal(zoneBounds(z,16).maxX,z.x+76);
});
test("transition prepares next area before switching and returns to overworld",()=>{
 const calls=[];const c=createAtlasZoneController({prepare(z){calls.push("prepare:"+z?.id);return z;},activate(_,z){calls.push("activate:"+z?.id);}});
 assert.equal(c.update({x:0,z:0}),true);assert.equal(c.update({x:2,z:2}),false);
 assert.equal(c.update({x:100,z:0}),true);assert.equal(c.active,null);
 assert.deepEqual(calls,["prepare:MAP05","activate:MAP05","prepare:undefined","activate:undefined"]);
});
test("failed prepare retains active region and can retry",()=>{
 let fail=false;const c=createAtlasZoneController({prepare(){if(fail)throw Error("failed");},activate(){},rollback(){}});
 c.update({x:0,z:0});fail=true;assert.throws(()=>c.update({x:100,z:0}));assert.equal(c.active.id,"MAP05");
 fail=false;assert.equal(c.update({x:100,z:0}),true);
});
test("teleport directly between areas and dispose idempotently",()=>{
 let count=0;const c=createAtlasZoneController({prepare(){},activate(){},dispose(){count++;}});
 c.update({x:0,z:0});c.update({x:-75,z:-330});assert.equal(c.active.id,"MAP03");
 c.dispose();c.dispose();assert.equal(count,1);assert.equal(c.update({x:0,z:0}),false);
});
