import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectCapeBehindSpheres,appendCapeSphereSpan,stepCapeMotion,capeShoulderAnchorY} from '../src/components/game3d/axe/equipment/seraphicCapeCollision.mjs';
test('cloth moves rearward out of the proxy but never pulls free cloth inward',()=>{
 const spheres=new Float32Array([0,0,0,.2]);
 assert.ok(Math.abs(projectCapeBehindSpheres(0,0,.05,spheres,1)+.2)<1e-6);
 assert.equal(projectCapeBehindSpheres(0,0,-.5,spheres,1),-.5);
 assert.equal(projectCapeBehindSpheres(.4,0,.05,spheres,1),.05);
 assert.equal(projectCapeBehindSpheres(0,0,.05,spheres,0),.05);
});
test('moving limb proxies push cloth rearward in the next pose',()=>{
 const spheres=new Float32Array([0,0,0,.2]);
 const before=projectCapeBehindSpheres(0,0,-.1,spheres,1);
 spheres[2]=-.3;
 assert.ok(projectCapeBehindSpheres(0,0,-.1,spheres,1)<before-.29);
});
test('sampled spheres cover the swept capsule between bone joints',()=>{
 const spheres=new Float32Array(256*4);
 const n=appendCapeSphereSpan(spheres,0,0,0,0,.3,.5,-.2,.1);
 for(let i=0;i<=100;i++){
  const t=i/100,x=.3*t,y=.5*t,z=-.2*t;
  assert.ok(projectCapeBehindSpheres(x,y,z,spheres,n)<=z-.1+1e-6);
 }
 assert.throws(()=>appendCapeSphereSpan(new Float32Array(4),0,0,0,0,0,1,0,.1),RangeError);
});
test('collision is pose-relative, invisible, and runs before writing each cloth vertex',()=>{
 const code=readFileSync(new URL('../src/components/game3d/axe/equipment/AXESeraphicCapeRuntime.js',import.meta.url),'utf8');
 assert.match(code,/bone\.getWorldPosition\(v\)\.applyMatrix4\(capeInverse\)/);
 assert.match(code,/addSpan\(upper,elbow/);
 assert.match(code,/addSpan\(thigh,shin/);
 assert.match(code,/refreshCollision\(g\);\s*for\(const mesh of visual\.cloth\)constrainCloth\(mesh\)/);
 assert.match(code,/posed\.copy\(vertex\)\.applyMatrix4\(blend\)/);
 assert.match(code,/vertex\.copy\(posed\)\.applyMatrix4\(invTransform\.copy\(blend\)\.invert\(\)\)/);
 assert.match(code,/constrainOrbs\(\);/);
 assert.doesNotMatch(code,/new THREE\.(?:Ico|Sphere)Geometry|step<1\/30/);
});

test('decorative orb clearance expands the body collision envelope',()=>{
 const spheres=new Float32Array([0,0,0,.2]);
 assert.ok(Math.abs(projectCapeBehindSpheres(0,0,0,spheres,1,.08)+.28)<1e-6);
 assert.equal(projectCapeBehindSpheres(1,0,0,spheres,1,.08),0);
});

test('shoulder and neck anchor remains above shoulders even with different neck heights',()=>{
 assert.ok(Math.abs(capeShoulderAnchorY(1.4,1.51)-1.475)<1e-9);
 assert.ok(Math.abs(capeShoulderAnchorY(1.4,1.42)-1.455)<1e-9);
 assert.ok(Math.abs(capeShoulderAnchorY(1.4,1.8)-1.53)<1e-9);
 assert.ok(Math.abs(capeShoulderAnchorY(1.4,NaN)-1.465)<1e-9);
});
test('motion is directional, frame-rate independent, settles gradually and resets on teleport',()=>{
 const a={x:0,y:0,z:0,turn:0},b={...a};
 stepCapeMotion(a,.1,3,2,7,-2);
 for(let i=0;i<10;i++)stepCapeMotion(b,.01,3,2,7,-2);
 for(const key of Object.keys(a))assert.ok(Math.abs(a[key]-b[key])<1e-9);
 assert.ok(a.x>0&&a.y>0&&a.z>0&&a.turn<0);
 const prior=a.z;
 stepCapeMotion(a,.1,0,0,0,0);
 assert.ok(a.z>0&&a.z<prior);
 stepCapeMotion(a,.1,0,0,0,0,true);
 assert.deepEqual(a,{x:0,y:0,z:0,turn:0});
});
test('runtime follows live shoulder and neck joints and keeps authored cape seam fixed',()=>{
 const runtime=readFileSync(new URL('../src/components/game3d/axe/equipment/AXESeraphicCapeRuntime.js',import.meta.url),'utf8');
 const asset=readFileSync(new URL('../src/components/game3d/axe/equipment/seraphicCompletedAsset.js',import.meta.url),'utf8');
 assert.match(runtime,/shoulders\[0\]\.getWorldPosition\(anchorA\)/);
 assert.match(runtime,/shoulders\[1\]\.getWorldPosition\(anchorB\)/);
 assert.match(runtime,/neck\.getWorldPosition\(neckLocal\)/);
 assert.match(runtime,/capeShoulderAnchorY\(g\.position\.y\*sy/);
 assert.match(runtime,/localMotion\.copy\(currentPosition\)\.sub\(priorPosition\)\.applyQuaternion/);
 assert.match(asset,/holder\.visible = false/);
 assert.match(asset,/if\(t===0\)\{bone\.rotation\.set\(0,0,0\);continue;\}/);
 assert.match(asset,/bone\.rotation\.x = backwardTrail/);
 assert.match(asset,/sideTrail\*clothFlex/);
});
