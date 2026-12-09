import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {createAuthoredHalo} from '../src/components/game3d/spiritual/authoredHalo.mjs';
import {createAuthoredWings} from '../src/components/game3d/spiritual/authoredWings.mjs';
import {createAuthoredSpiritualWearables,authoredWingAppearance,authoredWingFlightMode,AUTHORED_WING_PRISMS} from '../src/components/game3d/spiritual/authoredSpiritualWearables.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const shaderBlocks=s=>Array.from(s.matchAll(/(?:vertexShader|fragmentShader):\s*`([\s\S]*?)`/g),m=>m[1]);
const gitHash=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
test('both original HTML files and every extracted shader are preserved',()=>{
  for(const [kind,module,hash,count] of [
    ['halo','authoredHalo','96f7bd489facb6493c629552e698c5c50bc4e702',6],
    ['wings','authoredWings','d4d266b40f895fa5cbe46d2766ca9bd66188b5e8',12],
  ]){
    const src=read('docs/game3d/authored-spiritual/'+kind+'.html');
    const runtime=read('src/components/game3d/spiritual/'+module+'.mjs');
    assert.equal(gitHash(src),hash);
    assert.equal(shaderBlocks(src).length,count);
    assert.deepEqual(shaderBlocks(runtime),shaderBlocks(src));
  }
});
test('original halo and wing factories construct, update and dispose their Three.js objects',()=>{
  const halo=createAuthoredHalo(),wings=createAuthoredWings({progress:200,prismIndex:0});
  const scene=new THREE.Scene();
  scene.add(halo.group,wings.group);
  halo.update(.016);
  for(const flightMode of ['glide','slow','fast','hyper']){
    wings.update(.016,{progress:200,flightMode,prismIndex:3});
  }
  assert.ok(halo.group.children.length>0);
  assert.ok(wings.group.children.length>0);
  halo.dispose();wings.dispose();
  assert.equal(scene.children.length,0);
});
test('real flight states and 0–200 wing evolution map into the original animation modes',()=>{
  assert.equal(AUTHORED_WING_PRISMS.length,7);
  assert.equal(authoredWingFlightMode('glide'),'glide');
  assert.equal(authoredWingFlightMode('walk'),'slow');
  assert.equal(authoredWingFlightMode('boost'),'fast');
  assert.equal(authoredWingFlightMode('dash'),'hyper');
  assert.equal(authoredWingAppearance({level:200},{equippedWing:null}).progress,200);
  assert.equal(authoredWingAppearance({level:0},{equippedWing:{level:125}}).progress,125);
  assert.equal(authoredWingAppearance({level:0},{equippedWing:null}).visible,false);
});
test('both effects attach to the avatar in world coordinates and are removed on unequip',()=>{
  const scene=new THREE.Scene(),model=new THREE.Group();
  model.position.set(3,0,5);
  scene.add(model);
  const runtime=createAuthoredSpiritualWearables({model,scene});
  runtime.update(.016,{haloState:{level:200},wingState:{equippedWing:{level:200}}});
  const halo=scene.getObjectByName('Sumi-e Celestial Halo');
  const wings=scene.getObjectByName('Sumi-e Seraphic Hawk Wings');
  assert.ok(halo&&wings);
  assert.ok(halo.position.y>1.7);
  assert.ok(wings.position.z<5);
  runtime.update(.016,{haloState:{level:0},wingState:{equippedWing:null}});
  assert.equal(scene.children.length,1);
  runtime.dispose();
});

test('temporary test levels show both original effects even when the saved halo is hidden',()=>{
  const scene=new THREE.Scene(),model=new THREE.Group();
  scene.add(model);
  const runtime=createAuthoredSpiritualWearables({model,scene});
  const saved={level:200,hidden:true};
  runtime.update(.016,{haloState:{...saved,previewActive:true},wingState:{equippedWing:{level:200}}});
  assert.ok(scene.getObjectByName('Sumi-e Celestial Halo'));
  assert.ok(scene.getObjectByName('Sumi-e Seraphic Hawk Wings'));
  runtime.update(.016,{haloState:saved,wingState:{equippedWing:{level:200}}});
  assert.equal(scene.getObjectByName('Sumi-e Celestial Halo'),undefined);
  assert.equal(saved.hidden,true);
  runtime.dispose();
});
