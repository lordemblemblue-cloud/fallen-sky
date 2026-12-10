// Local camera presentation only. No combat, progression or input changes.
export const WING_CAMERA_FADE=Object.freeze({fadeSeconds:.10,restoreSeconds:.32,releaseHoldSeconds:.18,hiddenAlpha:.02,combatAlpha:.05});
const finite=Number.isFinite;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function createWingCameraFade(config=WING_CAMERA_FADE){
 let progress=1,hold=0;
 const opacity=()=>config.combatAlpha+(1-config.combatAlpha)*progress;
 return {update({delta=0,inCombat=false}={}){
  const dt=finite(delta)?clamp(delta,0,.1):0;
  // The world supplies combat or accepted bow input; zoom and camera collision alone do not suppress wings.
  if(inCombat===true){hold=config.releaseHoldSeconds;progress=Math.max(0,progress-dt/config.fadeSeconds);}
  else {const remaining=Math.max(0,dt-hold);hold=Math.max(0,hold-dt);progress=Math.min(1,progress+remaining/config.restoreSeconds);}
  return opacity();
 },get alpha(){return opacity();}};
}
// Install once, before the material is first compiled. All authored fragment
// layers use gl_FragColor; opacity alone is not read by ShaderMaterial.
// Scale additive RGB as well as alpha, so luminous layers cannot bloom through.
export function installWingShaderVisibility(material){
 if(!material?.uniforms||typeof material.fragmentShader!=='string')throw Error('Expected authored wing shader');
 if(material.uniforms.uWingCameraVisibility)return material.uniforms.uWingCameraVisibility;
 const output=/gl_FragColor\s*=\s*vec4\([^;]+\);/g;
 const matches=material.fragmentShader.match(output);
 if(matches?.length!==1)throw Error('Unexpected authored wing fragment output');
 const uniform={value:1};
 material.uniforms.uWingCameraVisibility=uniform;
 material.fragmentShader='uniform float uWingCameraVisibility;\n'+material.fragmentShader.replace(output,
  match=>match+'\n gl_FragColor.a *= uWingCameraVisibility;\n gl_FragColor.rgb *= uWingCameraVisibility;');
 return uniform;
}

// Presentation-only fallback for validated combat routes that do not emit the
// legacy combat flag (including deferred sword contacts and bow releases).
export function createWingCombatActivity({now=()=>performance.now(),holdMs=5000}={}){
 let until=-Infinity;
 return {
  noteHostile(target){
   if(!target||target.dying||target.alive===false||target.hp<=0||
    target.practiceDummy||target.isTrainingDummy||target.isDummy||target.isPartyMember||
    target.isFriendly||target.friendly||target.hostile===false||target.isHostile===false||
    ['dummy','trainingDummy','training_dummy','party','friendly','player'].includes(target.kind))return;
   this.noteValidated();
  },
  noteValidated(){until=now()+holdMs;},
  active({inWorld=true,alive=true,inCombat=false}={}){
   if(!inWorld||!alive){until=-Infinity;return false;}
   return inCombat===true||now()<until;
  },
 };
}

// A brief click can start and end between frames. Keep it visible to the fade
// controller for at least the fade-in duration, independent of hit resolution.
export function createBowWingInputFade({now=()=>performance.now(),tapMs=180}={}){
 let until=-Infinity;
 return {
  press(){until=now()+tapMs;},
  clear(){until=-Infinity;},
  active({enabled=false,drawing=false,aiming=false}={}){
   if(!enabled){until=-Infinity;return false;}
   return drawing===true||aiming===true||now()<until;
  },
 };
}
