import * as THREE from 'three';
import {createAuthoredHalo} from './authoredHalo.mjs';
import {createAuthoredWings} from './authoredWings.mjs';
import {createWingCameraFade} from './wingCameraFade.mjs';
import {getHaloFlightProfile} from '../player/haloWingFlightRules.mjs';

// Exactly the seven authored prisms in their original order. The player's
// existing path and levels remain the sole source of gameplay attributes.
export const AUTHORED_SPIRITUAL_SHADERS_REQUIRE_WEBGL=true;
export const AUTHORED_WING_PRISMS=Object.freeze([
  'Celestial Gold','Radiant Amethyst','Emerald Jade','Solar Crimson',
  'Abyssal Cyan','Seraphic Rose','SMITE Master Prism',
]);
export const normalizeWingPrism=value=>Number.isInteger(value)&&value>=0&&value<AUTHORED_WING_PRISMS.length?value:0;
export function authoredWingFlightMode(mode, {gliding=false,lifting=false}={}) {
  if(mode==='dash')return 'hyper';
  if(mode==='boost'||lifting)return 'fast';
  if(mode==='walk')return 'slow';
  if(mode==='glide'||gliding)return 'glide';
  return 'glide';
}
export function authoredWingAppearance(halo,wings,selectedWing=null) {
  const wing=selectedWing||wings?.equippedWing;
  const fallback=getHaloFlightProfile({level:Number(halo?.level)||0});
  // An equipped level-zero wing displays the source's dormant skeletal trace.
  // The existing Halo unlock still manifests wings with no wing equipped.
  const visible=Boolean(wing)||fallback.unlocked;
  const visualLevel=selectedWing?selectedWing.level:(Number(wing?.level)>0?wing.level:(fallback.unlocked?fallback.level:wing?.level));
  const progress=Math.max(0,Math.min(200,Number(visualLevel)||0));
  return {visible,progress,prismIndex:normalizeWingPrism(wings?.authoredPrismIndex)};
}
const normalName=name=>String(name||'').toLowerCase().replace(/^mixamorig[:_]?/,'').replace(/[^a-z0-9]/g,'');
const findBone=(model,names)=>{
  const map=new Map();
  model.traverse(node=>{if(node.isBone)map.set(normalName(node.name),node);});
  return names.map(name=>map.get(name)).find(Boolean)||null;
};

// Attach in world units, independent of the model's FBX/GLB scale. The
// authored inner groups retain their own bob, rotations and flight animation.
export function createAuthoredSpiritualWearables({model,scene,bodyHeight=1.7,subscribeHalo=null,subscribeWings=null}={}) {
  let halo=null,wings=null;
  const cameraFade=createWingCameraFade();
  let currentHalo=null,currentWings=null;
  const unsubHalo=subscribeHalo?.(state=>{currentHalo=state;});
  const unsubWings=subscribeWings?.(state=>{currentWings=state;});
  const head=findBone(model,['head','ccbasehead','biphead','bip001head','head01']);
  const chest=findBone(model,['upperchest','ccbasespine02','spine2','spine02','chest','spine3','spine03']);
  const base=new THREE.Vector3(),headPos=new THREE.Vector3(),backPos=new THREE.Vector3();
  const facing=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const ratio=Math.max(.1,Number(bodyHeight)||1.7)/1.7;
  const attach=(effect,scale)=>{
    effect.group.scale.setScalar(scale*ratio);
    scene.add(effect.group);
  };
  return {
    update(delta,{haloState=currentHalo,wingState=currentWings,selectedWing=null,flightMode='glide',localWingCamera=null}={}) {
      const haloVisible=Number(haloState?.level)>0&&(!haloState?.hidden||haloState?.previewActive);
      const appearance=authoredWingAppearance(haloState,wingState,selectedWing);
      if(haloVisible&&!halo){halo=createAuthoredHalo();attach(halo,.095);}
      if(appearance.visible&&!wings){wings=createAuthoredWings(appearance);attach(wings,.22);}
      if(!haloVisible&&halo){halo.dispose();halo=null;}
      if(!appearance.visible&&wings){wings.dispose();wings=null;}
      if(!halo&&!wings)return;
      model.updateWorldMatrix(true,false);
      model.getWorldPosition(base);
      model.getWorldQuaternion(rotation);
      facing.set(0,0,1).applyQuaternion(rotation);
      const yaw=Math.atan2(facing.x,facing.z);
      if(halo){
        // Hover above the head with a clear gap; the original ring is rotated
        // as a whole into the horizontal halo orientation.
        if(head)head.getWorldPosition(headPos);
        else headPos.copy(base).addScaledVector(THREE.Object3D.DEFAULT_UP,1.65*ratio);
        headPos.y+=.34*ratio;
        halo.group.position.copy(headPos);
        halo.group.rotation.set(-Math.PI/2,yaw,0,'YXZ');
        halo.group.visible=model.visible;
        halo.update(delta);
      }
      if(wings){
        // Floating behind the shoulder blades/cape, not welded to the skin.
        if(chest)chest.getWorldPosition(backPos);
        else backPos.copy(base).addScaledVector(THREE.Object3D.DEFAULT_UP,1.18*ratio);
        backPos.x-=Math.sin(yaw)*.34*ratio;
        backPos.z-=Math.cos(yaw)*.34*ratio;
        wings.group.position.copy(backPos);
        wings.group.rotation.y=yaw;
        wings.group.visible=model.visible;
        // Local-only opt-in: remote avatars and equipment previews never fade.
        const cameraVisibility=localWingCamera?cameraFade.update({...localWingCamera,delta}):1;
        wings.update(delta,{progress:appearance.progress,prismIndex:appearance.prismIndex,flightMode,cameraVisibility});
      }
    },
    dispose(){unsubHalo?.();unsubWings?.();halo?.dispose();wings?.dispose();halo=wings=null;},
  };
}
