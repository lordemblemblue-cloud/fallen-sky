import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createPhantomLegionVisual,PHANTOM_LEGION_MODES} from '../src/components/game3d/worlds/fallenSky2/phantomLegionVisual.mjs';
import {createPhantomLegionRuntime} from '../src/components/game3d/worlds/fallenSky2/phantomLegionRuntime.mjs';

test('all supplied modes run with four spectral troops and no collision or target registration',()=>{
  const visual=createPhantomLegionVisual({theme:'violet'});
  assert.equal(visual.group.children.length,6);
  assert.equal(visual.group.userData.invulnerable,true);
  assert.equal(visual.group.userData.targetable,false);
  for(const mode of PHANTOM_LEGION_MODES){
    for(let i=0;i<70;i++)visual.update(.016,mode);
    visual.group.traverse(o=>{if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));});
  }
  visual.dispose();
});

test('scripted site streams, stays invulnerable, and retires only after both acknowledgments',()=>{
  const scene=new THREE.Scene();
  const runtime=createPhantomLegionRuntime(scene,{sites:[{id:'fixture',x:10,y:2,z:0}]});
  runtime.updateFocus({x:10,y:2,z:0});
  assert.equal(scene.children.length,1);
  runtime.acknowledgeNpcSpawn('fixture');
  assert.equal(runtime.getStatus('fixture').completed,false);
  assert.equal(runtime.getStatus('fixture').invulnerable,true);
  runtime.setMode('fixture','guard');
  runtime.update(.016);
  runtime.updateFocus({x:200,y:2,z:0});
  assert.equal(scene.children.length,0);
  runtime.updateFocus({x:10,y:2,z:0});
  assert.equal(scene.children.length,1);
  runtime.acknowledgeScriptFinished('fixture');
  assert.equal(scene.children.length,0);
  assert.equal(runtime.getStatus('fixture').completed,true);
  runtime.updateFocus({x:10,y:2,z:0});
  assert.equal(scene.children.length,0);
  runtime.dispose();
});

test('script completion alone cannot retire the apparition',()=>{
  const scene=new THREE.Scene();
  const runtime=createPhantomLegionRuntime(scene,{sites:[{id:'fixture',x:0,y:0,z:0}]});
  runtime.updateFocus({x:0,y:0,z:0});
  runtime.acknowledgeScriptFinished('fixture');
  assert.equal(scene.children.length,1);
  runtime.acknowledgeNpcSpawn('fixture');
  assert.equal(scene.children.length,0);
  runtime.dispose();
});
