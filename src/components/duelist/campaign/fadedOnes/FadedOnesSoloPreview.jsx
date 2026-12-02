import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import * as THREE from 'three';
import { createSceneRenderer, destroySceneRenderer, onSceneDeviceLost } from '../../../../lib/webgpuSceneRenderer.js';
import { loadFighterBody } from '../../client/assets.mjs';
import { readPrefs } from '../../client/prefs.mjs';
import { buildFadedOnesEnvironment } from './environment.mjs';
import { createSoloPreview } from './soloPreview.mjs';
import { createStorySession } from './storySession.mjs';
import { createStoryActors } from './storyActors.mjs';
import { bakeDuelMoves } from '../../client/duelMoves.mjs';
import { createCrystalSword, attachToHand } from '../../client/crystalWeapon.mjs';
import { dressGuard, KITS } from '../../client/guardKit.mjs';

const CAMERA_PROFILE = {radius:.14,height:.28,maxStep:0,maxDrop:0};
const KEYS = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF','KeyC','KeyJ','KeyK','KeyG','KeyR','ShiftLeft','ShiftRight']);
const panel={background:'rgba(8,21,36,.92)',border:'1px solid #52677a',borderRadius:8,padding:12,color:'#eef5ff'};
const button={background:'#183e65',border:'1px solid #7395b8',borderRadius:5,padding:'8px 14px',color:'#fff',cursor:'pointer'};

