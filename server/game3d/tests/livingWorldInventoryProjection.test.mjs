import test from 'node:test';
import assert from 'node:assert/strict';
import {projectProfessionInventory,quoteProfessionOutputCapacity} from '../livingWorldInventoryProjection.mjs';
const actor={trusted:true,ownerId:'owner',characterId:'hero',scopeId:'world1'};
const uid=i=>'00000000-0000-0000-0000-'+String(i).padStart(12,'0');
const slot=(i,extra={})=>({slot:i,itemInstanceId:uid(i),definitionId:'ore',equippedSlot:null,reservedForMarket:false,...extra});
const inventory={ok:true,source:'private-inventory-slots',ownerId:'owner',characterId:'hero',capacity:200,count:4,revision:'7',slots:[slot(0),slot(1),slot(2,{reservedForMarket:true}),slot(3,{equippedSlot:'weapon'})]};
const evidence=i=>({itemInstanceId:uid(i),ownerId:'owner',characterId:'hero',inventoryRevision:7,definitionId:'ore',provenanceVerified:true,materialDefinitionVerified:true,unconsumedVerified:true,custodyAvailable:true});
const project=(opts={})=>projectProfessionInventory({actor,inventory,materialEvidence:[0,1,2,3].map(evidence),...opts});
test('canonical UUID inventory yields one unit each and excludes listed or equipped items',()=>{
 const p=project();assert.equal(p.ok,true);assert.equal(p.revision,7);assert.equal(p.freeSlots,196);
 assert.deepEqual(p.stacks.map(s=>[s.id,s.quantity]),[[uid(0),1],[uid(1),1]]);
 assert.equal(p.productionReady,false);
});
test('missing evidence never becomes spendable, foreign or reused evidence fails closed',()=>{
 assert.equal(project({materialEvidence:[]}).stacks.length,0);
 for(const patch of [{ownerId:'other'},{characterId:'other'},{inventoryRevision:6},{provenanceVerified:false},{unconsumedVerified:false},{materialDefinitionVerified:false},{custodyAvailable:false},{definitionId:'sword'}])
 assert.equal(project({materialEvidence:[{...evidence(0),...patch}]}).ok,false);
 assert.equal(project({materialEvidence:[evidence(0),evidence(0)]}).ok,false);
});
test('reject malformed duplicate or out of bounds inventory slot projections',()=>{
 for(const slots of [[slot(0),slot(0)],[slot(200)],[slot(0,{itemInstanceId:'fake'})],[slot(0),slot(1,{slot:0})]])
 assert.equal(project({inventory:{...inventory,slots,count:slots.length}}).ok,false);
 assert.equal(project({inventory:{...inventory,revision:'9007199254740992'}}).ok,false);
});
test('full inventory can craft only if verified ingredients release sufficient slots',()=>{
 const slots=Array.from({length:200},(_,i)=>slot(i));
 const p=project({inventory:{...inventory,count:200,slots},materialEvidence:[evidence(0),evidence(1)]});
 const use=i=>({stackId:uid(i),quantity:1,nextQuantity:0,expectedRevision:7});
 const q=(consume,quantity)=>quoteProfessionOutputCapacity({projection:p,consume,outputs:[{definitionId:'ingot',quantity}]});
 assert.equal(q([],1).reason,'inventory_full');
 assert.equal(q([use(0),use(1)],2).remaining,0);
 assert.equal(q([use(0)],2).reason,'inventory_full');
 assert.equal(q([use(0),use(0)],1).reason,'invalid_unit_consumption');
 assert.equal(q([use(2)],1).reason,'invalid_unit_consumption');
 assert.equal(q([use(0)],1).capacityReserved,false);
});
