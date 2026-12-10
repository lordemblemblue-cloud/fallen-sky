import test from 'node:test';
import assert from 'node:assert/strict';
import { invasionBonusAt, quoteCapturedTownRevenue, quoteLeadershipRevenue, canAppointVice, FACTION_VICE_LIMIT, isCharacterCreationFaction, isWorldFaction, IN_GAME_FACTION_ID } from '../factionWorldEventPolicy.mjs';
const f='AXE_Faction_1', enemy='AXE_Faction_2';
const player={id:'hero',factionId:f};
const row=(townId='town1', objective='armory', homeFactionId=enemy, participated=true, onlineAtCapture=true)=>({
 townId, captureId:townId+'_'+objective, objective, homeFactionId, controllerFactionId:f,
 outcome:'victory', startsAt:100, expiresAt:200,
 eligibility:{characterId:player.id,captureId:townId+'_'+objective,factionId:f,participated,onlineAtCapture},
});
const calc=(captures,mode='pve',now=150,who=player)=>invasionBonusAt({captures,player:who,mode,now});
test('two different foreign armories stack full bonuses additively in both combat modes',()=>{
 const rows=[row(),row('town2','armory','AXE_Faction_3')];
 assert.deepEqual(calc(rows),{mode:'pve',fullArmories:2,partialArmories:0,bonuses:{attackPercent:30,criticalStrikePercent:10,criticalDefensePercent:10}});
 assert.deepEqual(calc(rows,'pvp').bonuses,{damagePercent:30,defensePercent:20,hitChancePercent:20,dodgeRatePercent:20});
});
test('eligibility is evaluated per capture: participants full, online nonparticipants reduced, offline zero',()=>{
 const rows=[row(),row('town2','armory',enemy,false),row('town3','armory',enemy,true,false)];
 assert.deepEqual(calc(rows),{mode:'pve',fullArmories:1,partialArmories:1,bonuses:{attackPercent:22,criticalStrikePercent:8,criticalDefensePercent:8}});
 assert.deepEqual(calc(rows,'pvp').bonuses,{damagePercent:25.5,defensePercent:17,hitChancePercent:17,dodgeRatePercent:17});
 assert.equal(calc(rows,'pve',150,{id:'different',factionId:f}).fullArmories,0);
 assert.equal(calc(rows,'pve',150,{id:'hero',factionId:enemy}).fullArmories,0);
 assert.equal(calc([{...row(),eligibility:{...row().eligibility,captureId:'old'}}]).fullArmories,0);
});
test('treasury and armory remain independent; income is scoped to one captured town',()=>{
 const treasury=row('town1','treasury'), armory=row('town1');
 assert.equal(calc([treasury]).fullArmories,0);
 const quote=captures=>quoteCapturedTownRevenue({captures,townId:'town1',factionId:f,eligibleAmount:10000,recipientIds:['leader','vice'],now:150});
 assert.equal(quote([armory]),null);
 assert.deepEqual(quote([armory,treasury]),{townId:'town1',captureId:'town1_treasury',factionId:f,pool:1000,payouts:[{id:'leader',amount:500},{id:'vice',amount:500}]});
 assert.equal(quote([row('town2','treasury')]),null);
 assert.equal(quote([treasury,treasury]),null);
 assert.equal(quote([{...treasury,controllerFactionId:enemy}]),null);
});
test('expired, not yet active, defeated, recaptured, ambiguous and repeated records fail closed',()=>{
 for(const [rows,now] of [[[row()],99],[[row()],200],[[{...row(),outcome:'loss'}],150],[[row('home','armory',f)],150],[[row(),row()],150],[[row(),{...row(),controllerFactionId:enemy}],150],[[{...row(),expiresAt:undefined}],150],[[row(),{...row('town2'),captureId:row().captureId}],150]]) assert.equal(calc(rows,'pve',now).fullArmories,0);
 assert.equal(calc([row()],'unknown'),null);
});
test('fourth faction participates in world rules but is never a creation choice',()=>{
 assert.equal(isWorldFaction(IN_GAME_FACTION_ID),true);
 assert.equal(isCharacterCreationFaction(IN_GAME_FACTION_ID),false);
 for(const id of [f,enemy,'AXE_Faction_3']) assert.equal(isCharacterCreationFaction(id),true);
 assert.equal(isWorldFaction('fake'),false);
 assert.equal(calc([row('fourth','armory',IN_GAME_FACTION_ID)]).fullArmories,1);
 const fourthPlayer={id:'hero',factionId:IN_GAME_FACTION_ID};
 const capture={...row(),controllerFactionId:IN_GAME_FACTION_ID,eligibility:{...row().eligibility,factionId:IN_GAME_FACTION_ID}};
 assert.equal(calc([capture],'pve',150,fourthPlayer).fullArmories,1);
});
test('10 percent revenue pool conserves integer currency and is split evenly',()=>{
 const q=quoteLeadershipRevenue(10001,['b','a','c']);
 assert.deepEqual(q,{pool:1000,payouts:[{id:'a',amount:334},{id:'b',amount:333},{id:'c',amount:333}]});
 assert.equal(quoteLeadershipRevenue(100,['a','a']),null);
 assert.equal(quoteLeadershipRevenue(-1,['a']),null);
 assert.equal(quoteLeadershipRevenue(1.2,['a']),null);
 assert.equal(quoteLeadershipRevenue(100,[]),null);
 assert.equal(quoteLeadershipRevenue(100,Array.from({length:17},(_,i)=>'p'+i)),null);
 const max=quoteLeadershipRevenue(Number.MAX_SAFE_INTEGER,Array.from({length:16},(_,i)=>'p'+i));
 assert.equal(max.payouts.reduce((n,p)=>n+p.amount,0),max.pool);
});
test('only current same-faction leader may appoint an eligible fifteenth vice',()=>{
 const data={actor:{id:'leader',factionId:f},candidate:{id:'new',factionId:f},termId:'term',now:150,faction:{id:f,leaderId:'leader',termId:'term',termStartsAt:100,termEndsAt:200,viceIds:Array.from({length:14},(_,i)=>'p'+i)}};
 assert.equal(FACTION_VICE_LIMIT,15);
 assert.equal(canAppointVice(data),true);
 assert.equal(canAppointVice({...data,faction:{...data.faction,viceIds:[...data.faction.viceIds,'p14']}}),false);
 assert.equal(canAppointVice({...data,actor:{id:'p0',factionId:f}}),false);
 assert.equal(canAppointVice({...data,candidate:{id:'new',factionId:enemy}}),false);
 assert.equal(canAppointVice({...data,candidate:{id:'p0',factionId:f}}),false);
 assert.equal(canAppointVice({...data,now:200}),false);
 assert.equal(canAppointVice({...data,termId:'old'}),false);
});
