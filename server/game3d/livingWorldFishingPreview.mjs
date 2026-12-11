// LW02 private fishing preview: deterministic state transition, no awards.
// A trusted world host must resolve the actor, water, gear, and input history;
// no browser coordinates, timers, RNG, or "verified" booleans are authority.
// Species and habitat minimum depths match fishSchools.mjs on main 2026-12-09.
export const FISHING_HABITATS=Object.freeze({
 koi:Object.freeze({water:'fresh',minDepth:2.2}),
 angelfish:Object.freeze({water:'sea',minDepth:2.5}),
 lionfish:Object.freeze({water:'sea',minDepth:2.5}),
 tuna:Object.freeze({water:'deep',minDepth:6})
});
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__anon__','__default__'].includes(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const positive=x=>integer(x)&&x>0;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const bad=reason=>({ok:false,reason,productionReady:false});
const good=state=>({ok:true,state,productionReady:false});
const scope=['ownerId','characterId','scopeId'];
const same=(a,b,keys)=>keys.every(k=>a[k]===b[k]);
const active=s=>['waiting','bite','reeling'].includes(s.phase);
// Only approved host definitions may specify difficulty. No default rewards,
// catch chance, level gate, species item ID, or input bindings are installed.
function configValid(c){
 return c&&positive(c.biteWindowMs)&&positive(c.reelWindowMs)&&positive(c.sampleIntervalMs)&&
 positive(c.maxSampleGapMs)&&c.maxSampleGapMs>=c.sampleIntervalMs&&
 positive(c.requiredReelSamples)&&c.requiredReelSamples<=1000&&
 finite(c.minTension)&&finite(c.maxTension)&&c.minTension>=0&&
 c.maxTension<=1&&c.minTension<c.maxTension&&
 positive(c.maxStrainSamples)&&c.maxStrainSamples<=1000;
}
export function fishHabitatMatches({species,waterKind,depth}={}){
 if(typeof species!=='string'||!Object.hasOwn(FISHING_HABITATS,species)||!finite(depth))return false;
 const h=FISHING_HABITATS[species];
 // Deep sea also supports the two ordinary sea species.
 return depth>=h.minDepth&&(waterKind===h.water||(h.water==='sea'&&waterKind==='deep'));
}
export function startFishingPreview({actor,spot,rod,bait,cast,config,now}={}){
 if(!actor||actor.trusted!==true||!scope.every(k=>id(actor[k]))||!integer(now)||!configValid(config))return bad('invalid_cast_context');
 if(!spot||!id(spot.id)||spot.scopeId!==actor.scopeId||!integer(spot.revision)||
 spot.waterVerified!==true||spot.fishable!==true||!integer(spot.readyAt)||spot.readyAt>now||
 !fishHabitatMatches(spot))return bad('invalid_habitat');
 if(!rod||!same(actor,rod,['ownerId','characterId'])||rod.kind!=='rod'||!id(rod.id)||
 !integer(rod.revision)||!positive(rod.durability)||rod.equipped!==true||
 !positive(rod.tier)||!positive(spot.minToolTier)||rod.tier<spot.minToolTier)return bad('invalid_rod');
 if(!bait||!same(actor,bait,['ownerId','characterId'])||!id(bait.id)||!integer(bait.revision)||
 !positive(bait.quantity)||bait.compatibleVerified!==true||bait.custodyAvailable!==true)return bad('invalid_bait');
 if(!cast||cast.verified!==true||!same(actor,cast,scope)||!id(cast.sessionId)||
 cast.spotId!==spot.id||cast.spotRevision!==spot.revision||cast.rodId!==rod.id||
 cast.rodRevision!==rod.revision||cast.baitId!==bait.id||cast.baitRevision!==bait.revision||
 cast.reachVerified!==true||cast.castVerified!==true||cast.startedAt!==now||
 !integer(cast.biteAt)||cast.biteAt<=now||!integer(cast.biteAt+config.biteWindowMs)||
 !['standard','assisted'].includes(cast.controlMode))return bad('invalid_cast_proof');
 return good({phase:'waiting',sessionId:cast.sessionId,...Object.fromEntries(scope.map(k=>[k,actor[k]])),
 spotId:spot.id,spotRevision:spot.revision,species:spot.species,rodId:rod.id,rodRevision:rod.revision,
 baitId:bait.id,baitRevision:bait.revision,controlMode:cast.controlMode,startedAt:now,biteAt:cast.biteAt,
 hookDeadline:cast.biteAt+config.biteWindowMs,lastAt:now,sequence:0,reelSamples:0,strainSamples:0,
 config:Object.fromEntries(['biteWindowMs','reelWindowMs','sampleIntervalMs','maxSampleGapMs','requiredReelSamples','minTension','maxTension','maxStrainSamples'].map(k=>[k,config[k]]))});
}
export function advanceFishingPreview(state,event){
 if(!state||!active(state)||!configValid(state.config))return bad('inactive_session');
 if(!event||event.verified!==true||!same(state,event,[...scope,'sessionId'])||
 !integer(event.at)||event.at<state.lastAt||!positive(event.sequence)||
 event.sequence!==state.sequence+1)return bad('invalid_event');
 const next={...state,lastAt:event.at,sequence:event.sequence};
 const finish=reason=>good({...next,phase:'cancelled',reason});
 if(event.kind==='cancel'||event.reachVerified!==true||event.interrupted===true)return finish('interrupted');
 if(state.phase==='waiting'||state.phase==='bite'){
  if(event.at>=state.hookDeadline)return finish('missed_bite');
  if(event.at<state.biteAt){
   if(event.kind!=='tick')return bad('premature_hook');
   return good(next);
  }
  if(event.kind==='tick')return good({...next,phase:'bite'});
  if(event.kind!=='hook'||event.actionVerified!==true)return bad('invalid_hook');
  if(!integer(event.at+state.config.reelWindowMs))return bad('invalid_deadline');
  return good({...next,phase:'reeling',reelDeadline:event.at+state.config.reelWindowMs,lastSampleAt:event.at});
 }
 if(event.at>=state.reelDeadline)return finish('reel_timeout');
 if(event.kind==='tick'){
  if(event.at-state.lastSampleAt>state.config.maxSampleGapMs)return finish('reel_inactive');
  return good(next);
 }
 if(event.kind!=='reel_sample'||event.actionVerified!==true||!finite(event.tension)||
 event.tension<0||event.tension>1)return bad('invalid_reel_sample');
 const elapsed=event.at-state.lastSampleAt;
 if(elapsed<state.config.sampleIntervalMs)return bad('sample_too_fast');
 if(elapsed>state.config.maxSampleGapMs)return finish('reel_inactive');
 // Assisted controls may use a host-validated alternate input method; the
 // same sample timing, success count and tension limits apply.
 const balanced=event.tension>=state.config.minTension&&event.tension<=state.config.maxTension;
 const reelSamples=state.reelSamples+(balanced?1:0),strainSamples=balanced?0:state.strainSamples+1;
 const reeling={...next,lastSampleAt:event.at,reelSamples,strainSamples};
 if(strainSamples>=state.config.maxStrainSamples)return good({...reeling,phase:'cancelled',reason:'line_strain'});
 if(reelSamples>=state.config.requiredReelSamples)return good({...reeling,phase:'landed',completedAt:event.at});
 return good(reeling);
}
// Eligibility projection only. The host must seal the terminal state and bind
// it to the durable gather receipt; the bait, rod, node, fish and XP must be
// settled together. No item ID, item count, RNG, XP, or bait write here.
export function fishingCompletionEvidence(state){
 if(!state||state.phase!=='landed'||!integer(state.completedAt)||!configValid(state.config)||
 !scope.every(k=>id(state[k]))||!id(state.sessionId)||!id(state.spotId)||!id(state.rodId)||!id(state.baitId)||
 !integer(state.spotRevision)||!integer(state.rodRevision)||!integer(state.baitRevision)||
 typeof state.species!=='string'||!Object.hasOwn(FISHING_HABITATS,state.species)||
 !integer(state.reelSamples)||state.reelSamples!==state.config.requiredReelSamples)return null;
 return {sessionId:state.sessionId,...Object.fromEntries(scope.map(k=>[k,state[k]])),
 spotId:state.spotId,spotRevision:state.spotRevision,rodId:state.rodId,rodRevision:state.rodRevision,
 baitId:state.baitId,baitRevision:state.baitRevision,species:state.species,completedAt:state.completedAt,
 previewOnly:true,verified:false,productionReady:false};
}
