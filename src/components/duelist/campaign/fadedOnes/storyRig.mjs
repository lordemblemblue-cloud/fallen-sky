// The same asset loader, retargeter, guard kits, weapon models and animator as DuelistGame.
import * as THREE from 'three';
import { loadFighterBody, MOVEMENT_PACK_URL, BODIES } from '../../client/assets.mjs';
import { clipsForBody } from '../../client/motionLibrary.mjs';
import { dressGuard, KITS } from '../../client/guardKit.mjs';
import { bakeDuelMoves } from '../../client/duelMoves.mjs';
import { createCrystalSword, attachToHand } from '../../client/crystalWeapon.mjs';
import { createSidearm } from '../../client/sidearm.mjs';
import { createFighterAnimator } from '../../client/animator.mjs';
import { createWorld, addFighter, bodyOf } from '../../sim/world.mjs';
import { enemySeat, allySeat } from '../../client/missionSeats.mjs';

export const AYA_BODY_CANDIDATE = 'maskedWarrior'; // owner-uploaded male model; exact Aya assignment not recovered
export function storySeat(a, ayaBody=AYA_BODY_CANDIDATE){
 if(a.id==='aya')return {id:a.id,body:ayaBody,weapon:'sword',color:0x7dffb0};
 if(a.kind==='friendly')return allySeat({id:a.id,name:a.name,typeId:'keeper'});
 return enemySeat({id:a.id,name:a.name,typeId:a.kit||'gunner',named:a.kind==='boss'});
}
export async function loadStoryRig(seat,{uniform=false}={}){
 if(!BODIES[seat.body])throw Error('Unknown Duelist body: '+seat.body);
 const {model,clips}=await loadFighterBody(seat.body);
 // Retarget before the skeleton is posed or placed in the world.
 if(uniform||seat.kit)dressGuard(model,uniform?KITS.gunner:seat.kit);
 const [pack,dodges]=await Promise.all([
  clipsForBody(model,{rigKey:seat.body}),
  clipsForBody(model,{rigKey:seat.body,url:MOVEMENT_PACK_URL,names:['Front_Roll','Back_Flip','Flip_Left','Flip_Right']})
 ]);
 if(!pack.swordIdle?.tracks.length||!(clips.walk?.tracks.length||pack.walk?.tracks.length)||!pack.jog?.tracks.length)
  throw Error('Missing retargeted locomotion for '+seat.body);
 const {clips:baked,grip,handBone}=bakeDuelMoves(model,['held']);
 const gun=seat.weapon==='sidearm';
 const weapon=gun?createSidearm({color:seat.color??0xff7a5a}):createCrystalSword({color:seat.color??0x9fe8ff});
 const hand=model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(handBone||'mixamorig:RightHand'));
 attachToHand(weapon,hand,grip);
 const animator=createFighterAnimator({model,clips:{pack,dodges,walk:clips.walk?.tracks.length?clips.walk:null,baked},stance:gun?'sidearm':'sword'});
 const visualWorld=createWorld(),fighter=addFighter(visualWorld,{id:'actor',weapon:seat.weapon||'sword'}),body=bodyOf(visualWorld,'actor');
 let now=0,last=null;
 function update(dt,{position=[0,0,0],yaw=0,crouched=false,attackPulse=0,guarding=false,working=null,armed=true,native=null}={}){
  dt=Math.max(.001,Math.min(.1,dt||.016));now+=dt;
  const speed=last?Math.min(7.6,Math.hypot(position[0]-last[0],position[1]-last[1])/dt):0;
  last=[position[0],position[1]];
  Object.assign(body,{x:position[0],z:-position[1],y:0,yaw,speed,moving:speed>.03});
  fighter.guard=!!guarding;
  const action=working||(crouched?{clip:speed>.05?'crouchWalk':'crouchIdle',loop:true,progress:0}:attackPulse>0?{clip:gun?'pistolShoot':'swordA',progress:Math.min(1,1-attackPulse/.24)}:null);
  animator.update(dt,native?{fighter:native.fighter,body:native.body,now:native.now,working:null}:{fighter,body,now,working:action});
  weapon.group.visible=armed&&!uniform;
  weapon.update?.(dt);
 }
 // Apply the idle pose before making the model visible; never show an unanimated T-pose.
 update(.016,{armed:false});
 return {model,update,dispose(){animator.dispose();weapon.dispose();model.removeFromParent();}};
}
