// Stage 05 rolling mound and ridge profile from the final inspection review.
// Modify the existing mesh and authoritative height sampler together, before runtime
// roads/town/bridge collision setup. Never load another map or relocate landmarks.
import { crescentDune, readAtlasRoadSections } from "./landscapeGeometry.mjs";
import { fbm } from "./atlasSurfaceReview.mjs";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
function ridge(x,z,cx,cz,rx,rz,angle){const dx=x-cx,dz=z-cz,c=Math.cos(angle),s=Math.sin(angle),a=(dx*c+dz*s)/rx,b=(-dx*s+dz*c)/rz;return Math.max(0,1-a*a-b*b)**2;}
export function reviewRelief(x,z,base,weight=1){
 if(!weight)return 0;
 const f=.0058,broad=fbm(x*f+4.2,z*f-2.8,4,42),secondary=fbm(x*f*2.3-1.7,z*f*2.3+5.1,3,83);
 const rolling=(broad**1.25*1.45+secondary*.38-.48)*18;
 const ridges=Math.max(ridge(x,z,-745,-110,220,400,-.23),ridge(x,z,-700,340,240,310,.32),ridge(x,z,-330,-780,340,155,.14));
 const valley=ridge(x,z,-435,-565,105,290,-.6);
 return clamp((rolling+42*ridges-5*valley)*weight,Math.min(0,2-base)*weight,Math.max(0,51.7-base)*weight);
}
function segmentDist(x,z,a,b){const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);}
export function buildReliefProtection(world){
 const bins=new Map(),unit=100;
 const key=(x,z)=>Math.floor(x/unit)+","+Math.floor(z/unit);
 function add(x0,z0,x1,z1,f){for(let iz=Math.floor(z0/unit);iz<=Math.floor(z1/unit);iz++)for(let ix=Math.floor(x0/unit);ix<=Math.floor(x1/unit);ix++){const k=ix+","+iz;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(f);}}
 for(const m of world.MAPS_DATA){
  if(["MAP01","MAP45"].includes(m.code))continue;
  const w=m.w/2,d=m.d/2;
  add(m.x-w-65,m.z-d-65,m.x+w+65,m.z+d+65,(x,z)=>smooth(Math.hypot(Math.max(Math.abs(x-m.x)-w,0),Math.max(Math.abs(z-m.z)-d,0)),16,65));
 }
 for(const {a,b,halfWidth} of readAtlasRoadSections(world.compactedRoadSegments)){
  const pad=halfWidth+55;
  add(Math.min(a.x,b.x)-pad,Math.min(a.z,b.z)-pad,Math.max(a.x,b.x)+pad,Math.max(a.z,b.z)+pad,(x,z)=>smooth(segmentDist(x,z,a,b),halfWidth+14,pad));
 }
 return (x,z,base,desert=false)=>{
  let w=desert?smooth(base,2,5)*(1-smooth(base,14,18)):smooth(base,2,7)*(1-smooth(base,44,52));
  if(desert){w*=smooth(x,390,450)*(1-smooth(x,735,780))*smooth(-z,180,240);}
  else if(x>780||(x>340&&z< -120)||(x>260&&z>140)||(x< -360&&z>580&&base>32))return 0;
  w*=smooth(Math.min(1000-Math.abs(x),1000-Math.abs(z)),8,65);
  if(z<490)w*=smooth(Math.abs(x-world.getRiverCenterX(z)),40,95);
  w*=smooth(Math.hypot((x-330)/75,(z+310)/58),1.5,2.4);
  w*=smooth(Math.hypot(x+215,z+245),92,145);
  // Latest MAP03 live plateau must not be disturbed.
  w*=smooth(Math.hypot(x+75,z+330),88,140);
  for(const f of bins.get(key(x,z))||[]){w=Math.min(w,f(x,z));if(!w)return 0;}
  for(const v of world.activeVortices||[])w=Math.min(w,smooth(Math.hypot(x-v.x,z-v.z),40,90));
  w*=1-.84*Math.exp(-(((x+125)/150)**2)-(((z+440)/210)**2));
  return w<.0001?0:w;
 };
}
// The owner terrain uses a regular grid with the same diagonal as PlaneGeometry.
 // Outside the grid preserve the pre-existing analytic sampler.
