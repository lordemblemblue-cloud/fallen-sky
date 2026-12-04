import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createOwnerAtlasRuntime } from '../../worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';
import { createAtlasStormRuntime } from '../../worlds/fallenSkyAtlas/storms/atlasStormRuntime.mjs';
import { createStoryDragonEncounter } from '../../story/threads/storyDragonEncounter.mjs';
import { SIROCCO_DRAGON, SIROCCO_VORTEX, SIROCCO_TOWN } from '../../worlds/fallenSkyAtlas/siroccoCorrection.mjs';

const button={background:'#243747',color:'#fff',border:'1px solid #567184',borderRadius:6,padding:'7px 10px',cursor:'pointer'};
const row={display:'flex',gap:6,flexWrap:'wrap',margin:'8px 0'};
function makeViewer(canvas, original, onState, onError, initialPose){
  // This scene has no character login, save stores, cloud calls or game writes.
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#9ebbd3');
  scene.add(new THREE.HemisphereLight(0xffefdb,0x82715c,2.2));
  const sun=new THREE.DirectionalLight(0xffe1b6,2.5);sun.position.set(500,700,300);scene.add(sun);
  const camera=new THREE.PerspectiveCamera(60,1,.15,4000);
  const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.maxDistance=1400;controls.minDistance=1.5;controls.maxPolarAngle=Math.PI-.05;
  let runtime,weather,dragon,frame=0,disposed=false;
  const overlay=new THREE.Group();scene.add(overlay);
  const keys=new Set();let collision=false,weatherMode='clear',lastReport=0,lastFocus='',elapsed=0,last=performance.now();
  const dragonSite=original?{x:640,z:-300}:SIROCCO_DRAGON;
  const vortexSite=original?{x:645,z:-265}:SIROCCO_VORTEX;
  const center=SIROCCO_TOWN;
  const clearOverlay=()=>{for(const o of [...overlay.children]){overlay.remove(o);o.geometry?.dispose();o.material?.dispose()}};
  const dispose=()=>{if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);clearOverlay();controls.dispose();dragon?.dispose();weather?.dispose();runtime?.dispose();renderer.dispose();renderer.forceContextLoss()};
  const ground=(x,z)=>runtime.groundHeightAt(x,z);
  function setView(view){
    let x=center.x,z=center.z;
    if(view==='dragon')({x,z}=dragonSite);
    if(view==='vortex')({x,z}=vortexSite);
    if(view==='gate'){z+=48;controls.target.set(x,ground(x,z)+2,z-12);camera.position.set(x,ground(x,z)+2.5,z+12)}
    else if(view==='street'){controls.target.set(x,ground(x,z)+2,z-12);camera.position.set(x,ground(x,z)+2.5,z+22)}
    else if(view==='aerial'){controls.target.set(x,ground(x,z),z);camera.position.set(x+110,ground(x,z)+190,z+145)}
    else {controls.target.set(x,ground(x,z)+7,z);camera.position.set(x+36,ground(x,z)+22,z+50)}
    controls.update();
  }
  const down=e=>{if(!['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)||/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target?.tagName))return;e.preventDefault();keys.add(e.code)};
  const up=e=>keys.delete(e.code);const blur=()=>keys.clear();
  const observer=new ResizeObserver(()=>{const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()});
  function rebuildOverlay(){clearOverlay();if(!collision)return;const b=new THREE.Box3();for(const object of runtime.getBlockingColliders()){b.setFromObject(object);if(!b.isEmpty()&&b.distanceToPoint(controls.target)<110)overlay.add(new THREE.Box3Helper(b.clone(),0x41e4ff))}}
  function setWeather(mode){weatherMode=mode;if(mode==='sandstorm')weather.force('sand',{preset:'haboob',phase:'peak'});if(mode==='clear')weather.force('sand',{phase:'calm',into:1});}
  const forward=new THREE.Vector3(),right=new THREE.Vector3(),delta=new THREE.Vector3();
  function tick(now){
    if(disposed)return;
    const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;elapsed+=dt;
    camera.getWorldDirection(forward);forward.y=0;forward.normalize();right.crossVectors(forward,camera.up).normalize();
    delta.set(0,0,0);
    if(keys.has('KeyW')||keys.has('ArrowUp'))delta.add(forward);if(keys.has('KeyS')||keys.has('ArrowDown'))delta.sub(forward);
    if(keys.has('KeyD')||keys.has('ArrowRight'))delta.add(right);if(keys.has('KeyA')||keys.has('ArrowLeft'))delta.sub(right);
    if(keys.has('KeyE'))delta.y++;if(keys.has('KeyQ'))delta.y--;
    if(delta.lengthSq()){delta.normalize().multiplyScalar(dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?65:16));camera.position.add(delta);controls.target.add(delta)}
    controls.update();
    const x=controls.target.x,z=controls.target.z,y=ground(x,z);const focus={x,z,y};
    runtime.updateFocus(focus);
    const k=runtime.loadedChunkIds.join(',');if(collision&&k!==lastFocus)rebuildOverlay();lastFocus=k;
    dragon.update(dt);
    if(weatherMode==='clear'){weather.storms.sand.clock=1;weather.storms.snow.clock=1}
    if(weatherMode==='sandstorm'){weather.storms.sand.clock=Math.max(0,weather.storms.sand.clock-dt);weather.storms.snow.clock=1}
    weather.update(dt,camera,focus);
    renderer.render(scene,camera);
    if(now-lastReport>300){lastReport=now;onState({x:x.toFixed(1),z:z.toFixed(1),y:y.toFixed(2),fps:Math.round(1/Math.max(dt,.001)),draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,weather:weather.state().sand.phase,colliders:runtime.getBlockingColliders().length})}
    frame=requestAnimationFrame(tick);
  }
  try{
    runtime=createOwnerAtlasRuntime(THREE,scene,{document,initialFocus:center,reviewOriginal:original});
    weather=createAtlasStormRuntime(THREE,scene,runtime.world,{document,reviewOriginal:original});
    dragon=createStoryDragonEncounter({THREE,scene,def:{id:'review-sand-dragon',name:'Sand Dragon',palette:'sand'},arenaCenter:dragonSite,sampleGroundY:ground,getPlayer:()=>null,createCanvas:()=>document.createElement('canvas')});
    dragon.showIdle();setView('gate');if(initialPose){camera.position.fromArray(initialPose.camera);controls.target.fromArray(initialPose.target);controls.update()}
    observer.observe(canvas);window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
    frame=requestAnimationFrame(tick);
  }catch(e){dispose();onError(String(e));throw e}
  return {setView,setWeather,setCollision(value){collision=value;rebuildOverlay()},pose(){return{camera:camera.position.toArray(),target:controls.target.toArray()}},capture(){renderer.render(scene,camera);return canvas.toDataURL('image/png')},dispose,vortexSite,dragonSite};
}
export default function LiveAtlasReview(){
  const canvas=useRef(null),viewer=useRef(null),pose=useRef(null);
  const [original,setOriginal]=useState(false),[state,setState]=useState(null),[error,setError]=useState(''),[pinned,setPinned]=useState(null),[weather,setWeather]=useState('clear'),[collision,setCollision]=useState(false);
  useEffect(()=>{setError('');setState(null);let v;try{v=makeViewer(canvas.current,original,setState,setError,pose.current);viewer.current=v;v.setWeather(weather);v.setCollision(collision)}catch(e){setError(String(e))}
    return()=>{v?.dispose();viewer.current=null};
    // Rebuild only when the source variant changes; toggles are imperative.
  },[original]); 
  function switchVersion(){pose.current=viewer.current?.pose();setOriginal(v=>!v)}
  function capture(){try{return viewer.current?.capture()}catch(e){setError(String(e));return null}}
  function download(){const url=capture();if(!url)return;const a=document.createElement('a');a.href=url;a.download='sirocco-'+(original?'original':'candidate')+'.png';a.click()}
  return <main style={{position:'fixed',inset:0,background:'#0b1118',color:'#edf2f7',font:'13px/1.5 system-ui'}}>
    <div style={{position:'absolute',inset:0,display:'flex'}}>
      {pinned&&<figure style={{width:'50%',margin:0,position:'relative',background:'#101923',display:'grid',placeItems:'center'}}><img src={pinned.url} alt="Pinned comparison capture" style={{width:'100%',objectFit:'contain'}}/><figcaption style={{position:'absolute',bottom:8,left:8,background:'#111c',padding:5}}>{pinned.label} · captured frame</figcaption></figure>}
      <canvas key={original ? 'original' : 'candidate'} ref={canvas} style={{width:pinned?'50%':'100%',height:'100%',display:'block',touchAction:'none',minWidth:0}}/>
    </div>
    <aside style={{position:'absolute',top:12,left:12,width:'min(350px,calc(100vw - 24px))',padding:14,border:'1px solid #597286',borderRadius:10,background:'#101a27ee',maxHeight:'calc(100dvh - 24px)',overflow:'auto'}}>
      <div style={{fontSize:11,letterSpacing:2,color:'#a8c7d4'}}>FALLEN SKY · DEVELOPMENT REVIEW</div><h1 style={{fontSize:20,margin:'3px 0'}}>Sirocco Oasis Citadel</h1>
      <p style={{margin:'4px 0',color:'#bbcad5'}}>Actual atlas geometry · read-only · WebGL inspection renderer</p>
      <div style={row}><button style={button} onClick={switchVersion}>{original?'Show corrected candidate':'Show original'}</button><b>{original?'Original':'Candidate'}</b></div>
      <div style={row}>{['gate','street','aerial','dragon','vortex'].map(k=><button key={k} style={button} onClick={()=>viewer.current?.setView(k)}>{k}</button>)}</div>
      <div style={row}><label>Weather <select value={weather} onChange={e=>{setWeather(e.target.value);viewer.current?.setWeather(e.target.value)}}><option value="clear">Clear</option><option value="sandstorm">Sandstorm (test)</option><option value="auto">Natural schedule</option></select></label></div>
      <label><input type="checkbox" checked={collision} onChange={e=>{setCollision(e.target.checked);viewer.current?.setCollision(e.target.checked)}}/> Nearby collision boxes</label>
      <div style={row}><button style={button} onClick={()=>{const url=capture();if(url)setPinned({url,label:original?'Original':'Candidate'})}}>Pin comparison frame</button>{pinned&&<button style={button} onClick={()=>setPinned(null)}>Unpin</button>}<button style={button} onClick={download}>Save PNG</button></div>
      {state?<p>Focus: {state.x}, {state.z} · terrain {state.y} m<br/>{state.fps} fps · {state.draws} draws · {state.triangles.toLocaleString()} triangles<br/>Weather: {state.weather} · nearby colliders: {state.colliders}</p>:<p>Building atlas…</p>}
      {error&&<p role="alert" style={{color:'#ff9d8d'}}>{error}</p>}
      <p style={{color:'#bbcad5'}}>Drag to orbit; right drag to pan; wheel to zoom. WASD flies, Q/E lowers/raises, Shift accelerates. Camera movement is not player collision testing. Dragon is idle patrol only.</p>
      <p style={{color:'#bbcad5'}}>Source updates use development hot reload. No production publish or character progress changes. Original/candidate switch preserves the camera position.</p>
    </aside>
  </main>
}
