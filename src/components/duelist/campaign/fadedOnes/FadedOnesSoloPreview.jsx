import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import * as THREE from 'three';
import { createSceneRenderer, destroySceneRenderer, onSceneDeviceLost } from '../../../../lib/webgpuSceneRenderer.js';
import { loadFighterBody } from '../../client/assets.mjs';
import { readPrefs } from '../../client/prefs.mjs';
import { buildFadedOnesEnvironment } from './environment.mjs';
import { createSoloPreview } from './soloPreview.mjs';

const CAMERA_PROFILE = {radius:.14,height:.28,maxStep:0,maxDrop:0};
const KEYS = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF','KeyC','ShiftLeft','ShiftRight']);
const panel={background:'rgba(8,21,36,.92)',border:'1px solid #52677a',borderRadius:8,padding:12,color:'#eef5ff'};
const button={background:'#183e65',border:'1px solid #7395b8',borderRadius:5,padding:'8px 14px',color:'#fff',cursor:'pointer'};

function SoloScene({mode,onView,onStatus}){
 const mount=useRef(null);
 useEffect(()=>{
  const host=mount.current;
  let disposed=false, frame=0, renderer, env, mixer, model, offLost=()=>{}, resizeObserver;
  const keys=new Set();
  let yaw=mode==='bike'?Math.PI/2:0, drag=false, previousX=0, lastTime=0, lastHud=0, action=null;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x101b30);
  scene.fog=new THREE.FogExp2(0x101b30,.006);
  const camera=new THREE.PerspectiveCamera(66,1,.07,650);
  const player=new THREE.Group();scene.add(player);
  const fallback=new THREE.Mesh(new THREE.CapsuleGeometry(.29,1.12,4,8),new THREE.MeshStandardMaterial({color:0x93c5fd}));
  fallback.position.y=.85;player.add(fallback);
  const target=new THREE.Vector3(), cameraPos=new THREE.Vector3();
  let session, clips={};
  const clearKeys=()=>{keys.clear();drag=false;};
  const keyDown=e=>{
   if(!KEYS.has(e.code)||!host.contains(document.activeElement))return;
   e.preventDefault();
   keys.add(e.code);
   if(!e.repeat&&e.code==='KeyF')session?.interact();
   if(!e.repeat&&e.code==='KeyC')session?.toggleCrouch();
  };
  const keyUp=e=>keys.delete(e.code);
  const pointerDown=e=>{if(e.button!==0&&e.button!==2)return;host.focus();drag=true;previousX=e.clientX;host.setPointerCapture?.(e.pointerId);};
  const pointerMove=e=>{if(drag){yaw-=(e.clientX-previousX)*.006;previousX=e.clientX;}};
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
    const speed=mode==='bike'?(sprint?19:11):v.crouched?2.0:sprint?6:3.4;
    const dx=(Math.sin(yaw)*f+Math.cos(yaw)*side)*speed*dt/norm;
    const dy=(Math.cos(yaw)*f-Math.sin(yaw)*side)*speed*dt/norm;
    session.tick(dt,dx,dy);
    const state=session.view(), [x,y,z]=state.position;
    player.position.set(x,z,-y);
    if(moving)player.rotation.y=Math.atan2(dx,-dy);
    player.scale.y=state.crouched?.76:1;
    if(mode==='bike'){env.bike.position.set(x,z+.28,-y);if(moving)env.bike.rotation.y=Math.atan2(dy,dx);player.position.y=z+.55;}
    const next=clips[moving?(sprint?'run':'walk'):'idle']||clips.idle;
    if(mixer&&next&&next!==action){action?.fadeOut(.12);next.reset().fadeIn(.12).play();action=next;}
    mixer?.update(dt);
    const eye=mode==='bike'?1.7:state.crouched?1.05:1.55;
    target.set(x,z+eye,-y);
    const dist=mode==='bike'?5.4:state.crouched?.12:3.4;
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
    session=createSoloPreview(env,mode);
    onView(session.view());onStatus({loading:false,modelPending:true});
    frame=requestAnimationFrame(animate);
    loadFighterBody(readPrefs().fighter).then(({model:body,clips:bodyClips})=>{
     if(disposed)return;
     model=body;player.remove(fallback);player.add(model);
     mixer=new THREE.AnimationMixer(model);for(const [name,clip] of Object.entries(bodyClips))if(clip)clips[name]=mixer.clipAction(clip);
     onStatus({loading:false,modelPending:false});
    }).catch(()=>{if(!disposed)onStatus({loading:false,modelFallback:true});});
   }catch(error){fail(error);}
  }
  host.addEventListener('pointerdown',pointerDown);
  host.addEventListener('pointermove',pointerMove);
  host.addEventListener('pointerup',clearKeys);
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
   host.removeEventListener('pointerdown',pointerDown);host.removeEventListener('pointermove',pointerMove);host.removeEventListener('pointerup',clearKeys);host.removeEventListener('pointercancel',clearKeys);host.removeEventListener('contextmenu',context);host.removeEventListener('blur',clearKeys);
   mixer?.stopAllAction();if(model)mixer?.uncacheRoot(model);
   env?.dispose();fallback.geometry.dispose();fallback.material.dispose();
   if(renderer){renderer.domElement.remove();destroySceneRenderer(renderer);}
  };
 },[mode,onView,onStatus]);
 return <div ref={mount} tabIndex={0} aria-label="3D playable preview; click to focus controls" style={{position:'absolute',inset:0,outline:'none'}}/>;
}
export default function FadedOnesSoloPreview(){
 const [mode,setMode]=useState('infiltration'),[revision,setRevision]=useState(0),[view,setView]=useState(null),[status,setStatus]=useState({loading:true});
 const launch=next=>{setView(null);setStatus({loading:true});setMode(next);setRevision(n=>n+1);};
 const s=view?.stage;
 return <main style={{position:'fixed',inset:0,background:'#101b30',fontFamily:'system-ui',color:'#fff',zIndex:10}}>
  <SoloScene key={revision} mode={mode} onView={setView} onStatus={setStatus}/>
  <header style={{position:'absolute',top:12,left:12,right:12,display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',pointerEvents:'auto'}}>
   <Link to="/duelist-next" style={button}>Return to Duelist</Link>
   <button style={button} onClick={()=>launch('infiltration')}>Infiltration</button>
   <button style={button} onClick={()=>launch('bike')}>Motorcycle test</button>
   <button style={button} onClick={()=>launch(mode)}>Restart</button>
  </header>
  <section style={{...panel,position:'absolute',top:72,left:12,maxWidth:360,pointerEvents:'none'}} aria-live="polite">
   <strong>The Faded Ones · Solo development preview</strong>
   <p>{mode==='bike'?'Separate vehicle test — not the extraction mission':'Infiltration traversal — not the full campaign'}</p>
   {status.loading?<p>Loading the 3D map…</p>:status.error?<p>Could not start: {status.error}</p>:view?.complete?<p>Preview objectives complete. Full story combat and cinematics are not implemented.</p>:s?<><p>Objective {view.index+1}/{view.total}: {s.title}</p><p>{Math.round(view.distance)} m · {Math.abs(view.bearing||0)<15?'Ahead':(view.bearing||0)>0?'Turn right':'Turn left'}</p>{view.canInteract&&<p>Press F to interact</p>}{s.id==='elevator'&&<p>Crouch to enter the secondary duct.</p>}{view.crouched&&<p>Crouched</p>}</>:null}
   {status.modelPending&&<small>Loading your fighter…</small>}{status.modelFallback&&<small>Fighter asset unavailable; temporary capsule shown.</small>}
  </section>
  <div style={{...panel,position:'absolute',bottom:12,left:12,right:12,pointerEvents:'none'}}>Click scene to focus · WASD move · Left/right arrows or mouse drag turn · Shift sprint · C crouch · F interact</div>
 </main>;
}