function SoloScene({mode,onView,onStatus}){
 const mount=useRef(null);
 useEffect(()=>{
  const host=mount.current;
  let disposed=false, frame=0, renderer, env, mixer, model, uniform, uniformMixer, uniformAction, actors, sword, offLost=()=>{}, resizeObserver;
  const uniformClips={};
  const keys=new Set();
  let yaw=mode==='bike'?Math.PI/2:0, drag=false, dragged=false, previousX=0, lastTime=0, lastHud=0, action=null;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x101b30);
  scene.fog=new THREE.FogExp2(0x101b30,.006);
  const camera=new THREE.PerspectiveCamera(66,1,.07,650);
  const player=new THREE.Group();scene.add(player);
  const fallback=new THREE.Mesh(new THREE.CapsuleGeometry(.29,1.12,4,8),new THREE.MeshStandardMaterial({color:0x93c5fd}));
  fallback.position.y=.85;player.add(fallback);
  const target=new THREE.Vector3(), cameraPos=new THREE.Vector3();
  const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(.26),new THREE.MeshBasicMaterial({color:0x75dcff}));
  scene.add(beacon);beacon.visible=false;
  let session, clips={};
  const clearKeys=()=>{keys.clear();drag=false;};
  const keyDown=e=>{
   if(!KEYS.has(e.code)||!host.contains(document.activeElement))return;
   e.preventDefault();
   keys.add(e.code);
   if(!e.repeat&&e.code==='KeyF')session?.interact();
   if(!e.repeat&&e.code==='KeyC')session?.toggleCrouch();
   if(!e.repeat&&e.code==='KeyJ')session?.attack?.(yaw,false);
   if(!e.repeat&&e.code==='KeyK')session?.attack?.(yaw,true);
   if(!e.repeat&&e.code==='KeyR')session?.retry?.();
  };
  const keyUp=e=>keys.delete(e.code);
  const pointerDown=e=>{if(e.button!==0&&e.button!==2)return;host.focus();drag=true;dragged=false;previousX=e.clientX;host.setPointerCapture?.(e.pointerId);};
  const pointerMove=e=>{if(drag){const dx=e.clientX-previousX;if(Math.abs(dx)>2)dragged=true;yaw-=dx*.006;previousX=e.clientX;}};
  const pointerUp=e=>{if(drag&&!dragged&&e.button===0)session?.attack?.(yaw,false);drag=false;};
  const context=e=>e.preventDefault();
  const resize=()=>{if(!renderer)return;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
  const fail=error=>{if(!disposed){cancelAnimationFrame(frame);onStatus({error:String(error?.message||error),loading:false});}};
  function animate(now){
   if(disposed)return;
   try{
    const dt=Math.min(.05,Math.max(0,(now-(lastTime||now))/1000));lastTime=now;
    if(keys.has('ArrowLeft'))yaw+=dt*2.1;
    if(keys.has('ArrowRight'))yaw-=dt*2.1;
    const v=session.view();
    const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
    const side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const moving=!!(f||side), norm=Math.max(1,Math.hypot(f,side));
    const sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const speed=v.mode==='bike'?(sprint?19:11):v.crouched?2.0:sprint?6:3.4;
    const dx=(Math.sin(yaw)*f+Math.cos(yaw)*side)*speed*dt/norm;
    const dy=(Math.cos(yaw)*f-Math.sin(yaw)*side)*speed*dt/norm;
    session.tick(dt,dx,dy,keys.has('KeyG'));
    const state=session.view(), [x,y,z]=state.position;
    player.position.set(x,z,-y);
    if(state.cinematic?.type==='aircraft')yaw=Math.PI;
    if(state.cinematic?.type==='escape'){
     const tx=x-v.position[0],ty=y-v.position[1];if(Math.hypot(tx,ty)>.01)yaw=Math.atan2(tx,ty);
    }
    if(state.attackPulse>0||state.guarding)player.rotation.y=Math.atan2(Math.sin(yaw),-Math.cos(yaw));
    else if(moving)player.rotation.y=Math.atan2(dx,-dy);
    player.scale.y=state.crouched?.76:1;
    if(state.mode==='bike'){env.bike.position.set(x,z+.28,-y);if(moving)env.bike.rotation.y=Math.atan2(dy,dx);player.position.y=z+.55;}
    if(sword)sword.group.visible=state.stage?.id==='combat';
    const next=(state.attackPulse>0?clips.strike:state.guarding?clips.guard:null)||clips[moving?(sprint?'run':'walk'):'idle']||clips.idle;
    if(mixer&&next&&next!==action){action?.fadeOut(.12);next.reset().fadeIn(.12).play();action=next;}
    const disguised=!!(state.world?.disguised&&state.phase==='infiltration'&&uniform);
    if(uniform)uniform.visible=disguised;if(model)model.visible=!disguised;fallback.visible=!disguised&&!model;
    if(!disguised)mixer?.update(dt);
    if(disguised){const n=uniformClips[moving?(sprint?'run':'walk'):'idle']||uniformClips.idle;if(n&&n!==uniformAction){uniformAction?.fadeOut(.12);n.reset().fadeIn(.12).play();uniformAction=n;}uniformMixer?.update(dt);}
    const eye=state.mode==='bike'?1.7:state.crouched?1.05:1.55;
    target.set(x,z+eye,-y);
    const dist=state.mode==='bike'?5.4:state.crouched?.12:3.4;
    let actual=.08;
    for(let d=.15;d<=dist;d+=.15){
     const cx=x-Math.sin(yaw)*d, cy=y-Math.cos(yaw)*d, cz=z+eye+d*.13;
     if(!session.traversal.clearAt([cx,cy,cz-.14],CAMERA_PROFILE))break;
     actual=d;
    }
    cameraPos.set(x-Math.sin(yaw)*actual,z+eye+actual*.13,-y+Math.cos(yaw)*actual);
    camera.position.copy(cameraPos);
    camera.lookAt(target.x+Math.sin(yaw)*2,target.y-.06,target.z-Math.cos(yaw)*2);
    player.visible=actual>.8;
    beacon.visible=!!state.guide&&!state.cinematic&&!state.complete;
    if(beacon.visible){const [gx,gy,gz]=state.guide;beacon.position.set(gx,gz+1.05,-gy);beacon.rotation.y+=dt*2;}
    actors?.sync(state,camera,dt);
    renderer.render(scene,camera);
    if(now-lastHud>100){lastHud=now;const objective=state.guide;const heading=objective?Math.atan2(objective[0]-x,objective[1]-y):yaw;onView({...state,bearing:Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))*180/Math.PI});}
    frame=requestAnimationFrame(animate);
   }catch(error){fail(error);}
  }
  async function start(){
   try{
    const selected=createSceneRenderer('duelist-adventure',{gameplay:true,antialias:true,powerPreference:'high-performance'});
    renderer=selected.renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    renderer.shadowMap.enabled=false;
    renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none';
    host.appendChild(renderer.domElement);
    resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);
    resize();
    offLost=onSceneDeviceLost(renderer,()=>fail(new Error('Graphics device lost. Restart the preview.')));
    await selected.ready;
    if(disposed)return;
    env=buildFadedOnesEnvironment(THREE);scene.add(env.root);
    scene.add(new THREE.HemisphereLight(0xb6d8ff,0x637080,1.5),new THREE.AmbientLight(0xaab9d3,.65));
    const sun=new THREE.DirectionalLight(0xbad4ff,1.1);sun.position.set(-50,80,30);scene.add(sun);
    session=mode==='story'?createStorySession(env):createSoloPreview(env,mode);
    if(mode==='story')actors=createStoryActors(scene);
    onView(session.view());onStatus({loading:false,modelPending:true});
    frame=requestAnimationFrame(animate);
    loadFighterBody(readPrefs().fighter).then(({model:body,clips:bodyClips})=>{
     if(disposed)return;
     model=body;player.remove(fallback);player.add(model);
     mixer=new THREE.AnimationMixer(model);for(const [name,clip] of Object.entries(bodyClips))if(clip)clips[name]=mixer.clipAction(clip);
     if(mode==='story'){
      try{
       const baked=bakeDuelMoves(model,['swordLight1','guard']);
       const list=baked.clips;
       const strike=Array.isArray(list)?list.find(c=>c.name==='swordLight1'):list?.swordLight1;
       const guard=Array.isArray(list)?list.find(c=>c.name==='guard'):list?.guard;
       if(strike){clips.strike=mixer.clipAction(strike);clips.strike.setLoop(THREE.LoopOnce,1);clips.strike.clampWhenFinished=true;}
       if(guard)clips.guard=mixer.clipAction(guard);
       sword=createCrystalSword();if(!attachToHand(sword,baked.handBone,baked.grip))sword.group.visible=false;
       sword.group.visible=false;
      }catch(error){console.warn('[Faded Ones] combat visual unavailable',error);}
     }
     onStatus({loading:false,modelPending:false});
    }).catch(()=>{if(!disposed)onStatus({loading:false,modelFallback:true});});
    if(mode==='story')loadFighterBody(readPrefs().fighter).then(({model:body,clips:bodyClips})=>{
     if(disposed)return;dressGuard(body,KITS.gunner);uniform=body;uniform.visible=false;player.add(body);uniformMixer=new THREE.AnimationMixer(body);
     for(const [name,clip] of Object.entries(bodyClips))if(clip)uniformClips[name]=uniformMixer.clipAction(clip);
    }).catch(()=>{});
   }catch(error){fail(error);}
  }
  host.addEventListener('pointerdown',pointerDown);
  host.addEventListener('pointermove',pointerMove);
  host.addEventListener('pointerup',pointerUp);
  host.addEventListener('pointercancel',clearKeys);
  host.addEventListener('contextmenu',context);
  host.addEventListener('blur',clearKeys);
  window.addEventListener('keydown',keyDown);
  window.addEventListener('keyup',keyUp);
  window.addEventListener('blur',clearKeys);
  start();
  return ()=>{
   disposed=true;cancelAnimationFrame(frame);offLost();resizeObserver?.disconnect();
   window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',clearKeys);
   host.removeEventListener('pointerdown',pointerDown);host.removeEventListener('pointermove',pointerMove);host.removeEventListener('pointerup',pointerUp);host.removeEventListener('pointercancel',clearKeys);host.removeEventListener('contextmenu',context);host.removeEventListener('blur',clearKeys);
   mixer?.stopAllAction();if(model)mixer?.uncacheRoot(model);uniformMixer?.stopAllAction();if(uniform)uniformMixer?.uncacheRoot(uniform);
   actors?.dispose();env?.dispose();fallback.geometry.dispose();fallback.material.dispose();beacon.geometry.dispose();beacon.material.dispose();
   if(sword){sword.dispose?.();sword.group.removeFromParent();}
   if(renderer){renderer.domElement.remove();destroySceneRenderer(renderer);}
  };
 },[mode,onView,onStatus]);
 return <div ref={mount} tabIndex={0} aria-label="3D playable preview; click to focus controls" style={{position:'absolute',inset:0,outline:'none'}}/>;
}
export default function FadedOnesSoloPreview(){
 const [mode,setMode]=useState('story'),[revision,setRevision]=useState(0),[view,setView]=useState(null),[status,setStatus]=useState({loading:true});
 const launch=next=>{setView(null);setStatus({loading:true});setMode(next);setRevision(n=>n+1);};
 const s=view?.stage;
 return <main style={{position:'fixed',inset:0,background:'#101b30',fontFamily:'system-ui',color:'#fff',zIndex:10}}>
  <SoloScene key={revision} mode={mode} onView={setView} onStatus={setStatus}/>
  <header style={{position:'absolute',top:12,left:12,right:12,display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',pointerEvents:'auto'}}>
   <Link to="/duelist-next" style={button}>Return to Duelist</Link>
   <button style={button} onClick={()=>launch('story')}>Story campaign</button>
   <button style={button} onClick={()=>launch('bike')}>Motorcycle test</button>
   <button style={button} onClick={()=>launch(mode)}>Restart</button>
  </header>
  <section style={{...panel,position:'absolute',top:72,left:12,maxWidth:360,pointerEvents:'none'}} aria-live="polite">
   <strong>The Faded Ones · Solo campaign development build</strong>
   <p>{mode==='bike'?'Separate motorcycle test':view?.phase==='infiltration'?'Chapter I — Infiltration':'Chapter II — Extraction'}</p>
   {mode==='story'&&view&&<><p>HP {Math.ceil(view.health??100)}/100 · {view.sample?'Codefen recovered':'Sample pending'}</p><div style={{height:6,background:'#263548'}}><div style={{height:6,width:(view.health??100)+'%',background:'#74ce9d'}}/></div>{view.stage?.id==='combat'&&<p>Hostiles remaining: {view.enemies} · J/left click: strike · K: ranged · G: guard</p>}{view.suspicion>0&&<p>Detection: {Math.round(view.suspicion*100)}% · Stay crouched</p>}</>}
   {status.loading?<p>Loading the 3D map…</p>:status.error?<p>Could not start: {status.error}</p>:view?.failed?<p>Commander down. Press R to retry the encounter.</p>:view?.complete?<p>{mode==='story'?'Operation complete — local development campaign. No account rewards awarded.':'Motorcycle test complete.'}</p>:s?<><p>Objective {view.index+1}/{view.total}: {s.title}</p><p>{Math.round(view.distance)} m · {Math.abs(view.bearing||0)<15?'Ahead':(view.bearing||0)>0?'Turn right':'Turn left'}</p>{(view.canInteract||view.dialogue)&&<p>Press F to continue / interact</p>}{s.id==='elevator'&&<p>Crouch to enter the secondary duct.</p>}{view.crouched&&<p>Crouched</p>}</>:null}
   {view?.cinematic&&<p>{view.cinematic.type==='escape'?'Escaping the office…':view.cinematic.type==='download'?'Downloading intelligence…':'Friendly aircraft engaging hostile craft…'}</p>}
   {status.modelPending&&<small>Loading your fighter…</small>}{status.modelFallback&&<small>Fighter asset unavailable; temporary capsule shown.</small>}
  </section>
  {view?.dialogue&&<div style={{...panel,position:'absolute',bottom:70,left:'15%',right:'15%',textAlign:'center',pointerEvents:'none'}}>{view.dialogue} {view.dialogueMore?' · F to continue':''}</div>}
  <div style={{...panel,position:'absolute',bottom:12,left:12,right:12,pointerEvents:'none'}}>Click scene to focus · WASD move · Arrow keys or mouse drag turn · Shift sprint · C crouch · F interact · J / left click strike · K ranged · G guard · R retry</div>
 </main>;
}
