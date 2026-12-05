// Stages 03/04 of Fallen_Sky_Stage_10_Final_Inspection.html, adapted to current atlas.
// Only material/vertex color changes; never writes position, road, or collision geometry.
import { readAtlasRoadSections } from "./landscapeGeometry.mjs";
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t;
function hash(x,z,seed){const n=Math.sin(x*127.1+z*311.7+seed*74.7)*43758.5453123;return n-Math.floor(n);}
function noise(x,z,seed){const a=Math.floor(x),b=Math.floor(z),u=smooth(x-a,0,1),v=smooth(z-b,0,1);return lerp(lerp(hash(a,b,seed),hash(a+1,b,seed),u),lerp(hash(a,b+1,seed),hash(a+1,b+1,seed),u),v);}
export function fbm(x,z,octaves,seed){let val=0,amp=.5,freq=1,norm=0;for(let i=0;i<octaves;i++){val+=amp*noise(x*freq,z*freq,seed+i*19.3);norm+=amp;freq*=2.03;amp*=.5;}return val/norm;}
export function meadowField(x,z,seed=9137){
 x/=15;z/=15;
 const wx=(fbm(x*.22,z*.22,3,seed+11)-.5)*3.4,wz=(fbm(x*.22,z*.22,3,seed+37)-.5)*3.4;
 return fbm((x+wx)*.14,(z+wz)*.14,3,seed+71)*.48+fbm((x+wx*.7)*.34,(z+wz*.7)*.34,3,seed+113)*.40+fbm(x*.85,z*.85,2,seed+157)*.12;
}
export function sandWeight(x,z,y){
 if(y<.2)return 0;
 const a=x>340&&z< -120&&y<20,b=x>260&&z>140&&y<24;
 return Math.max(a?smooth(x,340,365)*smooth(-z,120,145)*(1-smooth(y,18,20)):0,b?smooth(x,260,285)*smooth(z,140,165)*(1-smooth(y,22,24)):0)*smooth(y,.2,1.2);
}
export function sandTintFactor(x,z){x*=.055;z*=.055;const a=x*.78+z*.48;return clamp((.18+Math.sin(a*1.15)*.16+Math.cos(a*2.1-.5)*.065+Math.sin(z*1.65-x*.55)*.055+Math.sin(x*7.3+z*11.1)*.014-.02)/.36);}
function distance(x,z,a,b){const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1));return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);}
// Layout correction (2026-12-05): what was built at a site (world.layoutProtectedAreas: a circle round
// each house) stays clear for every pass. `released:true` treats a map site whose stand-ins were removed
// (world.releasedMapSites) as open land again: the light planting passes ask for it (low-poly trees,
// bushes, flowers, grass), the botanical trees do not, so the map's heaviest trees stay as many as they
// were. `roads:false` leaves the 12 m road margin out, for the planting along the road itself.
export function atlasLandscapeProtection(world,{roads=true,released=false}={}){
 const bins=new Map(),unit=80, key=(x,z)=>Math.floor(x/unit)+","+Math.floor(z/unit);
 function add(x0,z0,x1,z1,test){for(let iz=Math.floor(z0/unit);iz<=Math.floor(z1/unit);iz++)for(let ix=Math.floor(x0/unit);ix<=Math.floor(x1/unit);ix++){const k=ix+","+iz;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(test);}}
 // Use actual road width and map metadata; protect interpolation vertices as well.
 if(roads)for(const {a,b,halfWidth} of readAtlasRoadSections(world.compactedRoadSegments)){const pad=halfWidth+12;add(Math.min(a.x,b.x)-pad,Math.min(a.z,b.z)-pad,Math.max(a.x,b.x)+pad,Math.max(a.z,b.z)+pad,(x,z)=>distance(x,z,a,b)<pad);}
 for(const m of world.MAPS_DATA){if(m.code==="MAP01"||m.code==="MAP45"||(released&&world.releasedMapSites?.has(m.code)))continue;const w=m.w/2+12,d=m.d/2+12;add(m.x-w,m.z-d,m.x+w,m.z+d,(x,z)=>Math.abs(x-m.x)<w&&Math.abs(z-m.z)<d);}
 for(const c of world.layoutProtectedAreas||[])add(c.x-c.radius,c.z-c.radius,c.x+c.radius,c.z+c.radius,(x,z)=>Math.hypot(x-c.x,z-c.z)<c.radius);
 return (x,z)=>(bins.get(key(x,z))||[]).some(test=>test(x,z));
}
function sandTextures(THREE){
 // Original 768-square ripple/grain source, stored as DataTextures rather than canvas.
 const size=768,field=new Float32Array(size*size),rough=new Uint8Array(size*size*4),normal=new Uint8Array(rough.length);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const nx=x/size,ny=y/size,phase=(nx*18+Math.sin(ny*Math.PI*4)*.45+ny*3)*Math.PI*2;
  const ripple=Math.sin(phase)+.35*Math.sin(phase*2),h=Math.sin(x*12.9898+y*78.233)*43758.5453,grain=(h-Math.floor(h))*2-1,i=y*size+x,j=i*4;
  field[i]=ripple*.62+grain*.38;rough[j]=rough[j+1]=rough[j+2]=grain>.935?38:Math.floor(175+grain*36-ripple*14);rough[j+3]=255;
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=(field[y*size+(x-1+size)%size]-field[y*size+(x+1)%size])*2.6,dy=(field[((y-1+size)%size)*size+x]-field[((y+1)%size)*size+x])*2.6,l=Math.hypot(dx,dy,1),j=(y*size+x)*4;normal[j]=(dx/l*.5+.5)*255;normal[j+1]=(dy/l*.5+.5)*255;normal[j+2]=(1/l*.5+.5)*255;normal[j+3]=255;}
 const tex=data=>{const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;};
 return {normal:tex(normal),rough:tex(rough)};
}
export function installAtlasSurfaceReview(THREE,world){
 const geo=world.terrainMesh.geometry,mat=world.terrainMat,p=geo.attributes.position,c=geo.attributes.color;
 if(!p||!c||!mat?.normalMap||!mat.roughnessMap)return {skipped:"terrain-material-unavailable"};
 const roadMat=world.MAT?.sandstone;
 if(!roadMat?.normalMap||!roadMat.roughnessMap)return {skipped:"road-material-unavailable"};
 let protectedAt;try{protectedAt=atlasLandscapeProtection(world);}catch{return {skipped:"road-guard-unavailable"};}
 const sand=new Float32Array(p.count),dirt=new Float32Array(p.count),field=new Float32Array(p.count),eligible=[];
 const trough=new THREE.Color("#a66c2e"),mid=new THREE.Color("#dba154"),crest=new THREE.Color("#f5d08a"),tint=new THREE.Color();
 let sandCount=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(protectedAt(x,z))continue;
  const sw=sandWeight(x,z,y);sand[i]=sw;
  if(sw>0){sandCount++;const t=sandTintFactor(x,z);t<.5?tint.copy(trough).lerp(mid,t*2):tint.copy(mid).lerp(crest,(t-.5)*2);c.setXYZ(i,lerp(c.getX(i),tint.r,sw),lerp(c.getY(i),tint.g,sw),lerp(c.getZ(i),tint.b,sw));continue;}
  if(y<1.2||y>=26||x>780||(x>340&&z< -120)||(x>260&&z>140)||Math.hypot(x,z)<100||Math.hypot(x+75,z+330)<52||(z<460&&Math.abs(x-world.getRiverCenterX(z))<32)||Math.hypot((x-330)/75,(z+310)/58)<1.5)continue;
  field[i]=meadowField(x,z);eligible.push(i);
 }
 const values=eligible.map(i=>field[i]).sort((a,b)=>a-b),threshold=values[Math.floor(values.length*.5)]??1;
 for(const i of eligible)dirt[i]=smooth(field[i],threshold-.055,threshold+.055);
 c.needsUpdate=true;
 geo.setAttribute("reviewSandMask",new THREE.BufferAttribute(sand,1));geo.setAttribute("reviewDirtMask",new THREE.BufferAttribute(dirt,1));
 const textures=sandTextures(THREE),original=mat.onBeforeCompile,originalKey=mat.customProgramCacheKey;
 const uniforms={reviewSandNormal:{value:textures.normal},reviewSandRough:{value:textures.rough},reviewDirtNormal:{value:roadMat.normalMap},reviewDirtRough:{value:roadMat.roughnessMap},reviewDirtLight:{value:new THREE.Color("#b68b56")},reviewDirtDark:{value:new THREE.Color("#866037")},reviewTime:{value:0}};
 mat.onBeforeCompile=function(shader,renderer){
  original?.call(this,shader,renderer);Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\n attribute float reviewSandMask; attribute float reviewDirtMask; varying float vReviewSand; varying float vReviewDirt; varying vec2 vReviewUV;").replace("#include <uv_vertex>","#include <uv_vertex>\n vReviewSand=reviewSandMask; vReviewDirt=reviewDirtMask; vReviewUV=position.xz/9.0;");
  shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>
 varying float vReviewSand; varying float vReviewDirt; varying vec2 vReviewUV;
 uniform sampler2D reviewSandNormal,reviewSandRough,reviewDirtNormal,reviewDirtRough;
 uniform vec3 reviewDirtLight,reviewDirtDark;
 uniform float reviewTime;
 vec2 reviewSandUV(){return vReviewUV+vec2(.86,.51)*reviewTime*.018*.35;}`).replace("#include <color_fragment>",`#include <color_fragment>
 float earthDetail=.5+.23*sin(vReviewUV.x*1.7+vReviewUV.y*.81)+.17*sin(vReviewUV.y*2.93-vReviewUV.x*1.23);
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(reviewDirtLight,reviewDirtDark,clamp(earthDetail,0.0,1.0)),vReviewDirt);`);
  const normal=THREE.ShaderChunk.normal_fragment_maps.replace(/texture2D\(\s*normalMap\s*,\s*vNormalMapUv\s*\)/g,"mix(mix(texture2D(normalMap,vNormalMapUv),texture2D(reviewDirtNormal,vReviewUV*3.0),vReviewDirt),texture2D(reviewSandNormal,reviewSandUV()),vReviewSand)");
  const rough=THREE.ShaderChunk.roughnessmap_fragment.replace(/texture2D\(\s*roughnessMap\s*,\s*vRoughnessMapUv\s*\)/g,"mix(mix(texture2D(roughnessMap,vRoughnessMapUv),texture2D(reviewDirtRough,vReviewUV*3.0),vReviewDirt),texture2D(reviewSandRough,reviewSandUV()),vReviewSand)");
  shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_maps>",normal).replace("#include <roughnessmap_fragment>",rough);
 };
 mat.customProgramCacheKey=function(){return originalKey.call(this)+":atlas-review-sand-dirt-v1";};mat.needsUpdate=true;
 // Sample the current indexed terrain grid; same triangle interpolation as review.
 const segments=Math.round(Math.sqrt(p.count))-1,side=segments+1,size=world.WORLD_SIZE;
 function dirtAt(x,z){const gx=(x+size/2)*segments/size,gz=(z+size/2)*segments/size;if(gx<0||gz<0||gx>=segments||gz>=segments)return 0;const ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz,a=iz*side+ix,b=a+side;return u+v<=1?dirt[a]*(1-u-v)+dirt[b]*v+dirt[a+1]*u:dirt[b+1]*(u+v-1)+dirt[a+1]*(1-v)+dirt[b]*(1-u);}
 return {sandCount,eligibleCount:eligible.length,dirtDominant:eligible.filter(i=>dirt[i]>=.5).length,dirtAt,update(t){uniforms.reviewTime.value=t;},dispose(){textures.normal.dispose();textures.rough.dispose();}};
}
