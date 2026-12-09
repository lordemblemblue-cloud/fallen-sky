import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

// The creator stores live scene-node references (surfacePlacements, secondaryBones)
// in userData. Three's Object3D.copy serializes userData as JSON, which cannot
// represent those cyclic graphs. Animation-only rigs need rig identity, not
// creator runtime references. Restore every original reference synchronously.
export function cloneRemoteAnimationRig(model){
 const original=[];
 try{
  model.traverse(node=>{
   const data=node.userData;
   original.push([node,data]);
   node.userData={};
   for(const key of ['rigId','fusedCharacter','game3dFusedCreatorBody','creatorLayer','creatorLayerBone','creatorLayerRoot'])
    if(['string','boolean','number'].includes(typeof data?.[key]))node.userData[key]=data[key];
  });
  return SkeletonUtils.clone(model);
 }finally{
  for(const [node,data] of original)node.userData=data;
 }
}
