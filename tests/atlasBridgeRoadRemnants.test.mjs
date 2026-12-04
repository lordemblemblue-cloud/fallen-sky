import test from "node:test";
import assert from "node:assert/strict";
import {distanceToBridgePath,legacyRoadCuts} from "../src/components/game3d/worlds/fallenSkyAtlas/bridgeKit/waterCrossings.mjs";
test("curved bridge proximity uses actual span rather than chord",()=>{
 const points=[{x:0,z:0},{x:0,z:10},{x:10,z:10}];
 assert.equal(distanceToBridgePath({x:0,z:8},points),0);
 assert.equal(distanceToBridgePath({x:5,z:5},points),5);
 assert.equal(distanceToBridgePath({x:12,z:10},points),2);
});
test("remove only redundant middle sections of legacy road",()=>{
 assert.deepEqual(legacyRoadCuts(20,t=>t>=5&&t<15),[[0,5],[15,20]]);
 assert.deepEqual(legacyRoadCuts(10,t=>t<2||t>=8),[[2,8]]);
});
test("retain a fully dry road and discard fully redundant road",()=>{
 assert.deepEqual(legacyRoadCuts(10,()=>false),[[0,10]]);
 assert.deepEqual(legacyRoadCuts(10,()=>true),[]);
});
