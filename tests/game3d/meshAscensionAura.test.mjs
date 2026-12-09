import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createMeshAscensionAura,collectAuraSurfaces,AURA_PALETTES} from '../../src/components/game3d/axe/equipment/AXEMeshAscensionAura.js';

test('aura shares original geometry, actual skeleton and morph weights and detaches without disposing originals',()=>{
 const geometry=new THREE.BoxGeometry(.2,.4,.2);
 const count=geometry.attributes.position.count;
 geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(count*4),4));
 const weights=new Float32Array(count*4);for(let i=0;i<count;i++)weights[i*4]=1;
 geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
 geometry.morphAttributes.position=[geometry.attributes.position.clone()];
 const mat=new THREE.MeshBasicMaterial();
 const body=new THREE.SkinnedMesh(geometry,mat);body.name='Body';
 const bone=new THREE.Bone();body.add(bone);body.bind(new THREE.Skeleton([bone]));
 const root=new THREE.Group();root.add(body);
 const aura=createMeshAscensionAura();
 try{
  assert.deepEqual(collectAuraSurfaces(root),[body]);aura.sync([body]);aura.update({active:true,rank:4,palette:AURA_PALETTES.destroyer});
  const shell=body.children.find(c=>c.userData.axeMeshAuraOwned);
  assert.equal(shell.geometry,geometry);assert.equal(shell.skeleton,body.skeleton);
  assert.equal(shell.morphTargetInfluences,body.morphTargetInfluences);
  assert.equal(shell.parent,body);assert.equal(shell.material.depthWrite,false);
  assert.equal(shell.material.side,THREE.BackSide);assert.equal(shell.visible,true);
  bone.rotation.z=.7;root.position.set(2,3,4);root.updateMatrixWorld(true);
  assert.deepEqual(shell.matrixWorld.elements,body.matrixWorld.elements);
  assert.deepEqual(collectAuraSurfaces(root),[body]);body.visible=false;
  aura.update({active:true});assert.equal(shell.visible,false);
  aura.sync([]);assert.equal(shell.parent,null);assert.equal(aura.count,0);
 }finally{aura.dispose();geometry.dispose();mat.dispose();}
});

test('weapon follows the exact blade geometry and excludes separate aura and bow-string effects',()=>{
 const root=new THREE.Group();root.name='WeaponPack_sword';
 const g=new THREE.BoxGeometry(.03,.8,.05),m=new THREE.MeshBasicMaterial();
 const blade=new THREE.Mesh(g,m);blade.name='Blade';root.add(blade);
 const string=new THREE.Mesh(g,m);string.name='WeaponBowString';root.add(string);
 const effect=new THREE.Mesh(g,m);effect.userData.axeEnchantOwned=true;root.add(effect);
 const aura=createMeshAscensionAura({weapon:true});
 try{
  assert.deepEqual(collectAuraSurfaces(root,{weapon:true}),[blade]);
  aura.sync([blade]);aura.update({active:true,rank:4});
  const shell=blade.children[0];assert.equal(shell.geometry,g);
  root.rotation.z=1;root.updateMatrixWorld(true);assert.deepEqual(shell.matrixWorld.elements,blade.matrixWorld.elements);
  assert.ok(shell.material.uniforms.uWidth.value<.04);
  aura.sync([]);assert.equal(blade.children.length,0);
 }finally{aura.dispose();g.dispose();m.dispose();}
});
