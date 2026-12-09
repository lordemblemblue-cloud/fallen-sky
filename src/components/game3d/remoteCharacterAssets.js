import * as THREE from 'three';
import {resolveRemoteAppearance} from './network/remoteAppearance.mjs';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils';
import {nativePlayerAnimationClips} from './player/playerNativeAnimationClips.js';
import {createPlayerMovementFallbackClips} from './player/playerMovementFallbackClips.js';
import {withUprightStanding} from './player/uprightStandingClip.js';
import {bakeRemoteComboClips} from './weapons/remoteWeaponCombos.js';
// Resolve only manifest-backed layers. Never load a URL or arbitrary asset supplied by another player.
export async function loadCharacterAssets(descriptor){
 const appearance=resolveRemoteAppearance(descriptor);if(!appearance)throw Error('Missing character descriptor');
 const [{loadAvatarModel,disposeAvatarModel},{loadBuiltinLayers}]=await Promise.all([
  import('../onboarding/avatarAssetRuntime'),import('../onboarding/creatorBuiltinLayers')
 ]);
 const chosen=appearance.selected_assets||{};
 const manifests=await Promise.all(['hair','tattoo','armor'].map(kind=>loadBuiltinLayers(kind,{equippedIds:Object.values(chosen)}).catch(()=>({female:[],male:[]}))));
 appearance.customization_assets=manifests.flatMap(m=>m[appearance.gender]||[]).filter(a=>chosen[a.slot]===a.id&&a.rig_id===appearance.creator_body);
 appearance.selected_assets=Object.fromEntries(appearance.customization_assets.map(a=>[a.slot,a.id]));
 // String model URL is intentionally not used for the fused bodies: the same creator pipeline must apply.
 const model=await loadAvatarModel(appearance,1.7,appearance.model_url,{reportWorldStatus:false});
 const actionClips={...createPlayerMovementFallbackClips(model),...withUprightStanding(model,nativePlayerAnimationClips(model))};
 const clips=model.animations||[];
 const idleClip=actionClips.idle||clips.find(c=>/^idle$/i.test(c.name))||clips.find(c=>/stand|idle/i.test(c.name))||new THREE.AnimationClip('remoteIdle',1,[]);
 const runClip=actionClips.run||actionClips.walk||clips.find(c=>/^run$/i.test(c.name))||clips.find(c=>/walk|run/i.test(c.name))||idleClip;
 let comboClips={};try{comboClips=bakeRemoteComboClips(model);}catch{}
 // Retarget on a separate, unanimated rig so loading packs cannot disturb a live peer's pose.
 const rest=SkeletonUtils.clone(model);let disposed=false;
 const authored=async(onClips=()=>{})=>{
  const [{loadUploadedAnimationMontage},{loadMobilityClipPack},{MOBILITY_PACK_SLOTS},{loadWeaponClipPack},{loadUnrealComboSegments},{loadPackRunCycles}]=await Promise.all([
   import('./player/uploadedAnimationMontage.mjs'),import('./player/mobilityClipPack.mjs'),import('./player/playerAnimationLibrary.jsx'),import('./weapons/weaponClipPack.mjs'),import('./weapons/unrealComboSegments.mjs'),import('./player/packRunCycles.mjs')
  ]);
  // Some pack builders temporarily pose their input rig; separate clones avoid concurrent mutation.
  const clips={},priorities={};
  const receive=(entries,priority)=>{
   if(disposed)return;
   const changed={};
   for(const [key,clip] of Object.entries(entries||{})){
    if(!clip||priority<(priorities[key]||0))continue;
    priorities[key]=priority;clips[key]=changed[key]=clip;
   }
   if(Object.keys(changed).length)onClips(changed);
  };
  await Promise.all([
   loadMobilityClipPack(SkeletonUtils.clone(rest)).then(m=>receive(Object.fromEntries(Object.entries(MOBILITY_PACK_SLOTS).filter(([name])=>m[name]).map(([name,key])=>[key,m[name]])),1)),
   loadUploadedAnimationMontage(SkeletonUtils.clone(rest)).then(m=>receive(m,2)),
   loadWeaponClipPack(SkeletonUtils.clone(rest)).then(m=>receive(m,3)),
   loadUnrealComboSegments(SkeletonUtils.clone(rest)).then(m=>receive(m,4)),
   loadPackRunCycles(SkeletonUtils.clone(rest)).then(m=>receive(m,4))
  ].map(p=>p.catch(()=>{})));
  return clips;
 };
 return {model,idleClip,runClip,actionClips:{...actionClips,...comboClips,idle:idleClip,run:runClip},comboClips,loadAuthored:authored,swimClips:null,owned:true,dispose:()=>{disposed=true;disposeAvatarModel(model);}};
}