export function makeRenderedReliefHeight(position,size,fallback){
 const side=Math.round(Math.sqrt(position.count)),n=side-1;
 if(n<1||side*side!==position.count||!(size>0))return fallback;
 return (x,z)=>{
  const gx=(x+size/2)*n/size,gz=(z+size/2)*n/size;
  if(!Number.isFinite(gx+gz)||gx<0||gz<0||gx>n||gz>n)return fallback(x,z);
  const ix=Math.min(n-1,Math.floor(gx)),iz=Math.min(n-1,Math.floor(gz));
  const u=gx-ix,v=gz-iz,a=iz*side+ix,b=a+side;
  const h0=position.getY(a),h1=position.getY(a+1),h2=position.getY(b),h3=position.getY(b+1);
  return u+v<=1?h0*(1-u-v)+h1*u+h2*v:h3*(u+v-1)+h1*(1-v)+h2*(1-u);
 };
}
// Proposed low relief crests in the southern dry-land sector. The native grid,
// sand elevation cap and shared protection mask constrain every added vertex.
const SOUTH_DESERT_DUNES = Object.freeze([
 {x:520,z:-660,rotation:0.3,radius:67,halfAngle:1.35,relief:7,windwardWidth:45,slipWidth:26},
 {x:650,z:-790,rotation:0.45,radius:73,halfAngle:1.4,relief:8,windwardWidth:49,slipWidth:28},
 {x:545,z:-890,rotation:0.25,radius:61,halfAngle:1.2,relief:5,windwardWidth:40,slipWidth:25},
]);
export function desertRelief(x,z,base,weight){
 if(!(weight>0))return 0;
 const crest=Math.max(...SOUTH_DESERT_DUNES.map(d=>crescentDune(x,z,d)));
 return Math.max(0,Math.min(crest*weight,17.5-base));
}
export function smoothReliefDelta(delta,weights,side,passes=2){
 let prev=delta.slice();
 for(let pass=0;pass<passes;pass++){
  const next=prev.slice();
  for(let z=1;z<side-1;z++)for(let x=1;x<side-1;x++){
   const i=z*side+x;
   if(weights[i]<=0){next[i]=0;continue;}
   // Only smooth the additional relief; never flatten the original terrain.
   // Protected boundary values remain zero, including any road or quest footprint.
   const mean=(prev[i-1]+prev[i+1]+prev[i-side]+prev[i+side])*.25;
   const v=prev[i]+(mean-prev[i])*.35*weights[i];
   next[i]=Math.max(Math.min(0,delta[i]),Math.min(Math.max(0,delta[i]),v));
  }
  prev=next;
 }
 return prev;
}
export function installAtlasReliefReview(THREE,world){
 const geo=world.terrainMesh.geometry,p=geo.attributes.position,n=Math.round(Math.sqrt(p.count))-1,side=n+1,size=world.WORLD_SIZE;
 if(side*side!==p.count)return {skipped:"unexpected-terrain-grid"};
 let weight;try{weight=buildReliefProtection(world);}catch{return {skipped:"road-guard-unavailable"};}
 const raw=new Float32Array(p.count),weights=new Float32Array(p.count);
 let changed=0,min=0,max=0,duneVertices=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),base=p.getY(i),w=weight(x,z,base);
  const dw=x>390&&x<780&&z< -180?weight(x,z,base,true):0;
  weights[i]=Math.max(w,dw);
  raw[i]=dw>0?desertRelief(x,z,base,dw):reviewRelief(x,z,base,w);
 }
 const delta=smoothReliefDelta(raw,weights,side);
 for(let i=0;i<p.count;i++){
  if(Math.abs(delta[i])>.0001)changed++;
  if(delta[i]>.05&&p.getX(i)>390&&p.getZ(i)<-180)duneVertices++;
  min=Math.min(min,delta[i]);max=Math.max(max,delta[i]);
 }
 // Even a fully protected terrain needs scatter aligned to its actual triangles.
 function deltaAt(x,z){const gx=clamp((x+size/2)*n/size,0,n),gz=clamp((z+size/2)*n/size,0,n),ix=Math.min(n-1,Math.floor(gx)),iz=Math.min(n-1,Math.floor(gz)),u=gx-ix,v=gz-iz,a=iz*side+ix,b=a+side;return u+v<=1?delta[a]*(1-u-v)+delta[b]*v+delta[a+1]*u:delta[b+1]*(u+v-1)+delta[a+1]*(1-v)+delta[b]*(1-u);}
 if(changed){
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+delta[i]);
  p.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
 }
 const original=world.getTerrainHeight;
 const ground=makeRenderedReliefHeight(p,size,original);
 // Align the original scatter to the mesh, preserving each model's authored
 // offset (e.g. a partly embedded rock or the raised center of a trunk).
 const matrix=new THREE.Matrix4();let regrounded=0,maxGroundCorrection=0;
 for(const mesh of world.scatterGroup.children){
  if(!mesh.isInstancedMesh)continue;
  let moved=false;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);const e=matrix.elements;
   // Skip deliberately hidden instances and uninitialized zero matrices.
   if(e[13]<-10||!Number.isFinite(e[12]+e[13]+e[14])||Math.hypot(e[0],e[1],e[2])<.005)continue;
   const correction=ground(e[12],e[14])-original(e[12],e[14]);
   if(!Number.isFinite(correction)||Math.abs(correction)<.0001)continue;
   e[13]+=correction;mesh.setMatrixAt(i,matrix);moved=true;regrounded++;maxGroundCorrection=Math.max(maxGroundCorrection,Math.abs(correction));
  }
  if(moved){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();}
 }
 world.getTerrainHeight=ground;
 return {changed,min,max,duneVertices,deltaAt,regrounded,maxGroundCorrection};
}
