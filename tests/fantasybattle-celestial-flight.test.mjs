import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceFlightVertical,limitFlightHeight,FLIGHT_MAX_HEIGHT,FLIGHT_TAKEOFF_SPEED} from '../src/components/fantasybattle/core/flight.mjs';
import {createLocomotion,updateLocomotion} from '../src/components/fantasybattle/core/locomotion.mjs';
const read=p=>readFileSync(new URL('../src/components/fantasybattle/'+p,import.meta.url),'utf8');
test('flight takes off, hovers, ascends, descends and lands smoothly',()=>{
 let v=FLIGHT_TAKEOFF_SPEED;
 for(let i=0;i<240;i++)v=advanceFlightVertical(v,{},false,1/120);
 assert.equal(v,0);
 assert.ok(advanceFlightVertical(0,{ascend:true},false,.1)>0);
 assert.ok(advanceFlightVertical(0,{descend:true},false,.1)<0);
 assert.ok(advanceFlightVertical(0,{ascend:true},true,.1)<0);
 assert.equal(advanceFlightVertical(0,{ascend:true,descend:true},false,.1),0);
});
test('height is bounded relative to terrain with no positive ceiling velocity',()=>{
 assert.deepEqual(limitFlightHeight(30,4,10),{y:10+FLIGHT_MAX_HEIGHT,velocity:0});
 assert.deepEqual(limitFlightHeight(12,-3,10),{y:12,velocity:-3});
});
test('flight pose is distinct from jump and fall',()=>{
 const s=createLocomotion();updateLocomotion(s,{grounded:false,flying:true},1/60);assert.equal(s.mode,'fly');
 updateLocomotion(s,{grounded:false,vy:-2},1/60);assert.equal(s.mode,'fall');
});
test('world and New Game use one exact asset and restore waits for it',()=>{
 const avatar=read('world/explorationAvatar.js'),viewer=read('CharacterCreationViewer.jsx'),world=read('world/sapphireWorld.js');
 for(const source of [avatar,viewer])assert.match(source,/loadAsync\(CELESTIAL_ASSETS\.character\.url\)/);
 assert.doesNotMatch(avatar,/new THREE\.(BoxGeometry|CylinderGeometry|SphereGeometry)/);
 assert.match(world,/await restoredAvatar\.userData\.ready/);
 assert.match(world,/collisions\.resolveCapsule/);
 assert.match(world,/cancelLoad/);
});
