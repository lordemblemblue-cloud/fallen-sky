import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { AURA_PALETTES, ASCENSION_GOLD, LEGACY_GEAR_AURA_PALETTE, collectAuraSurfaces, createMeshAscensionAura } from '../src/components/game3d/axe/equipment/AXEMeshAscensionAura.js';

test('authored character specialization colors and distinct gold accents', () => {
  assert.deepEqual(AURA_PALETTES, {
    destroyer:['#b91c1c','#180407','#ff2a4b','#7f1d1d','#090103'],
    defensive:['#10b981','#6ee7b7','#ecfdf5','#059669','#064e3b'],
    marksman:['#bae6fd','#ffffff','#f0f9ff','#38bdf8','#0284c7'],
    balanced:['#6366f1','#9333ea','#e0e7ff','#a855f7','#312e81'],
    neutral:['#cbd5e1','#f5f0e6','#ffffff','#94a3b8','#475569'],
  });
  assert.deepEqual(ASCENSION_GOLD,['#d4a24c','#f5e1b5']);
});

test('character shell uses the exact original mesh and bones, with tight gold surface shader', () => {
  const geometry=new THREE.BoxGeometry(.3,.8,.2);
  const skin=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial());
  skin.name='EveBody';
  const bone=new THREE.Bone();
  skin.add(bone);
  skin.bind(new THREE.Skeleton([bone]));
  const root=new THREE.Group();root.add(skin);
  const aura=createMeshAscensionAura();
  aura.sync(collectAuraSurfaces(root));
  assert.equal(aura.count,1);
  const shell=skin.children.find(c=>c.userData.axeMeshAuraOwned);
  assert.equal(shell.geometry,geometry);
  assert.equal(shell.skeleton,skin.skeleton);
  aura.update({rank:4,active:true,characterAscended:true,palette:AURA_PALETTES.balanced});
  const u=shell.material.uniforms;
  assert.equal(u.uCharacterAura.value,1);
  const outer=skin.children.find(c=>c.userData.axeMeshAuraOwned && c!==shell);
  assert.ok(outer);
  assert.equal(outer.geometry,geometry);
  assert.equal(outer.skeleton,skin.skeleton);
  assert.equal(outer.material.uniforms.uLayer.value,1);
  assert.equal(u.uLayer.value,0);
  assert.equal(outer.material.uniforms.uTime,u.uTime);
  assert.ok(Math.abs(u.uWidth.value-.052)<1e-8);
  assert.equal(u.uDeepCore.value.getHexString(),'312e81');
  assert.equal(u.uGold.value.getHexString(),'d4a24c');
  assert.equal(u.uChampagne.value.getHexString(),'f5e1b5');
  assert.equal(shell.material.depthTest,true);
  assert.equal(shell.material.depthWrite,false);
  assert.equal(shell.material.forceSinglePass,true);
  assert.equal(collectAuraSurfaces(root).length,1);
  skin.visible=false;aura.update({active:true});
  assert.equal(shell.visible,false);
  assert.equal(u.uCharacterAura.value,0);
  assert.equal(outer.parent,null);
  assert.equal(u.uPrimary.value.getHexString(),LEGACY_GEAR_AURA_PALETTE[0].slice(1));
  aura.dispose();
  assert.equal(shell.parent,null);
  assert.equal(aura.count,0);
  skin.skeleton.dispose();geometry.dispose();skin.material.dispose();
});

test('weapon shell is attached directly to real equipped weapon surface', () => {
  const geometry=new THREE.BoxGeometry(.08,.6,.02);
  const blade=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());
  blade.name='Sword';
  const aura=createMeshAscensionAura({weapon:true});
  aura.sync(collectAuraSurfaces(blade,{weapon:true}));
  aura.update({rank:4,active:true,characterAscended:true,palette:AURA_PALETTES.marksman});
  const shell=blade.children[0];
  assert.equal(shell.geometry,geometry);
  assert.equal(shell.parent,blade);
  assert.equal(blade.children.length,2);
  assert.equal(blade.children[1].geometry,geometry);
  assert.ok(Math.abs(shell.material.uniforms.uWidth.value-.018)<1e-8);
  aura.dispose();assert.equal(blade.children.length,0);
  geometry.dispose();blade.material.dispose();
});

test('live runtime passes character ascension state to both body and weapon', () => {
  const runtime=readFileSync(new URL('../src/components/game3d/axe/equipment/AXEAscendedGearVisualRuntime.js',import.meta.url),'utf8');
  assert.match(runtime,/body\.update\([\s\S]*?characterAscended:visualAscended/);
  assert.match(runtime,/weapon\.update\([\s\S]*?characterAscended:visualAscended/);
});

test('cast pulse scales both mesh layers without changing persistent aura defaults', () => {
  const geometry = new THREE.BoxGeometry(.1,.6,.04);
  const blade = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());
  const aura = createMeshAscensionAura({weapon:true});
  aura.sync([blade]);
  aura.update({rank:4,active:true,characterAscended:true,intensityScale:.25});
  const expected = (.48+4*.13)*.25;
  assert.equal(blade.children.length,2);
  for(const layer of blade.children) assert.equal(layer.material.uniforms.uIntensity.value,expected);
  aura.update({rank:4,active:true,characterAscended:true});
  for(const layer of blade.children) assert.equal(layer.material.uniforms.uIntensity.value,1);
  aura.dispose();
  assert.equal(blade.children.length,0);
  geometry.dispose();blade.material.dispose();
});

test('generic skill cast mounts one mesh aura, not the legacy ring, cylinder or GLB', () => {
  const source=readFileSync(new URL('../src/components/game3d/vfx/playerCastLightBeam.jsx',import.meta.url),'utf8');
  const world=readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx',import.meta.url),'utf8');
  assert.match(source,/body\.sync\(collectAuraSurfaces\(player\)\)/);
  assert.match(source,/weapon\.sync\(roots\.flatMap/);
  assert.match(source,/intensityScale: alpha/);
  assert.match(source,/body\.dispose\(\); weapon\.dispose\(\)/);
  assert.doesNotMatch(source,/RingGeometry|CylinderGeometry|appearance_effect_light_beam\.glb|loadBeam\(/);
  const handler=world.slice(world.indexOf('const handlePlayerSkillCastStart'),world.indexOf('const handlePlayerLevelUp'));
  assert.equal((handler.match(/createPlayerCastLightBeam\(/g)||[]).length,1);
  assert.doesNotMatch(handler,/createSkillUseBurst\(/);
  assert.match(handler,/getWeaponRoots/);
  assert.match(handler,/momentGestures\.play\('skillCast'/);
});
