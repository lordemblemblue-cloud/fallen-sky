import { useRef, useState } from 'react';
import { Archive, ChevronDown } from 'lucide-react';
import { inspectMapPackage } from './packageInventory.mjs';

export default function PackageInventory() {
  const picker=useRef(null);
  const [archives,setArchives]=useState([]);
  const [errors,setErrors]=useState([]);
  const [busy,setBusy]=useState(false);
  const choose=async files=>{
    setBusy(true);
    const found=[], failed=[];
    for (const file of files) {
      try { found.push(await inspectMapPackage(file)); }
      catch(error) { failed.push(file.name+': '+error.message); }
    }
    setArchives(found); setErrors(failed); setBusy(false);
  };
  return <section className="mt-5 border-t border-slate-700/70 pt-4">
    <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Archive size={16}/> Local map packages</div>
    <input type="file" accept=".pk3,.zip" multiple ref={picker} className="hidden" onChange={event=>{const files=Array.from(event.target.files || []);event.target.value='';void choose(files);}}/>
    <button type="button" disabled={busy} onClick={()=>picker.current?.click()} className="w-full rounded-md border border-slate-600 px-3 py-2 text-sm hover:bg-slate-700 disabled:opacity-50">{busy?'Indexing…':'Select PK3 / ZIP files'}</button>
    <p className="mt-2 text-xs text-slate-400">Read-only filename inventory, not map rendering. No archive contents are extracted or uploaded.</p>
    {archives.length>0&&<p className="mt-3 text-sm text-cyan-200" role="status">{archives.reduce((n,a)=>n+a.maps.length,0)} map entries across {archives.length} packages</p>}
    {errors.length>0&&<ul role="alert" className="mt-2 space-y-1 text-xs text-amber-200">{errors.map((error,index)=><li key={index}>{error}</li>)}</ul>}
    <div className="mt-2 max-h-72 space-y-2 overflow-auto">{archives.map((archive,index)=><details key={archive.name+index} className="rounded border border-slate-700 p-2">
      <summary className="flex cursor-pointer items-center gap-1 text-xs"><ChevronDown size={12}/><span className="min-w-0 flex-1 truncate" title={archive.name}>{archive.name}</span><span className="text-slate-400">{archive.maps.length}</span></summary>
      <ul className="mt-2 space-y-1 text-xs text-slate-300">{archive.maps.map((map,i)=><li key={map.path+i} className="break-all border-t border-slate-800 pt-1">{map.path}</li>)}</ul>
    </details>)}</div>
    {archives.length>0&&<button className="mt-2 text-xs text-slate-400 underline" onClick={()=>{setArchives([]);setErrors([]);}}>Clear inventory</button>}
  </section>;
}
