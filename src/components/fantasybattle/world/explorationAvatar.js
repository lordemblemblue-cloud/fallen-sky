import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CELESTIAL_ASSETS} from './celestialAssets.mjs';
import {disposeResources} from '../core/resourceCleanup.mjs';

// Use the exact owner-uploaded New Game asset. No substitute character on failure.
function disposeModel(model){
 const resources=[];
 model.traverse(o=>{if(o.geometry)resources.push(o.geometry);if(o.skeleton?.boneTexture)resources.push(o.skeleton.boneTexture);for(const m of [].concat(o.material||[])){resources.push(m);for(const v of Object.values(m))if(v?.isTexture)resources.push(v);}});
 disposeResources(resources);
}
export function makeExplorationAvatar(tint=0xffffff){
 const root=new THREE.Group(),facing=new THREE.Group(),pose=new THREE.Group(),fit=new THREE.Group();
 root.name='FantasyBattle_ExplorationAvatar';root.userData.exportExclude=true;
 root.add(facing);facing.add(pose);pose.add(fit);
 const colors=new Map();let canceled=false,currentTint=tint;
 root.userData.cancelLoad=()=>{canceled=true;};
 root.userData.setAppearance=value=>{currentTint=value;const color=new THREE.Color(value);for(const [material,original] of colors)material.color.copy(original).multiply(color);};
 const ready=new GLTFLoader().loadAsync(CELESTIAL_ASSETS.character.url).then(gltf=>{
  const model=gltf.scene;
  if(canceled){disposeModel(model);return false;}
  try{
   model.updateMatrixWorld(true);
   const bone=n=>model.getObjectByName('mixamorig:'+n)?.getWorldPosition(new THREE.Vector3());
   const head=bone('Head'),neck=bone('Neck'),left=bone('LeftArm'),right=bone('RightArm');
   const front=head&&neck&&left&&right?left.clone().sub(right).cross(head.clone().sub(neck)):new THREE.Vector3(0,0,1);
   front.y=0;if(front.lengthSq()<1e-6)front.set(0,0,1);front.normalize();
   model.rotateY(-Math.atan2(front.x,front.z));model.updateMatrixWorld(true);
   const bounds=new THREE.Box3().setFromObject(model,true),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
   if(bounds.isEmpty()||!Number.isFinite(size.length())||size.y<=0)throw Error('Invalid celestial character bounds.');
   const scale=1.7/size.y;fit.scale.setScalar(scale);fit.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
   model.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;if(o.isMesh){o.castShadow=true;for(const m of [].concat(o.material||[]))if(m.color&&!colors.has(m))colors.set(m,m.color.clone());}});
   fit.add(model);root.userData.setAppearance(currentTint);return true;
  }catch(error){model.removeFromParent();disposeModel(model);throw error;}
 });
 // The world awaits the real model before announcing restoration; attach a rejection
 // observer for standalone viewer switches that cancel the pending request.
 ready.catch(()=>{});root.userData.ready=ready;
 // The supplied asset has no authored clips. These are deliberately limited
 // presentation transforms, not claimed as finished skeletal animations.
 root.userData.applyPose=s=>{facing.rotation.y=s.heading;pose.rotation.x=s.pose.lean;pose.position.y=s.mode==='fly'?Math.max(0,s.pose.hipY):s.pose.hipY;};
 return root;
}
