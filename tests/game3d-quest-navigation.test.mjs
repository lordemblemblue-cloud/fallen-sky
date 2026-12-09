import test from 'node:test';
import assert from 'node:assert/strict';
import {clipTrail,reachedMarker,mapWorldPoint,mapView,anchoredZoom,openNavigation,getNavigation,saveNavigation,markNavigation,clearNavigation,setTrailColor,finishPartyMarker,TRAIL_COLORS} from '../src/components/game3d/hud/questNavigationState.mjs';
test('trail ends at 70m, follows ground, and stops at missing ground',()=>{
 const p={x:0,y:0,z:0},target={x:120,z:0};
 const points=clipTrail(p,target,(x)=>x/100);
 assert.equal(points.at(-1).dist,70);assert.equal(points.at(-1).x,70);assert.equal(points.at(-1).y,.7);
 assert.equal(clipTrail(p,{x:15,z:0},()=>0).at(-1).dist,15);
 assert.ok(clipTrail(p,target,x=>x<20?0:null).at(-1).x<20);
 assert.equal(clipTrail(p,{x:2,z:0},()=>0).length,0);
});
test('map inverse projection and anchored zoom are consistent',()=>{
 const scale={minX:-1000,maxX:1000,minZ:-1000,maxZ:1000};
 assert.deepEqual(mapWorldPoint(scale,{x:250,y:750}),{x:-500,z:-500});
 const v=mapView({x:500,y:500},2),p={x:400,y:600};
 const n=mapView(anchoredZoom(v,p,4),4);
 assert.equal((p.x-v.x)/v.size,(p.x-n.x)/n.size);
 assert.equal((p.y-v.y)/v.size,(p.y-n.y)/n.size);
});
test('saved visits survive arrival and stay isolated per character and map',()=>{
 const values=new Map();const old=globalThis.localStorage;
 globalThis.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 try{
 const p={id:'test',name:'Town',region:'fallen-sky-world',mapId:'atlas',x:20,z:30};
 openNavigation('a');saveNavigation(p);markNavigation(p);setTrailColor('emerald');
 assert.equal(Object.keys(TRAIL_COLORS).length,4);
 assert.equal(reachedMarker(p,{x:20,z:30},p.region,'skyland'),false);
 assert.equal(reachedMarker(p,{x:20,z:30},p.region,p.mapId),true);
 clearNavigation();finishPartyMarker('party-test');assert.equal(getNavigation().marker,null);
 assert.equal(getNavigation().saved.length,1);openNavigation('b');assert.equal(getNavigation().saved.length,0);
 openNavigation('a');assert.equal(getNavigation().color,'emerald');assert.equal(getNavigation().saved.length,1);
 assert.ok(getNavigation().arrived.includes('party-test'));
 }finally{openNavigation(null);if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;}
});
