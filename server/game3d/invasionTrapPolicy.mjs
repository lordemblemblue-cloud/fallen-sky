// #851: pure server-side invasion trap policy. NOT an endpoint or live authority.
// All arguments except requested type/position originate in verified server snapshots.
// A transaction must re-check these predicates, consume inventory, and claim receipts.
export const INVASION_TRAP_TYPES=Object.freeze(['frost_snare','binding_sigil','flame_rune','illusion_decoy','alarm_ward','arcane_barricade']);
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const validTime=x=>Number.isSafeInteger(x)&&x>=0;
const validPos=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const positive=x=>Number.isFinite(x)&&x>0;
const count=x=>Number.isSafeInteger(x)&&x>0;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const reject=reason=>({ok:false,reason});
function liveEvent(e,now){
 return e&&validId(e.id)&&validId(e.lobbyId)&&validId(e.territoryId)&&e.phase==='active'&&
 validId(e.attackerFactionId)&&validId(e.defenderFactionId)&&e.attackerFactionId!==e.defenderFactionId&&
 validTime(now)&&validTime(e.startsAt)&&validTime(e.endsAt)&&e.startsAt<=now&&now<e.endsAt;
}
function participant(p,e){
 return p&&validId(p.id)&&p.verified===true&&p.participating===true&&p.alive===true&&
 p.invasionId===e.id&&p.lobbyId===e.lobbyId&&p.territoryId===e.territoryId&&
 [e.attackerFactionId,e.defenderFactionId].includes(p.factionId)&&validPos(p.position);
}
const inScope=(t,e)=>t&&t.invasionId===e.id&&t.lobbyId===e.lobbyId&&t.territoryId===e.territoryId;
function configured(c){
 return c&&count(c.perPlayer)&&count(c.perFaction)&&count(c.perArea)&&positive(c.areaRadius)&&
 positive(c.placementRange)&&positive(c.minSpacing)&&count(c.armingMs)&&count(c.lifetimeMs)&&
 count(c.cooldownMs)&&c.armingMs<c.lifetimeMs;
}
function liveTrap(t,e,now){
 return inScope(t,e)&&validId(t.id)&&validId(t.ownerId)&&
 [e.attackerFactionId,e.defenderFactionId].includes(t.factionId)&&
 INVASION_TRAP_TYPES.includes(t.type)&&validPos(t.position)&&validTime(t.placedAt)&&
 validTime(t.armedAt)&&validTime(t.expiresAt)&&t.placedAt<=now&&
 t.placedAt<t.armedAt&&t.armedAt<t.expiresAt&&now<t.expiresAt&&
 ['arming','armed'].includes(t.status);
}
// terrain is an authoritative footprint assessment for exactly this position/type.
// No defaults for balance limits; missing config refuses deployment.
export function planInvasionTrapPlacement({event,actor,type,position,terrain,config,traps,lastPlacedAt,now}={}){
 if(!liveEvent(event,now))return reject('event_inactive');
 if(!participant(actor,event))return reject('not_participant');
 if(!INVASION_TRAP_TYPES.includes(type)||!validPos(position)||!configured(config))return reject('invalid_request_or_config');
 if(!terrain||!inScope(terrain,event)||terrain.type!==type||!validPos(terrain.position)||
 distance(terrain.position,position)!==0||terrain.placeable!==true||terrain.protected!==false||
 terrain.blocksRequiredRoute!==false)return reject('protected_or_invalid_terrain');
 if(distance(actor.position,position)>config.placementRange)return reject('out_of_range');
 if(lastPlacedAt!==null&&(!validTime(lastPlacedAt)||lastPlacedAt>now||now-lastPlacedAt<config.cooldownMs))return reject('cooldown');
 if(!Array.isArray(traps))return reject('missing_snapshot');
 const current=traps.filter(t=>liveTrap(t,event,now));
 if(new Set(current.map(t=>t.id)).size!==current.length)return reject('ambiguous_snapshot');
 if(current.filter(t=>t.ownerId===actor.id).length>=config.perPlayer)return reject('player_cap');
 if(current.filter(t=>t.factionId===actor.factionId).length>=config.perFaction)return reject('faction_cap');
 if(current.filter(t=>distance(t.position,position)<config.areaRadius).length>=config.perArea)return reject('area_cap');
 if(current.some(t=>distance(t.position,position)<config.minSpacing))return reject('spacing');
 const armedAt=now+config.armingMs,expiresAt=Math.min(event.endsAt,now+config.lifetimeMs);
 if(!validTime(armedAt)||!validTime(expiresAt)||armedAt>=expiresAt)return reject('insufficient_event_time');
 return {ok:true,proposal:{invasionId:event.id,lobbyId:event.lobbyId,territoryId:event.territoryId,
 ownerId:actor.id,factionId:actor.factionId,type,position:{x:position.x,y:position.y,z:position.z},
 placedAt:now,armedAt,expiresAt,status:'arming'}};
}
// Trigger proposal only; authoritative movement, safe-zone and target status
// must be rechecked in the same transaction that consumes the trap.
export function planInvasionTrapTrigger({event,trap,target,terrain,triggerRadius,now}={}){
 if(!liveEvent(event,now)||!liveTrap(trap,event,now)||now<trap.armedAt)return reject('trap_inactive');
 if(!participant(target,event)||target.factionId===trap.factionId)return reject('not_hostile');
 if(!terrain||!inScope(terrain,event)||terrain.protected!==false||!validPos(terrain.position)||
 distance(terrain.position,target.position)!==0)return reject('protected_target');
 if(!positive(triggerRadius)||distance(trap.position,target.position)>triggerRadius)return reject('out_of_range');
 return {ok:true,proposal:{trapId:trap.id,invasionId:event.id,targetId:target.id,type:trap.type,triggeredAt:now}};
}
