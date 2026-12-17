import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Box, Crosshair, FileUp, Grid3X3, Layers3, RefreshCw } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DEMOS, MAX_MAP_BYTES, describeScene, disposeScene, makeDemo, validateGlb } from './mapModel.mjs';
import PackageInventory from './PackageInventory.jsx';

function Viewport({ entry, onStatus, onStats, viewportApi }) {
  const host = useRef(null);
  useEffect(() => {
    const element = host.current;
    let renderer, controls, observer, root, grid, frame, dead=false;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101c2d');
    const camera = new THREE.PerspectiveCamera(48, 1, 0.01, 100000);
    const light = new THREE.HemisphereLight('#d1efff', '#435168', 2.2);
    const sun = new THREE.DirectionalLight('#fff3dc', 2.6);
    sun.position.set(15,24,10);
    scene.add(light, sun);
    let frameMap = () => {};
    onStats(null); onStatus({ type:'loading', text:'Loading map geometry…' });
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none';
      element.appendChild(renderer.domElement);
      controls=new OrbitControls(camera,renderer.domElement);
      controls.enableDamping=true; controls.dampingFactor=0.12;
      const size = () => {
        const w=Math.max(1,element.clientWidth), h=Math.max(1,element.clientHeight);
        renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();
      };
      observer = new ResizeObserver(size); observer.observe(element); size();
      viewportApi.current={
        fit: () => frameMap(),
        grid: visible => { if (grid) grid.visible=visible; },
        top: () => { if (!root) return; const {bounds,size:extent}=describeScene(root);
          const center=bounds.getCenter(new THREE.Vector3());
          camera.position.copy(center).add(new THREE.Vector3(0,Math.max(extent.length()*1.3,1),0.001));
          controls.target.copy(center); controls.update();
        },
      };
      const animate = () => { if(dead)return; controls.update(); renderer.render(scene,camera); frame=requestAnimationFrame(animate); };
      const show = object => {
        if(dead){disposeScene(object);return;}
        root=object;
        const {bounds,size:extent,meshes,triangles}=describeScene(root);
        const center=bounds.getCenter(new THREE.Vector3()), scale=Math.max(extent.x,extent.y,extent.z,0.1);
        scene.add(root);
        grid=new THREE.GridHelper(scale*2,30,'#5a8e9f','#293a4c');
        grid.position.set(center.x,bounds.min.y-scale*0.005,center.z); scene.add(grid);
        frameMap=()=>{
          const fov=THREE.MathUtils.degToRad(camera.fov);
          const distance=Math.max(scale*1.2,extent.length()/Math.tan(fov/2)*0.65/Math.min(camera.aspect,1));
          camera.near=Math.max(scale/10000,0.001); camera.far=Math.max(scale*100,100);
          camera.position.copy(center).add(new THREE.Vector3(0.9,0.65,1).normalize().multiplyScalar(distance));
          camera.updateProjectionMatrix();
          controls.target.copy(center); controls.maxDistance=Math.max(scale*30,10); controls.update();
        };
        frameMap();
        onStats({ meshes,triangles,dimensions:extent.toArray().map(v=>Number(v.toFixed(2))) });
        onStatus({type:'ready',text:'Map loaded'});
        animate();
      };
      if(entry.kind==='demo') show(makeDemo(entry.variant));
      else {
        const load=async()=>{
          try {
            const bytes=await entry.file.arrayBuffer(); validateGlb(bytes);
            if(dead)return;
            const manager=new THREE.LoadingManager();
            manager.setURLModifier(url => {
              if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw new Error('External map resources are not allowed.');
              return url;
            });
            const gltf=await new GLTFLoader(manager).parseAsync(bytes,'');
            show(gltf.scene);
          } catch(error){
            if(!dead)onStatus({type:'error',text:error.message || 'Unable to load the map.'});
          }
        };
        void load();
      }
      renderer.domElement.addEventListener('webglcontextlost', contextLost);
    } catch(error) { onStatus({type:'error',text:error.message || '3D rendering is unavailable.'}); }
    function contextLost(event){event.preventDefault();cancelAnimationFrame(frame);onStatus({type:'error',text:'Graphics context lost. Reload this map to retry.'});}
    return ()=>{
      dead=true; cancelAnimationFrame(frame); observer?.disconnect(); controls?.dispose();
      disposeScene(root); disposeScene(grid);
      renderer?.domElement.removeEventListener('webglcontextlost',contextLost);
      renderer?.dispose(); renderer?.forceContextLoss(); renderer?.domElement.remove();
      viewportApi.current=null;
    };
  }, [entry, onStats, onStatus, viewportApi]);
  return <div ref={host} className="absolute inset-0" aria-label="Interactive 3D map viewport"/>;
}

const button='inline-flex items-center justify-center gap-2 rounded-md border border-slate-600 bg-slate-900/85 px-3 py-2 text-sm font-medium hover:bg-slate-700 disabled:opacity-40';

