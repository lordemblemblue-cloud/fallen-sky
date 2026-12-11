// LW16 private coordinator contract; not mounted. The adapter MUST use the
// canonical trusted character/item/inventory authorities in one durable
// transaction. No browser may instantiate this or supply verified snapshots.
// A test double is not proof of database atomicity or production readiness.
import {planGatheringReward} from './livingWorldProfessionPreview.mjs';
import {planProfessionRecipe} from './livingWorldRecipePreview.mjs';
import {quoteProfessionOutputCapacity} from './livingWorldInventoryProjection.mjs';
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__anon__','__default__'].includes(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const deny=reason=>({ok:false,reason,productionReady:false});
const sameActor=(a,b)=>a&&b&&a.ownerId===b.ownerId&&a.characterId===b.characterId&&a.scopeId===b.scopeId;
const validActor=a=>a?.trusted===true&&key(a.ownerId)&&key(a.characterId)&&key(a.scopeId);
const methods=['lockReceipt','readCommitted','lockSnapshot','applyPlan','recordCommit'];
const kinds=['gather','recipe'];

export function createLivingWorldSettlementCoordinator({store,resolveTrustedActor,verifyCompletion,clock,maxReceiptAgeMs}={}){
 if(typeof store?.transaction!=='function'||typeof resolveTrustedActor!=='function'||
 typeof verifyCompletion!=='function'||typeof clock!=='function'||!int(maxReceiptAgeMs)||maxReceiptAgeMs===0)
  throw Error('Private settlement dependencies and explicit receipt lifetime required');
 async function settle({serverContext,kind,completionId}={}){
  if(!kinds.includes(kind)||!key(completionId))return deny('invalid_request');
  const resolved=await resolveTrustedActor(serverContext);
  if(!validActor(resolved))return deny('unverified_actor');
  const actor=Object.freeze({trusted:true,ownerId:resolved.ownerId,characterId:resolved.characterId,scopeId:resolved.scopeId});
  // The verifier resolves an independently recorded engine completion, not
  // request fields. Fingerprint binds the immutable canonical proof.
  const proof=await verifyCompletion({actor,kind,completionId});
  if(!proof||proof.verified!==true||proof.kind!==kind||proof.completionId!==completionId||
   !sameActor(actor,proof)||!key(proof.receiptId)||!int(proof.completedAt)||
   typeof proof.digest!=='string'||!/^[a-f0-9]{64}$/.test(proof.digest))return deny('unverified_completion');
  const binding=Object.freeze({ownerId:actor.ownerId,characterId:actor.characterId,scopeId:actor.scopeId,
   kind,completionId,receiptId:proof.receiptId,digest:proof.digest});
  const committed=await store.transaction(async tx=>{
   if(!methods.every(m=>typeof tx?.[m]==='function'))throw Error('Incomplete transaction adapter');
   // Global receipt identity: no reuse across actors, kinds or scopes.
   // Implement lock + uniqueness in DB, including initially absent rows.
   await tx.lockReceipt(binding.receiptId);
   const prior=await tx.readCommitted(binding.receiptId);
   if(prior){
    if(!sameActor(actor,prior)||!['kind','completionId','receiptId','digest'].every(k=>prior[k]===binding[k]))
     return deny('conflicting_receipt');
    return {ok:true,replayed:true,result:prior.result,productionReady:false};
   }
   const now=clock();
   if(!int(now)||proof.completedAt>now||now-proof.completedAt>maxReceiptAgeMs)return deny('stale_completion');
   // Snapshot loads locked canonical node/tool/progress/inventory or station/
   // recipe/progress/inventory; no state from caller. Receipt must be re-read
   // and cross-checked against verified completion under the same transaction.
   const state=await tx.lockSnapshot(binding);
   if(!state||!sameActor(actor,state.receipt)||state.receipt.id!==binding.receiptId||
    state.receipt.completedAt!==proof.completedAt||state.receiptDigest!==binding.digest||
    state.receipt.verified!==true||state.inventoryCapacityReserved!==true||
    !state.inventory||!sameActor(actor,state.inventory)||!int(state.inventory.revision)||
    state.inventory.revision>=Number.MAX_SAFE_INTEGER||
    !state.progress||state.receipt.progressRevision!==state.progress.revision||
    state.receipt.inventoryRevision!==state.inventory.revision)return deny('invalid_locked_snapshot');
   const input={...state,actor,now:proof.completedAt};
   // Cooldown begins at commit time, not stale receipt time; a currently
   // unavailable resource cannot be claimed by a late completion.
   if(kind==='gather'&&(!state.node||state.node.readyAt>now||!int(now+state.node.respawnMs)))return deny('unavailable_node');
   const plan=kind==='gather'?planGatheringReward(input):planProfessionRecipe(input);
   if(!plan.ok)return plan;
   const capacity=quoteProfessionOutputCapacity({projection:state.inventory,
    consume:kind==='recipe'?plan.consume:[],outputs:kind==='recipe'?plan.outputs:[plan.itemGrant]});
   if(!capacity.ok)return capacity;
   if(kind==='gather'){
    plan.nodeNext.readyAt=now+state.node.respawnMs;
    plan.expected.inventoryRevision=state.inventory.revision;
    plan.inventoryNextRevision=state.inventory.revision+1;
   }
   // Writer must check all expected revisions, material/item conservation,
   // inventory capacity and exact changed rows. A false/throw MUST abort
   // and roll back every mutation, including any receipt reservation.
   const result=await tx.applyPlan({binding,plan});
   if(!result||result.applied!==true||result.receiptId!==binding.receiptId||
    result.progressRevision!==plan.progressNext.revision||
    result.inventoryRevision!==plan.inventoryNextRevision)throw Error('Atomic settlement mismatch');
   if(await tx.recordCommit({...binding,result})!==true)throw Error('Receipt commit failed');
   return {ok:true,replayed:false,result,productionReady:false};
  });
  return committed;
 }
 return Object.freeze({settle,productionReady:false});
}
