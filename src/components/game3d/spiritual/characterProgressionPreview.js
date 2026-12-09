import { getActiveId, getStorageUser, subscribeCharacterChange } from '../characterStorage';
import { getHaloState, subscribeHalo } from '../progression/haloStore';
import { getWingsState, subscribeWings } from '../progression/wingsStore';
import { MAX_HALO_LEVEL } from '../progression/haloData';
import { MAX_WING_LEVEL, WING_PATHS } from '../progression/wingsData';
import { getAXEAscensionProfile, subscribeAXEAscension } from '../axe/progression/AXEAscensionStore';
import { getAscensionAuraPreview, subscribePreviewMax } from '../progression/previewMaxMode';
import { createAuthoredSpiritualWearables, authoredWingAppearance } from './authoredSpiritualWearables.mjs';
import { AURA_PALETTES, collectAuraSurfaces, createMeshAscensionAura } from '../axe/equipment/AXEMeshAscensionAura';

// Roster browsing must never activate a character or borrow another slot's effects.
export function readSavedSpiritualAppearance(characterId, user, storage, {haloCap=MAX_HALO_LEVEL,wingCap=MAX_WING_LEVEL,wingIds=WING_PATHS.map(w=>w.id)}={}) {
  const read=key=>{
    if(!characterId||!user)return {};
    try{return JSON.parse(storage?.getItem(key+'::'+user+'::'+characterId)||'null')||{};}catch{return {};}
  };
  const clamp=(value,cap)=>Math.min(cap,Math.max(0,Math.floor(Number(value)||0)));
  const halo=read('halo_progression_v3'),wings=read('wings_progression_v1'),ascension=read('axe_ascension_v1');
  const id=wingIds.includes(wings.equippedPathId)?wings.equippedPathId:null;
  const nature=Object.hasOwn(AURA_PALETTES,ascension.nature)?ascension.nature:null;
  return {
    halo:{level:clamp(halo.level,haloCap),hidden:!!halo.hidden,lowEffects:!!halo.lowEffects},
    wings:{equippedWing:id?{id,level:clamp(wings.paths?.[id]?.level,wingCap)}:null,authoredPrismIndex:wings.authoredPrismIndex},
    ascension:{ascended:!!ascension.ascended,nature}, previewPath:null,
  };
}

// Same authored effect factories as the world, mounted after the preview model
// loads. This owns presentation only, not the progression or inventory stores.
export function createCharacterProgressionPreview({model,scene,characterId=null,bodyHeight=1.72}={}) {
  const wearable=createAuthoredSpiritualWearables({model,scene,bodyHeight});
  const aura=createMeshAscensionAura();
  let elapsed=0,nextRead=0,nextScan=0,dirty=true,snapshot=null,failed=false,disposed=false;
  const change=()=>{dirty=true;nextScan=0;};
  const unsub=[subscribeHalo(change),subscribeWings(change),subscribeAXEAscension(change),subscribePreviewMax(change),subscribeCharacterChange(change)];
  globalThis.window?.addEventListener('storage',change);
  function read(){
    const id=characterId??getActiveId();
    if(id===getActiveId())return {halo:getHaloState(),wings:getWingsState(),ascension:getAXEAscensionProfile(),previewPath:getAscensionAuraPreview()};
    let storage;try{storage=globalThis.localStorage;}catch{}
    return readSavedSpiritualAppearance(id,getStorageUser(),storage);
  }
  return {
    get framing(){return snapshot?{halo:Boolean(Number(snapshot.halo.level)>0&&(!snapshot.halo.hidden||snapshot.halo.previewActive)),wings:authoredWingAppearance(snapshot.halo,snapshot.wings).visible}:null;},
    update(delta,{selectedWing=null}={}){
      if(disposed||failed)return;
      try{
        elapsed+=Math.max(0,Math.min(.1,Number(delta)||0));
        if(dirty||elapsed>=nextRead){snapshot=read();dirty=false;nextRead=elapsed+.5;}
        if(!snapshot)return;
        model.updateWorldMatrix(true,true);
        wearable.update(delta,{haloState:snapshot.halo,wingState:snapshot.wings,selectedWing,flightMode:'glide'});
        const active=!!snapshot.ascension.ascended||snapshot.previewPath!==null;
        const nature=snapshot.previewPath??snapshot.ascension.nature;
        if(elapsed>=nextScan){aura.sync(active?collectAuraSurfaces(model):[]);nextScan=elapsed+.5;}
        aura.update({time:elapsed,active,rank:active?4:0,characterAscended:active,palette:AURA_PALETTES[nature]||AURA_PALETTES.neutral});
      }catch(error){failed=true;wearable.dispose();aura.dispose();console.warn('[Fallen Sky] progression preview visual failure',error);}
    },
    dispose(){if(disposed)return;disposed=true;unsub.forEach(fn=>fn?.());globalThis.window?.removeEventListener('storage',change);if(!failed){wearable.dispose();aura.dispose();}},
  };
}