export default function MissionMapLab() {
  const [imported,setImported]=useState([]);
  const [selected,setSelected]=useState(DEMOS[0]);
  const [stats,setStats]=useState(null);
  const [status,setStatus]=useState({type:'loading',text:'Opening map…'});
  const [notice,setNotice]=useState('');
  const [grid,setGrid]=useState(true);
  const [revision,setRevision]=useState(0);
  const nextId=useRef(0), picker=useRef(null), viewportApi=useRef(null);
  const loadFiles=async files=>{
    setNotice('');
    const accepted=[], errors=[];
    for(const file of Array.from(files || [])){
      if(!file.name.toLowerCase().endsWith('.glb') || file.size>MAX_MAP_BYTES){errors.push(file.name);continue;}
      try {
        validateGlb(await file.arrayBuffer());
        accepted.push({id:'local-'+(++nextId.current),title:file.name.replace(/\.glb$/i,''),kind:'file',file});
      } catch { errors.push(file.name); }
    }
    if(accepted.length){setImported(prev=>[...prev,...accepted]);setSelected(accepted[0]);setGrid(true);}
    if(errors.length)setNotice('Could not import: '+errors.join(', ')+'. Use self-contained GLB files under 100 MB.');
  };
  const select=map=>{setSelected(map);setGrid(true);};
  const ready=status.type==='ready';
  const maps=[...DEMOS,...imported];
  return <main className="flex min-h-[100dvh] flex-col overflow-hidden bg-[#080f1c] text-slate-100">
    <header className="flex flex-wrap items-center gap-4 border-b border-slate-700/70 px-5 py-4">
      <Link to="/" className={button}><ArrowLeft size={16}/> Games</Link>
      <div className="mr-auto"><h1 className="text-xl font-bold tracking-tight">Mission Map Lab</h1><p className="text-sm text-slate-400">Atom X Eve Games</p></div>
      <input ref={picker} type="file" multiple accept=".glb,model/gltf-binary" className="hidden" onChange={e=>{const files=Array.from(e.target.files || []);e.target.value='';void loadFiles(files);}}/>
      <button type="button" onClick={()=>picker.current?.click()} className="inline-flex items-center gap-2 rounded-md bg-cyan-300 px-4 py-2 font-semibold text-slate-950 hover:bg-cyan-200"><FileUp size={17}/> Import maps</button>
    </header>
    {notice&&<p role="alert" className="px-5 py-3 text-sm text-amber-200">{notice}</p>}
    <div className="flex flex-1 flex-col lg:min-h-[calc(100dvh-81px)] lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-700/70 bg-[#0c1524] p-4 lg:w-72 lg:border-b-0 lg:border-r">
        <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Maps</h2><span className="text-sm text-slate-400">{maps.length}</span></div>
        <div className="max-h-52 space-y-2 overflow-y-auto lg:max-h-[68dvh]">
          {maps.map((map,index)=><button type="button" key={map.id} aria-pressed={selected.id===map.id} onClick={()=>select(map)} className={'flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left '+(selected.id===map.id?'border-cyan-300/70 bg-cyan-950/60':'border-slate-700/60 bg-slate-900 hover:bg-slate-800')}>
            <Box className="shrink-0 text-cyan-300" size={18}/><span className="min-w-0"><span className="block truncate text-sm font-semibold">{map.title}</span><span className="block text-xs text-slate-400">{map.kind==='demo'?'Original test scene':'Imported map'} · {String(index+1).padStart(2,'0')}</span></span>
          </button>)}
        </div>
        <div className="mt-5 border-t border-slate-700/70 pt-4 text-sm text-slate-400">Import your own original, self-contained GLB scenes. Files stay in this browser session and are not uploaded.</div>
        <PackageInventory />
      </aside>
      <section className="relative flex min-h-[460px] flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 px-5 py-3">
          <div><h2 className="font-semibold">{selected.title}</h2><p aria-live="polite" className={'text-xs '+(status.type==='error'?'text-red-300':ready?'text-emerald-300':'text-slate-400')}>{status.text}</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!ready} onClick={()=>viewportApi.current?.fit()}><Crosshair size={15}/> Fit</button>
            <button type="button" className={button} disabled={!ready} onClick={()=>viewportApi.current?.top()}><Layers3 size={15}/> Top</button>
            <button type="button" className={button} disabled={!ready} aria-pressed={grid} onClick={()=>{setGrid(!grid);viewportApi.current?.grid(!grid);}}><Grid3X3 size={15}/> Grid</button>
            <button type="button" className={button} onClick={()=>{setGrid(true);setRevision(v=>v+1);}}><RefreshCw size={15}/> Reload</button>
          </div>
        </div>
        <div className="relative min-h-[350px] flex-1 bg-[#101c2d]">
          <Viewport key={selected.id+':'+revision} entry={selected} onStatus={setStatus} onStats={setStats} viewportApi={viewportApi}/>
          {status.type!=='ready'&&<div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"><div className="rounded-lg border border-slate-600 bg-slate-950/90 px-5 py-4 text-sm">{status.text}</div></div>}
        </div>
        <footer className="flex flex-wrap justify-between gap-3 border-t border-slate-700/60 px-5 py-3 text-xs text-slate-400"><span>Drag to orbit · scroll to zoom · right-drag to pan</span>{stats&&<span>{stats.meshes} meshes · {stats.triangles.toLocaleString('en-US')} triangles · {stats.dimensions.join(' × ')} units</span>}</footer>
      </section>
    </div>
  </main>;
}
