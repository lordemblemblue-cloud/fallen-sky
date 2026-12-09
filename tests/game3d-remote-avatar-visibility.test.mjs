import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {cloneRemoteAnimationRig} from '../src/components/game3d/remoteAnimationRig.mjs';
import {loadCharacterAssets} from '../src/components/game3d/remoteCharacterAssets.js';
globalThis.self??=globalThis;
async function body(){
 const loader=new GLTFLoader();
 loader.register(()=>({name:'NO_IMAGE_DECODE',loadTexture:()=>Promise.resolve(new THREE.Texture())}));
 const bytes=fs.readFileSync('public/models/characters/fused/Female_Fused_v2_low.glb');
 const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const model=gltf.scene;model.animations=gltf.animations;model.userData.rigId='fused-female-v1';
 const layer=new THREE.Group();model.add(layer);layer.userData.surfacePlacements=[{base:model,overlay:layer}];
 return {model,layer};
}
test('actual Eve GLB with cyclic creator metadata can be cloned for animation without modifying its visible layers',async()=>{
 const {model,layer}=await body();const metadata=layer.userData;
 assert.throws(()=>SkeletonUtils.clone(model),/circular/i);
 const rig=cloneRemoteAnimationRig(model);
 assert.equal(rig.userData.rigId,'fused-female-v1');
 assert.equal(layer.userData,metadata);assert.equal(metadata.surfacePlacements[0].base,model);
 let skins=0;rig.traverse(n=>{if(n.isSkinnedMesh){skins++;assert.ok(n.skeleton.bones.every(Boolean));}});
 assert.ok(skins>0);
});
test('real character loader returns the customized model when animation rig creation fails',async()=>{
 const {model,layer}=await body();const original=layer.userData;
 const loaded=await loadCharacterAssets({body:'eveLow'},{
  loadAvatarRuntime:async()=>({loadAvatarModel:async()=>model,disposeAvatarModel:()=>{}}),
  loadLayerRuntime:async()=>({loadBuiltinLayers:async()=>({female:[],male:[]})}),
  cloneRig:()=>{throw Error('injected optional animation failure');}
 });
 assert.equal(loaded.model,model);assert.equal(layer.userData,original);
 assert.ok(loaded.idleClip);assert.ok(loaded.runClip);
 assert.deepEqual(await loaded.loadAuthored(),{});
 loaded.dispose();
});
