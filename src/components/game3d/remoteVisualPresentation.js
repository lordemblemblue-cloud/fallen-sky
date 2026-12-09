import {createPlayerWeaponRuntime} from './weapons/playerWeaponRuntime.js';
import {remoteWeaponLoader,remoteComboKind} from './weapons/remoteWeaponCombos.js';
import {createEquippedBowGLBPresentation} from './player/equippedBowGLBPresentation.mjs';
import {createWeaponEnchantVfx} from './enchantVfx/weaponEnchantVfx.js';
import {createAuthoredSpiritualWearables} from './spiritual/authoredSpiritualWearables.mjs';
import {createAXEAscensionVisualRuntime} from './axe/progression/AXEAscensionVisualRuntime.js';
import {createMeshAscensionAura,collectAuraSurfaces,AURA_PALETTES} from './axe/equipment/AXEMeshAscensionAura.js';
import {sanitizeRemoteVisual} from './network/remoteVisualState.mjs';

// Cosmetic replicas use the same local presenters, never subscribe to the
// viewer's progression or equipment stores and never resolve a combat hit.
export function createRemoteVisualPresentation({model,scene,getInk=()=>null,
 createWeapon=createPlayerWeaponRuntime,createTraining=createEquippedBowGLBPresentation,
 createEnchant=createWeaponEnchantVfx,createWearables=createAuthoredSpiritualWearables,
 createAscension=createAXEAscensionVisualRuntime,createAura=createMeshAscensionAura}={}){
 let weapon=null,training=null,enchant=null,wearables=null,ascension=null,bodyAura=null,weaponAura=null;
 let requested=null,loaded=null,token=0,retryAt=0,disposed=false,elapsed=0,auraAt=0;
 let prevAction=null,prevState=null,prevTime=-1,visual=null,ascensionKey='';
 const failed=new Set();
 const safe=(name,fn)=>{if(failed.has(name))return;try{return fn();}catch(e){failed.add(name);console.warn('[remote visual] '+name,e);}};
 const bowItem={instanceId:'remote-training-bow',name:'Training Bow',modelUrl:'/game3d/test-gear/training-bow.glb',masteryWeaponId:'bow',equipped:true};
 function equip(id){
  requested=id;loaded=null;retryAt=elapsed+2;const seq=++token;
  enchant?.update(0,{roots:[],item:null});weapon?.unequip();training?.update({});
  if(!id)return;
  if(id==='training_bow'){
   training ||= createTraining({player:model});loaded=id;return;
  }
  weapon ||= createWeapon({model,scene,loader:remoteWeaponLoader});
  Promise.resolve(id==='daggers'?weapon.equipDaggers():weapon.equip(id)).then(ok=>{if(!disposed&&seq===token&&ok)loaded=id;}).catch(()=>{});
 }
 function update(dt,p,action){
  if(disposed)return;elapsed+=Math.max(0,dt||0);
  const v=sanitizeRemoteVisual(p?.visual);if(!v)return;
  visual=v;
  safe('weapon',()=>{if(v.weapon!==requested||(requested&&loaded!==requested&&elapsed>=retryAt))equip(v.weapon);
   if(requested==='training_bow')training?.update({item:bowItem,state:p.anim,aiming:v.aiming});
   weapon?.update(dt,{state:p.anim,drawing:v.drawing,aiming:v.aiming});});
  const roots=weapon?.getRoots?.()||[];
  const trainingRoot=model.getObjectByName('AXE_Equipped_Training_Bow');if(trainingRoot&&v.weapon==='training_bow')roots.push(trainingRoot);
  safe('enchant',()=>{if(v.enchant>0||enchant){enchant ||= createEnchant({getPercent:item=>item.percent});enchant.update(dt,{roots,item:v.weapon?{id:v.weapon,rarity:v.rarity,percent:v.enchant}:null,kind:v.weapon?.includes('bow')?'bow':'blade'});}});
  safe('ascension',()=>{if(v.ascended||ascension){ascension ||= createAscension({model,subscribeLocal:false});
   const k=[v.ascended,v.cloak,v.hover].join(':');if(k!==ascensionKey){ascensionKey=k;ascension.setState({ascended:v.ascended,cloakVisible:v.cloak,hoverHeight:v.hover});}
   ascension.update(dt);ascension.lateUpdate();}});
  safe('aura',()=>{if(!v.auraActive&&!bodyAura)return;
   bodyAura ||= createAura();weaponAura ||= createAura({weapon:true});
   if(elapsed>=auraAt){auraAt=elapsed+.5;bodyAura.sync(v.auraActive?collectAuraSurfaces(model):[]);weaponAura.sync(v.auraActive?roots.flatMap(r=>collectAuraSurfaces(r,{weapon:true})):[]);}
   const cfg={time:elapsed,active:v.auraActive,rank:4,characterAscended:v.auraActive,palette:AURA_PALETTES[v.auraNature]||AURA_PALETTES.neutral,flow:(({destroyer:.96,defensive:.74,marksman:1.12,balanced:.86,neutral:.80})[v.auraNature]||.80)*1.25};
   bodyAura.update(cfg);weaponAura.update(cfg);});
  safe('wearables',()=>{if(v.halo||v.wing!==null||wearables){wearables ||= createWearables({model,scene});
   wearables.update(dt,{haloState:{level:v.halo,hidden:v.haloHidden},wingState:{equippedWing:v.wing===null?null:{level:v.wing},authoredPrismIndex:v.prism},flightMode:/dash/i.test(p.anim)?'hyper':/run|sprint|fly/i.test(p.anim)?'fast':'glide'});}});
  safe('attack effects',()=>{
   const clip=action?.getClip?.(),time=action?.time,kind=remoteComboKind(p.anim),data=clip?.userData||{};
   if(!kind||!Number.isFinite(time)){prevAction=null;prevState=null;prevTime=-1;return;}
   const last=prevAction!==action||prevState!==p.anim||time<prevTime-.04?-1:prevTime;
   prevAction=action;prevState=p.anim;prevTime=time;
   const ink=getInk(),ctx={actor:model,weaponRuntime:weapon,getComboState:()=>prevAction===action?{state:p.anim,time:action.time,sweep:data.sweep}:null};
   if(Array.isArray(data.sweep)&&last<data.sweep[0]&&time>=data.sweep[0]&&time<=data.sweep[1])ink?.onCue({type:'sweep',kind,state:p.anim},ctx);
   if(kind.startsWith('bow')&&Number.isFinite(data.hit)&&last<data.hit&&time>=data.hit){
    if(loaded===requested&&weapon?.getCurrent()?.cls==='bow')weapon.fireArrow();
    ink?.onCue({type:'hit',kind,state:p.anim},ctx);
   }
  });
 }
 return {update,getWeapon:()=>loaded,dispose(){disposed=true;token++;for(const x of [enchant,bodyAura,weaponAura,wearables,ascension,training,weapon]){try{x?.dispose();}catch{}}}};
}
