// Completed authored Seraphic asset; preserve existing character fit and equipment lifecycle.
import * as THREE from 'three';
import { getEquippedAXEItems, subscribeAXEEquipmentInventory } from './AXEEquipmentInventoryStore';
import { projectCapeBehindSpheres, appendCapeSphereSpan, stepCapeMotion, capeShoulderAnchorY } from './seraphicCapeCollision.mjs';
import { buildCompletedSeraphicCape } from './seraphicCompletedAsset.js';
const CAPE_ID = 'axe_cape_seraphic_beta';
const norm = name => String(name || '').toLowerCase().replace(/^mixamorig[:_]?/,'').replace(/[^a-z0-9]/g,'');
const chestNames = ['upperchest','ccbasespine02','spine2','spine02','chest','spine3','spine03','spine1','spine01'];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function createCapeRuntime({model}={}) {
 if(!model)return {update(){},dispose(){}};
 let disposed=false, visual=null, elapsed=0, equipped=false;
 const bones=new Map();
 model.traverse(n=>{if(n.isBone&&!n.userData?.creatorLayerBone)bones.set(norm(n.name),n);});
 const chest=chestNames.map(n=>bones.get(n)).find(Boolean);
 const findBone=(...names)=>names.map(n=>bones.get(n)).find(Boolean);
 const head=findBone('head','ccbasehead','biphead','bip001head','head01');
 const hips=findBone('hips','pelvis','ccbasehip','ccbasepelvis','bip001pelvis');
 const mid=findBone('spine','spine1','spine01','ccbasespine01','waist');
 const neck=findBone('neck','neck1','ccbasenecktwist01','ccbaseneck','bip001neck');
 const spans=[];
 const addSpan=(a,b,r)=>{if(a&&b)spans.push({a,b,r,pa:new THREE.Vector3(),pb:new THREE.Vector3()});};
 addSpan(hips,mid||chest,.155);
 addSpan(mid||hips,chest,.175);
 addSpan(chest,neck||head,.145);
 addSpan(neck,head,.105);
 const shoulders=[];
 for(const [side,short] of [['left','l'],['right','r']]){
   const limb=(...names)=>findBone(...names);
   const shoulder=limb(side+'shoulder',short+'clavicle','ccbase'+short+'clavicle');
   const upper=limb(side+'arm',side+'upperarm',short+'upperarm','ccbase'+short+'upperarm','bip001'+short+'upperarm');
   const elbow=limb(side+'forearm',short+'forearm','ccbase'+short+'forearm','bip001'+short+'forearm');
   const hand=limb(side+'hand',short+'hand','ccbase'+short+'hand','bip001'+short+'hand');
   const thigh=limb(side+'upleg',side+'thigh',short+'thigh','ccbase'+short+'thigh','bip001'+short+'thigh');
   const shin=limb(side+'leg',side+'calf',short+'calf','ccbase'+short+'calf','bip001'+short+'calf');
   const foot=limb(side+'foot',short+'foot','ccbase'+short+'foot','bip001'+short+'foot');
   shoulders.push(upper||shoulder);
   addSpan(chest,upper||shoulder,.105);
   addSpan(upper,elbow,.085);addSpan(elbow,hand,.065);
   addSpan(hips,thigh,.115);addSpan(thigh,shin,.105);addSpan(shin,foot,.075);
 }
 // Use avatar shoulder width to adapt the proxy envelope to the current rig.
 const fitA=new THREE.Vector3(),fitB=new THREE.Vector3();
 const bodyRatio=shoulders.every(Boolean)?clamp(shoulders[0].getWorldPosition(fitA).distanceTo(shoulders[1].getWorldPosition(fitB))/.36,.75,1.45):1;
 // Retain shoulder joints for live attachment.
 const collisionSpheres=new Float32Array(256*4);
 const capeInverse=new THREE.Matrix4();
 const capeUnits={x:.22,y:.25,z:.22};
 let sphereCount=0;
 function refreshCollision(g){
   g.updateWorldMatrix(true,false);
   capeInverse.copy(g.matrixWorld).invert();
   sphereCount=0;
   const localize=(bone,v)=>bone.getWorldPosition(v).applyMatrix4(capeInverse);
   for(const span of spans){
     const a=localize(span.a,span.pa),bb=localize(span.b,span.pb);
     sphereCount=appendCapeSphereSpan(collisionSpheres,sphereCount,
       a.x*capeUnits.x,a.y*capeUnits.y,a.z*capeUnits.z,
       bb.x*capeUnits.x,bb.y*capeUnits.y,bb.z*capeUnits.z,
       (span.r+.025)*bodyRatio);
   }
   // A conservative torso envelope remains when a reduced or nonstandard rig
   // lacks the relevant joints. These proxies have no rendered geometry.
   if(!chest||!hips){
     sphereCount=appendCapeSphereSpan(collisionSpheres,sphereCount,
       0,-.12,.055,0,-.52,.055,.195*bodyRatio);
   }
 }
 const position=new THREE.Vector3(), headPosition=new THREE.Vector3(), scale=new THREE.Vector3();
 const priorPosition=new THREE.Vector3(), currentPosition=new THREE.Vector3();
 const anchorA=new THREE.Vector3(),anchorB=new THREE.Vector3(),neckLocal=new THREE.Vector3();
 const localMotion=new THREE.Vector3(),priorForward=new THREE.Vector3(),currentForward=new THREE.Vector3(),localForward=new THREE.Vector3();
 const motionQ=new THREE.Quaternion(),inverseMotionQ=new THREE.Quaternion();
 const motion={x:0,y:0,z:0,turn:0};
 let hasPrior=false, smoothedSpeed=0;
 const meshToCape=new THREE.Matrix4(), invTransform=new THREE.Matrix4(), blend=new THREE.Matrix4();
 const vertex=new THREE.Vector3(), posed=new THREE.Vector3();
 const boneTransforms=Array.from({length:21},()=>new THREE.Matrix4());
 function projectPoint(point,padding=0){
   point.z=projectCapeBehindSpheres(point.x*capeUnits.x,point.y*capeUnits.y,
     point.z*capeUnits.z,collisionSpheres,sphereCount,padding)/capeUnits.z;
 }
 // Solve in the posed cape frame; inverse skin transform writes the correction
 // back into the authored mesh's pre-skin vertices, rather than skinning twice.
 function constrainCloth(mesh){
   const p=mesh.geometry.attributes.position;
   meshToCape.multiplyMatrices(capeInverse,mesh.matrixWorld);
   if(mesh.isSkinnedMesh){
     const ids=mesh.geometry.attributes.skinIndex.array, weights=mesh.geometry.attributes.skinWeight.array;
     for(let j=0;j<mesh.skeleton.bones.length;j++){
       boneTransforms[j].copy(meshToCape).multiply(mesh.bindMatrixInverse)
         .multiply(mesh.skeleton.bones[j].matrixWorld)
         .multiply(mesh.skeleton.boneInverses[j]).multiply(mesh.bindMatrix);
     }
     for(let i=0;i<p.count;i++){
       const elements=blend.elements;elements.fill(0);
       for(let j=0;j<4;j++){
         const w=weights[i*4+j];if(!w)continue;
         const m=boneTransforms[ids[i*4+j]].elements;
         for(let k=0;k<16;k++)elements[k]+=m[k]*w;
       }
       vertex.fromBufferAttribute(p,i);
       posed.copy(vertex).applyMatrix4(blend);
       const priorZ=posed.z;projectPoint(posed);
       if(posed.z<priorZ-1e-6 && Math.abs(blend.determinant())>1e-9){
         vertex.copy(posed).applyMatrix4(invTransform.copy(blend).invert());
         p.setXYZ(i,vertex.x,vertex.y,vertex.z);
       }
     }
   }else{
     invTransform.copy(meshToCape).invert();
     for(let i=0;i<p.count;i++){
       posed.fromBufferAttribute(p,i).applyMatrix4(meshToCape);
       const priorZ=posed.z;projectPoint(posed);
       if(posed.z<priorZ-1e-6){
         posed.applyMatrix4(invTransform);p.setXYZ(i,posed.x,posed.y,posed.z);
       }
     }
   }
   p.needsUpdate=true;mesh.geometry.computeVertexNormals();
 }
 function constrainOrbs(){
   for(const orb of visual.orbs){
     orb.holder.getWorldPosition(posed).applyMatrix4(capeInverse);
     const priorZ=posed.z;
     projectPoint(posed,orb.radius*Math.max(capeUnits.x,capeUnits.y,capeUnits.z)*1.9);
     if(posed.z<priorZ-1e-6){
       posed.applyMatrix4(visual.group.matrixWorld);
       orb.holder.parent.worldToLocal(posed);
       orb.holder.position.copy(posed);
     }
   }
 }
 const rootQ=new THREE.Quaternion(), chestQ=new THREE.Quaternion(), restQ=new THREE.Quaternion();
 if(chest){model.getWorldQuaternion(rootQ);chest.getWorldQuaternion(chestQ);restQ.copy(rootQ.invert().multiply(chestQ)).invert();}
 const refresh=()=>{
   equipped=getEquippedAXEItems().some(i=>i.slot==='cape'&&i.appearance?.assetId===CAPE_ID);
   if(!equipped&&visual){visual.dispose();visual=null;hasPrior=false;smoothedSpeed=0;stepCapeMotion(motion,0,0,0,0,0,true);}
 };
 const off=subscribeAXEEquipmentInventory(refresh);
 try{refresh();}catch(error){off?.();throw error;}
 return {
   update(delta){
     if(disposed||!equipped)return;
     if(!visual){
       visual=buildCompletedSeraphicCape();visual.group.name='AXE_Seraphic_Beta_Cape';
       visual.group.userData.cosmetic=true;model.add(visual.group,visual.halo);
     }
     // Scale from meters to the current model's native units, including Low detail.
     model.getWorldScale(scale);
     const sx=Math.max(.00001,Math.abs(scale.x)),sy=Math.max(.00001,Math.abs(scale.y)),sz=Math.max(.00001,Math.abs(scale.z));
     const g=visual.group;
     g.scale.set(.22/sx,.25/sy,.22/sz);
     if(chest){
       chest.getWorldPosition(position);model.worldToLocal(position);g.position.copy(position);
       model.getWorldQuaternion(rootQ);chest.getWorldQuaternion(chestQ);
       g.quaternion.copy(rootQ.invert().multiply(chestQ).multiply(restQ));
     }
     else g.position.set(0,1.4/sy,0);
     // Shoulder collar starts at the upper chest. The mantle lies behind the torso,
     // close to the back, with the front clasps wrapping forward.
     if(shoulders.every(Boolean)){
       model.worldToLocal(shoulders[0].getWorldPosition(anchorA));
       model.worldToLocal(shoulders[1].getWorldPosition(anchorB));
       g.position.copy(anchorA).add(anchorB).multiplyScalar(.5);
       if(neck){
         model.worldToLocal(neck.getWorldPosition(neckLocal));
         g.position.x=neckLocal.x;g.position.z=neckLocal.z;
       }
       g.position.y=capeShoulderAnchorY(g.position.y*sy,neck?neckLocal.y*sy:NaN)/sy;
     }else if(neck){
       model.worldToLocal(neck.getWorldPosition(neckLocal));
       g.position.copy(neckLocal);g.position.y-=.035/sy;
     }else g.position.y+=.22/sy;
     g.position.z-=.025/sz;
     const dt=Math.max(0,Math.min(.1,Number(delta)||0));
     elapsed+=dt;
     // The cape relic's winged halo is cosmetic, independent of progression.
     // Head-relative placement leaves a gap above the separate progression halo.
     const h=visual.halo;
     h.scale.set(.18/sx,.18/sy,.18/sz);
     if(head){head.getWorldPosition(headPosition);model.worldToLocal(headPosition);h.position.copy(headPosition);}
     else h.position.set(0,1.65/sy,0);
     h.position.y+=(.66+Math.sin(elapsed*1.75+1.1)*.025)/sy;
     h.position.z-=.10/sz;
     model.getWorldPosition(currentPosition);
     model.getWorldQuaternion(motionQ);
     inverseMotionQ.copy(motionQ).invert();
     currentForward.set(0,0,1).applyQuaternion(motionQ);
     const distance=hasPrior?priorPosition.distanceTo(currentPosition):0;
     const reset=!hasPrior||distance>=2;
     if(dt>0&&!reset){
       localMotion.copy(currentPosition).sub(priorPosition).applyQuaternion(inverseMotionQ).divideScalar(dt);
       localForward.copy(priorForward).applyQuaternion(inverseMotionQ);
       stepCapeMotion(motion,dt,localMotion.x,localMotion.y,localMotion.z,-Math.atan2(localForward.x,localForward.z)/dt);
     }else if(reset)stepCapeMotion(motion,dt,0,0,0,0,true);
     smoothedSpeed=Math.hypot(motion.x,motion.z);
     priorPosition.copy(currentPosition);priorForward.copy(currentForward);hasPrior=true;
     visual.animate(dt,elapsed,{speed:smoothedSpeed,flight:smoothedSpeed>8,motion});
     // Update bone matrices AND SkinnedMesh.bindMatrixInverse before collision.
     g.updateWorldMatrix(true,false);g.updateMatrixWorld(true);
     // Recompute the invisible bone-driven sphere envelope after the current
     // skeletal pose, on every rendered frame (not the 30 Hz wind cadence).
     refreshCollision(g);
     for(const mesh of visual.cloth)constrainCloth(mesh);
     constrainOrbs();

   },
   dispose(){if(disposed)return;disposed=true;off?.();visual?.dispose();visual=null;}
 };
}

// A cosmetic failure must not stop avatar setup or the world animation loop.
// Do not change the equipment record or retry a broken visual every frame.
// A fresh avatar/scene creates a fresh runtime.
export function createAXESeraphicCapeRuntime(options={}){
 let runtime=null,failed=false,disposed=false;
 const report=(error,phase)=>{
   failed=true;
   console.error('[Fallen Sky] Seraphic cape visual failed; gameplay remains enabled',phase,error);
   try{runtime?.dispose();}catch(cleanupError){console.warn('[Fallen Sky] Cape cleanup failed',cleanupError);}
   runtime=null;
   try{globalThis.window?.dispatchEvent(new CustomEvent('game3dOptionalVisualError',{
     detail:{feature:'seraphicCape',phase,message:String(error?.message||error)}
   }));}catch{/* diagnostics must never throw into gameplay */}
 };
 try{runtime=createCapeRuntime(options);}catch(error){report(error,'initialize');}
 return {
   update(delta){
     if(failed||disposed)return;
     try{runtime?.update(delta);}catch(error){report(error,'update');}
   },
   dispose(){
     if(disposed)return;
     disposed=true;
     try{runtime?.dispose();}catch(error){report(error,'dispose');}
     runtime=null;
   }
 };
}
