import * as THREE from 'three';
import {nearestBodyVolume,targetBodyVolumes} from '../../combat/bodyHitVolumes.mjs';

// Adapt the supplied Clear Looking-Glass demo: tapered prism ribbon, concave
// expanding bow ring, delayed spiderweb fracture and outward glass facets.
// All dimensions are visual only, metres; never modify hit range or damage.
export const GLASS_IMPACT_PRESETS=Object.freeze({
 sword:Object.freeze({span:.92,width:.19,radius:.34,shards:12,life:.58,color:'#b9deff'}),
 dagger:Object.freeze({span:.48,width:.12,radius:.20,shards:7,life:.48,color:'#d8c7ff'}),
 bow:Object.freeze({span:0,width:.075,radius:.32,shards:8,life:.56,color:'#b9f4dc'})
});
const clamp=THREE.MathUtils.clamp;
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const v=p=>new THREE.Vector3(p.x,p.y,p.z);
const up=new THREE.Vector3(0,1,0);
const unit=(a,fallback)=>a.lengthSq()>1e-8?a.normalize():a.copy(fallback);
export function glassImpactSettings(weapon,options={}){
 const p=GLASS_IMPACT_PRESETS[weapon];if(!p)return null;
 const num=(x,d,a,b)=>Number.isFinite(x)?clamp(x,a,b):d;
 return {...p,scale:num(options.scale,1,.5,1.25),vortex:num(options.vortex,1,.25,1.25),fracture:num(options.fracture,.65,0,1),color:typeof options.color==='string'&&/^#[0-9a-f]{6}$/i.test(options.color)?options.color:p.color};
}
// Use actual blade motion relative to its wielder, not movement or camera yaw.
export function createCutDirectionSampler(){
 const slots=Array.from({length:2},()=>({root:null,valid:false,hasPrevious:false,age:Infinity,previous:new THREE.Vector3(),tip:new THREE.Vector3(),base:new THREE.Vector3(),world:new THREE.Vector3(),dir:new THREE.Vector3()}));
 const origin=new THREE.Vector3(),targetPoint=new THREE.Vector3(),delta=new THREE.Vector3();
 const resetSlot=s=>{s.root=null;s.valid=false;s.hasPrevious=false;s.age=Infinity;};
 return {
  sample(actor,anchors,dt,roots){
   if(!actor||!anchors?.tip||!anchors?.base){slots.forEach(resetSlot);return;}
   actor.getWorldPosition(origin);
   for(let i=0;i<2;i++){
    const s=slots[i],root=i===0?anchors.tip:roots?.[1];s.age+=Math.max(0,dt||0);
    if(!root){resetSlot(s);continue;}
    if(s.root!==root){resetSlot(s);s.root=root;}
    if(i===0){anchors.tip.getWorldPosition(s.tip);anchors.base.getWorldPosition(s.base);}
    else{
     // Both dagger roots share the same authored local blade frame.
     root.updateWorldMatrix(true,false);
     s.tip.copy(anchors.tip.position).applyMatrix4(root.matrixWorld);
     s.base.copy(anchors.base.position).applyMatrix4(root.matrixWorld);
    }
    s.world.copy(s.tip).lerp(s.base,.25);s.tip.copy(s.world).sub(origin);
    if(s.hasPrevious){delta.copy(s.tip).sub(s.previous);if(delta.lengthSq()>.000025&&delta.lengthSq()<4){s.dir.copy(delta).normalize();s.valid=true;s.age=0;}}
    s.previous.copy(s.tip);s.hasPrevious=true;
   }
  },
  get(target){
   let best=null,dist=Infinity;
   if(target?.getWorldPosition)target.getWorldPosition(targetPoint).addScaledVector(up,1);
   for(const s of slots){if(!s.valid||s.age>=.20)continue;
    const d=target?.getWorldPosition?s.world.distanceToSquared(targetPoint):s.age;
    if(d<dist){best=s;dist=d;}
   }
   return best?.dir.clone()||null;
  },
  reset(){slots.forEach(resetSlot);}
 };
}
export function resolveGlassImpactFrame({target,attacker,point,direction,cutDirection,height=1.15,radius=.35}={}){
 const group=target?.group||target;
 if(!group&&!finite(point))return null;
 let center=group?.getWorldPosition?.(new THREE.Vector3())||new THREE.Vector3();
 const origin=attacker?.getWorldPosition?.(new THREE.Vector3())||(finite(attacker?.position)?v(attacker.position):null);
 if(group){center.y+=height;
  const volume=origin&&nearestBodyVolume(origin,targetBodyVolumes(target),{flat:false})?.volume;
  if(volume){center.set(volume.x,volume.y,volume.z);radius=volume.r;}
 }
 const normal=finite(direction)?v(direction).negate():origin?origin.clone().sub(center).setY(0):new THREE.Vector3(0,0,1);
 unit(normal,new THREE.Vector3(0,0,1));
 // For melee, intersect actual visible body mesh along attacker-facing ray.
 // Fall back to the existing torso/hit volume where mesh data is unavailable.
 let at=finite(point)?v(point):center.clone().addScaledVector(normal,radius);
 if(group){
  try{
   group.updateWorldMatrix(true,true);
   const meshes=[];
   group.traverseVisible?.(n=>{if(n.isMesh&&!/(weapon|cape|wing|halo|effect|particle|aura|shadow|ring|nameplate|hitbox|collider|glow)/i.test(n.name||'')&&meshes.length<16)meshes.push(n);});
   const reference=finite(point)?v(point):center;
   const reach=finite(point)?Math.min(2,Math.max(.65,radius+.4)):Math.max(radius*2+1,2);
   const start=reference.clone().addScaledVector(normal,reach);
   const ray=new THREE.Raycaster(start,normal.clone().negate(),0,reach+Math.max(radius,.45));
   const hit=ray.intersectObjects(meshes,false)[0];
   if(hit&&hit.point.distanceTo(reference)<radius*2+1)at.copy(hit.point);
  }catch{/* visual only; valid hit already resolved */}
 }
 at.addScaledVector(normal,.035);
 let tangent=finite(cutDirection)?v(cutDirection):new THREE.Vector3().crossVectors(up,normal);
 tangent.addScaledVector(normal,-tangent.dot(normal));
 if(tangent.lengthSq()<1e-6)tangent.crossVectors(up,normal);
 if(tangent.lengthSq()<1e-6)tangent.set(1,0,0);
 tangent.normalize();
 const y=new THREE.Vector3().crossVectors(normal,tangent).normalize();
 return {point:at,normal,tangent,quaternion:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent,y,normal)),group};
}
// Beveled, needle-tipped 3D glass ribbon. Positive depth only: the source
// demo's negative concave displacement would push through the struck actor.
function ribbonGeometry(){
 const pos=[],colors=[],index=[];const seg=24,w=4;
 for(let i=0;i<=seg;i++){const u=i/seg,taper=Math.pow(Math.sin(Math.PI*u),.78);
  for(let j=0;j<=w;j++){const s=j/w*2-1;pos.push(u-.5,s*taper*.5,.018+.035*taper*(1-s*s));
   const c=new THREE.Color().setHSL(.54+.24*u,.48,.57+.39*(1-Math.abs(s)));colors.push(c.r,c.g,c.b);
  }
 }
 for(let i=0;i<seg;i++)for(let j=0;j<w;j++){const a=i*(w+1)+j,b=a+w+1;index.push(a,b,a+1,a+1,b,b+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(index);g.computeVertexNormals();return g;
}
function ringGeometry(){
 const g=new THREE.RingGeometry(.69,1,32,3),a=g.attributes.position,cols=[];
 for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),r=Math.hypot(x,y);
  // Shallow outward concavity, never negative depth.
  a.setZ(i,.018+.028*(r-.69)/.31);
  const c=new THREE.Color().setHSL(.47+.22*((Math.atan2(y,x)+Math.PI)/(2*Math.PI)),.48,.72+.25*Math.sin((r-.69)/.31*Math.PI));cols.push(c.r,c.g,c.b);
 }
 g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.computeVertexNormals();return g;
}
function crackGeometry(){
 const a=[];for(let i=0;i<7;i++){const t=i*Math.PI*2/7;
  let px=0,py=0;for(let j=1;j<=3;j++){const r=j/3,ang=t+Math.sin(i*9+j*7)*.13,x=Math.cos(ang)*r,y=Math.sin(ang)*r;
   a.push(px,py,.025,x,y,.025);px=x;py=y;
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));return g;
}
function shardGeometry(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.3,0,.6,-.12,.16,-.05,.7,.04],3));g.computeVertexNormals();return g;}
// Pool up to 12 hits; six draw objects maximum per slot, no per-hit GPU allocations.
// MeshBasicMaterial/LineBasicMaterial work in WebGL and WebGPU without legacy GLSL.
export function createGlassImpactEffects({scene,maxActive=12,quality='low'}={}){
 const cap=clamp(Math.floor(maxActive)||12,1,12),ribbon=ribbonGeometry(),ring=ringGeometry(),cracks=crackGeometry(),shard=shardGeometry(),slots=[];
 const mat=()=>new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,opacity:0,depthWrite:false,depthTest:true,side:THREE.DoubleSide,toneMapped:false});
 const obj=new THREE.Object3D(),world=new THREE.Vector3(),worldQ=new THREE.Quaternion();let disposed=false,serial=0;
 for(let i=0;i<cap;i++){
  const root=new THREE.Group();root.name='FallenSkyGlassImpact';root.visible=false;root.userData.axeNoHover=true;
  const slash=new THREE.Mesh(ribbon,mat()),core=new THREE.Mesh(ribbon,mat()),bowl=new THREE.Mesh(ring,mat());
  const fissure=new THREE.LineSegments(cracks,new THREE.LineBasicMaterial({transparent:true,opacity:0,depthWrite:false,depthTest:true,color:0xdff3ff}));
  const facets=new THREE.InstancedMesh(shard,new THREE.MeshBasicMaterial({color:0xe6f5ff,side:THREE.DoubleSide,transparent:true,opacity:0,depthWrite:false,depthTest:true}),12);
  facets.frustumCulled=false;facets.count=0;slash.position.z=.06;core.position.z=.085;bowl.position.z=.06;fissure.position.z=.06;root.add(slash,core,bowl,fissure,facets);scene.add(root);
  slots.push({root,slash,core,bowl,fissure,facets,age:0,serial:0,p:null,follow:null,offset:new THREE.Vector3(),localQ:new THREE.Quaternion()});
 }
 function emit(weapon,frame,options){
  const p=glassImpactSettings(weapon,options);if(disposed||!p||!frame)return false;
  const s=slots.find(x=>!x.root.visible)||slots.reduce((a,b)=>a.serial<b.serial?a:b);
  s.p=p;s.age=0;s.serial=++serial;s.root.position.copy(frame.point);s.root.quaternion.copy(frame.quaternion);s.root.visible=true;
  s.follow=frame.group||null;
  if(s.follow){s.follow.updateWorldMatrix(true,false);s.offset.copy(frame.point);s.follow.worldToLocal(s.offset);s.follow.getWorldQuaternion(worldQ);s.localQ.copy(worldQ).invert().multiply(frame.quaternion);}
  s.slash.visible=s.core.visible=weapon!=='bow';s.bowl.visible=weapon==='bow';
  for(const m of [s.slash,s.bowl,s.facets])m.material.color.set(p.color);
  s.core.material.color.set('#ffffff');
  s.fissure.material.color.set(p.color);s.facets.count=0;s.fissure.visible=false;
  draw(s);return true;
 }
 function draw(s){
  const {p,age}=s,t=clamp(age/p.life,0,1),e=1-Math.pow(1-t,3),fade=1-THREE.MathUtils.smoothstep(t,.22,1);
  const span=p.span*p.scale,thick=p.width*p.scale,grow=.66+.34*THREE.MathUtils.smoothstep(t,0,.18);
  // Head travels along the positive tangent, so opposite swings reverse the wipe.
  s.slash.scale.set(span*grow,thick,1);s.slash.position.x=(grow-1)*span*.5;
  s.core.scale.set(span*grow,thick*.24,1);s.core.position.x=s.slash.position.x;
  s.slash.material.opacity=.92*fade;s.core.material.opacity=fade;
  const radial=p.radius*p.scale*p.vortex;
  s.bowl.scale.setScalar(radial*(.40+.60*e));s.bowl.material.opacity=.92*fade;
  const f=THREE.MathUtils.smoothstep(t,.20,.36)*(1-THREE.MathUtils.smoothstep(t,.45,1))*p.fracture;
  s.fissure.visible=f>.01;s.fissure.scale.set(radial*(.45+.55*e),radial*(.45+.55*e),1);s.fissure.material.opacity=.48*f;
  s.facets.count=f>.01?Math.min(p.shards,quality==='low'?8:12):0;
  s.facets.material.opacity=.58*f;
  for(let i=0;i<s.facets.count;i++){const a=i*2.399963+ s.serial*.31,dist=radial*(.3+.8*e)*( .65+(i%4)*.10);
   obj.position.set(Math.cos(a)*dist,Math.sin(a)*dist,.04+e*.12);obj.rotation.set(i*.7+e, i*.9-e*2,a+e);obj.scale.setScalar((.025+(i%3)*.009)*p.scale*(1-t*.45));obj.updateMatrix();s.facets.setMatrixAt(i,obj.matrix);}
  s.facets.instanceMatrix.needsUpdate=true;
 }
 return {
  strike({weapon,...args}={}){return emit(weapon,resolveGlassImpactFrame(args),args);},
  arrow({point,direction,target,...options}={}){return emit('bow',resolveGlassImpactFrame({point,direction,target}),options);},
  update(dt){if(disposed)return;for(const s of slots){if(!s.root.visible)continue;s.age+=Math.max(0,Number.isFinite(dt)?dt:0);if(s.age>=s.p.life||s.follow&&!s.follow.parent){s.root.visible=false;s.follow=null;s.facets.count=0;continue;}if(s.follow){s.follow.updateWorldMatrix(true,false);s.root.position.copy(s.follow.localToWorld(world.copy(s.offset)));s.follow.getWorldQuaternion(worldQ);s.root.quaternion.copy(worldQ).multiply(s.localQ);}draw(s);}},
  stats:()=>({active:slots.filter(s=>s.root.visible).length,capacity:cap}),
  dispose(){if(disposed)return;disposed=true;for(const s of slots){scene.remove(s.root);for(const m of s.root.children){m.material.dispose();if(m.isInstancedMesh)m.dispose();}s.follow=null;}for(const g of [ribbon,ring,cracks,shard])g.dispose();}
 };
}
