import * as THREE from 'three';

// GPU-skinned silhouette: the real body/armor/weapon triangles are shared,
// never a sphere, cylinder, capsule or independent animated proxy.
// Width is metres in view space, independent of the source model's scale.
export const AURA_PALETTES=Object.freeze({
 // Exact path colors from the owner's Prismatic Body Emanation HTML:
 // primary, secondary, highlight, prism shift, deep core.
 destroyer:['#b91c1c','#180407','#ff2a4b','#7f1d1d','#090103'],
 defensive:['#10b981','#6ee7b7','#ecfdf5','#059669','#064e3b'],
 marksman:['#bae6fd','#ffffff','#f0f9ff','#38bdf8','#0284c7'],
 balanced:['#6366f1','#9333ea','#e0e7ff','#a855f7','#312e81'],
 neutral:['#cbd5e1','#f5f0e6','#ffffff','#94a3b8','#475569'],
});
export const ASCENSION_GOLD=Object.freeze(['#d4a24c','#f5e1b5']);
export const LEGACY_GEAR_AURA_PALETTE=Object.freeze(['#9adfff','#83cfff','#e7f9ff','#d9b8ff']);
const NOISE=`
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3D(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return .57*noise3D(p)+.29*noise3D(p*2.03)+.14*noise3D(p*4.07);}
`;
const VERTEX=`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float uTime,uWidth,uFlow,uBurst,uCharacterAura,uLayer;
varying vec3 vNormalV,vView,vLocal;
${NOISE}
void main(){
 #include <beginnormal_vertex>
 #include <morphinstance_vertex>
 #include <morphnormal_vertex>
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinning_vertex>
 vec4 mv=modelViewMatrix*vec4(transformed,1.);
 // objectNormal is already deformed by the same bones as the body.
 vec3 n=normalize(normalMatrix*objectNormal);
 // Keep fluid coordinates on the source surface, not in a stationary world field.
 vec3 p=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
 float ripple=fbm(p*6.+vec3(0.,-uTime*uFlow,0.));
 // Tight, positive displacement along the deformed normal; never inflate a proxy volume.
 float width=uWidth*(.55+1.05*ripple)+uBurst*uWidth*.4;
 if(uCharacterAura>.5){
  float curl=fbm(p*vec3(10.,3.4,10.)+vec3(0.,-uTime*uFlow*.65,0.));
  float crest=smoothstep(.42,.79,curl);
  // Inner gold traces the real surface; outer silk follows deformed normals.
  width=uLayer<.5 ? uWidth*.18 : uWidth*(.48+1.55*crest);
  width+=uBurst*uWidth*.1*uLayer;
 }
 mv.xyz+=n*width;
 vNormalV=n;vView=-mv.xyz;vLocal=p;
 gl_Position=projectionMatrix*mv;
}
`;
const FRAGMENT=`
uniform vec3 uPrimary,uSecondary,uHighlight,uPrism,uDeepCore,uGold,uChampagne;
uniform float uTime,uFlow,uIntensity,uBurst,uCharacterAura,uLayer;
varying vec3 vNormalV,vView,vLocal;
${NOISE}
void main(){
 float rim=pow(1.-abs(dot(normalize(vNormalV),normalize(vView))),1.45);
 vec3 p=vLocal*7.+vec3(0.,-uTime*uFlow*1.35,0.);
 float a=fbm(p),b=fbm(p*2.2+vec3(a*2.,0.,-a));
 float veins=smoothstep(.22,.62,abs(a-b)*2.);
 float tongues=smoothstep(.24,.77,a*.72+b*.45);
 vec3 col=mix(uPrimary,uSecondary,smoothstep(.2,.75,a));
 col=mix(col,uPrism,.28+.17*sin(a*6.283+uTime*.6));
 col+=uHighlight*(veins*.55+pow(tongues,3.)*.65);
 // Sumi-e ink washes interrupt the bright liquid instead of making a solid tube.
 col=mix(col,vec3(.02,.024,.038),smoothstep(.48,.83,b)*(1.-tongues)*.52);
 float alpha=clamp((rim*.8+.19)*tongues*uIntensity+veins*.11+uBurst*.08,0.,.82);
 if(uCharacterAura>.5){
  // Reference: long curved silk ribbons over a dark readable core,
  // bright molten gold seams and path-specific prismatic light.
  vec3 q=vLocal*vec3(12.,4.,12.)+vec3(0.,-uTime*uFlow*.75,0.);
  float warp=fbm(q);
  float phase=q.x*.70+q.z*.53+q.y*.65+warp*2.6;
  float ribbon=1.-abs(sin(phase*3.14159));
  float silk=smoothstep(.48,.93,ribbon);
  float coreLine=smoothstep(.94,.995,ribbon);
  float taper=smoothstep(.24,.68,warp);
  float facet=fract(warp*1.65+vLocal.y*.95-uTime*uFlow*.25+rim*.65);
  vec3 prism=mix(uDeepCore,uPrimary,smoothstep(0.,.28,facet));
  prism=mix(prism,uSecondary,smoothstep(.25,.55,facet));
  prism=mix(prism,uPrism,smoothstep(.52,.80,facet));
  prism=mix(prism,uHighlight,smoothstep(.76,1.,facet)*.85);
  vec3 liquid=mix(uDeepCore,uPrimary,.30+.70*taper);
  liquid=mix(liquid,uSecondary,silk*.8);
  col=mix(liquid,prism,.45);
  float edge=smoothstep(.36,.88,rim);
  float goldPhase=phase*.62+warp*1.35+sin(q.y*.65+warp)*.45;
  float seam=abs(sin(goldPhase*3.14159));
  float goldCore=(1.-smoothstep(.035,.14,seam))*taper;
  float goldHalo=(1.-smoothstep(.12,.36,seam))*taper;
  if(uLayer<.5){
   col=mix(col,uHighlight,silk*.34);
   col=mix(col,uGold,clamp(goldHalo*.85+edge*.54,0.,1.));
   col=mix(col,uChampagne,max(goldCore,edge*.72));
   col+=uChampagne*(goldCore*.75+edge*.22);
   alpha=clamp((.065+silk*.18+goldHalo*.24+goldCore*.42+edge*.35)*uIntensity,0.,.88);
  }else{
   // Broken feathered outer bands; transparent gaps expose real armor.
   float curtain=silk*taper;
   col=mix(col,uHighlight,coreLine*.8+edge*.18);
   col+=uPrism*silk*.36+uHighlight*coreLine*.52;
   col=mix(col,uGold,goldHalo*.36);
   col=mix(col,uChampagne,goldCore*.45);
   alpha=clamp((curtain*(.16+edge*.48)+coreLine*.30+goldHalo*.09)*uIntensity,0.,.68);
   if(gl_FrontFacing)alpha*=.52;
  }
 }else if(gl_FrontFacing){discard;}
 if(alpha<.018)discard;
 gl_FragColor=vec4(col,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
function makeMaterial(){
 return new THREE.ShaderMaterial({name:'AXE_MeshBoundLiquidAura',vertexShader:VERTEX,fragmentShader:FRAGMENT,
 transparent:true,depthTest:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.NormalBlending,
 uniforms:{uTime:{value:0},uWidth:{value:.055},uFlow:{value:1.85},uIntensity:{value:.8},uBurst:{value:0},
 uCharacterAura:{value:0},uLayer:{value:0},uPrimary:{value:new THREE.Color()},uSecondary:{value:new THREE.Color()},uHighlight:{value:new THREE.Color()},uPrism:{value:new THREE.Color()},uDeepCore:{value:new THREE.Color()},uGold:{value:new THREE.Color(ASCENSION_GOLD[0])},uChampagne:{value:new THREE.Color(ASCENSION_GOLD[1])}}});
}
const ignored=n=>n.userData?.axeMeshAuraOwned||n.userData?.axeEnchantOwned||
 /^(AXE_(?!Equipped_Training_Bow)|WeaponPack_|WeaponBowString|WeaponNocked|Halo|Wing|VFX|FX|Particle)/i.test(n.name||'');
const eligible=n=>n.isMesh&&!n.isInstancedMesh&&n.geometry?.getAttribute('position')&&n.geometry?.getAttribute('normal')&&!ignored(n);
export function collectAuraSurfaces(root,{weapon=false}={}){
 const found=[];
 const visit=n=>{
  if(!n||(!weapon&&ignored(n))||n.userData?.axeMeshAuraOwned||n.userData?.axeEnchantOwned)return;
  if(eligible(n)&&(weapon||n.isSkinnedMesh)&&!(/(effect|particle|lightning|ember|flame|shockwave|trail|glow|aura)/i.test(n.name||'')))found.push(n);
  for(const child of n.children||[])visit(child);
 };
 // A WeaponPack_ root is explicitly authorized by the live weapon runtime.
 if(weapon){for(const child of root?.children||[])visit(child);if(eligible(root))found.push(root);}
 else visit(root);
 return found;
}
export function createMeshAscensionAura({weapon=false}={}){
 const material=makeMaterial(),outerMaterial=makeMaterial(),entries=new Map();let disposed=false;
 // Both passes share animated uniforms and source geometry.
 outerMaterial.uniforms={...material.uniforms,uLayer:{value:1}};
 const detach=(source,entry)=>{entry.inner.removeFromParent();entry.outer?.removeFromParent();entries.delete(source);};
 function attach(source,mat,order){
   const shell=source.isSkinnedMesh?new THREE.SkinnedMesh(source.geometry,mat):new THREE.Mesh(source.geometry,mat);
   if(source.isSkinnedMesh){shell.bindMode=source.bindMode;shell.bind(source.skeleton,source.bindMatrix);shell.bindMatrixInverse.copy(source.bindMatrixInverse);}
   if(source.morphTargetInfluences){shell.morphTargetInfluences=source.morphTargetInfluences;shell.morphTargetDictionary=source.morphTargetDictionary;}
   shell.name='AXE_MeshBoundLiquidAura';shell.userData.axeMeshAuraOwned=true;
   shell.frustumCulled=false;shell.castShadow=false;shell.receiveShadow=false;shell.renderOrder=order;
   source.add(shell);return shell;
 }
 function sync(sources){
  if(disposed)return;
  const keep=new Set(sources);
  for(const [source,entry] of entries)if(!keep.has(source)||entry.inner.geometry!==source.geometry)detach(source,entry);
  for(const source of keep){
   if(entries.has(source))continue;
   entries.set(source,{inner:attach(source,material,4),outer:null});
  }
 }
 return {
  sync,
  update({time=0,palette=LEGACY_GEAR_AURA_PALETTE,rank=0,active=false,burst=0,flow=1.85,characterAscended=false,intensityScale=1}={}){
   if(disposed)return;const u=material.uniforms;
   u.uTime.value=time;u.uBurst.value=burst;u.uFlow.value=flow;
   const stage=Math.min(4,Math.max(0,rank));
   u.uCharacterAura.value=characterAscended?1:0;
   u.uWidth.value=characterAscended
    ? (weapon ? .006+stage*.003 : .012+stage*.010)
    : (weapon ? .018 : .035)+stage*(weapon ? .004 : .009);
   u.uIntensity.value=(.48+stage*.13)*Math.max(0,Math.min(1,Number(intensityScale)||0));
   u.uPrimary.value.set(palette[0]);u.uSecondary.value.set(palette[1]);
   u.uHighlight.value.set(palette[2]);u.uPrism.value.set(palette[3]);
   u.uDeepCore.value.set(palette[4]||palette[0]);
   for(const [source,entry] of entries){
    const outerActive=active&&characterAscended&&stage>=2;
    if(outerActive&&!entry.outer)entry.outer=attach(source,outerMaterial,3);
    if(!outerActive&&entry.outer){entry.outer.removeFromParent();entry.outer=null;}
    for(const shell of [entry.inner,entry.outer]){
     if(!shell)continue;
     shell.visible=active&&source.visible&&source.layers.mask!==0;
     shell.layers.mask=source.layers.mask;
     if(source.morphTargetInfluences)shell.morphTargetInfluences=source.morphTargetInfluences;
     if(source.isSkinnedMesh)shell.bindMatrixInverse.copy(source.bindMatrixInverse);
    }
   }
  },
  get count(){return entries.size;},
  dispose(){if(disposed)return;disposed=true;for(const [source,shell] of entries)detach(source,shell);material.dispose();outerMaterial.dispose();},
 };
}
