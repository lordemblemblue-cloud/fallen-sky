import { STAGES, PURSUIT_CHECKPOINTS, createCampaign, dispatchCampaign } from './campaign.mjs';
import { createTraversal, WALK_PROFILE, CROUCH_PROFILE, moveBike } from './traversal.mjs';
import { createHangarCombat } from './nativeHangar.mjs';
import { ENEMY_TYPES } from '../../sim/enemies.mjs';
import { MOVES } from '../../core/moves.mjs';
import { kitView } from './classKit.mjs';

// The jump away from the hangar fight: the same height and gravity as a Duelist jump (core/moves.mjs jump.leap,
// sim/world.mjs GRAVITY 18). It lands on anything up to that height and comes down at most as far as it can go up
// (drop), so whatever a jump got onto it can get off, while the pad's edge, the catwalk and the ducts' ledges (all
// higher than that) still hold everyone in, as the walk does.
const LEAP=MOVES.jump?.leap??2.6;
export const STORY_JUMP=Object.freeze({gravity:18,height:LEAP,drop:LEAP});

// Story-specific placement; the ground-floor encounter reuses the existing Duelist combat engine and enemy types.
export const CAST = Object.freeze([
 {id:'aya',name:'Aya',kind:'companion',kit:'keeper',at:[-8,-4,0],hp:100},
 {id:'shipmentA',name:'Shipment guard',kind:'guard',kit:'gunner',at:[53,44,0],hp:45,patrol:[[53,44,0],[56,45,0]]},
 {id:'shipmentB',name:'Cargo supervisor',kind:'guard',kit:'enforcer',at:[56,45,0],hp:55,patrol:[[56,45,0],[62,46,0]]},
 {id:'watch',name:'Catwalk sentry',kind:'guard',kit:'marksman',at:[2.8,54,7.2],hp:45,patrol:[[2.8,54,7.2],[2.8,58,7.2]]},
 {id:'security1',name:'Security trooper',kind:'enemy',kit:'gunner',at:[43,14,0],hp:55},
 {id:'security2',name:'Security trooper',kind:'enemy',kit:'gunner',at:[50,20,0],hp:55},
 {id:'security3',name:'Security enforcer',kind:'enemy',kit:'enforcer',at:[60,24,0],hp:80},
 {id:'security4',name:'Security trooper',kind:'enemy',kit:'gunner',at:[42,30,0],hp:55},
 {id:'security5',name:'Security marksman',kind:'enemy',kit:'marksman',at:[60,35,0],hp:ENEMY_TYPES.marksman.vitals.hp},
 {id:'captain',name:'Security captain',kind:'boss',kit:'captain',at:[50,35,0],hp:220},
 {id:'rendezvous',name:'Extraction liaison',kind:'friendly',kit:'keeper',at:[416,73,-12],hp:100}
].map(Object.freeze));
export const STORY_LINES = Object.freeze({
 briefing:['Commander: The clinic is where this started. Codefen is moving through Crane’s facility.','Aya: We find the shipment, get the records, and leave before they know we are here.'],
 entry:['Commander: This must be the place.'],
 hangar:['Aya: Keep low. We need to hear what the shipment crew is saying.'],
 shipment:['Shipment guard: The Codefen shipment is ready. Crane wants the records upstairs.','Cargo supervisor: Get the containers sealed. The transfer must go through.','Aya: That connects Crane to the cargo. We need those records.'],
 disguise:['Aya: Take a uniform. We can reach administration without drawing attention.'],
 intel:['Commander: Intelligence secured.','Aya: The alarm is live. Get out through the exterior window!'],
 landing:['Commander: Aya. We need a sample of that drug.','Aya: I’ll be your backup. I’m with you to the end, Commander.'],
 combat:['Aya: Security is coming in. Clear the hangar before we approach the cargo.'],
 captain:['Aya: The security captain is here. Take down the captain to secure the shipment.'],
 sample:['Commander: Codefen sample recovered.','Aya: Back to the landing pad. Our extraction is inbound.'],
 aircraft:['Pilot: Friendly aircraft inbound. We’ll handle the hostile craft.'],
 aya:['Aya: I’m boarding. Commander, take the motorcycle and meet us at the rendezvous.'],
 rendezvous:['Liaison: Commander, you made it. We have the intelligence and sample.'],
 spotted:['Aya: We were spotted. Stay low and approach again.']
});
// Where the three lines recovered from the owner's own writing are (campaign/fadedOnes/README.md); every other line
// above was drafted by the agent that built the mission and waits for the owner's script.
export const OWNER_LINES = Object.freeze(['Commander: This must be the place.','Commander: Aya. We need a sample of that drug.','Aya: I’ll be your backup. I’m with you to the end, Commander.']);
/** 'Speaker: words' as { speaker, text } (a line with no speaker is the mission's own). */
export function splitStoryLine(line){
 if(!line)return null;
 const i=line.indexOf(':');
 return i<0?{speaker:'Mission',text:line}:{speaker:line.slice(0,i),text:line.slice(i+1).trim()};
}
// The Commander is the player: their lines are recorded twice, in a man's and a woman's voice, and play in the one
// that goes with the player's body (as the match roars and taunts do, client/DuelistGame.jsx).
export const COMMANDER_FEMALE='Commander (f)';
export const voicedSpeaker=(speaker,body)=>speaker==='Commander'&&/huntress|female/i.test(body||'')?COMMANDER_FEMALE:speaker;
/** How long a line stays up before the next (its recording must end by then: tools/duelist/record-comms.mjs). */
export const storyLineSeconds=line=>Math.max(3,Math.min(11,(line||'').length*.075));
/** Every line the mission can say, once each, with the speakers its recordings are made under. */
export function storyComms(){
 const out=[];
 for(const line of Object.values(STORY_LINES).flat()){
  const l=splitStoryLine(line);
  out.push(l);if(l.speaker==='Commander')out.push({speaker:COMMANDER_FEMALE,text:l.text});
 }
 return out;
}
const GUIDES=Object.freeze({
 vent:[[-10,49,0],[-8.6,49.8,0]],
 hangar:[[-8.6,61.1,3.2],[8,61.1,3.2],[8,52,3.2],[8,48.5,3.2]],
 shipment:[[11,42.5,0],[19.5,46,0],[49,45,0]],
 disguise:[[45.5,46.5,0],[44.5,49.5,0],[22,60.5,0],[21.5,60.5,0]],
 admin:[[14.5,53.5,0],[8,40,0],[4,35.5,0],[2.8,35.5,0],[2.8,48,7.2],[2.8,58.8,7.2],[1.5,58.8,7.2],[1.5,62,7.2]],
 adminVent:[[5,62,7.2]],
 elevator:[[20,62,7.8],[28,62,7.8],[31,62,7.2]],
 office:[[38,62,12]],intel:[[69,62,12],[83,60,12]],
 reentry:[[47.5,2.5,0]],case:[[50,35,0],[68,44.5,0]],
 aircraft:[[67.5,44.5,0]],bike:[[70,-24,0],[90,-37,0],[94,-37,0],[99,-37,0]]
});
export const AIR_PATH=Object.freeze([[94.5,52,12],[100,52,12.8],[102,-24,8],[75,-24,0]].map(Object.freeze));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// classId / level: the player's class and its saved level, for the hangar fight (null: classless).
export function createStorySession(env,{classId=null,level=1}={}){
 const traversal=createTraversal(env.colliders);
 let air=null; // a jump in the air: { vz, base } (base: the floor it left)
 let campaign=createCampaign(),position=[-10,-4,0],crouched=false,guideIndex=0,health=100,attackCD=0,guarding=false,failed=false,dialogue=STORY_LINES.briefing.slice(),cinematic=null,clock=0,suspicion=0,holdingSample=false;
 let checkpoint=null,phase='infiltration',trail=[],trailClock=0,attackPulse=0,conversationStarted=false,combat=null,queuedPresses=[],queuedFace=null,combatEffects=[],dialogueAge=0,recoveryNotice='',recoveryAge=0;
 const actors=CAST.map(def=>({...def,position:[...def.at],maxHp:def.hp,active:def.id==='aya',dead:false,patrolIndex:0,cooldown:0,yaw:0,moving:false,hit:0,attackPulse:0}));
 const aya=actors[0], actor=id=>actors.find(a=>a.id===id);
 const stage=()=>STAGES[campaign.stageIndex]??null;
 const profile=()=>crouched?CROUCH_PROFILE:WALK_PROFILE;
 const say=id=>{if(STORY_LINES[id]){dialogue=STORY_LINES[id].slice();dialogueAge=0;}};
 const nextLine=()=>{dialogue.shift();dialogueAge=0;};
 function activate(id){const a=actor(id);if(!a)return; a.active=true;a.dead=false;a.hp=a.maxHp;a.position=[...a.at];a.cooldown=.8;}
 function clearLine(a,b){const n=Math.max(1,Math.ceil(distance(a,b)/.35));const rayProfile={radius:.04,height:.08,maxStep:0,maxDrop:0};for(let i=1;i<n;i++){const t=i/n;if(!traversal.clearAt([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+.9+(b[2]-a[2])*t],rayProfile))return false;}return true;}
 function moveActor(a,target,dt,speed){
  const dx=target[0]-a.position[0],dy=target[1]-a.position[1],len=Math.hypot(dx,dy);
  a.moving=false;if(len<.2||Math.abs(target[2]-a.position[2])>1.2)return;
  const n=Math.min(len,dt*speed),res=traversal.moveGrounded(a.position,dx/len*n,dy/len*n,a.id==='aya'&&crouched?CROUCH_PROFILE:WALK_PROFILE);
  a.moving=distance(a.position,res.position)>.001;a.position=res.position;if(a.moving)a.yaw=Math.atan2(dx,-dy);
 }
 function followAya(dt){
  if(!aya.active||aya.dead||phase==='bike')return;
  trailClock+=dt;if(trailClock>.2){trailClock=0;if(!trail.length||distance(trail.at(-1),position)>.6)trail.push([...position]);if(trail.length>180)trail.shift();}
  while(trail.length>1&&distance(aya.position,trail[0])<.65)trail.shift();
  if(distance(aya.position,position)>1.8&&trail.length)moveActor(aya,trail[0],dt,5);
  else aya.moving=false;
 }
 function reunite(p=position){aya.position=[...p];trail=[];}
 function remaining(){return actors.filter(a=>a.active&&!a.dead&&['enemy','boss'].includes(a.kind));}
 function startCombat(){air=null;combat=createHangarCombat(env,traversal,position,aya.position,actors.filter(a=>a.active&&!a.dead&&a.kind==='enemy'),{classId,level});queuedPresses=[];queuedFace=null;combatEffects=[];}
 // The highest floor under (x, y) between `low` and z that a jump may land on (never more than STORY_JUMP.drop
 // under its take-off floor), or null.
 function landingTop(x,y,z,low=-Infinity){
  const floor=Math.max(low,air.base-STORY_JUMP.drop);
  if(floor>z)return null;
  const s=traversal.supportAt(x,y,z,{...profile(),maxStep:0,maxDrop:z-floor});
  return s?s.z:null;
 }
 function canJump(s){return !air&&!crouched&&!cinematic&&!failed&&phase!=='bike'&&!!s&&!['combat','upper'].includes(s.id)&&validGround(position);}
 function jump(){const s=stage();if(!canJump(s))return false;air={vz:Math.sqrt(2*STORY_JUMP.gravity*STORY_JUMP.height),base:position[2]};return true;}
 function airStep(dt,dx,dy){
  const prof=profile(),n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.1));
  for(let i=0;i<n;i++){
   const p=[position[0]+dx/n,position[1]+dy/n,position[2]];
   // Steer in the air only over a floor it may land on, and never into a wall.
   if(!traversal.clearAt(p,prof)||landingTop(p[0],p[1],p[2])===null)break;
   position=p;
  }
  const z0=position[2];air.vz-=STORY_JUMP.gravity*dt;const z1=z0+air.vz*dt;
  if(air.vz>0){
   if(traversal.clearAt([position[0],position[1],z1],prof))position=[position[0],position[1],z1];else air.vz=0;
   return;
  }
  const top=landingTop(position[0],position[1],z0,z1);
  if(top!==null){position=[position[0],position[1],top];air=null;return;}
  position=[position[0],position[1],z1];
  if(z1<air.base-STORY_JUMP.drop-.01){position[2]=air.base;air=null;} // never fall through a floor
 }
 function snapshot(){return {campaign,position:air?[position[0],position[1],air.base]:[...position],crouched,phase,holdingSample,health,guideIndex,elevatorFloor:env.elevatorFloor,dialogue:[...dialogue],conversationStarted,cinematic:cinematic&&{...cinematic},actors:actors.map(a=>({...a,position:[...a.position]}))};}
 function saveCheckpoint(){
  if(campaign.status!=='live')return;
  const saved=snapshot();
  // Arrival radii can stop the player beside a corner. Restore onto the surveyed
  // path rather than a near-corner position that cannot see the next waypoint.
  const anchor=stage()?.id==='shipment'?[8,42.5,0]:
   stage()?.id==='combat'?[46,3,0]:
   stage()?.id==='pursuit'&&campaign.pursuitIndex>0?PURSUIT_CHECKPOINTS[campaign.pursuitIndex-1]:null;
  if(anchor&&validGround(anchor))saved.position=[...anchor];
  checkpoint=saved;
 }
 function notice(text){recoveryNotice=text;recoveryAge=4;}
 function validGround(p){
  if(!p.every(Number.isFinite))return false;
  const support=traversal.supportAt(...p,profile());
  return !!support&&Math.abs(support.z-p[2])<=.31&&traversal.clearAt(p,profile());
 }
 function advance(extra={}){
  const s=stage();if(!s)return false;
  const result=dispatchCampaign(campaign,{type:s.event,position:[...position],...extra});if(!result.ok)return false;
  campaign=result.state;env.applyState(campaign.world);guideIndex=0;
  switch(s.id){
   case 'briefing':say('entry');break;
   case 'vent':break;
   case 'hangar':reunite(position);say('hangar');break;
   case 'shipment':say('disguise');break; // Aya asks for the uniforms as the disguise objective begins
   case 'disguise':reunite(position);break;
   case 'intel':say('intel');break;
   case 'window':cinematic={type:'escape',elapsed:0,duration:6};break;
   case 'landing':phase='extraction';reunite(position);say('landing');for(const a of actors)if(a.kind==='guard')a.active=false;break;
   case 'reentry':for(const a of actors)if(a.kind==='enemy')activate(a.id);say('combat');crouched=false;health=100;startCombat();break;
   case 'combat':combat=null;break;
   case 'sample':holdingSample=true;say('sample');break;
   case 'aircraft':break;
   case 'aya':aya.active=false;say('aya');break;
   case 'bike':phase='bike';position=[104.5,-37,.14];break;
   case 'pursuit':phase='extraction';activate('rendezvous');say('rendezvous');break;
   case 'rendezvous':break;
  }
  if(s.id==='vent'){activate('shipmentA');activate('shipmentB');activate('watch');}
  saveCheckpoint();return true;
 }
 function guide(){
  const s=stage();if(!s)return null;
  if(s.id==='combat'){const targets=remaining();return targets.sort((a,b)=>distance(a.position,position)-distance(b.position,position))[0]?.position??null;}
  if(s.id==='pursuit')return PURSUIT_CHECKPOINTS[campaign.pursuitIndex]??s.at;
  return GUIDES[s.id]?.[guideIndex]||s.at;
 }
 function canInteract(){const s=stage();return !!s&&!failed&&!cinematic&&!['hangar','upper','landing','combat','pursuit'].includes(s.id)&&(s.at===null||distance(position,s.at)<= (s.id==='elevator'?.8:s.id==='bike'?1.4:s.id==='briefing'?3:2.5));}
 function interact(){
  if(failed||cinematic)return false;
  if(dialogue.length>1){nextLine();return true;}
  if(dialogue.length)nextLine();
  if(air||!canInteract())return false;
  const s=stage();
  if(s.id==='vent'){
   const old=[...position];env.applyState({...campaign.world,ventOpen:true});
   const dest=[-8.6,51.6,1.420689655172414];
   if(!traversal.clearAt(dest,CROUCH_PROFILE)){env.applyState(campaign.world);return false;}
   if(!advance()){env.applyState(campaign.world);return false;}
   position=dest;crouched=true;reunite(dest);saveCheckpoint();return true;
  }
  if(s.id==='elevator'&&!traversal.elevatorRider(position,env.elevatorFloor,env.elevatorFloor,profile()))return false;
  if(s.id==='shipment'){
   if(!crouched)return false;
   if(!conversationStarted){conversationStarted=true;say('shipment');return true;}
   return advance();
  }
  if(s.id==='disguise')return advance({commander:true,aya:aya.active&&!aya.dead});
  if(s.id==='intel'){cinematic={type:'download',elapsed:0,duration:3};return true;}
  if(s.id==='aircraft'){cinematic={type:'aircraft',elapsed:0,duration:7};say('aircraft');return true;}
  if(s.id==='sample'&&!campaign.world.sampleCaseOpen)return false;
  if(s.id==='bike'&&!holdingSample)return false;
  if(s.id==='window'){if(!advance())return false;position=[...AIR_PATH[0]];crouched=false;saveCheckpoint();return true;}
  return advance();
 }
 function toggleCrouch(){if(phase==='bike'||cinematic||air)return false;if(crouched&&!traversal.clearAt(position,WALK_PROFILE))return false;crouched=!crouched;return true;}
 // Compatibility for existing local callers; only enqueue normal native combat commands.
 function attack(yaw,ranged=false){
  if(failed||!combat||stage()?.id!=='combat')return false;
  queuedFace=Math.PI-yaw;queuedPresses.push(ranged?'ability1':'light');return true;
 }
 function retry(){
  if(!checkpoint||campaign.status!=='live')return false;
  campaign=checkpoint.campaign;position=[...checkpoint.position];crouched=checkpoint.crouched;phase=checkpoint.phase;holdingSample=checkpoint.holdingSample;
  checkpoint.actors.forEach((a,i)=>Object.assign(actors[i],a,{position:[...a.position]}));
  health=checkpoint.health;failed=false;attackCD=0;attackPulse=0;guarding=false;guideIndex=checkpoint.guideIndex;
  dialogue=[...checkpoint.dialogue];dialogueAge=0;conversationStarted=checkpoint.conversationStarted;cinematic=checkpoint.cinematic&&{...checkpoint.cinematic};
  air=null;trail=[];trailClock=0;suspicion=0;queuedPresses=[];queuedFace=null;combatEffects=[];combat=null;
  env.applyState(campaign.world);env.setElevatorFloor(checkpoint.elevatorFloor);
  if(stage()?.id==='combat')startCombat();
  notice('Restored the latest safe mission checkpoint.');return true;
 }
 function tick(dt,dx=0,dy=0,guard=false,nativeInput=null){
  if(!Number.isFinite(dt)||dt<=0||failed)return;
  if(![dx,dy].every(Number.isFinite))return;
  dt=Math.min(.1,dt);
  if(recoveryAge>0){recoveryAge-=dt;if(recoveryAge<=0)recoveryNotice='';}
  if(dialogue.length){dialogueAge+=dt;if(dialogueAge>=storyLineSeconds(dialogue[0]))nextLine();}
  if(!air&&!cinematic&&stage()?.id!=='combat'&&stage()?.id!=='upper'&&!validGround(position)){retry();return;}clock+=dt;attackCD=Math.max(0,attackCD-dt);attackPulse=Math.max(0,attackPulse-dt);guarding=!!guard;
  for(const a of actors){a.hit=Math.max(0,a.hit-dt);a.attackPulse=Math.max(0,a.attackPulse-dt);}
  if(cinematic){
   cinematic.elapsed+=dt;const t=clamp(cinematic.elapsed/cinematic.duration,0,1);
   if(cinematic.type==='escape'){
    const f=t*(AIR_PATH.length-1),i=Math.min(AIR_PATH.length-2,Math.floor(f)),u=f-i;position=AIR_PATH[i].map((v,j)=>v+(AIR_PATH[i+1][j]-v)*u);
    if(t===1){position=[...AIR_PATH.at(-1)];cinematic=null;advance();}
   }else if(t===1){cinematic=null;dialogue=[];advance();}
   return;
  }
  const s=stage();if(!s)return;
  if(s.id==='upper'){
   env.tick(dt,(a,b)=>{const next=traversal.elevatorRider(position,a,b,profile());if(!next)return false;position=next;reunite(next);return true;});
   if(Math.abs(env.elevatorFloor-12)<1e-4)advance({cabinAtUpper:true,riderAboard:true});
   return;
  }
  if(s.id==='combat'&&combat){
   const input=nativeInput?{...nativeInput,presses:[...(nativeInput.presses||[])]}:{move:{x:dx/dt/3.4,z:-dy/dt/3.4},run:true,face:queuedFace,presses:guard?['blockDown']:['blockUp']};
   input.presses.push(...queuedPresses.splice(0));if(queuedFace!==null){input.face=queuedFace;queuedFace=null;}
   combatEffects.push(...combat.tick(dt,input));
   const mine=combat.state('you');position=[mine.body.x,-mine.body.z,mine.body.y];health=mine.fighter.vitals.hp;guarding=!!mine.fighter.guard;attackPulse=mine.fighter.action?.move?.kind==='attack'?.2:0;
   for(const a of actors){const n=combat.state(a.id);if(!n)continue;const f=n.fighter,b=n.body;a.position=[b.x,-b.z,b.y];a.yaw=b.yaw;a.moving=b.moving;a.hp=f.vitals.hp;a.maxHp=f.vitals.max.hp;a.dead=f.vitals.dead;a.attackPulse=f.action?.move?.kind==='attack'?.2:0;}
   if(mine.fighter.vitals.dead){failed=true;return;}
   if(!position.every(Number.isFinite)||position[2]<-1||position[2]>24){retry();return;}
   const boss=actor('captain');if(combat.remaining().length===0&&!boss.active){activate('captain');combat.spawn(boss);say('captain');return;}
   if(combat.remaining().length===0&&boss.active&&boss.dead&&mine.body.y<.09){position[2]=0;advance({requiredEnemiesRemaining:0});}
   return;
  }
  if(nativeInput?.presses?.includes('jump'))jump();
  if(air){airStep(dt,dx,dy);followAya(dt);return;} // nothing is reached or started in mid-air
  if(dx||dy){const res=phase==='bike'?moveBike(traversal,position,dx,dy):traversal.moveGrounded(position,dx,dy,profile());position=res.position;}
  const points=GUIDES[s.id]||[];while(guideIndex<points.length&&distance(position,points[guideIndex])<.65)guideIndex++;
  followAya(dt);
  if(s.id==='hangar'&&distance(position,s.at)<1.4){advance();return;}
  // Arrival starts the story automatically; deliberate device/door/sample actions remain explicit.
  if(s.id==='shipment'&&crouched&&distance(position,s.at)<=2.2&&!conversationStarted){conversationStarted=true;say('shipment');}
  if(s.id==='reentry'&&distance(position,s.at)<=.35){advance();return;}
  if(s.id==='aircraft'&&distance(position,s.at)<=.35){cinematic={type:'aircraft',elapsed:0,duration:7};say('aircraft');return;}
  if(s.id==='pursuit'){
   const i=campaign.pursuitIndex,target=PURSUIT_CHECKPOINTS[i];
   if(target&&distance(position,target)<2.2){const res=dispatchCampaign(campaign,{type:'pursuitCheckpoint',index:i,position});if(res.ok){campaign=res.state;saveCheckpoint();}}
   if(campaign.pursuitIndex===PURSUIT_CHECKPOINTS.length&&distance(position,s.at)<2.2)advance();
   return;
  }
  if(s.mission==='M1'){
   for(const a of actors.filter(a=>a.active&&a.kind==='guard')){
    if(a.patrol){const target=a.patrol[a.patrolIndex];moveActor(a,target,dt,1);if(distance(a.position,target)<.4)a.patrolIndex=(a.patrolIndex+1)%a.patrol.length;}
    if(s.id==='shipment'&&!crouched&&distance(a.position,position)<7&&clearLine(a.position,position))suspicion=clamp(suspicion+dt*.32,0,1);
   }
   suspicion=Math.max(0,suspicion-dt*(crouched?.6:.12));
   // Detection interrupts the approach; it does not falsely complete the shipment.
   if(suspicion>=.99&&s.id==='shipment'){position=[8,42.5,0];reunite(position);crouched=true;guideIndex=0;suspicion=0;conversationStarted=false;dialogue=STORY_LINES.spotted.slice();dialogueAge=0;}
  }

 }
 function view(){
  const s=stage(),at=guide();const nativeActors=combat?Object.fromEntries(['you',...actors.map(a=>a.id)].map(id=>[id,combat.state(id)]).filter(([,v])=>v)):null;return {nativeActors,projectiles:combat?.world.projectiles||[],maxHealth:combat?.state('you')?.fighter.vitals.max.hp??100,mode:phase==='bike'?'bike':'story',phase,position:[...position],crouched,index:campaign.stageIndex,total:STAGES.length,stage:s?{...s}:null,guide:at&&[...at],complete:campaign.status==='complete',distance:at?distance(at,position):0,canInteract:canInteract(),actors:actors.map(a=>({...a,position:[...a.position]})),health,guarding,failed,dialogue:dialogue[0]??'',dialogueMore:dialogue.length>1,cinematic:cinematic&&{...cinematic},suspicion,sample:holdingSample,attackPulse,world:{...campaign.world},enemies:remaining().length,recoveryNotice,canReset:!!checkpoint&&campaign.status==='live',air:air?{height:Math.max(0,position[2]-air.base),vy:air.vz}:null,kit:combat?kitView(combat.state('you')?.fighter,combat.world.time):kitView(null,0,{classId,level})};
 }
 env.applyState(campaign.world);saveCheckpoint();
 return {view,interact,tick,toggleCrouch,jump,attack,retry,traversal,combat:()=>combat,combatWorld:()=>combat?.world??null,drainEffects:()=>combatEffects.splice(0)};
}
