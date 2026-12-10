import test from 'node:test';
import assert from 'node:assert/strict';
import { invasionBonusAt, quoteLeadershipRevenue, canAppointVice, FACTION_VICE_LIMIT } from '../factionWorldEventPolicy.mjs';
const f='AXE_Faction_1', enemy='AXE_Faction_2';
test('invasion benefits only the winning faction during its explicit reward window',()=>{
 const row={outcome:'victory',winnerFactionId:f,defenderFactionId:enemy,startsAt:100,expiresAt:200};
 assert.deepEqual(invasionBonusAt(row,f,100),{attackPercent:15,criticalStrikePercent:5,criticalDefensePercent:5});
 for(const [record,id,now] of [[row,enemy,150],[row,f,99],[row,f,200],[{...row,outcome:'loss'},f,150],[{...row,defenderFactionId:f},f,150],[{...row,expiresAt:undefined},f,150]]) assert.equal(invasionBonusAt(record,id,now),null);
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
