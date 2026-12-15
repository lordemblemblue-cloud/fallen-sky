import test from 'node:test';
import assert from 'node:assert/strict';
import {createLivingWorldSettlementCoordinator} from '../livingWorldSettlementCoordinator.mjs';
const actor={trusted:true,ownerId:'owner',characterId:'hero',scopeId:'world1'};
const digest='a'.repeat(64);
const receipt={id:'receipt1',verified:true,ownerId:'owner',characterId:'hero',scopeId:'world1',nodeId:'node1',nodeRevision:3,toolId:'rod1',toolRevision:2,profession:'fishing',completedAt:100,reachVerified:true,actionVerified:true,interrupted:false,progressRevision:4,inventoryRevision:5};
const snapshot={receipt,receiptDigest:digest,inventoryCapacityReserved:true,inventory:{...actor,ok:true,productionReady:false,revision:5,freeSlots:200,occupied:0,capacity:200,stacks:[]},progress:{...actor,profession:'fishing',revision:4,xp:0},
 node:{id:'node1',definitionId:'fishspot1',scopeId:'world1',profession:'fishing',revision:3,minLevel:1,minToolTier:1,xp:100,quantity:2,itemId:'fish1',readyAt:20,respawnMs:50},
 tool:{...actor,id:'rod1',kind:'rod',tier:1,durability:5,revision:2,equipped:true}};
const proof={...actor,verified:true,kind:'gather',completionId:'complete1',receiptId:'receipt1',completedAt:100,digest};
const request={serverContext:'session',kind:'gather',completionId:'complete1'};
function harness(options={}){
 const db={journal:new Map(),applied:0,lastPlan:null};
 // Serialized in-memory transaction double only: rollback by copy. This
 // checks coordinator ordering and error paths, not real DB guarantees.
 let queue=Promise.resolve();
 const store={transaction(fn){
  const task=queue.then(async()=>{
   const draft={journal:new Map(db.journal),applied:db.applied,lastPlan:db.lastPlan};
   const tx={lockReceipt:async()=>{},readCommitted:async id=>draft.journal.get(id),
    lockSnapshot:async()=>options.snapshot||snapshot,
    applyPlan:async({binding,plan})=>{draft.applied++;draft.lastPlan=plan;return {applied:true,receiptId:binding.receiptId,progressRevision:plan.progressNext.revision,inventoryRevision:plan.inventoryNextRevision,...options.applyResult}},
    recordCommit:async record=>{if(options.failRecord)return false;draft.journal.set(record.receiptId,record);return true}};
   const result=await fn(tx);Object.assign(db,draft);return result;
  });queue=task.catch(()=>{});return task;
 }};
 const coordinator=createLivingWorldSettlementCoordinator({store,resolveTrustedActor:async()=>options.actor||actor,
 verifyCompletion:async()=>options.proof||proof,clock:()=>options.now??110,maxReceiptAgeMs:50});
 return {db,coordinator,options};
}
test('gather transaction applies XP, material, tool and cooldown plan once',async()=>{
 const h=harness();const result=await h.coordinator.settle(request);
 assert.equal(result.ok,true);assert.equal(result.replayed,false);assert.equal(result.productionReady,false);
 assert.equal(h.db.applied,1);assert.equal(h.db.lastPlan.nodeNext.readyAt,160);
 assert.equal(h.db.lastPlan.expected.inventoryRevision,5);assert.equal(h.db.lastPlan.inventoryNextRevision,6);
 assert.equal(h.db.journal.size,1);
});
test('concurrent retry returns original commit without duplicate reward',async()=>{
 const h=harness();const results=await Promise.all([h.coordinator.settle(request),h.coordinator.settle(request)]);
 assert.equal(results.filter(x=>x.replayed).length,1);assert.equal(h.db.applied,1);
 assert.deepEqual(results[0].result,results[1].result);
 h.options.now=1000;assert.equal((await h.coordinator.settle(request)).replayed,true);
});
test('receipt collision, foreign owner and unverified engine proof fail closed',async()=>{
 const h=harness();await h.coordinator.settle(request);h.options.proof={...proof,digest:'b'.repeat(64)};
 assert.equal((await h.coordinator.settle(request)).reason,'conflicting_receipt');
 for(const override of [{actor:{...actor,trusted:false}},{proof:{...proof,ownerId:'other'}},{proof:{...proof,verified:false}}]){
  const x=harness(override);assert.equal((await x.coordinator.settle(request)).ok,false);assert.equal(x.db.applied,0);
 }
});
test('freshness, inventory capacity, scope and receipt revisions checked before writing',async()=>{
 for(const opts of [{now:151},{now:99},{snapshot:{...snapshot,inventoryCapacityReserved:false}},
 {snapshot:{...snapshot,inventory:{...snapshot.inventory,scopeId:'other'}}},
 {snapshot:{...snapshot,receipt:{...receipt,progressRevision:3}}},
 {snapshot:{...snapshot,receipt:{...receipt,inventoryRevision:4}}},
 {snapshot:{...snapshot,receiptDigest:'b'.repeat(64)}}]){
  const h=harness(opts);assert.equal((await h.coordinator.settle(request)).ok,false);assert.equal(h.db.applied,0);
 }
});
test('write mismatch and journal failure roll back the entire transaction double',async()=>{
 for(const opts of [{applyResult:{inventoryRevision:5}},{applyResult:{applied:false}},{failRecord:true}]){
  const h=harness(opts);await assert.rejects(h.coordinator.settle(request));assert.equal(h.db.applied,0);assert.equal(h.db.journal.size,0);
 }
});
test('recipe path uses same receipt gate and material/output plan',async()=>{
 const recipe={id:'smelt1',revision:1,profession:'smelting',minLevel:1,xp:90,stationKind:'forge',stationTier:1,inputs:[{itemId:'ore',quantity:4}],outputs:[{itemId:'ingot',quantity:1}]};
 const recipeSnapshot={...snapshot,recipe,station:{id:'forge1',scopeId:'world1',kind:'forge',tier:1,revision:3,available:true},
 progress:{...snapshot.progress,profession:'smelting'},inventory:{...snapshot.inventory,freeSlots:196,occupied:4,stacks:Array.from({length:4},(_,i)=>({id:'ore'+i,itemId:'ore',quantity:1,revision:5,ownerId:'owner',characterId:'hero',availableForCraft:true}))},
 receipt:{...receipt,recipeId:'smelt1',recipeRevision:1,stationId:'forge1',stationRevision:3,unlockedRecipeVerified:true,outputCapacityReserved:true}};
 const h=harness({snapshot:recipeSnapshot,proof:{...proof,kind:'recipe'}});
 const result=await h.coordinator.settle({...request,kind:'recipe'});
 assert.equal(result.ok,true);assert.equal(h.db.lastPlan.consume.length,4);assert.equal(h.db.lastPlan.consume[0].nextQuantity,0);assert.deepEqual(h.db.lastPlan.outputs,[{definitionId:'ingot',quantity:1}]);
});

test('full inventory rejects gathering without committing any rewards',async()=>{
 const h=harness({snapshot:{...snapshot,inventory:{...snapshot.inventory,freeSlots:0,occupied:200}}});
 assert.equal((await h.coordinator.settle(request)).reason,'inventory_full');assert.equal(h.db.applied,0);
});
