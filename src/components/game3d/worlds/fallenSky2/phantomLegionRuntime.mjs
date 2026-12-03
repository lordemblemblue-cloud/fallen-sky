import {createPhantomLegionVisual,PHANTOM_LEGION_MODES} from './phantomLegionVisual.mjs';

// Sites are explicit world-space anchors supplied by the map owner. A scripted
// apparition never joins the NPC/enemy registries. Only the existing story
// controller may acknowledge that its real NPCs have spawned and script ended.
export function createPhantomLegionRuntime(parent,{sites=[],loadRadius=80,unloadRadius=105,visualFactory=createPhantomLegionVisual}={}){
  if(!parent?.add||!(loadRadius>0)||!(unloadRadius>loadRadius))throw new TypeError('Invalid Phantom Legion runtime settings');
  const records=new Map();
  for(const site of sites){
    if(typeof site.id!=='string'||!site.id||records.has(site.id)||![site.x,site.y,site.z].every(Number.isFinite))throw new TypeError('Invalid Phantom Legion site');
    records.set(site.id,{site:{...site},visual:null,mode:'idle',spawned:false,finished:false});
  }
  let disposed=false;
  const retire=r=>{r.visual?.dispose();r.visual=null;};
  const completed=r=>r.spawned&&r.finished;
  return {
    updateFocus(position){
      if(disposed||![position?.x,position?.y,position?.z].every(Number.isFinite))return;
      for(const r of records.values()){
        const {x,y,z,theme,yaw}=r.site;
        const distance=Math.hypot(position.x-x,position.y-y,position.z-z);
        if(completed(r)||distance>unloadRadius){retire(r);continue;}
        if(!r.visual&&distance<=loadRadius){
          const visual=visualFactory({theme});
          visual.group.position.set(x,y,z);
          visual.group.rotation.y=Number.isFinite(yaw)?yaw:0;
          parent.add(visual.group);r.visual=visual;
        }
      }
    },
    update(dt){if(!disposed)for(const r of records.values())r.visual?.update(dt,r.mode);},
    setMode(id,mode){
      const r=records.get(id);
      if(disposed||!r||completed(r)||!PHANTOM_LEGION_MODES.includes(mode))return false;
      r.mode=mode;return true;
    },
    // Call only after real NPC spawn success, not after requesting the spawn.
    acknowledgeNpcSpawn(id){
      const r=records.get(id);if(disposed||!r)return false;
      r.spawned=true;if(completed(r))retire(r);return true;
    },
    acknowledgeScriptFinished(id){
      const r=records.get(id);if(disposed||!r)return false;
      r.finished=true;if(completed(r))retire(r);return true;
    },
    getStatus(id){
      const r=records.get(id);return r?{loaded:!!r.visual,mode:r.mode,npcSpawned:r.spawned,scriptFinished:r.finished,completed:completed(r),targetable:false,invulnerable:true}:null;
    },
    dispose(){if(disposed)return;disposed=true;for(const r of records.values())retire(r);records.clear();}
  };
}
