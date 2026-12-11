import test from 'node:test';
import assert from 'node:assert/strict';
import {planObjectiveCapture,projectCaptureEligibility,planTreasurySettlement,tallyFactionElection} from '../factionWarAuthorityPlanning.mjs';
const a='AXE_Faction_1',b='AXE_Faction_2',c='AXE_Faction_3';
const current={scopeId:'world1',townId:'town1',objective:'armory',homeFactionId:b,controllerFactionId:b,revision:0};
const proof={...current,id:'cap1',eventId:'war1',verified:true,expectedRevision:0,previousControllerFactionId:b,winnerFactionId:a,eventStartedAt:50,occurredAt:100,outcome:'victory'};
const plan=(receipt=proof,old=current)=>planObjectiveCapture({current:old,receipt,now:receipt.occurredAt,expiresAt:200});
const capture=plan().next;
test('capture advances only the targeted objective revision and records explicit expiry',()=>{
 const p=plan(); assert.equal(p.ok,true);assert.equal(p.next.revision,1);assert.equal(p.next.controllerFactionId,a);assert.equal(p.next.expiresAt,200);
 assert.deepEqual(p.uniqueReceiptKey,['world1','cap1']);assert.equal(p.productionReady,false);
});
test('unverified, wrong scope, objective, town, stale and same-owner receipts rejected',()=>{
 for(const patch of [{verified:false},{scopeId:'world2'},{objective:'treasury'},{townId:'town2'},{expectedRevision:1},{winnerFactionId:b},{previousControllerFactionId:c},{eventStartedAt:101},{outcome:'loss'}])assert.equal(plan({...proof,...patch}).ok,false);
 assert.equal(plan(proof,capture).ok,false);
 assert.equal(planObjectiveCapture({current,receipt:proof,now:100,expiresAt:100}).ok,false);
});
test('recapture by original faction revokes the prior occupation without granting own-town bonus',()=>{
 const p=plan({...proof,id:'cap2',expectedRevision:1,previousControllerFactionId:a,winnerFactionId:b,occurredAt:150},capture);
 assert.equal(p.ok,true);assert.equal(p.next.outcome,'restored');assert.equal(p.next.expiresAt,null);assert.equal(p.revokedCaptureId,'cap1');
});
const character={id:'hero',factionId:a};
const attendance={scopeId:'world1',eventId:'war1',captureId:'cap1',characterId:'hero',factionId:a,verified:true,onlineAtCapture:true,observedAt:100};
const evidence={...attendance,id:'ev1',kind:'healing',qualifies:true,occurredAt:75};
const eligibility=(contributions=[],overrides={})=>projectCaptureEligibility({capture,character,attendance,contributions,...overrides});
test('healers defenders and objective support qualify without kill count',()=>{
 for(const kind of ['damage','healing','defense','objective','support'])assert.equal(eligibility([{...evidence,kind}]).participated,true);
 assert.equal(eligibility().participated,false);
});
test('attendance and contribution proof cannot leak across character, faction, scope or time',()=>{
 for(const patch of [{verified:false},{scopeId:'world2'},{captureId:'cap2'},{characterId:'other'},{factionId:b},{occurredAt:49},{occurredAt:101},{qualifies:false},{kind:'idle'}])assert.equal(eligibility([{...evidence,...patch}]).participated,false);
 for(const patch of [{onlineAtCapture:false},{verified:false},{observedAt:99},{scopeId:'world2'},{characterId:'other'}])assert.equal(eligibility([],{attendance:{...attendance,...patch}}),null);
});
const treasury={...capture,objective:'treasury'};
const term={scopeId:'world1',factionId:a,termId:'term1',leaderId:'leader',viceIds:['vice1','vice2'],startsAt:0,endsAt:300,rosterVerified:true,rosterRevision:1,recipientWallets:[{characterId:'leader',walletId:'wallet1'},{characterId:'vice1',walletId:'wallet2'},{characterId:'vice2',walletId:'wallet3'}]};
const sale={scopeId:'world1',townId:'town1',captureId:'cap1',captureRevision:1,id:'sale1',sourceWalletId:'townwallet',currencyId:'gold',verified:true,status:'settled',refunded:false,settledAt:120,eligibleAmount:10000,availableRevenue:10000,termId:'term1',rosterRevision:1,sequence:0};
const settle=(overrides={})=>planTreasurySettlement({capture:treasury,sale,term,now:130,...overrides});
test('treasury journal conserves currency and rotates indivisible remainder',()=>{
 const p=settle();assert.equal(p.ok,true);assert.equal(p.pool,1000);assert.equal(p.entries.reduce((n,e)=>n+e.delta,0),0);assert.equal(p.entries[0].delta,-1000);
 assert.equal(p.entries[1].delta,334);assert.equal(settle({sale:{...sale,sequence:1}}).entries[2].delta,334);
 assert.deepEqual(p.uniqueReceiptKey,['world1','sale1']);assert.equal(p.productionReady,false);
});
test('no treasury settlement for wrong ownership, scope, expired capture, refund or unverified funds',()=>{
 for(const patch of [{verified:false},{refunded:true},{townId:'other'},{scopeId:'world2'},{captureRevision:0},{availableRevenue:9999},{settledAt:99},{settledAt:200},{rosterRevision:2},{sequence:-1},{sourceWalletId:'wallet1'}])assert.equal(settle({sale:{...sale,...patch}}).ok,false);
 assert.equal(settle({now:200}).ok,false);assert.equal(settle({capture}).ok,false);
 assert.equal(settle({term:{...term,recipientWallets:[...term.recipientWallets.slice(0,2),{characterId:'vice2',walletId:'wallet2'}]}}).ok,false);
 assert.equal(settle({term:{...term,endsAt:125}}).ok,false);
});
test('small treasury sale never creates money; zero pool posts no journal entries',()=>{
 const p=settle({sale:{...sale,eligibleAmount:9}});assert.equal(p.ok,true);assert.deepEqual(p.entries,[]);
});
const election={id:'el1',scopeId:'world1',factionId:a,opensAt:10,closesAt:20,rosterVerified:true,candidateIds:['x','y']};
const ballot=(i,candidateId)=>({id:'vote'+i,voterId:'voter'+i,candidateId,electionId:'el1',scopeId:'world1',factionId:a,verified:true,eligible:true,castAt:15});
const tally=(ballots,now=20)=>tallyFactionElection({election,ballots,now});
test('closed election determines a winner but does not appoint on tie or zero votes',()=>{
 assert.equal(tally([ballot(1,'x'),ballot(2,'x'),ballot(3,'y')]).winnerId,'x');
 const tied=tally([ballot(1,'x'),ballot(2,'y')]);assert.equal(tied.status,'tie');assert.equal(tied.winnerId,null);assert.deepEqual(tied.tiedIds,['x','y']);
 assert.equal(tally([]).status,'no_votes');assert.equal(tally([]).winnerId,null);
});
test('election rejects duplicate voters/receipts, cross-faction and late votes',()=>{
 const v=ballot(1,'x');for(const patch of [{voterId:v.voterId},{id:v.id},{factionId:b},{scopeId:'world2'},{candidateId:'z'},{castAt:20},{eligible:false},{verified:false}])assert.equal(tally([v,{...ballot(2,'y'),...patch}]).ok,false);
 assert.equal(tally([v],19).ok,false);
});
