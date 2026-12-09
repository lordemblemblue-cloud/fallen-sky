import * as THREE from 'three';
import {resolveRemoteAppearance} from './network/remoteAppearance.mjs';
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
 const clips=model.animations||[];
 const idleClip=clips.find(c=>/^idle$/i.test(c.name))||clips.find(c=>/stand|idle/i.test(c.name))||new THREE.AnimationClip('remoteIdle',1,[]);
 const runClip=clips.find(c=>/^run$/i.test(c.name))||clips.find(c=>/walk|run/i.test(c.name))||idleClip;
 let comboClips={};try{comboClips=bakeRemoteComboClips(model);}catch{}
 return {model,idleClip,runClip,comboClips,swimClips:null,owned:true,dispose:()=>disposeAvatarModel(model)};
}
