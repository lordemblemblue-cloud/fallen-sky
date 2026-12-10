import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWingCameraFade,installWingShaderVisibility,WING_CAMERA_FADE} from '../src/components/game3d/spiritual/wingCameraFade.mjs';
const source=(file)=>readFileSync(new URL('../src/components/game3d/'+file,import.meta.url),'utf8');
test('weapon attacks and aim rapidly fade to invisible; normal exploration is unchanged',()=>{
 for(const state of [{aiming:true},{attacking:true},{zoomDistance:2.35},{cameraDistance:1.5}]){
  const fade=createWingCameraFade();
  assert.equal(fade.update({delta:.05}),1);
  assert.equal(fade.update({delta:.05,...state}),.5);
  assert.equal(fade.update({delta:.05,...state}),0);
 }
});
test('sustained attacks and quick combo gaps cannot flicker the wings back',()=>{
 const fade=createWingCameraFade();fade.update({delta:.1,attacking:true});
 assert.equal(fade.update({delta:.1}),0);
 assert.equal(fade.update({delta:.1,attacking:true}),0);
 assert.equal(fade.update({delta:.1}),0);
 assert.ok(fade.update({delta:.1})>0);
 for(let i=0;i<5;i++)fade.update({delta:.1});
 assert.equal(fade.alpha,1);
});
test('zoom hysteresis prevents popping around the close camera threshold',()=>{
 const fade=createWingCameraFade();
 fade.update({delta:.1,zoomDistance:WING_CAMERA_FADE.closeDistance});
 for(let i=0;i<6;i++)assert.equal(fade.update({delta:.1,zoomDistance:2.8}),0);
 for(let i=0;i<6;i++)fade.update({delta:.1,zoomDistance:3.1});
 assert.equal(fade.alpha,1);
});
test('normal frame rates reach same fully faded state and invalid deltas do not poison alpha',()=>{
 for(const hz of [30,60,120]){
  const fade=createWingCameraFade();
  for(let i=0;i<hz;i++)fade.update({delta:1/hz,aiming:true});
  assert.equal(fade.alpha,0);
  for(let i=0;i<hz;i++)fade.update({delta:1/hz});
  assert.equal(fade.alpha,1);
 }
 const fade=createWingCameraFade();assert.equal(fade.update({delta:NaN,aiming:true}),1);
});
test('all six authored fragment programs install both RGB and alpha fade; falling feathers share the seventh material path',()=>{
 const wing=source('spiritual/authoredWings.mjs');
 const programs=[...wing.matchAll(/fragmentShader:\s*`([\s\S]*?)`/g)];
 assert.equal(programs.length,6);
 for(const program of programs){
  const material={fragmentShader:program[1],uniforms:{}};
  const uniform=installWingShaderVisibility(material);
  assert.equal(uniform.value,1);
  assert.ok(material.fragmentShader.includes('gl_FragColor.a *= uWingCameraVisibility;'));
  assert.ok(material.fragmentShader.includes('gl_FragColor.rgb *= uWingCameraVisibility;'));
  const once=material.fragmentShader;
  assert.equal(installWingShaderVisibility(material),uniform);
  assert.equal(material.fragmentShader,once);
 }
 assert.match(wing,/\[featherMat,fallingFeatherMat,spineBrushMat,topOutlineMat,armorMat,auraGlowMat,coreSparkMat\]\.map\(installWingShaderVisibility\)/);
 assert.match(wing,/dustPoints\.material\.opacity\*=visibility/);
 assert.match(wing,/wingsRoot\.visible=visibility>WING_CAMERA_FADE\.hiddenAlpha/);
 assert.match(wing,/scene\.remove\(keyLight,rimLight,corePointLight\)/);
});
test('local world supplies attack and zoom state; remote and previews retain full visibility by default',()=>{
 const world=source('GameWorld3D.jsx'),wear=source('spiritual/authoredSpiritualWearables.mjs');
 assert.match(world,/localWingCamera:entryModeRef\.current\|\|!wingHero\?null:/);
 for(const signal of ['heldBow.active','otsAim.current.aiming','playerAttackCooldown.current>0','playerAnim?.getComboState?.()','phantomBlade.isActive()','bowSpirit.hopping()','performance.now()<wingCastUntil','zoomDistance:orbit.current.distance','cameraDistance:Math.hypot'])assert.ok(world.includes(signal),signal);
 assert.match(wear,/localWingCamera=null/);
 assert.match(wear,/localWingCamera\?cameraFade\.update\(\{\.\.\.localWingCamera,delta\}\):1/);
 assert.match(wear,/halo\.update\(delta\)/);
});
