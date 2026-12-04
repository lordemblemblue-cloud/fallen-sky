import test from "node:test";
import assert from "node:assert/strict";
import { readAtlasRoadSections, createLandscapeGuard, crescentDune, woodlandMound, landscapeDelta, LANDSCAPE_SOURCE_PALETTE } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/landscapeGeometry.mjs";

const roadSections = [{ a: { x: -100, z: 0 }, b: { x: 100, z: 0 }, halfWidth: 3.2 }];
const guard = createLandscapeGuard({ roadSections, terrainCellSize: 10, protectedAreas: [{ kind: "circle", x: 0, z: 60, radius: 8 }] });
const dune = { x: 0, z: 0, radius: 80, relief: 25, windwardWidth: 30, slipWidth: 12 };

test("read five-column road geometry and world translation without mutating it", () => {
  const points = [[-3.2,0,0],[-1.6,0,0],[0,0,0],[1.6,0,0],[3.2,0,0],[-4,0,10],[-2,0,10],[0,0,10],[2,0,10],[4,0,10]];
  const p = {count:points.length,getX:i=>points[i][0],getY:i=>points[i][1],getZ:i=>points[i][2]};
  const road = {geometry:{attributes:{position:p}},matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,30,0,50,1]}};
  assert.deepEqual(readAtlasRoadSections([road]),[{a:{x:30,z:50},b:{x:30,z:60},halfWidth:4}]);
  assert.deepEqual(points[2],[0,0,0]);
});
test("road and interpolation-neighbor vertices are immutable", () => {
  assert.equal(guard.terrainWeight(0,0),0);
  assert.equal(guard.terrainWeight(0,18),0);
  assert.equal(guard.terrainWeight(0,100),1);
  assert.ok(guard.terrainWeight(0,30)>0 && guard.terrainWeight(0,30)<1);
  assert.equal(landscapeDelta(0,0,{guard,biomeAt:()=>"woodland",mounds:[{x:0,z:0,radius:10,relief:1}]}),0);
});
test("prop footprints and protected sites remain clear", () => {
  assert.equal(guard.terrainWeight(0,60),0);
  assert.equal(guard.allowsProp(0,9,2),false);
  assert.equal(guard.allowsProp(0,100,2),true);
  const rectGuard=createLandscapeGuard({roadSections,terrainCellSize:10,protectedAreas:[{kind:"rect",x:200,z:200,halfWidth:10,halfDepth:20}]});
  assert.equal(rectGuard.allowsProp(212,200,3),false);
});
test("dune relief is asymmetric and tapers into its horns", () => {
  assert.equal(crescentDune(0,80,dune),25);
  assert.equal(crescentDune(80,0,dune),0);
  assert.ok(crescentDune(0,90,dune)>crescentDune(0,70,dune));
});
test("mounds blend smoothly and desert relief cannot overwrite an oasis", () => {
  assert.equal(woodlandMound(0,0,{x:0,z:0,radius:10,relief:1}),1);
  assert.equal(woodlandMound(10,0,{x:0,z:0,radius:10,relief:1}),0);
  assert.equal(landscapeDelta(0,80,{guard,biomeAt:()=>"oasis",dunes:[dune]}),0);
  assert.ok(landscapeDelta(0,80,{guard,biomeAt:()=>"desert",dunes:[dune]})>0);
});
test("invalid geometry and missing clearance inputs fail closed", () => {
  assert.throws(()=>readAtlasRoadSections([]));
  assert.throws(()=>createLandscapeGuard({roadSections:[],terrainCellSize:10}));
  assert.throws(()=>createLandscapeGuard({roadSections,terrainCellSize:0}));
  assert.equal(guard.terrainWeight(NaN,0),0);
  assert.equal(guard.allowsProp(0,100,NaN),false);
});
test("biome palettes distinguish the supplied winter and dryland tree assets", () => {
  assert.ok(LANDSCAPE_SOURCE_PALETTE.snow.trees.includes("buildWinterDustedPine"));
  assert.ok(LANDSCAPE_SOURCE_PALETTE.desert.trees.includes("buildDesertScrubAcacia"));
  assert.ok(!LANDSCAPE_SOURCE_PALETTE.desert.trees.includes("buildGrasslandSumieSakura"));
});
