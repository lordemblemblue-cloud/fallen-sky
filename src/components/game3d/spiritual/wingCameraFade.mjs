// Local camera presentation only. No combat, progression or input changes.
export const WING_CAMERA_FADE=Object.freeze({closeDistance:2.65,releaseDistance:2.95,fadeSeconds:.10,restoreSeconds:.32,releaseHoldSeconds:.18,hiddenAlpha:.02});
const finite=Number.isFinite;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function createWingCameraFade(config=WING_CAMERA_FADE){
 let alpha=1,close=false,hold=0;
 return {update({delta=0,aiming=false,attacking=false,zoomDistance=Infinity,cameraDistance=Infinity}={}){
  const dt=finite(delta)?clamp(delta,0,.1):0;
  const distance=Math.min(finite(zoomDistance)?zoomDistance:Infinity,finite(cameraDistance)?cameraDistance:Infinity);
  close=distance<=(close?config.releaseDistance:config.closeDistance);
  if(aiming||attacking||close){hold=config.releaseHoldSeconds;alpha=Math.max(0,alpha-dt/config.fadeSeconds);}
  else {const remaining=Math.max(0,dt-hold);hold=Math.max(0,hold-dt);alpha=Math.min(1,alpha+remaining/config.restoreSeconds);}
  return alpha;
 },get alpha(){return alpha;}};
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
  match=>match+'\n gl_FragColor.a *= uWingCameraVisibility;\n gl_FragColor.rgb *= mix(1.0, uWingCameraVisibility, 1.0 - step(0.999, uWingCameraVisibility));');
 return uniform;
}
