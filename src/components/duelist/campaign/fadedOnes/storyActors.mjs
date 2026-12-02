import * as THREE from 'three';
import { loadStoryRig, storySeat } from './storyRig.mjs';

// Actors use the game's existing rigged bodies and armor. Drone and aircraft are
// temporary procedural models, not approved final art.
export function createStoryActors(scene,{ayaBody,onAssetError=()=>{},loadRig=loadStoryRig}={}){
 const root=new THREE.Group();root.name='FadedOnesStoryActors';scene.add(root);
 const entries=new Map(),ownedGeometry=new Set(),ownedMaterials=new Set(),ownedTextures=new Set();
 let disposed=false;
 const ownG=g=>(ownedGeometry.add(g),g),ownM=m=>(ownedMaterials.add(m),m);
 const box=ownG(new THREE.BoxGeometry(1,1,1)),ball=ownG(new THREE.SphereGeometry(1,10,8));
 const plate=ownM(new THREE.MeshStandardMaterial({color:0x34495e,roughness:.6,metalness:.6}));
 const hostile=ownM(new THREE.MeshStandardMaterial({color:0x9f3e35,roughness:.65}));
 const ally=ownM(new THREE.MeshStandardMaterial({color:0x287da2,roughness:.65}));
 const glow=ownM(new THREE.MeshBasicMaterial({color:0xff5145}));
 const friendlyGlow=ownM(new THREE.MeshBasicMaterial({color:0x59d6ff}));
 const barBack=ownM(new THREE.MeshBasicMaterial({color:0x111827,depthTest:true}));
 const barFront=ownM(new THREE.MeshBasicMaterial({color:0xdf6249,depthTest:true}));
 const beamMaterial=ownM(new THREE.MeshBasicMaterial({color:0x87deff,transparent:true,opacity:.8}));
 function piece(parent,geometry,material,x,y,z,sx,sy,sz){
  const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;
 }
 function tag(name,friend){
  const c=document.createElement('canvas');c.width=384;c.height=64;const ctx=c.getContext('2d');
  ctx.fillStyle='rgba(8,18,31,.86)';ctx.fillRect(0,0,384,64);
  ctx.fillStyle=friend?'#a4eaff':'#ffd3c7';ctx.font='bold 30px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,192,32,366);
  const tex=new THREE.CanvasTexture(c);ownedTextures.add(tex);
  const m=ownM(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:true}));
  const sprite=new THREE.Sprite(m);sprite.position.y=2.15;sprite.scale.set(2.65,.44,1);return sprite;
 }
 function create(a){
  const group=new THREE.Group();group.name=a.id;group.visible=false;root.add(group);
  const friend=['friendly','companion'].includes(a.kind);
  // No substitute character geometry: wait for the existing rigged actor.
  const label=tag(a.name,friend);group.add(label);
  const health=new THREE.Group();health.position.y=1.93;group.add(health);
  piece(health,box,barBack,0,0,0,1.1,.065,.035);
  const fill=piece(health,box,barFront,0,0,.023,1.08,.045,.025);
  const pulse=piece(group,ball,friend?friendlyGlow:glow,0,1.18,.65,.12,.12,.12);pulse.visible=false;
  const entry={group,label,health,fill,pulse,rig:null,uniform:null,error:null,uniformError:null,pending:false,uniformPending:false,visual:{root:group,group,yaw:0,classId:null,model:null,chest:()=>group.position.clone().add(new THREE.Vector3(0,1.2,0)),hand:()=>group.position.clone().add(new THREE.Vector3(0,1.1,0))}};entries.set(a.id,entry);
  // Use the same seat resolver and assets as Contraband/Saltmarch, never a generic hard-coded male body.
  const seat=storySeat(a,ayaBody);
  entry.seat=seat;entry.name=a.name;entry.companion=a.kind==='companion';
  requestRig(entry,false);if(entry.companion)requestRig(entry,true);
  return entry;
 }
 function requestRig(entry,uniform){
  const target=uniform?'uniform':'rig',pending=uniform?'uniformPending':'pending',errorKey=uniform?'uniformError':'error';
  if(disposed||entry[target]||entry[pending])return;
  entry[pending]=true;entry[errorKey]=null;
  Promise.resolve().then(()=>loadRig(entry.seat,{uniform})).then(rig=>{
   entry[pending]=false;
   if(disposed){rig.dispose();return;}
   entry[target]=rig;entry.group.add(rig.model);
   if(uniform)rig.model.visible=false;else entry.visual.model=rig.model;
  }).catch(error=>{entry[pending]=false;entry[errorKey]=String(error?.message||error);onAssetError(entry.name+(uniform?' disguise':''),error);});
 }
 function retryMissing(){
  for(const entry of entries.values()){
   if(entry.error)requestRig(entry,false);
   if(entry.companion&&entry.uniformError)requestRig(entry,true);
  }
 }
 function aircraft(friend){
  const g=new THREE.Group();root.add(g);g.visible=false;
  const mat=friend?ally:hostile,light=friend?friendlyGlow:glow;
  piece(g,ball,mat,0,0,0,1.7,.65,3.6);
  piece(g,box,mat,0,-.05,.4,7,.26,1.6);
  piece(g,ball,plate,0,.42,1.1,.85,.5,1.15);
  for(const side of [-1,1]){
   piece(g,box,plate,side*2.5,0,-.35,1.25,.5,2.15);
   piece(g,box,light,side*2.5,-.14,-1.45,.75,.23,.14);
  }
  return g;
 }
 const craft=aircraft(true),foe=aircraft(false);
 const beam=piece(root,box,beamMaterial,0,0,0,.1,.1,1);beam.visible=false;
 const flash=piece(root,ball,glow,0,0,0,1,1,1);flash.visible=false;
 const from=new THREE.Vector3(),to=new THREE.Vector3(),dir=new THREE.Vector3();
 const set=(g,x,y,z)=>g.position.set(x,z,-y);
 // Prepare the existing enemy rigs before combat begins. An invisible actor
 // must never be allowed to damage the player while its model is still loading.
 function prepare(state){
  const active=(state.actors||[]).filter(a=>a.active&&!a.dead);
  const prewarm=['window','landing','reentry','combat'].includes(state.stage?.id)
    ?(state.actors||[]).filter(a=>a.kind==='enemy'||a.kind==='boss'):[];
  for(const a of [...active,...prewarm])if(!entries.has(a.id))create(a);
  const required=state.stage?.id==='combat'?[...active,...prewarm.filter(a=>a.kind==='boss')]:active;
  const pending=[],errors=[];
  for(const a of required){const e=entries.get(a.id);if(e.error)errors.push(a.name+': '+e.error);else if(!e.rig)pending.push(a.name);}
  return {ready:pending.length===0&&errors.length===0,pending,errors};
 }
 function sync(state,camera,dt){
  const shown=new Set();
  for(const a of state.actors||[]){
   if(!a.active||a.dead)continue;
   shown.add(a.id);const e=entries.get(a.id)||create(a);
   e.group.visible=true;set(e.group,...a.position);e.group.rotation.y=a.yaw||0;e.visual.yaw=a.yaw||0;
   e.health.visible=['enemy','boss','drone'].includes(a.kind);
   e.fill.scale.x=Math.max(.001,1.08*a.hp/a.maxHp);e.fill.position.x=-(1.08-e.fill.scale.x)/2;
   // Turn the label and health strip toward the active camera.
   e.health.rotation.y=Math.atan2(camera.position.x-e.group.position.x,camera.position.z-e.group.position.z)-e.group.rotation.y;
   const uniform=!!(a.kind==='companion'&&state.world?.disguised&&state.phase==='infiltration'&&e.uniform);
   if(e.uniform)e.uniform.model.visible=uniform;if(e.rig)e.rig.model.visible=!uniform;
   e.pulse.visible=a.attackPulse>0;e.pulse.scale.setScalar(.12+(a.attackPulse||0)*1.6);
   const rig=uniform?e.uniform:e.rig;
   rig?.update(dt,{position:a.position,yaw:a.yaw,crouched:a.kind==='companion'&&state.crouched,attackPulse:a.attackPulse,armed:state.stage?.id==='combat'||!['companion','friendly'].includes(a.kind),native:state.nativeActors?.[a.id]});

  }
  for(const [id,e] of entries)if(!shown.has(id))e.group.visible=false;
  const c=state.cinematic;
  beam.visible=false;flash.visible=false;foe.visible=false;craft.visible=false;
  if(c?.type==='aircraft'){
   const t=Math.min(1,c.elapsed/c.duration);craft.visible=true;foe.visible=t<.63;
   set(craft,32,-65+41*t,18*(1-t)+1.05);
   set(foe,75,-30-17*t,10+2*t);
   craft.rotation.y=Math.PI;foe.rotation.y=-Math.PI/2;
   if(t>.42&&t<.62){
    beam.visible=true;from.copy(craft.position);to.copy(foe.position);dir.subVectors(to,from);
    beam.position.copy(from).addScaledVector(dir,.5);beam.scale.z=dir.length();beam.lookAt(to);
   }
   if(t>=.60&&t<.83){flash.visible=true;flash.position.copy(foe.position);flash.scale.setScalar(.5+4*Math.sin((t-.60)/.23*Math.PI));}
  }else if(state.stage?.id==='aya'){craft.visible=true;set(craft,32,-24,1.05);craft.rotation.y=Math.PI;}
 }
 function dispose(){
  disposed=true;for(const e of entries.values()){e.rig?.dispose();e.uniform?.dispose();}
  root.removeFromParent();for(const g of ownedGeometry)g.dispose();for(const m of ownedMaterials)m.dispose();for(const t of ownedTextures)t.dispose();entries.clear();
 }
 return {prepare,retryMissing,sync,dispose,visuals:()=>Object.fromEntries([...entries].map(([id,e])=>[id,e.visual]))};
}
