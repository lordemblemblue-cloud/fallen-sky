import * as THREE from 'three';
import { loadFighterBody } from '../../client/assets.mjs';
import { dressGuard, KITS } from '../../client/guardKit.mjs';

// Actors use the game's existing rigged bodies and armor. Drone and aircraft are
// temporary procedural models, not approved final art.
export function createStoryActors(scene){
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
 function humanFallback(group,friend,boss){
  const mat=friend?ally:hostile,s=boss?1.12:1;
  const g=new THREE.Group();group.add(g);g.scale.setScalar(s);
  piece(g,box,mat,0,1.03,0,.48,.62,.26);
  piece(g,ball,plate,0,1.55,0,.18,.21,.17);
  piece(g,box,plate,0,1.54,.145,.28,.075,.065);
  for(const side of [-1,1]){
   piece(g,box,mat,side*.31,1,0,.17,.64,.17);
   piece(g,box,plate,side*.15,.36,0,.19,.7,.22);
  }
  return g;
 }
 function drone(group){
  const g=new THREE.Group();group.add(g);
  piece(g,ball,plate,0,1.05,0,.52,.28,.52);
  piece(g,box,glow,0,1.05,.49,.36,.1,.07);
  for(const side of [-1,1]){piece(g,box,plate,side*.6,1.05,0,.52,.14,.25);piece(g,ball,hostile,side*.8,1.05,0,.2,.13,.2);}
  return g;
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
  const group=new THREE.Group();group.name=a.id;root.add(group);
  const friend=['friendly','companion'].includes(a.kind);
  const fallback=a.kind==='drone'?drone(group):humanFallback(group,friend,a.kind==='boss');
  const label=tag(a.name,friend);group.add(label);
  const health=new THREE.Group();health.position.y=1.93;group.add(health);
  piece(health,box,barBack,0,0,0,1.1,.065,.035);
  const fill=piece(health,box,barFront,0,0,.023,1.08,.045,.025);
  const pulse=piece(group,ball,friend?friendlyGlow:glow,0,1.18,.65,.12,.12,.12);pulse.visible=false;
  const entry={group,fallback,label,health,fill,pulse,model:null,mixer:null,clips:{},action:null,uniform:null,uniformMixer:null,uniformClips:{},uniformAction:null};entries.set(a.id,entry);
  if(a.kind!=='drone'){
   loadFighterBody('male').then(({model,clips})=>{
    if(disposed)return;
    if(a.kind!=='companion')dressGuard(model,KITS[a.kit]||KITS.gunner);
    entry.model=model;group.remove(fallback);group.add(model);
    if(a.kind==='boss')model.scale.multiplyScalar(1.12);
    entry.mixer=new THREE.AnimationMixer(model);for(const [key,clip] of Object.entries(clips))if(clip)entry.clips[key]=entry.mixer.clipAction(clip);
   }).catch(()=>{entry.assetMissing=true;});
  }
  if(a.kind==='companion')loadFighterBody('male').then(({model,clips})=>{
   if(disposed)return;dressGuard(model,KITS.gunner);model.visible=false;group.add(model);
   entry.uniform=model;entry.uniformMixer=new THREE.AnimationMixer(model);
   for(const [key,clip] of Object.entries(clips))if(clip)entry.uniformClips[key]=entry.uniformMixer.clipAction(clip);
  }).catch(()=>{});
  return entry;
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
 function sync(state,camera,dt){
  const shown=new Set();
  for(const a of state.actors||[]){
   if(!a.active||a.dead)continue;
   shown.add(a.id);const e=entries.get(a.id)||create(a);
   e.group.visible=true;set(e.group,...a.position);e.group.rotation.y=a.yaw||0;
   e.health.visible=['enemy','boss','drone'].includes(a.kind);
   e.fill.scale.x=Math.max(.001,1.08*a.hp/a.maxHp);e.fill.position.x=-(1.08-e.fill.scale.x)/2;
   // Turn the label and health strip toward the active camera.
   e.health.rotation.y=Math.atan2(camera.position.x-e.group.position.x,camera.position.z-e.group.position.z)-e.group.rotation.y;
   const uniform=!!(a.kind==='companion'&&state.world?.disguised&&state.phase==='infiltration'&&e.uniform);
   if(e.uniform)e.uniform.visible=uniform;if(e.model)e.model.visible=!uniform;
   e.pulse.visible=a.attackPulse>0;e.pulse.scale.setScalar(.12+(a.attackPulse||0)*1.6);
   const next=e.clips[a.moving?'walk':'idle']||e.clips.idle;
   if(next&&next!==e.action){e.action?.fadeOut(.12);next.reset().fadeIn(.12).play();e.action=next;}
   if(!uniform)e.mixer?.update(dt);
   if(uniform){const n=e.uniformClips[a.moving?'walk':'idle']||e.uniformClips.idle;if(n&&n!==e.uniformAction){e.uniformAction?.fadeOut(.12);n.reset().fadeIn(.12).play();e.uniformAction=n;}e.uniformMixer?.update(dt);}
   e.group.scale.y=a.kind==='companion'&&state.crouched?.76:1;
   if(a.kind==='drone')e.fallback.position.y=Math.sin(performance.now()*.004)*.1;
   e.fallback.rotation.z=a.hit>0?.09:0;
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
  disposed=true;for(const e of entries.values()){e.mixer?.stopAllAction();if(e.model)e.mixer?.uncacheRoot(e.model);e.uniformMixer?.stopAllAction();if(e.uniform)e.uniformMixer?.uncacheRoot(e.uniform);}
  root.removeFromParent();for(const g of ownedGeometry)g.dispose();for(const m of ownedMaterials)m.dispose();for(const t of ownedTextures)t.dispose();entries.clear();
 }
 return {sync,dispose};
}
