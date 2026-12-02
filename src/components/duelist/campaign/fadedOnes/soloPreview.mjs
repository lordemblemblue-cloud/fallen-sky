import { INITIAL_WORLD } from './campaign.mjs';
import { createTraversal, WALK_PROFILE, CROUCH_PROFILE, moveBike } from './traversal.mjs';

// Local-only playable traversal slice. It does not grant story progress, XP, or rewards.
// Missing dialogue/actors/combat are deliberately not simulated as completed objectives.
export const PREVIEW_STEPS = Object.freeze([
 {id:'entry',title:'Enter the facility',at:[-10,18,0],radius:2,patch:{entranceOpen:true}},
 {id:'vent',title:'Open the grille and climb into the vent',at:[-8.6,50,0],radius:1.6,patch:{ventOpen:true}},
 {id:'ledge',title:'Crouch through the vents to the hangar ledge',at:[8,52,3.2],radius:1.4},
 {id:'hangar',title:'Descend the stairs into the hangar',at:[8,42.5,0],radius:2},
 {id:'admin',title:'Reach the west catwalk and open administration',at:[2,62,7.2],radius:2,patch:{adminOpen:true}},
 {id:'duct',title:'Open the secondary duct and crouch through',at:[17,62,7.2],radius:2,patch:{adminVentOpen:true}},
 {id:'elevator',title:'Board the elevator and press F',at:[34,62,7.2],radius:0.8,patch:{elevatorUpper:true}},
 {id:'upper',title:'Ride to the executive floor',at:[34,62,12],radius:.8},
 {id:'office',title:'Open Crane’s office',at:[67,62,12],radius:2,patch:{officeOpen:true}},
 {id:'intel',title:'Inspect the intelligence terminal',at:[83,55,12],radius:1.5,patch:{intelDownloaded:true,lockdown:true}},
].map(Object.freeze));
// Navigation guides follow the collision-checked route rather than pointing through walls.
const GUIDES = Object.freeze({
 vent:[[-10,49,0],[-8.6,49.8,0]],
 ledge:[[-8.6,61.1,3.2],[8,61.1,3.2]],
 hangar:[[8,48.5,3.2]],
 admin:[[8,34,0],[2.8,34,0],[2.8,35.5,0],[2.8,48,7.2],[2.8,58.8,7.2],[1.5,58.8,7.2],[1.5,62,7.2]],
 duct:[[5,62,7.2]],
 elevator:[[20,62,7.8],[28,62,7.8],[31,62,7.2]],
 office:[[38,62,12]],
 intel:[[69,62,12],[83,60,12]]
});
const BIKE_TARGETS = Object.freeze([[118,-37,0],[198,-37,-12],[314,-37,-12],[314,71,-12],[414,71,-12]].map(Object.freeze));
const near=(a,b,r)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<=r;
export function createSoloPreview(env,mode='infiltration'){
 const traversal=createTraversal(env.colliders);
 const bikeMode=mode==='bike';
 let position=bikeMode?[104.5,-37,.14]:[-10,-4,0], crouched=false, index=0, guideIndex=0;
 let world={...INITIAL_WORLD,...(bikeMode?{garageOpen:true}: {})};
 env.applyState(world);
 const steps=bikeMode?BIKE_TARGETS.map((at,i)=>({id:'bike'+i,title:'Ride to checkpoint '+(i+1),at,radius:4})):PREVIEW_STEPS;
 const profile=()=>crouched?CROUCH_PROFILE:WALK_PROFILE;
 const stage=()=>steps[index]??null;
 function guide(){const s=stage();return s?(GUIDES[s.id]?.[guideIndex]||s.at):null;}
 function updateGuide(){const s=stage(), points=GUIDES[s?.id]||[];while(guideIndex<points.length&&near(position,points[guideIndex],.38))guideIndex++;}
 function view(){const s=stage(),at=guide();return {mode:bikeMode?'bike':'infiltration',position:[...position],crouched,index,total:steps.length,stage:s,guide:at,complete:index===steps.length,distance:at?Math.hypot(...at.map((x,i)=>x-position[i])):0,canInteract:!!s&&!bikeMode&&s.id!=='upper'&&near(position,s.at,s.radius)};}
 function toggleCrouch(){if(bikeMode)return false;if(crouched&&!traversal.clearAt(position,WALK_PROFILE))return false;crouched=!crouched;return true;}
 function advance(){
  const s=stage();if(!s)return;
  if(s.patch){world={...world,...s.patch};env.applyState(world)}
  index++;guideIndex=0;
 }
 function interact(){
  const s=stage();if(!s||bikeMode||!near(position,s.at,s.radius))return false;
  if(s.id==='upper')return false;
  if(s.id==='vent'){
   // Explicit local climb transition, gated by proximity, not arbitrary teleport.
   env.applyState({...world,ventOpen:true});
   const dest=[-8.6,51.6,1.420689655172414];
   const supported=traversal.supportAt(...dest,CROUCH_PROFILE);
   if(!supported||!traversal.clearAt([dest[0],dest[1],supported.z],CROUCH_PROFILE)){env.applyState(world);return false}
   position=[dest[0],dest[1],supported.z];crouched=true;
  }
  if(s.id==='elevator'&&!traversal.elevatorRider(position,env.elevatorFloor,env.elevatorFloor,profile()))return false;
  advance();return true;
 }
 function tick(dt,dx=0,dy=0){
  if(!Number.isFinite(dt)||dt<=0)return;
  if(stage()?.id==='upper'){
   env.tick(dt,(a,b)=>{const next=traversal.elevatorRider(position,a,b,profile());if(!next)return false;position=next;return true});
   if(Math.abs(env.elevatorFloor-12)<1e-4)advance();
   return;
  }
  if(dx||dy){
   const result=bikeMode?moveBike(traversal,position,dx,dy):traversal.moveGrounded(position,dx,dy,profile());
   position=result.position;
  }
  updateGuide();
  const s=stage();if(s&&(bikeMode||s.id==='ledge'||s.id==='hangar')&&near(position,s.at,s.radius))advance();
 }
 return {view,interact,tick,toggleCrouch,traversal};
}
