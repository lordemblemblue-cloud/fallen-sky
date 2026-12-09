import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {quaternionHeading,remoteWeaponId,sanitizeRemoteVisual} from '../src/components/game3d/network/remoteVisualState.mjs';
test('heading round trips the real quaternion across all 360 degrees, not the folded Euler component',()=>{
 for(let deg=-180;deg<=180;deg++){
  const a=deg*Math.PI/180,q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),a);
  const h=quaternionHeading(q);
  assert.ok(Math.abs(Math.atan2(Math.sin(h-a),Math.cos(h-a)))<1e-8);
 }
 const obj=new THREE.Group();obj.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI*.8);
 assert.ok(Math.abs(obj.rotation.y-quaternionHeading(obj.quaternion))>.5);
});
test('approved weapon ids preserve chosen sword, bow, dagger pair and training bow',()=>{
 for(const id of ['energy_sword','odachi','fantasy_sword','fantasy_bow','violet_bow','ornate_bow'])assert.equal(remoteWeaponId({type:'pack',id}),id);
 assert.equal(remoteWeaponId({type:'daggers'}),'daggers');
 assert.equal(remoteWeaponId({type:'external',id:'/game3d/test-gear/training-bow.glb'},'bow'),'training_bow');
 assert.equal(remoteWeaponId(null,'bow'),null);
 const v=sanitizeRemoteVisual({weapon:'https://bad.test/a.glb',enchant:300,halo:50,wing:null,ascended:false,cloak:true,prism:99});
 assert.equal(v.weapon,null);assert.equal(v.enchant,200);assert.equal(v.cloak,false);assert.equal(v.prism,6);assert.equal(v.wing,null);
});
test('aura preview replicates independently from genuine ascension or cape entitlement',()=>{
 const v=sanitizeRemoteVisual({weapon:'fantasy_sword',ascended:false,auraActive:true,auraNature:'marksman',cloak:true,hover:0});
 assert.equal(v.weapon,'fantasy_sword');
 assert.equal(v.auraActive,true);assert.equal(v.auraNature,'marksman');
 assert.equal(v.ascended,false);assert.equal(v.cloak,false);assert.equal(v.hover,0);
 const off=sanitizeRemoteVisual({ascended:false,auraActive:false});assert.equal(off.auraActive,false);
 const legacy=sanitizeRemoteVisual({ascended:true,nature:'defensive'});assert.equal(legacy.auraActive,true);assert.equal(legacy.auraNature,'defensive');
 assert.equal(sanitizeRemoteVisual({auraActive:true,auraNature:'invalid'}).auraNature,'neutral');
});
