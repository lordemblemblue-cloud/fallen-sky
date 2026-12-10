import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWingCameraFade,createWingCombatActivity,createBowWingInputFade,installWingShaderVisibility,WING_CAMERA_FADE} from '../src/components/game3d/spiritual/wingCameraFade.mjs';
const source=(file)=>readFileSync(new URL('../src/components/game3d/'+file,import.meta.url),'utf8');
test('base fade ignores raw input and camera unless world supplies suppression',()=>{
 const fade=createWingCameraFade();
 for(const state of [{},{aiming:true},{attacking:true},{zoomDistance:2.35},{cameraDistance:.2},{aiming:true,attacking:true,zoomDistance:2.35}]){
  for(let i=0;i<12;i++)assert.equal(fade.update({delta:.05,...state,inCombat:false}),1);
 }
 assert.equal(fade.update({delta:.05,inCombat:true}),.525);
 assert.equal(fade.update({delta:.05,inCombat:true}),.05);
});
test('combat remains suppressed across attack gaps and restores after combat ends',()=>{
 const fade=createWingCameraFade();fade.update({delta:.1,inCombat:true});
 for(let i=0;i<10;i++)assert.equal(fade.update({delta:.1,inCombat:true}),.05);
 assert.equal(fade.update({delta:.1,inCombat:false}),.05);
 assert.ok(fade.update({delta:.1,inCombat:false})>.05);
 for(let i=0;i<5;i++)fade.update({delta:.1,inCombat:false,zoomDistance:2.35,aiming:true});
 assert.equal(fade.alpha,1);
});
test('normal frame rates reach the same five percent floor; invalid deltas do not poison alpha',()=>{
 for(const hz of [30,60,120]){
  const fade=createWingCameraFade();
  for(let i=0;i<hz;i++)fade.update({delta:1/hz,inCombat:true});
  assert.equal(fade.alpha,.05);
  for(let i=0;i<hz;i++)fade.update({delta:1/hz,inCombat:false});
  assert.equal(fade.alpha,1);
 }
 const fade=createWingCameraFade();assert.equal(fade.update({delta:NaN,inCombat:true}),1);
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
test('local world combines combat and accepted bow input; remote and previews remain full visibility',()=>{
 const world=source('GameWorld3D.jsx'),wear=source('spiritual/authoredSpiritualWearables.mjs');
 const match=world.match(/localWingCamera:entryModeRef\.current\|\|!modelRef\.current\?null:\{([\s\S]*?)\}\}/);
 assert.ok(match);
 assert.equal(match[1].trim(),'inCombat:wingCombatActive||bowWingInputActive,');
 assert.match(world,/wingCombatActivity\.active\(\{inWorld:!entryModeRef\.current&&!!modelRef\.current,alive:getPlayerHUD\(\)\.hp>0,inCombat:isInCombat\(\)\}\)/);
 assert.match(world,/const closestEnemy = chosen\.target;\s*wingCombatActivity\.noteHostile\(closestEnemy\)/);
 assert.match(world,/if \(attackConsumedByPriorityTarget\) wingCombatActivity\.noteValidated\(\)/);
 assert.ok(!world.includes('wingCastUntil'));
 assert.match(wear,/localWingCamera=null/);
 assert.match(wear,/localWingCamera\?cameraFade\.update\(\{\.\.\.localWingCamera,delta\}\):1/);
 assert.match(wear,/halo\.update\(delta\)/);
});

test('combat floor never crosses renderer hiding threshold; re-entry reverses restoration',()=>{
 assert.equal(WING_CAMERA_FADE.combatAlpha,.05);
 assert.ok(WING_CAMERA_FADE.combatAlpha>WING_CAMERA_FADE.hiddenAlpha);
 const fade=createWingCameraFade();
 assert.equal(fade.update({delta:.1,inCombat:true}),.05);
 for(let i=0;i<3;i++)fade.update({delta:.1,inCombat:false});
 assert.ok(fade.alpha>.05&&fade.alpha<1);
 assert.equal(fade.update({delta:.1,inCombat:true}),.05);
 for(let i=0;i<6;i++)fade.update({delta:.1,inCombat:false});
 assert.equal(fade.alpha,1);
});

test('sword, dagger and bow use the same validated combat window and recover at idle',()=>{
 for(const weapon of ['sword','dagger','bow']){
  let ms=0;
  const activity=createWingCombatActivity({now:()=>ms});
  const fade=createWingCameraFade();
  assert.equal(activity.active(),false,weapon);
  activity.noteHostile({hp:100,alive:true});
  assert.equal(fade.update({delta:.1,inCombat:activity.active()}),.05,weapon);
  ms=4900;activity.noteHostile({hp:50});
  ms=5000;assert.equal(activity.active(),true,weapon);
  ms=9900;assert.equal(activity.active(),false,weapon);
  for(let i=0;i<6;i++)fade.update({delta:.1,inCombat:activity.active()});
  assert.equal(fade.alpha,1,weapon);
 }
});
test('no new wing activity for empty swings, dummies, friendly or dead targets; reset outside world',()=>{
 let ms=0;
 const activity=createWingCombatActivity({now:()=>ms});
 for(const target of [null,{practiceDummy:true},{isTrainingDummy:true},{isDummy:true},{isFriendly:true},{isPartyMember:true},{hostile:false},{hp:0},{alive:false},{dying:true},{kind:'player'}]){
  activity.noteHostile(target);assert.equal(activity.active(),false);
 }
 activity.noteValidated();assert.equal(activity.active(),true);
 assert.equal(activity.active({alive:false}),false);
 assert.equal(activity.active(),false);
 activity.noteValidated();assert.equal(activity.active({inWorld:false}),false);
 assert.equal(activity.active(),false);
 assert.equal(activity.active({inCombat:true}),true);
});

test('both accepted bow presses start fading immediately, even before a target or release',()=>{
 for(const input of ['drawing','aiming']){
  let ms=0;
  const bow=createBowWingInputFade({now:()=>ms});
  const fade=createWingCameraFade();
  assert.equal(bow.active({enabled:true}),false);
  bow.press();
  assert.equal(bow.active({enabled:true}),true);
  assert.equal(fade.update({delta:.05,inCombat:bow.active({enabled:true})}),.525);
  ms=50;
  assert.equal(fade.update({delta:.05,inCombat:bow.active({enabled:true})}),.05);
  ms=10000;
  assert.equal(bow.active({enabled:true,[input]:true}),true);
  assert.equal(fade.update({delta:.1,inCombat:bow.active({enabled:true,[input]:true})}),.05);
  assert.equal(bow.active({enabled:true}),false);
  for(let i=0;i<6;i++)fade.update({delta:.1,inCombat:bow.active({enabled:true})});
  assert.equal(fade.alpha,1);
 }
});
test('overlapping bow holds, rapid taps, menu or death cancellation and switching away',()=>{
 let ms=0;
 const bow=createBowWingInputFade({now:()=>ms});
 bow.press();ms=179;assert.equal(bow.active({enabled:true}),true);
 ms=180;assert.equal(bow.active({enabled:true}),false);
 assert.equal(bow.active({enabled:true,drawing:true,aiming:true}),true);
 assert.equal(bow.active({enabled:true,aiming:true}),true);
 bow.press();assert.equal(bow.active({enabled:false,drawing:true,aiming:true}),false);
 assert.equal(bow.active({enabled:true}),false);
 bow.press();bow.clear();assert.equal(bow.active({enabled:true}),false);
});
test('live world hooks accepted registered left draw and right aim, not a second raw mouse listener',()=>{
 const world=source('GameWorld3D.jsx');
 assert.match(world,/if\(getActiveWeaponPath\(\)==='ranged'\)\{\s*if\(!isMountedRef\.current&&getPlayerHUD\(\)\.hp>0\)bowWingInputFade\.press\(\);\s*if\(!heldBow\.active\)/);
 assert.match(world,/if \(rightClickAction === RIGHT_CLICK\.AIM\) \{\s*if\(!isMountedRef\.current&&getPlayerHUD\(\)\.hp>0\)bowWingInputFade\.press\(\);\s*otsAim\.current\.beginHold/);
 assert.match(world,/enabled:gameTakesInput\(\)&&!!modelRef\.current&&getPlayerHUD\(\)\.hp>0&&!isMountedRef\.current&&getActiveWeaponPath\(\)==='ranged',\s*drawing:heldBow\.active,aiming:rightButtonHeld&&rightClickAction===RIGHT_CLICK\.AIM/);
 assert.match(world,/pointerButtonRoles\.clear\(\)[\s\S]{0,400}bowWingInputFade\.clear\(\)/);
 assert.match(world,/if\(binding\.pointer!==undefined\)onCombatPointerDown\(pointerEvent\(e,binding\.pointer\)\)/);
});
