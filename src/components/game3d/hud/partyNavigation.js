import {callGameServer} from '../social/socialServer';
import {partyStore} from '../social/socialStores';
import {navigationPoint} from './questNavigationState.mjs';
let points=[],listeners=new Set(),generation=0;
const emit=next=>{points=next;for(const fn of listeners)fn(points);};
export const getPartyNavigation=()=>points;
export function subscribePartyNavigation(fn){listeners.add(fn);fn(points);return()=>listeners.delete(fn);}
const room=()=>window.__game3dWorldPresence?.status==='connected'?window.__game3dWorldPresence.roomId:null;
let context='';
export function startPartyNavigation(){
 let closed=false,busy=false;
 const refresh=async()=>{
  const id=room(),party=partyStore.get().partyId,ctx=id&&party?id+':'+party:'';
  if(ctx!==context){context=ctx;generation++;emit([]);}
  if(!ctx||closed||busy)return;
  const seq=generation;busy=true;
  try{const result=await callGameServer('fallenSkyPartyNavigation','list',{roomId:id});
   if(!closed&&generation===seq&&room()===id&&partyStore.get().partyId===party)emit((result.markers||[]).filter(p=>p.expiresAt>Date.now()).map(navigationPoint).filter(Boolean));
  }catch{if(!closed&&generation===seq)emit([]);}
  finally{busy=false;}
 };
 const unsub=partyStore.subscribe(refresh);
 window.addEventListener('game3dWorldPresence',refresh);
 const timer=setInterval(refresh,3000);void refresh();
 return()=>{closed=true;generation++;context='';emit([]);unsub();clearInterval(timer);window.removeEventListener('game3dWorldPresence',refresh);};
}
export async function sharePartyNavigation(point){
 const roomId=room();if(!roomId||!partyStore.get().partyId)throw Error('Join an online party first.');
 const p=navigationPoint(point);if(!p)throw Error('Invalid waypoint');
 return callGameServer('fallenSkyPartyNavigation','share',{roomId,point:p});
}
