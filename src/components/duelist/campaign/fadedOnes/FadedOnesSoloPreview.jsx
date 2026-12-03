import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import * as THREE from 'three';
import { createSceneRenderer, destroySceneRenderer, onSceneDeviceLost } from '../../../../lib/webgpuSceneRenderer.js';
import { readPrefs } from '../../client/prefs.mjs';
import { createControls } from '../../client/controls.mjs';
import { createVoices, FADED_ONES_CAST } from '../../client/voices.mjs';
import { createDuelVfx } from '../../client/vfx.mjs';
import { keyLabel } from '../../client/bindings.mjs';
import { Comms } from '../../client/MissionHud.jsx';
import { buildFadedOnesEnvironment } from './environment.mjs';
import { createSoloPreview } from './soloPreview.mjs';
import { createStorySession, splitStoryLine } from './storySession.mjs';
import { createStoryActors } from './storyActors.mjs';
import { loadStoryRig, AYA_BODY_CANDIDATE } from './storyRig.mjs';
import { storyClassOf } from './classKit.mjs';
import '../../client/duelist.css';

const CAMERA_PROFILE={radius:.14,height:.28,maxStep:0,maxDrop:0};
const panel={background:'rgba(8,21,36,.92)',border:'1px solid #52677a',borderRadius:8,padding:12,color:'#eef5ff'};
const button={background:'#183e65',border:'1px solid #7395b8',borderRadius:5,padding:'8px 14px',color:'#fff',cursor:'pointer'};
const comms=splitStoryLine;

// The player's class in the mission: its four abilities with their keys and cooldowns, the special's meter and
// Veil Breach; before the fight, just the class and level the player brings.
function KitStrip({kit,keys}){
 const label=action=>keys?keyLabel(keys[action],{short:true}):'';
 const hex='#'+kit.color.toString(16).padStart(6,'0');
 const chip=(key,name,ready,total)=>{const left=ready>0.05;return <span key={name} style={{display:'inline-flex',flexDirection:'column',alignItems:'center',minWidth:74,padding:'5px 7px',borderRadius:6,border:'1px solid '+(left?'#3b4b5c':hex),background:left?'rgba(20,30,42,.85)':'rgba(16,44,66,.9)',opacity:left?.65:1}}>
  <b style={{fontSize:12}}>{key}</b><span style={{fontSize:11,whiteSpace:'nowrap'}}>{name}</span><small style={{fontSize:10}}>{left?ready.toFixed(1)+' s':'ready'}</small>{left&&total>0&&<span style={{display:'block',height:2,width:'100%',background:'#25313d',marginTop:2}}><span style={{display:'block',height:2,width:(100*(1-ready/total))+'%',background:hex}}/></span>}</span>;};
 return <div aria-label="Class abilities" style={{...panel,position:'absolute',right:12,top:64,display:'flex',gap:6,alignItems:'stretch',flexWrap:'wrap',justifyContent:'flex-end',maxWidth:640,pointerEvents:'none'}}>
  <span style={{display:'flex',flexDirection:'column',justifyContent:'center',marginRight:4}}><b style={{color:hex}}>{kit.name}</b><small>Level {kit.level}</small>{kit.inFight&&kit.maxWill>0&&<small>Will {Math.round(kit.will)}/{Math.round(kit.maxWill)}</small>}</span>
  {kit.inFight&&kit.abilities.map(a=>chip(label('ability'+a.slot),a.name,a.ready,a.total))}
  {kit.inFight&&<span style={{display:'inline-flex',flexDirection:'column',alignItems:'center',minWidth:84,padding:'5px 7px',borderRadius:6,border:'1px solid '+(kit.meter>=kit.special.cost?hex:'#3b4b5c'),background:'rgba(20,30,42,.85)'}}><b style={{fontSize:12}}>{label('special')}</b><span style={{fontSize:11}}>{kit.special.name}</span><span style={{display:'block',height:4,width:'100%',background:'#25313d',marginTop:3}}><span style={{display:'block',height:4,width:Math.min(100,kit.meter)+'%',background:hex}}/></span></span>}
  {kit.inFight&&chip(label('breach'),'Veil Breach',kit.breach.ready,0)}
 </div>;
}

