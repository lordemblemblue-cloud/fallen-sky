// Private, read-only bridge for canonical unit-item inventory slots (019).
// Never turn a visual inventory or browser-supplied proof into a spendable item.
// Each issued UUID is one unit, NOT a material stack. Synthetic stack revision
// is the locked inventory revision; the actual writer must recheck exact UUID,
// slot, ownership, provenance, custody and immutable consumption records.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__anon__','__default__'].includes(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const revision=x=>typeof x==='string'&&/^(0|[1-9][0-9]*)$/.test(x)?Number(x):x;
const bad=reason=>({ok:false,reason,productionReady:false});
export function projectProfessionInventory({actor,inventory,materialEvidence}={}){
 if(!actor||actor.trusted!==true||!id(actor.ownerId)||!id(actor.characterId)||!id(actor.scopeId)||
 !inventory||inventory.ok!==true||inventory.source!=='private-inventory-slots'||
 inventory.ownerId!==actor.ownerId||inventory.characterId!==actor.characterId||
 inventory.capacity!==200||!Array.isArray(inventory.slots)||inventory.slots.length>200||
 inventory.count!==inventory.slots.length||!int(revision(inventory.revision))||
 !Array.isArray(materialEvidence))return bad('invalid_inventory_projection');
 const rev=revision(inventory.revision),byId=new Map(),indices=new Set();
 for(const s of inventory.slots){
  if(!s||!uuid(s.itemInstanceId)||byId.has(s.itemInstanceId)||!int(s.slot)||s.slot>=200||
   indices.has(s.slot)||typeof s.definitionId!=='string'||!s.definitionId||
   typeof s.reservedForMarket!=='boolean'||!(s.equippedSlot===null||typeof s.equippedSlot==='string'))
   return bad('invalid_slot');
  byId.set(s.itemInstanceId,s);indices.add(s.slot);
 }
 const seen=new Set(),stacks=[];
 // Evidence is supplied only for potentially consumable material definitions.
 // Missing evidence means unavailable, not permission to consume.
 for(const e of materialEvidence){
  const s=byId.get(e?.itemInstanceId);
  if(!s||seen.has(e.itemInstanceId)||e.ownerId!==actor.ownerId||e.characterId!==actor.characterId||
   e.inventoryRevision!==rev||e.definitionId!==s.definitionId||!id(e.definitionId)||
   e.provenanceVerified!==true||e.materialDefinitionVerified!==true||
   e.unconsumedVerified!==true||e.custodyAvailable!==true)
   return bad('invalid_material_evidence');
  seen.add(e.itemInstanceId);
  if(s.equippedSlot!==null||s.reservedForMarket)continue;
  stacks.push({id:s.itemInstanceId,itemId:s.definitionId,quantity:1,revision:rev,
   ownerId:actor.ownerId,characterId:actor.characterId,availableForCraft:true});
 }
 return {ok:true,productionReady:false,ownerId:actor.ownerId,characterId:actor.characterId,
 scopeId:actor.scopeId,revision:rev,capacity:200,occupied:inventory.slots.length,
 freeSlots:200-inventory.slots.length,stacks};
}

// Output capacity only. A future writer must reserve these slots under the
// same inventory lock; a projection is not a reservation or a consumption.
export function quoteProfessionOutputCapacity({projection,consume=[],outputs}={}){
 if(!projection||projection.ok!==true||projection.productionReady!==false||
 !int(projection.freeSlots)||projection.freeSlots>200||!Array.isArray(projection.stacks)||
 !Array.isArray(consume)||!Array.isArray(outputs)||!outputs.length)return bad('invalid_capacity_request');
 const eligible=new Map(projection.stacks.map(x=>[x.id,x])),used=new Set();
 for(const c of consume){
  const s=eligible.get(c?.stackId);
  if(!s||used.has(c.stackId)||c.quantity!==1||c.nextQuantity!==0||
   c.expectedRevision!==projection.revision)return bad('invalid_unit_consumption');
  used.add(c.stackId);
 }
 let needed=0;
 for(const o of outputs){
  if(!o||!id(o.definitionId)||!int(o.quantity)||o.quantity<1||o.quantity>200)return bad('invalid_output');
  needed+=o.quantity;
 }
 const available=projection.freeSlots+used.size;
 if(needed>available)return bad('inventory_full');
 return {ok:true,productionReady:false,needed,available,remaining:available-needed,
 capacityReserved:false};
}
