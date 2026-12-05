import {AvatarCustomizationRuntime} from './customizationRuntime';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js';
import {companionModel,applyCompanionAppearance} from './genesisAssets';
import {creatorBody} from './avatarCustomization';
import {characterBodyBounds,rigFamilyUrls} from '@/lib/characterModelOverrides';
import {lightBodySources,loadLightWorldBody} from '@/lib/worldBodySources.mjs';
const customizations=new WeakMap();

/**
 * The GitHub-to-Base44 migration initially copied Game 3D code without the
 * large private GLB files in public/models/characters. The existing hosted
 * platform bodies can keep a character visible while the exact files are
 * transferred. Never replace a successfully loaded authored local body.
 */
const MALE_HOSTED_BODY = 'https://base44.app/api/apps/6876751a602125f45f1861b9/files/mp/public/6876751a602125f45f1861b9/d646be928_Getsuga_Tensho_Character.glb';
const FEMALE_HOSTED_BODY = 'https://base44.app/api/apps/6876751a602125f45f1861b9/files/mp/public/6876751a602125f45f1861b9/96bb872db_Artemis_Character.glb';
const missingBodyWarnings = new Set();

function legacyBodyFallback(url) {
 const path = String(url || '').split(/[?#]/)[0];
 if (!path.startsWith('/models/characters/') &&
     !path.startsWith('https://base44.app/api/apps/6876751a602125f45f1861b9/files/')) return null;
 const name = path.split('/').pop();
 // Fused Eve/Adam bodies have no hosted substitute: substituting Getsuga or
 // Artemis made a failed Eve/Adam load look like the wrong character, so they
 // report the real error instead.
 const male = new Set([
  'Getsuga_Tensho_Character_v2.glb', 'Getsuga_Tensho_Character_v3.glb',
  'Getsuga_Tensho_Character_v5.glb', 'd646be928_Getsuga_Tensho_Character.glb',
 ]);
 const female = new Set([
  'Artemis_Character_v2.glb', 'Artemis_Character_v3.glb',
  'Artemis_Character_v5.glb', '96bb872db_Artemis_Character.glb',
 ]);
 if (male.has(name)) return MALE_HOSTED_BODY;
 if (female.has(name)) return FEMALE_HOSTED_BODY;
 return null;
}

async function loadWithHostedFallback(url) {
 try {
  const asset = String(url).split(/[?#]/)[0].toLowerCase().endsWith('.fbx')
    ? await new FBXLoader().loadAsync(url)
    : await new GLTFLoader().loadAsync(url);
  return {asset, usedFallback:false};
 } catch (primaryError) {
  const hosted = legacyBodyFallback(url);
  if (!hosted) throw primaryError;
  try {
   // The default Three.js LoadingManager rewrites the hosted URL back to the
   // missing local v5 body. A fresh manager bypasses that global redirect.
   const asset = await new GLTFLoader(new THREE.LoadingManager()).loadAsync(hosted);
   if (!missingBodyWarnings.has(url)) {
    missingBodyWarnings.add(url);
    console.warn('[Game 3D] Local character GLB is unavailable; using the older hosted body until the original asset is imported.', url, primaryError);
   }
   return {asset, usedFallback:true};
  } catch (fallbackError) {
   throw new Error('Character model missing: the local 3D file and its hosted fallback could not load. Restore public/models/characters assets.', {cause:fallbackError});
  }
 }
}

// Fused Eve/Adam creator bodies are painted and recoloured by the creator
// runtime. Do NOT run them through applyCompanionAppearance: that older
// platform-avatar pass adds a second colour/style shader (including saturation,
// posterisation and global material tints) which the creator preview does not
// apply. It can make the same saved complexion bright orange/red in Game 3D.
//
// Keep the world-only scale controls without rewriting those skin materials.
export function applyFusedWorldProportions(model, appearance={}) {
 if(!model?.scale || !model?.userData)return;
 const base=model.userData.game3dFusedBaseScale ||
   (model.userData.game3dFusedBaseScale=model.scale.clone());
 const clamp=THREE.MathUtils.clamp;
 const number=(value,fallback)=>value == null || value === '' || !Number.isFinite(Number(value)) ? fallback : Number(value);
 const width=number(appearance.body_proportions?.width,1);
 const depth=number(appearance.body_proportions?.depth,1);
 const height=number(appearance.height_scale,1);
 model.scale.set(
   base.x*clamp(width,.88,1.12),
   base.y*clamp(height,.84,1.18),
   base.z*clamp(depth,.90,1.10),
 );
}

export async function loadAvatarModel(config={},height=1.8,game3dModelUrl=null){
 // The shared platform model stays canonical. Game 3D can explicitly request
 // only the allowlisted fused body matching this character's saved selection.
 const localBody=typeof config==='string'?null:creatorBody(config);
 // The body's own file, the low-poly twin (Graphics Low) and the Knight costume body:
 // all on the same rig with the same clips (lib/characterModelDetail.mjs).
 const allowedWorldUrls=localBody?rigFamilyUrls(localBody.gender):[];
 const fusedWorldBody=Boolean(allowedWorldUrls.includes(game3dModelUrl) && typeof config!=='string');
 const url=typeof config==='string'?config:fusedWorldBody?game3dModelUrl:companionModel(config);
 // An approved light GLB has identical local and hosted copies. Loading the
 // hosted copy still uses the fused customization path and the logical URL.
 const sources=fusedWorldBody?lightBodySources(url):null;
 const {asset, usedFallback}=sources
   ? {asset:await loadLightWorldBody(sources,localBody.rig_id,
       source=>new GLTFLoader().loadAsync(source),disposeAvatarModel),usedFallback:false}
   : await loadWithHostedFallback(url);
 const model=asset.scene||asset;model.animations=asset.animations||[];
 // glTF animation extras (clip speed, events) and the file's rig id; GLTFLoader keeps neither on its own.
 const json=asset.parser?.json;if(json){model.animations.forEach((clip,i)=>{const extras=json.animations?.[i]?.extras;if(extras&&typeof extras==='object')clip.userData={...clip.userData,...extras};});const rigId=json.extras?.rigId;if(typeof rigId==='string'){model.userData.rigId=rigId;model.userData.fusedCharacter=/^fused-/.test(rigId);}}
 let box=characterBodyBounds(model);
 model.scale.multiplyScalar(height/(box.max.y-box.min.y||1));box=characterBodyBounds(model);const center=box.getCenter(new THREE.Vector3());model.position.set(-center.x,-box.min.y,-center.z);
 model.traverse(n=>{if(n.isSkinnedMesh)n.frustumCulled=false;});
 // The in-world fused body must match the creator-stage pigment pipeline.
 // Shared platform avatars still use their original styling path.
 const previewFused=typeof config==='string' && /^\/models\/characters\/fused\/(Female|Male)_Fused_v[12](?:_low)?\.glb$/.test(config);
 const appearance=typeof config==='string'?{}:config;
 model.userData.game3dFusedCreatorBody=(fusedWorldBody||previewFused) && !usedFallback;
 if(usedFallback) model.userData.game3dLegacyCharacterFallback = true;
 if(model.userData.game3dFusedCreatorBody)applyFusedWorldProportions(model,appearance);
 else applyCompanionAppearance(model,appearance);
 // Small preview cards may still request the fused GLB by URL. Infer the
 // body identity from that approved filename rather than defaulting Eve to
 // male, which rejects every female skinned armor layer.
 const previewGender=previewFused?(String(config).includes('/Female_Fused_')?'female':'male'):null;
 const resolvedGender=appearance.gender||localBody?.gender||previewGender||
   (/female/i.test(String(model.userData.rigId||''))?'female':'male');
 const customization=new AvatarCustomizationRuntime(model,{
   gender:resolvedGender,rigId:localBody?.rig_id||model.userData.rigId,
   onState:state=>{
     // Only the playable actor dispatches this event. Independent character
     // preview canvases must not overwrite the world's armor status.
     if(typeof game3dModelUrl==='string'&&typeof window!=='undefined')
       window.dispatchEvent(new CustomEvent('game3dArmorRenderStatus',{
         detail:{loading:!!state?.loading,error:state?.error||''},
       }));
   },
 });
 customizations.set(model,customization);await customization.update(appearance);
 return model;
}
// keepGeometry(geometry): leave that geometry alive (a live mesh may be drawing with its morph texture: see
// game3d/player/sharedMorphGeometry.mjs). Everything else of the model is freed.
export function disposeAvatarModel(model,{keepGeometry=null}={}){customizations.get(model)?.dispose();customizations.delete(model);const textures=new Set(),materials=new Set(),geometries=new Set();model?.traverse(n=>{if(n.geometry)geometries.add(n.geometry);if(n.material)(Array.isArray(n.material)?n.material:[n.material]).forEach(m=>materials.add(m));n.skeleton?.dispose();});for(const m of materials){Object.values(m).forEach(t=>{if(t?.isTexture)textures.add(t);});m.dispose();}textures.forEach(t=>t.dispose());geometries.forEach(g=>{if(!keepGeometry?.(g))g.dispose();});}
export function applyPlayerAppearance(model,appearance){
 if(model?.userData?.game3dFusedCreatorBody)applyFusedWorldProportions(model,appearance);
 else applyCompanionAppearance(model,appearance);
 return customizations.get(model)?.update(appearance);
 }