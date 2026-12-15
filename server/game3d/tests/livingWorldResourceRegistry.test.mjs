import test from 'node:test';
import assert from 'node:assert/strict';
import {projectResourceRegistry,nearbyGatheringNodes,inspectSkinningEligibility} from '../livingWorldResourceRegistry.mjs';
const actor={trusted:true,ownerId:'owner',characterId:'hero',scopeId:'world1'};
const def=(id,profession,toolKind)=>({id,profession,toolKind,itemId:id+'_material',quantity:1,xp:10,minLevel:1,minToolTier:1,respawnMs:100,reachM:2});
const definitions=[def('wood','logging','axe'),def('ore','mining','pickaxe'),def('herb','harvesting','sickle'),def('relic','archaeology','excavation_kit')];
const anchor=(id,kind,definitionId,x,extra={})=>({id,kind,definitionId,scopeId:'world1',approvedGatherAnchor:true,terrainVerified:true,walkableReachVerified:true,protectedArea:false,position:{x,y:0,z:0},revision:0,readyAt:0,...extra});
const anchors=[anchor('tree1','tree','wood',3,{species:'oak'}),anchor('ore1','ore','ore',2),anchor('herb1','plant','herb',1,{readyAt:200}),anchor('relic1','relic','relic',50)];
const project=(opts={})=>projectResourceRegistry({scopeId:'world1',anchors,definitions,maxNodes:10,...opts});
test('explicit approved anchors map to four gathering professions and deterministic order',()=>{
 const p=project();assert.equal(p.ok,true);assert.deepEqual(p.nodes.map(n=>n.profession),['harvesting','mining','archaeology','logging']);assert.equal(p.nodes[3].itemId,'wood_material');assert.equal(p.productionReady,false);
});
test('decorative, unapproved, protected, unreachable, foreign or duplicate anchors rejected',()=>{
 for(const patch of [{approvedGatherAnchor:false},{terrainVerified:false},{walkableReachVerified:false},{protectedArea:true},{scopeId:'world2'},{species:'unknown'},{definitionId:'ore'},{position:{x:NaN,y:0,z:0}},{revision:-1}])assert.equal(project({anchors:[{...anchors[0],...patch}]}).ok,false);
 assert.equal(project({anchors:[anchors[0],anchors[0]]}).ok,false);assert.equal(project({maxNodes:1}).ok,false);
});
test('invalid, duplicate or wrong-tool definitions fail closed',()=>{
 for(const patch of [{toolKind:'rod'},{xp:0},{minLevel:201},{quantity:0},{respawnMs:0},{reachM:Infinity}])assert.equal(project({definitions:[{...definitions[0],...patch}]}).ok,false);
 assert.equal(project({definitions:[definitions[0],definitions[0]]}).ok,false);
});
test('bounded interest query excludes far, depleted and other-room nodes',()=>{
 const registry=project(),q={registry,actor,position:{x:0,y:0,z:0},radius:5,maxResults:2,now:100};
 assert.deepEqual(nearbyGatheringNodes(q).nodes.map(n=>n.id),['ore1','tree1']);
 assert.deepEqual(nearbyGatheringNodes({...q,now:200,maxResults:1}).nodes.map(n=>n.id),['herb1']);
 assert.equal(nearbyGatheringNodes({...q,actor:{...actor,scopeId:'other'}}).ok,false);
});
const definition=def('hide','skinning','skinning_knife');
const corpse={deathId:'death1',entityId:'wolf1',definitionId:'hide',scopeId:'world1',deathVerified:true,skinnableVerified:true,claimed:false,revision:1,diedAt:10,expiresAt:100};
const entitlement={...actor,verified:true,deathId:'death1',deathRevision:1,lootRightsVerified:true,reachVerified:true};
const inspect=(opts={})=>inspectSkinningEligibility({actor,corpse,definition,entitlement,now:50,...opts});
test('skinning claim keyed by unique death, never by reusable monster template',()=>{
 const p=inspect();assert.equal(p.ok,true);assert.deepEqual(p.claimKey,['world1','death1']);assert.equal(p.claimed,false);assert.equal(p.rewardsIssued,false);
 assert.deepEqual(inspect({corpse:{...corpse,deathId:'death2'},entitlement:{...entitlement,deathId:'death2'}}).claimKey,['world1','death2']);
});
test('live, claimed, expired, foreign or unverified carcass rights cannot grant loot',()=>{
 for(const patch of [{deathVerified:false},{skinnableVerified:false},{claimed:true},{expiresAt:50},{diedAt:51},{scopeId:'world2'}])assert.equal(inspect({corpse:{...corpse,...patch}}).ok,false);
 for(const patch of [{verified:false},{ownerId:'other'},{deathRevision:0},{lootRightsVerified:false},{reachVerified:false}])assert.equal(inspect({entitlement:{...entitlement,...patch}}).ok,false);
});
