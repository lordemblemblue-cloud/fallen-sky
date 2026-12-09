import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../src/components/game3d/spiritual/characterProgressionPreview.js',import.meta.url),'utf8');
function exercise(assert,source){
 const code=source.replace(/^import\s+[^;]+;\r?\n/gm,'').replace(/^export /gm,'');
 let active='a',user='owner',halo={level:23,hidden:false},wings={equippedWing:{id:'attack',level:17},authoredPrismIndex:2},profile={ascended:false,nature:null},preview=null;
 let listeners=new Set(),updates=[],auraUpdates=[],scans=[],disposed=0,unsubscribed=0;
 const data=new Map([
  ['halo_progression_v3::owner::b',JSON.stringify({level:42,hidden:true})],
  ['wings_progression_v1::owner::b',JSON.stringify({equippedPathId:'attack',paths:{attack:{level:35}},authoredPrismIndex:4})],
  ['axe_ascension_v1::owner::b',JSON.stringify({ascended:true,nature:'balanced'})],
  ['halo_progression_v3::other::b',JSON.stringify({level:99})],
 ]);
 const store={getItem:key=>data.get(key)||null};
 const subscribe=fn=>{listeners.add(fn);fn();return()=>{unsubscribed++;listeners.delete(fn);}};
 const pal={neutral:['silver'],balanced:['purple'],destroyer:['red']};
 const deps={getActiveId:()=>active,getStorageUser:()=>user,subscribeCharacterChange:subscribe,getHaloState:()=>halo,subscribeHalo:subscribe,getWingsState:()=>wings,subscribeWings:subscribe,MAX_HALO_LEVEL:200,MAX_WING_LEVEL:200,WING_PATHS:[{id:'attack'}],getAXEAscensionProfile:()=>profile,subscribeAXEAscension:subscribe,getAscensionAuraPreview:()=>preview,subscribePreviewMax:subscribe,createAuthoredSpiritualWearables:()=>({update:(dt,s)=>updates.push(s),dispose:()=>disposed++}),authoredWingAppearance:(h,w)=>({visible:!!w.equippedWing}),AURA_PALETTES:pal,collectAuraSurfaces:()=>['skin'],createMeshAscensionAura:()=>({sync:s=>scans.push(s),update:s=>auraUpdates.push(s),dispose:()=>disposed++}),globalThis:{localStorage:store,window:{addEventListener(){},removeEventListener(){}}}};
 const {readSavedSpiritualAppearance,createCharacterProgressionPreview}=new Function(...Object.keys(deps),code+'\nreturn {readSavedSpiritualAppearance,createCharacterProgressionPreview};')(...Object.values(deps));
 const saved=readSavedSpiritualAppearance('b','owner',store);
 assert.equal(saved.halo.level,42);assert.equal(saved.halo.hidden,true);assert.equal(saved.wings.equippedWing.level,35);assert.equal(saved.wings.authoredPrismIndex,4);assert.equal(saved.ascension.nature,'balanced');
 assert.equal(readSavedSpiritualAppearance('unknown','owner',store).halo.level,0);
 assert.equal(readSavedSpiritualAppearance('b','other',store).halo.level,99);
 const model={updateWorldMatrix(){}};
 const a=createCharacterProgressionPreview({model,scene:{}});a.update(.02);
 assert.equal(updates.at(-1).haloState.level,23);assert.equal(auraUpdates.at(-1).active,false);
 assert.equal(a.framing.wings,true);
 preview='destroyer';listeners.forEach(fn=>fn());a.update(.02);
 assert.equal(auraUpdates.at(-1).active,true);assert.equal(auraUpdates.at(-1).palette,pal.destroyer);assert.deepEqual(scans.at(-1),['skin']);assert.equal(profile.ascended,false);
 const b=createCharacterProgressionPreview({model,scene:{},characterId:'b'});b.update(.02);
 assert.equal(updates.at(-1).haloState.level,42);assert.equal(updates.at(-1).haloState.hidden,true);assert.equal(updates.at(-1).wingState.equippedWing.level,35);assert.equal(auraUpdates.at(-1).palette,pal.balanced);
 assert.equal(b.framing.halo,false);assert.equal(b.framing.wings,true);
 preview=null;halo={level:0,hidden:false};wings={equippedWing:null};listeners.forEach(fn=>fn());a.update(.02);
 assert.equal(updates.at(-1).haloState.level,0);assert.equal(updates.at(-1).wingState.equippedWing,null);assert.equal(auraUpdates.at(-1).active,false);assert.deepEqual(scans.at(-1),[]);
 a.dispose();b.dispose();assert.equal(disposed,4);assert.equal(unsubscribed,10);
 assert.equal(active,'a');assert.equal(data.size,4);
}
test('active and non-active character views show only the correct progression, update and clean up',()=>exercise(assert,source));
