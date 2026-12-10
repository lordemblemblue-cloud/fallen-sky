import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createGlassImpactEffects,createCutDirectionSampler,resolveGlassImpactFrame,glassImpactSettings} from '../src/components/game3d/vfx/glass/clearGlassImpact.mjs';
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
function actor(scene,x=0){const g=new THREE.Group();g.position.x=x;const mesh=new THREE.Mesh(new THREE.BoxGeometry(.6,1.8,.5),new THREE.MeshBasicMaterial());mesh.position.y=.9;g.add(mesh);scene.add(g);scene.updateMatrixWorld(true);return g;}
test('actual mesh surface, outward offset, and opposite slash directions',()=>{const scene=new THREE.Scene(),target=actor(scene),attacker=actor(scene);attacker.position.z=2;scene.updateMatrixWorld(true);
 const a=resolveGlassImpactFrame({target,attacker,cutDirection:v(1,0,0)}),b=resolveGlassImpactFrame({target,attacker,cutDirection:v(-1,0,0)});
 assert.ok(Math.abs(a.point.z-.285)<1e-6);assert.ok(a.tangent.dot(b.tangent)<-.999);assert.ok(v(1,0,0).applyQuaternion(a.quaternion).dot(a.tangent)>.999);
 const arrow=resolveGlassImpactFrame({target,point:v(0,1,0),direction:v(0,0,-1)});assert.ok(Math.abs(arrow.point.z-.285)<1e-6);
});
test('blade direction follows actual tip motion, not actor translation',()=>{const s=new THREE.Scene(),a=new THREE.Group(),tip=new THREE.Object3D(),base=new THREE.Object3D();a.add(tip,base);s.add(a);const c=createCutDirectionSampler();c.sample(a,{tip,base},.016);a.position.x=5;tip.position.x=-.3;s.updateMatrixWorld(true);c.sample(a,{tip,base},.016);assert.ok(c.get().x<-.99);c.reset();assert.equal(c.get(),null);c.sample(a,{tip,base},.016);assert.equal(c.get(),null);c.sample(a,null,.016);assert.equal(c.get(),null);});
test('weapon sizes and settings stay bounded',()=>{const sword=glassImpactSettings('sword'),dagger=glassImpactSettings('dagger'),bow=glassImpactSettings('bow');assert.ok(sword.span>dagger.span&&sword.radius>dagger.radius&&sword.radius>bow.radius);assert.equal(glassImpactSettings('bow',{vortex:999,fracture:999,color:'bad'}).vortex,1.25);assert.equal(glassImpactSettings('sword',{color:'#abcdef'}).color,'#abcdef');assert.equal(glassImpactSettings('fist'),null);});
test('pooled shatter is delayed, bounded, follows target and disposes cleanly',()=>{const scene=new THREE.Scene(),target=actor(scene),attacker=actor(scene);attacker.position.z=2;scene.updateMatrixWorld(true);const fx=createGlassImpactEffects({scene,maxActive:2});assert.equal(fx.strike({weapon:'sword',target,attacker}),true);const root=scene.children.find(n=>n.name==='FallenSkyGlassImpact'&&n.visible);const shards=root.children.find(n=>n.isInstancedMesh);assert.equal(shards.count,0);fx.update(.16);assert.ok(shards.count>0&&shards.count<=8);target.position.x=1;scene.updateMatrixWorld(true);fx.update(.01);assert.ok(Math.abs(root.position.x-1)<1e-6);fx.strike({weapon:'dagger',target,attacker});fx.arrow({point:v(2,1,1),direction:v(0,0,-1)});assert.equal(fx.stats().active,2);fx.update(1);assert.equal(fx.stats().active,0);fx.dispose();assert.equal(scene.children.filter(n=>n.name==='FallenSkyGlassImpact').length,0);assert.equal(fx.arrow({point:v(1,1,1)}),false);});

test('twin daggers choose the moving blade closest to the target',()=>{
 const scene=new THREE.Scene(),actor=new THREE.Group(),right=new THREE.Group(),left=new THREE.Group(),tip=new THREE.Object3D(),base=new THREE.Object3D();
 actor.add(right,left);right.add(tip,base);scene.add(actor);right.position.x=1;left.position.x=-1;tip.position.y=1;base.position.y=1;const target=new THREE.Group();target.position.x=-1;scene.add(target);
 const sampler=createCutDirectionSampler();sampler.sample(actor,{tip,base},.016,[right,left]);right.position.x+=.2;left.position.x-=.2;
 sampler.sample(actor,{tip,base},.016,[right,left]);assert.ok(sampler.get(target).x<-.99);target.position.x=1;assert.ok(sampler.get(target).x>.99);
});


test('impact remains attached to the same body-side and slash orientation as target rotates',()=>{
 const scene=new THREE.Scene(),target=actor(scene),attacker=actor(scene);attacker.position.z=2;scene.updateMatrixWorld(true);
 const fx=createGlassImpactEffects({scene,maxActive:1});
 try{
  assert.equal(fx.strike({weapon:'sword',target,attacker,cutDirection:v(1,-1,0)}),true);
  const root=scene.children.find(n=>n.name==='FallenSkyGlassImpact'&&n.visible);
  const original=root.position.clone(),originalQ=root.quaternion.clone();
  target.position.x=2;target.rotation.y=Math.PI/2;scene.updateMatrixWorld(true);fx.update(.05);
  const expected=original.applyAxisAngle(v(0,1,0),Math.PI/2).add(v(2,0,0));
  const expectedQ=new THREE.Quaternion().setFromAxisAngle(v(0,1,0),Math.PI/2).multiply(originalQ);
  assert.ok(root.position.distanceTo(expected)<1e-6);assert.ok(root.quaternion.angleTo(expectedQ)<1e-6);
 }finally{fx.dispose();}
});


test('first frame has a readable near-surface slash and radial bow flash; depth testing remains enabled',()=>{
 const scene=new THREE.Scene(),target=actor(scene),attacker=actor(scene);attacker.position.z=2;scene.updateMatrixWorld(true);
 const fx=createGlassImpactEffects({scene,maxActive:1});
 try{fx.strike({weapon:'sword',target,attacker,cutDirection:v(1,-1,0)});
  const root=scene.children.find(n=>n.name==='FallenSkyGlassImpact'&&n.visible);
  const [slash,core,bowl]=root.children;
  assert.ok(slash.scale.x>=glassImpactSettings('sword').span*.6);assert.ok(slash.material.opacity>.8);
  assert.ok(slash.position.z>0&&core.position.z>slash.position.z);assert.equal(slash.material.depthTest,true);
  fx.arrow({point:v(0,1,.25),direction:v(0,0,-1),target});
  assert.ok(bowl.scale.x>=glassImpactSettings('bow').radius*.39);assert.ok(bowl.material.opacity>.8);
  assert.equal(bowl.material.depthTest,true);
 }finally{fx.dispose();}
});
