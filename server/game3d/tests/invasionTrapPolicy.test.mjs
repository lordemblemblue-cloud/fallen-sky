import test from 'node:test';
import assert from 'node:assert/strict';
import {INVASION_TRAP_TYPES,planInvasionTrapPlacement,planInvasionTrapTrigger} from '../invasionTrapPolicy.mjs';
const event={id:'war1',lobbyId:'lobby1',territoryId:'winter',phase:'active',attackerFactionId:'f1',defenderFactionId:'f2',startsAt:0,endsAt:10000};
const pos=(x=0)=>({x,y:0,z:0});
const scope={invasionId:event.id,lobbyId:event.lobbyId,territoryId:event.territoryId};
const member=(over={})=>({id:'p1',...scope,factionId:'f1',verified:true,participating:true,alive:true,position:pos(),...over});
const config={perPlayer:2,perFaction:4,perArea:3,areaRadius:5,placementRange:4,minSpacing:1,armingMs:100,lifetimeMs:5000,cooldownMs:500};
const placement=(over={})=>planInvasionTrapPlacement({event,actor:member(),type:'frost_snare',position:pos(),terrain:{...scope,type:'frost_snare',position:pos(),placeable:true,protected:false,blocksRequiredRoute:false},config,traps:[],lastPlacedAt:null,now:1000,...over});
const trap=(over={})=>({...placement().proposal,id:'t1',...over});
const trigger=(over={})=>planInvasionTrapTrigger({event,trap:trap(),target:member({id:'p2',factionId:'f2'}),terrain:{...scope,position:pos(),protected:false},triggerRadius:2,now:1200,...over});
test('all roles, both invasion sides and each trap type are eligible',()=>{
 for(const role of ['leader','vice','member'])for(const factionId of ['f1','f2'])for(const type of INVASION_TRAP_TYPES){
  const r=placement({actor:member({role,factionId}),type,terrain:{...scope,type,position:pos(),placeable:true,protected:false,blocksRequiredRoute:false}});
  assert.equal(r.ok,true);assert.equal(r.proposal.factionId,factionId);
 }
});
test('nonparticipant, wrong lobby, third party, dead or unverified are refused',()=>{
 for(const invalid of [{participating:false},{lobbyId:'lobby2'},{factionId:'f3'},{alive:false},{verified:false}]){
  assert.equal(placement({actor:member(invalid)}).reason,'not_participant');
 }
});
test('event boundaries, invalid config and protected placement fail closed',()=>{
 assert.equal(placement({now:10000}).reason,'event_inactive');
 assert.equal(placement({event:{...event,phase:'preparing'}}).reason,'event_inactive');
 assert.equal(placement({config:null}).ok,false);
 assert.equal(placement({terrain:null}).ok,false);
 const terrain={...scope,type:'frost_snare',position:pos(),placeable:true,protected:false,blocksRequiredRoute:false};
 for(const over of [{protected:true},{blocksRequiredRoute:true},{placeable:false},{position:pos(2)},{lobbyId:'lobby2'}])assert.equal(placement({terrain:{...terrain,...over}}).reason,'protected_or_invalid_terrain');
 assert.equal(placement({now:9950}).reason,'insufficient_event_time');
});
test('range, cooldown, spacing and placement budgets apply to everyone',()=>{
 assert.equal(placement({actor:member({position:pos(9)})}).reason,'out_of_range');
 assert.equal(placement({lastPlacedAt:999}).reason,'cooldown');
 assert.equal(placement({traps:[trap()]}).reason,'spacing');
 assert.equal(placement({config:{...config,perPlayer:1},traps:[trap()]}).reason,'player_cap');
 assert.equal(placement({config:{...config,perFaction:1},traps:[trap({ownerId:'p3'})]}).reason,'faction_cap');
 assert.equal(placement({config:{...config,perArea:1},traps:[trap({ownerId:'p3',factionId:'f2'})]}).reason,'area_cap');
 assert.equal(placement({traps:[trap(),trap()]}).reason,'ambiguous_snapshot');
 assert.equal(placement({traps:[trap({lobbyId:'other'})]}).ok,true);
});
test('only hostile participating players in range can trigger armed traps',()=>{
 assert.equal(trigger().ok,true);
 assert.equal(trigger({target:member()}).reason,'not_hostile');
 assert.equal(trigger({target:member({factionId:'f3'})}).reason,'not_hostile');
 assert.equal(trigger({now:1099}).reason,'trap_inactive');
 assert.equal(trigger({now:6000}).reason,'trap_inactive');
 assert.equal(trigger({trap:trap({status:'consumed'})}).reason,'trap_inactive');
 assert.equal(trigger({terrain:{...scope,position:pos(),protected:true}}).reason,'protected_target');
 assert.equal(trigger({target:member({factionId:'f2',position:pos(9)}),terrain:{...scope,position:pos(9),protected:false}}).reason,'out_of_range');
});
test('event ending clips trap lifetime and prevents trigger',()=>{
 const r=placement({now:9000});assert.equal(r.proposal.expiresAt,10000);
 assert.equal(trigger({trap:{...r.proposal,id:'t2'},now:10000}).ok,false);
});
