import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGame3DBowAimVisuals} from '../src/components/game3d/vfx/Game3DBowSpiritBird.mjs';
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const advance=fx=>{for(let i=0;i<10;i++)fx.update(.08);};
test('confirmed arrow impacts follow target motion while original flight stays unchanged',()=>{
 const scene=new THREE.Scene(),target=new THREE.Group();scene.add(target);const hits=[];
 const fx=createGame3DBowAimVisuals({scene,container:{},onArrowImpact:(p,d,t)=>hits.push({p:p.clone(),t})});
 try{fx.fire({origin:v(0,0,5),target:v(0,1,.25),targetEntity:{group:target}});fx.confirmHit(10);target.position.x=3;target.rotation.y=Math.PI/2;scene.updateMatrixWorld(true);advance(fx);
 assert.equal(hits.length,1);assert.ok(hits[0].p.distanceTo(v(3.25,1,0))<1e-6);assert.equal(hits[0].t.group,target);advance(fx);assert.equal(hits.length,1);
 }finally{fx.dispose();}
});
test('confirmed free-aim duel hit uses target torso instead of unrelated terrain endpoint',()=>{
 const scene=new THREE.Scene(),target=new THREE.Group();target.position.set(2,0,-3);scene.add(target);const hits=[];
 const fx=createGame3DBowAimVisuals({scene,container:{},onArrowImpact:p=>hits.push(p.clone())});
 try{fx.fire({origin:v(0,0,5),target:v(0,0,-20)});assert.equal(fx.markHit(target),true);advance(fx);assert.equal(hits.length,1);assert.ok(hits[0].distanceTo(v(2,1.15,-3))<1e-6);
 }finally{fx.dispose();}
});
test('miss does not create an impact',()=>{
 const scene=new THREE.Scene(),hits=[];const fx=createGame3DBowAimVisuals({scene,container:{},onArrowImpact:p=>hits.push(p)});
 try{fx.fire({origin:v(0,0,5),target:v(0,1,0)});fx.confirmMiss();advance(fx);assert.equal(hits.length,0);}finally{fx.dispose();}
});
