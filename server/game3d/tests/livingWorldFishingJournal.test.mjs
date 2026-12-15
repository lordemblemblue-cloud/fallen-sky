import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFishingJournal} from '../livingWorldFishingJournal.mjs';
const actor={trusted:true,ownerId:'owner',characterId:'hero'};
const row=(i,extra={})=>({ownerId:'owner',characterId:'hero',scopeId:'world1',receiptId:'receipt'+i,sessionId:'cast'+i,species:'koi',committed:true,provenanceVerified:true,measurementVerified:true,completedAt:100+i,lengthMm:200+i,massGrams:300+i,...extra});
test('empty journal shows all four species without fabricated discoveries',()=>{
 const p=projectFishingJournal({actor,rows:[]});assert.equal(p.ok,true);assert.equal(p.catalogSpecies,4);assert.equal(p.discoveredSpecies,0);assert.equal(p.totalCatches,0);assert.equal(p.entries[0].bestLengthMm,null);
});
test('journal counts catches and separate length and weight records across verified scopes',()=>{
 const p=projectFishingJournal({actor,rows:[row(2,{lengthMm:400,massGrams:500}),row(1,{scopeId:'world2',lengthMm:300,massGrams:700}),row(3,{species:'tuna'})]});
 assert.equal(p.totalCatches,3);assert.equal(p.discoveredSpecies,2);assert.equal(p.entries[0].catches,2);assert.equal(p.entries[0].firstCaughtAt,101);assert.equal(p.entries[0].bestLengthMm,400);assert.equal(p.entries[0].bestMassGrams,700);assert.equal(p.rewardsIssued,false);
});
test('uncommitted foreign duplicate or unverified catch fails closed',()=>{
 for(const patch of [{committed:false},{ownerId:'other'},{characterId:'other'},{measurementVerified:false},{provenanceVerified:false},{species:'unknown'},{lengthMm:0},{massGrams:NaN},{sessionId:'cast1'},{receiptId:'receipt1'}])assert.equal(projectFishingJournal({actor,rows:[row(1),row(2,patch)]}).ok,false);
 assert.equal(projectFishingJournal({actor:{...actor,trusted:false},rows:[]}).ok,false);
});