function SoloScene({mode,api,onView,onStatus}){
 const mount=useRef(null);
 useEffect(()=>{
  const host=mount.current,prefs=readPrefs(),storyClass=storyClassOf(prefs);
  let disposed=false,frame=0,renderer,env,controls,voices,actors,vfx,rig,uniform,session,resizeObserver,offLost=()=>{};
  let lastTime=0,lastHud=0,lastDialogue='',interacting=false,guarding=false,lastAssetGate='',voicesReady=false;
  const recover=e=>{if(e.code==='F8'&&!e.repeat&&session?.view().canReset){e.preventDefault();guarding=false;interacting=false;session.retry();}};
  window.addEventListener('keydown',recover);
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x101b30);scene.fog=new THREE.FogExp2(0x101b30,.006);
  const camera=new THREE.PerspectiveCamera(66,1,.07,650);
  const player=new THREE.Group();scene.add(player);
  const playerVisual={root:player,group:player,yaw:0,classId:null,model:null,chest:()=>player.position.clone().add(new THREE.Vector3(0,1.2,0)),hand:()=>player.position.clone().add(new THREE.Vector3(0,1.1,0))};
  const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(.26),new THREE.MeshBasicMaterial({color:0x75dcff}));scene.add(beacon);beacon.visible=false;
  const assetError=(name,error)=>{if(!disposed)onStatus(s=>({...s,assetError:name+': '+String(error?.message||error)}));};
  const resize=()=>{if(!renderer)return;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
  const fail=error=>{if(!disposed){cancelAnimationFrame(frame);onStatus(s=>({...s,error:String(error?.message||error),loading:false}));}};
  function animate(now){
   if(disposed)return;
   try{
    const dt=Math.min(.05,Math.max(.001,(now-(lastTime||now-16))/1000));lastTime=now;
    const before=session.view();
    const input=controls.read();
    const assets=actors?.prepare(before);
    const combatLoading=before.stage?.id==='combat'&&(!rig||!assets?.ready);
    const assetGate=combatLoading?(!rig?'Commander rig pending; ':'')+(assets?.errors.length?'Asset error: '+assets.errors.join('; '):assets?.pending.length?'Loading '+assets.pending.join(', '):'Waiting for combat assets'):'';
    if(assetGate!==lastAssetGate){lastAssetGate=assetGate;onStatus(s=>({...s,combatLoading:assetGate}));}
    const yawWorld=controls.yaw(),yaw=Math.PI-yawWorld;
    if(input.interact&&!interacting)session.interact();
    interacting=input.interact;
    for(const press of input.presses){
     if(press==='blockDown')guarding=true;
     if(press==='blockUp')guarding=false;
     if(press==='roll'&&before.stage?.id!=='combat')session.toggleCrouch();
     // All combat presses go to the native world exactly once, via session.tick.
    }
    const speed=before.mode==='bike'?(input.sprint?19:11):before.crouched?2:input.sprint?6:3.4;
    if(!combatLoading)session.tick(dt,input.move.x*speed*dt,-input.move.z*speed*dt,guarding,input);
    const state=session.view(),[x,y,z]=state.position;
    player.position.set(x,z,-y);
    const dx=x-before.position[0],dy=y-before.position[1],moving=Math.hypot(dx,dy)>.001;
    if(state.nativeActors?.you)player.rotation.y=state.nativeActors.you.body.yaw;
    else if(state.attackPulse>0||state.guarding)player.rotation.y=yawWorld;
    else if(moving)player.rotation.y=Math.atan2(dx,-dy);
    if(state.mode==='bike'){env.bike.position.set(x,z+.28,-y);if(moving)env.bike.rotation.y=Math.atan2(dy,dx);player.position.y=z+.55;}
    const disguised=!!(state.world?.disguised&&state.phase==='infiltration'&&uniform);
    if(rig)rig.model.visible=!disguised;if(uniform)uniform.model.visible=disguised;
    const working=state.cinematic?.type==='download'?{clip:'hack',loop:true,progress:0}:null;
    (disguised?uniform:rig)?.update(dt,{position:state.position,yaw:player.rotation.y,crouched:state.crouched,attackPulse:state.attackPulse,guarding:state.guarding,working,armed:state.stage?.id==='combat',native:state.nativeActors?.you,air:state.air});
    const eye=state.mode==='bike'?1.7:state.crouched?1.05:1.55;
    const dist=state.mode==='bike'?5.4:state.crouched?.15:3.4;
    const pitch=THREE.MathUtils.clamp(controls.pitch(),-.12,.55);
    let actual=.08;
    for(let d=.15;d<=dist;d+=.15){
     const cx=x-Math.sin(yaw)*d,cy=y-Math.cos(yaw)*d,cz=z+eye+d*pitch;
     if(!session.traversal.clearAt([cx,cy,cz-.14],CAMERA_PROFILE))break;actual=d;
    }
    camera.position.set(x-Math.sin(yaw)*actual,z+eye+actual*pitch,-y+Math.cos(yaw)*actual);
    camera.lookAt(x+Math.sin(yaw)*2,z+eye-.06,-y-Math.cos(yaw)*2);
    player.visible=actual>.8;
    beacon.visible=!!state.guide&&!state.cinematic&&!state.complete;
    if(beacon.visible){const [gx,gy,gz]=state.guide;beacon.position.set(gx,gz+1.05,-gy);beacon.rotation.y+=dt*2;}
    actors?.sync(state,camera,dt);
    if(vfx){playerVisual.yaw=player.rotation.y;playerVisual.model=rig?.model??null;const map={...actors?.visuals(),you:playerVisual};for(const effect of session.drainEffects?.()||[])vfx.effect(effect,map);vfx.update(dt);}
    // A line waits for the recordings list (voices.json), or the opening line would be the browser's voice.
    if((voicesReady||!voices)&&state.dialogue!==lastDialogue){
     lastDialogue=state.dialogue||'';const line=comms(lastDialogue);if(line)voices?.say(line.speaker,line.text);
    }
    renderer.render(scene,camera);
    if(now-lastHud>80){lastHud=now;const goal=state.guide,heading=goal?Math.atan2(goal[0]-x,goal[1]-y):yaw;onView({...state,nativeActors:undefined,bearing:Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))*180/Math.PI});}
    frame=requestAnimationFrame(animate);
   }catch(error){fail(error);}
  }
  async function start(){
   try{
    const selected=createSceneRenderer('duelist-adventure',{gameplay:true,antialias:true,powerPreference:'high-performance'});
    renderer=selected.renderer;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.shadowMap.enabled=false;
    renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none';host.appendChild(renderer.domElement);
    resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);resize();
    offLost=onSceneDeviceLost(renderer,()=>fail(new Error('Graphics device lost. Restart the mission.')));
    await selected.ready;if(disposed)return;
    env=buildFadedOnesEnvironment(THREE);scene.add(env.root);
    scene.add(new THREE.HemisphereLight(0xb6d8ff,0x637080,1.5),new THREE.AmbientLight(0xaab9d3,.65));
    const sun=new THREE.DirectionalLight(0xbad4ff,1.1);sun.position.set(-50,80,30);scene.add(sun);
    session=mode==='story'?createStorySession(env,storyClass):createSoloPreview(env,mode);
    controls=createControls(renderer.domElement,{keys:prefs.keys,sensitivity:prefs.sensitivity});
    controls.setYaw(mode==='bike'?Math.PI/2:Math.PI);
    voices=createVoices({enabled:prefs.voices!==false,parts:FADED_ONES_CAST});voices.ready.then(()=>{voicesReady=true;});
    if(mode==='story'){actors=createStoryActors(scene,{ayaBody:AYA_BODY_CANDIDATE,onAssetError:assetError});vfx=createDuelVfx(scene,{camera});}
    const seat={id:'you',body:prefs.fighter,weapon:'sword'};
    let rigPending=false,uniformPending=false;
    function requestPlayerRig(isUniform=false){
     if(disposed||(isUniform?(uniform||uniformPending):(rig||rigPending)))return;
     if(isUniform)uniformPending=true;else{rigPending=true;onStatus(s=>({...s,modelPending:true}));}
     loadStoryRig(seat,{uniform:isUniform,classId:isUniform?null:storyClass.classId}).then(loaded=>{
      if(isUniform)uniformPending=false;else rigPending=false;
      if(disposed){loaded.dispose();return;}
      if(isUniform){uniform=loaded;uniform.model.visible=false;player.add(uniform.model);}
      else{rig=loaded;player.add(rig.model);onStatus(s=>({...s,modelPending:false}));}
     }).catch(error=>{
      if(isUniform)uniformPending=false;else rigPending=false;
      assetError(isUniform?'Commander disguise':'Commander',error);
      if(!disposed&&!isUniform)onStatus(s=>({...s,modelPending:false}));
     });
    }
    api.current={interact:()=>session.interact(),retry:()=>{guarding=false;interacting=false;return session.retry?.();},crouch:()=>session.toggleCrouch(),retryAssets:()=>{
     onStatus(s=>({...s,assetError:null}));requestPlayerRig();if(mode==='story')requestPlayerRig(true);actors?.retryMissing();
    }};
    // Dev builds only: the live play-through checks read the mission and drive it through the real controls.
    if(import.meta.env?.DEV)window.__fadedOnes={session,controls,camera,scene,env,get voices(){return voices;},get rig(){return rig;},get actors(){return actors;},view:()=>session.view()};
    onView(session.view());onStatus({loading:false,modelPending:true,keys:controls.keys});
    frame=requestAnimationFrame(animate);
    requestPlayerRig();if(mode==='story')requestPlayerRig(true);
   }catch(error){fail(error);}
  }
  start();
  return ()=>{disposed=true;api.current=null;if(window.__fadedOnes?.session===session)delete window.__fadedOnes;window.removeEventListener('keydown',recover);cancelAnimationFrame(frame);offLost();resizeObserver?.disconnect();controls?.dispose();voices?.dispose();rig?.dispose();uniform?.dispose();vfx?.dispose();actors?.dispose();env?.dispose();beacon.geometry.dispose();beacon.material.dispose();if(renderer){renderer.domElement.remove();destroySceneRenderer(renderer);}};
 },[mode,api,onView,onStatus]);
 return <div ref={mount} aria-label="Duelist Adventure mission scene" style={{position:'absolute',inset:0}}/>;
}
export default function FadedOnesSoloPreview(){
 const api=useRef(null);
 const [mode,setMode]=useState('story'),[revision,setRevision]=useState(0),[view,setView]=useState(null),[status,setStatus]=useState({loading:true});
 const launch=next=>{setView(null);setStatus({loading:true});setMode(next);setRevision(n=>n+1);};
 const s=view?.stage,line=comms(view?.dialogue);
 const useKey=status.keys?keyLabel(status.keys.interact,{short:true}):'F';
 return <main style={{position:'fixed',inset:0,background:'#101b30',fontFamily:'system-ui',color:'#fff',zIndex:10}}>
  <SoloScene key={revision} mode={mode} api={api} onView={setView} onStatus={setStatus}/>
  <header style={{position:'absolute',top:12,left:12,right:12,display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
   <Link to="/duelist-next" style={button}>Return to Duelist</Link>
   <button style={button} onClick={()=>launch('story')}>Story campaign</button>
   <button style={button} onClick={()=>launch('bike')}>Motorcycle test</button>
   {mode==='story'&&<button style={button} disabled={!view?.canReset} onClick={()=>api.current?.retry()}>Recover checkpoint (F8)</button>}
   <button style={button} onClick={()=>launch(mode)}>Restart mission</button>
  </header>
  <section style={{...panel,position:'absolute',top:72,left:12,maxWidth:380}} aria-live="polite">
   <strong>The Faded Ones</strong>
   <p>{mode==='bike'?'Motorcycle test':view?.phase==='infiltration'?'Mission I — The Faded Ones':'Mission II — The Lower Pad'}</p>
   {mode==='story'&&view&&<><p>HP {Math.ceil(view.health??100)}/{Math.ceil(view.maxHealth??100)} · {view.sample?'Codefen recovered':'Sample pending'}</p>{s?.id==='combat'&&<p>Hostiles remaining: {view.enemies}</p>}</>}
   {status.loading?<p>Loading the 3D map…</p>:status.error?<p>Could not start: {status.error}</p>:view?.failed?<><p>Commander down.</p><button style={button} onClick={()=>api.current?.retry()}>Retry encounter</button></>:view?.complete?<p>Operation complete — local campaign. No account rewards awarded.</p>:s?<><p>Objective {view.index+1}/{view.total}: {s.title}</p><p>{s.objective}</p>{view.guide&&<p>{Math.round(view.distance)} m · {Math.abs(view.bearing||0)<15?'Ahead':(view.bearing||0)>0?'Turn right':'Turn left'}</p>}{(view.canInteract||view.dialogue)&&<button type="button" style={button} onClick={()=>api.current?.interact()}>{view.dialogue?'Continue dialogue':'Interact'} ({useKey})</button>}{view.crouched&&<p>Crouched</p>}{s.id==='shipment'&&!view.crouched&&<button style={button} onClick={()=>api.current?.crouch()}>Crouch to listen</button>}</>:null}
   {view?.recoveryNotice&&<p role="status">{view.recoveryNotice}</p>}
   {view?.cinematic&&<p>{view.cinematic.type==='escape'?'Escaping the office…':view.cinematic.type==='download'?'Downloading intelligence…':'Friendly aircraft engaging hostile craft…'}</p>}
   {status.combatLoading&&<p role="status">Combat paused until all required character rigs are available. {status.combatLoading}. If a model fails, retry its assets below without losing mission progress.</p>}
   {status.modelPending&&<small>Loading Duelist rig and animations…</small>}{status.assetError&&<><p role="alert">Asset unavailable: {status.assetError}</p><button style={button} onClick={()=>api.current?.retryAssets()}>Retry character assets</button></>}
  </section>
  {line&&<Comms view={{comms:line,phase:'live'}}/>}
  {mode==='story'&&view?.kit&&<KitStrip kit={view.kit} keys={status.keys}/>}
  <div style={{...panel,position:'absolute',bottom:12,left:12,right:12,pointerEvents:'none'}}>WASD movement · Click scene for mouse look · Shift sprint · {useKey} interact · C crouch during infiltration · Space jump · Left click / E strike · Right mouse guard · 1–4 class abilities · Q special · R Veil Breach · Alt dash and C roll in the fight · F8 recover checkpoint</div>
 </main>;
}
