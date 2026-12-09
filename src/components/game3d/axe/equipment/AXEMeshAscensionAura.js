import * as THREE from 'three';

// GPU-skinned silhouette: the real body/armor/weapon triangles are shared,
// never a sphere, cylinder, capsule or independent animated proxy.
// Width is metres in view space, independent of the source model's scale.
export const AURA_PALETTES=Object.freeze({
 destroyer:['#dc2626','#fb923c','#fef08a','#fda4af'],
 defensive:['#059669','#2dd4bf','#fef9c3','#6ee7b7'],
 marksman:['#0284c7','#38bdf8','#ffffff','#bae6fd'],
 balanced:['#7e22ce','#c084fc','#fdf4ff','#f5d0fe'],
 neutral:['#9adfff','#83cfff','#e7f9ff','#d9b8ff'],
});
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
uniform float uTime,uWidth,uFlow,uBurst;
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
 float width=uWidth*(.55+1.05*ripple)+uBurst*uWidth*.4;
 mv.xyz+=n*width;
 vNormalV=n;vView=-mv.xyz;vLocal=p;
 gl_Position=projectionMatrix*mv;
}
`;
const FRAGMENT=`
uniform vec3 uPrimary,uSecondary,uHighlight,uPrism;
uniform float uTime,uFlow,uIntensity,uBurst;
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
 if(alpha<.025)discard;
 gl_FragColor=vec4(col,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
function makeMaterial(){
 return new THREE.ShaderMaterial({name:'AXE_MeshBoundLiquidAura',vertexShader:VERTEX,fragmentShader:FRAGMENT,
 transparent:true,depthTest:true,depthWrite:false,side:THREE.BackSide,blending:THREE.NormalBlending,
 uniforms:{uTime:{value:0},uWidth:{value:.055},uFlow:{value:1.85},uIntensity:{value:.8},uBurst:{value:0},
 uPrimary:{value:new THREE.Color()},uSecondary:{value:new THREE.Color()},uHighlight:{value:new THREE.Color()},uPrism:{value:new THREE.Color()}}});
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
 const material=makeMaterial(),entries=new Map();let disposed=false;
 const detach=(source,shell)=>{shell.removeFromParent();entries.delete(source);};
 function sync(sources){
  if(disposed)return;
  const keep=new Set(sources);
  for(const [source,shell] of entries)if(!keep.has(source)||shell.geometry!==source.geometry)detach(source,shell);
  for(const source of keep){
   if(entries.has(source))continue;
   const shell=source.isSkinnedMesh?new THREE.SkinnedMesh(source.geometry,material):new THREE.Mesh(source.geometry,material);
   if(source.isSkinnedMesh){shell.bindMode=source.bindMode;shell.bind(source.skeleton,source.bindMatrix);shell.bindMatrixInverse.copy(source.bindMatrixInverse);}
   if(source.morphTargetInfluences){shell.morphTargetInfluences=source.morphTargetInfluences;shell.morphTargetDictionary=source.morphTargetDictionary;}
   shell.name='AXE_MeshBoundLiquidAura';shell.userData.axeMeshAuraOwned=true;
   shell.frustumCulled=false;shell.castShadow=false;shell.receiveShadow=false;shell.renderOrder=4;
   // Identity child transform inherits exact source world transform, including
   // weapon socket rotation, equipment switches and levitation.
   source.add(shell);entries.set(source,shell);
  }
 }
 return {
  sync,
  update({time=0,palette=AURA_PALETTES.neutral,rank=0,active=false,burst=0,flow=1.85}={}){
   if(disposed)return;const u=material.uniforms;
   u.uTime.value=time;u.uBurst.value=burst;u.uFlow.value=flow;
   u.uWidth.value=(weapon ? .018 : .035)+Math.min(4,Math.max(0,rank))*(weapon ? .004 : .009);
   u.uIntensity.value=.48+Math.min(4,Math.max(0,rank))*.13;
   [u.uPrimary,u.uSecondary,u.uHighlight,u.uPrism].forEach((v,i)=>v.value.set(palette[i]));
   for(const [source,shell] of entries){
    shell.visible=active&&source.visible&&source.layers.mask!==0;
    shell.layers.mask=source.layers.mask;
    if(source.morphTargetInfluences)shell.morphTargetInfluences=source.morphTargetInfluences;
    if(source.isSkinnedMesh)shell.bindMatrixInverse.copy(source.bindMatrixInverse);
   }
  },
  get count(){return entries.size;},
  dispose(){if(disposed)return;disposed=true;for(const [source,shell] of entries)detach(source,shell);material.dispose();},
 };
}
