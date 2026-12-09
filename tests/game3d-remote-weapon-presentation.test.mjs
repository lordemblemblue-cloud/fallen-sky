import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {createPlayerWeaponRuntime} from '../src/components/game3d/weapons/playerWeaponRuntime.js';
globalThis.self??=globalThis;
const bundles=await build({entryPoints:['src/components/game3d/remoteVisualPresentation.js'],bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'headless-visual-fixtures',setup(b){
 b.onResolve({filter:/^three(?:\/.*)?$/},args=>({path:import.meta.resolve(args.path==='three'?'three':args.path.endsWith('.js')?args.path:args.path+'.js'),external:true}));
 b.onResolve({filter:/^\.\/(?:enchantVfx\/weaponEnchantVfx|spiritual\/authoredSpiritualWearables|axe\/progression\/AXEAscensionVisualRuntime|axe\/equipment\/AXEMeshAscensionAura)\./},args=>({path:args.path,namespace:'visual-fixture'}));
 b.onLoad({filter:/.*/,namespace:'visual-fixture'},()=>({contents:'export const createWeaponEnchantVfx=()=>({update(){},dispose(){}});export const createAuthoredSpiritualWearables=createWeaponEnchantVfx;export const createAXEAscensionVisualRuntime=createWeaponEnchantVfx;export const createMeshAscensionAura=createWeaponEnchantVfx;export const collectAuraSurfaces=()=>[];export const AURA_PALETTES={neutral:[]};',loader:'js'}));
}}]});
const {createRemoteVisualPresentation}=await import('data:text/javascript;base64,'+Buffer.from(bundles.outputFiles[0].text).toString('base64'));
const manifest=JSON.parse(fs.readFileSync('public/game3d/weapons/manifest.json','utf8'));
const loader=new GLTFLoader();loader.register(()=>({name:'NO_IMAGE_DECODE',loadTexture:()=>Promise.resolve(new THREE.Texture())}));
const parse=async path=>{const bytes=fs.readFileSync(path);return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');};
test('remote equipment draws the real owned pack bow then dual daggers and removes them on dismissal',async()=>{
 const model=(await parse('public/models/characters/fused/Female_Fused_v2_low.glb')).scene;model.userData.rigId='fused-female-v1';
 const scene=new THREE.Scene();scene.add(model);
 let runtime,pending;
 const p=createRemoteVisualPresentation({model,scene,createWeapon:options=>{
  runtime=createPlayerWeaponRuntime({...options,manifest,loader:{loadAsync:url=>parse('public'+url)}});
  for(const k of ['equip','equipDaggers']){const fn=runtime[k];runtime[k]=(...args)=>pending=fn(...args);}
  return runtime;
 }});
 const update=weapon=>p.update(.05,{anim:'idle',visual:{weapon,enchant:0,wing:null}},null);
 try{
  update('ornate_bow');assert.equal(await pending,true);await Promise.resolve();update('ornate_bow');
  assert.equal(runtime.getCurrent().id,'ornate_bow');assert.equal(runtime.getRoots().length,1);assert.ok(runtime.getRoots()[0].parent.isBone);
  update('fantasy_sword');assert.equal(await pending,true);await Promise.resolve();update('fantasy_sword');
  assert.equal(runtime.getCurrent().id,'fantasy_sword');assert.equal(runtime.getRoots().length,1);assert.ok(runtime.getRoots()[0].parent.isBone);
  update('daggers');assert.equal(await pending,true);await Promise.resolve();update('daggers');
  assert.equal(runtime.getCurrent().id,'daggers');assert.equal(runtime.getRoots().length,2);
  update(null);assert.equal(runtime.getRoots().length,0);assert.equal(p.getWeapon(),null);
 }finally{p.dispose();}
});

test('remote aura preview renders independently and turns off without a cape or ascension presenter',()=>{
 const model=new THREE.Group(),scene=new THREE.Scene(),calls=[],ascensionCalls=[];
 const p=createRemoteVisualPresentation({model,scene,createAura:()=>({sync(){},update(v){calls.push(v);},dispose(){}}),createAscension:()=>{ascensionCalls.push(true);throw Error('not genuinely ascended');}});
 try{
 p.update(.05,{anim:'idle',visual:{ascended:false,auraActive:true,auraNature:'marksman'}},null);
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.active&&c.characterAscended));assert.equal(ascensionCalls.length,0);
 p.update(.05,{anim:'idle',visual:{ascended:false,auraActive:false}},null);
 assert.ok(calls.slice(-2).every(c=>!c.active));assert.equal(ascensionCalls.length,0);
 }finally{p.dispose();}
});
