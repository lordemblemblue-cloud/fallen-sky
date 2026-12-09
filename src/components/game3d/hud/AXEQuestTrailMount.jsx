import { useEffect } from 'react';
import { getPlayerPosition } from '../playerPositionStore';
import { getActiveCharacter } from '../characterStore';
import { getQuestState, subscribeQuests } from '../useQuestStore';
import {verifiedQuestbookSession172} from '../axe/quests/AXEVerifiedQuestbookRuntime172';
import { getQuestNavigationTarget,getMapScale } from './worldMapData';
import {getNavigation,openNavigation,clipTrail,reachedMarker,clearNavigation,finishPartyMarker} from './questNavigationState.mjs';
import {getPartyNavigation,subscribePartyNavigation,startPartyNavigation} from './partyNavigation.js';
import {createFableQuestTrail} from './fableQuestTrail.mjs';

export default function AXEQuestTrailMount({region='wolfveil',enabled=true}){
 useEffect(()=>{
  if(!enabled)return;
  let scene,trail,frame,disposed=false,last=0,lastRoute=-Infinity,party=[],palette='gold';
  const fromVerified=s=>s.enabled?(s.status==='verified'?s.view.questState:null):getQuestState();
  let quests=fromVerified(verifiedQuestbookSession172.getSnapshot());
  const unsub=subscribeQuests(s=>{if(!verifiedQuestbookSession172.enabled)quests=s;});
  const unsubV=verifiedQuestbookSession172.subscribe(s=>{quests=fromVerified(s);});
  const stopParty=startPartyNavigation();
  const unsubP=subscribePartyNavigation(p=>{party=p;});
  party=getPartyNavigation();
  function update(t){
   if(disposed)return;frame=requestAnimationFrame(update);
   const dt=last?Math.min(.05,(t-last)/1000):.016;last=t;
   const next=window.__gw3dScene,renderer=window.__gw3dRenderer;
   if(next!==scene){trail?.dispose();scene=next;trail=scene?createFableQuestTrail(scene,{webgpu:!!renderer?.isWebGPURenderer}):null;lastRoute=-Infinity;}
   if(!trail)return;
   openNavigation(getActiveCharacter()?.id);
   const p=window.__localPlayerPos||getPlayerPosition();
   if(![p?.x,p?.y,p?.z].every(Number.isFinite)||window.__axeServiceModeOpen||window.__axeWorldMapOpen){trail.hide();lastRoute=-Infinity;return;}
   if(t-lastRoute>=120){
    lastRoute=t;
    const mapId=getMapScale(region,p).map?.id||region;
    const n=getNavigation();
    if(reachedMarker(n.marker,p,region,mapId))clearNavigation();
    for(const m of party)if(reachedMarker(m,p,region,mapId))finishPartyMarker(m.id);
    const current=getNavigation(),own=current.marker?.region===region&&current.marker?.mapId===mapId?current.marker:null;
    const shared=party.find(m=>m.region===region&&m.mapId===mapId&&!current.arrived.includes(m.id));
    const quest=quests?getQuestNavigationTarget(region,quests,p):null;
    const target=own||shared||quest;palette=own?(current.color==='ice'?'astral':'ice'):shared?(current.color==='emerald'?'astral':'emerald'):current.color;
    // The real scene floor sampler, not the demonstration's rolling meadow.
    const ground=window.__fallenSkyNavigationGround;
    if(!target||target.live===false||typeof ground!=='function'){trail.hide();return;}
    trail.setRoute(clipTrail(p,target,ground));
   }
   trail.update(dt,window.__gw3dCamera,palette);
  }
  frame=requestAnimationFrame(update);
  return()=>{disposed=true;cancelAnimationFrame(frame);unsub();unsubV();unsubP();stopParty();trail?.dispose();};
 },[region,enabled]);
 return null;
}
