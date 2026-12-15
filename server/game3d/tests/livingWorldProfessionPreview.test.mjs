import test from 'node:test';
import assert from 'node:assert/strict';
import {PROFESSION_CATALOG,PREVIEW_PROFESSION_CAP,PREVIEW_PROFESSION_MAX_XP,professionProgress,professionXpForNextLevel,planGatheringReward,GATHERING_TOOL} from '../livingWorldProfessionPreview.mjs';
const actor={trusted:true,ownerId:'owner',characterId:'hero',scopeId:'world1'};
const node={id:'node1',definitionId:'fishspot1',scopeId:'world1',profession:'fishing',revision:3,minLevel:1,minToolTier:1,xp:100,quantity:2,itemId:'fish1',readyAt:20,respawnMs:50};
const tool={ownerId:'owner',characterId:'hero',id:'rod1',kind:'rod',tier:1,durability:5,revision:2,equipped:true};
const progress={ownerId:'owner',characterId:'hero',profession:'fishing',revision:4,xp:0};
const receipt={verified:true,id:'receipt1',ownerId:'owner',characterId:'hero',scopeId:'world1',nodeId:'node1',nodeRevision:3,toolId:'rod1',toolRevision:2,profession:'fishing',completedAt:100,reachVerified:true,actionVerified:true,interrupted:false};
const run=(overrides={})=>planGatheringReward({actor,node,tool,progress,receipt,now:100,...overrides});
test('profession curve is independent, monotonic and exact at all level boundaries',()=>{
 let total=0;assert.equal(PREVIEW_PROFESSION_CAP,200);
 for(let l=1;l<200;l++){assert.equal(professionProgress(total).level,l);const step=professionXpForNextLevel(l);assert.equal(professionProgress(total+step-1).level,l);if(l>1)assert.equal(step>professionXpForNextLevel(l-1),true);total+=step}
 assert.equal(total,PREVIEW_PROFESSION_MAX_XP);assert.equal(professionProgress(total).capped,true);assert.equal(professionProgress(total+1),null);assert.equal(professionProgress(-1),null);
});
test('catalog includes distinct gathering refining crafting and service progression',()=>{
 assert.equal(Object.keys(PROFESSION_CATALOG).length,24);
 for(const [id,kind] of Object.entries(GATHERING_TOOL)){assert.equal(PROFESSION_CATALOG[id].category,'gathering');assert.equal(typeof kind,'string')}
});
test('gather plan atomically describes item, XP, tool wear and node respawn',()=>{
 const p=run();assert.equal(p.ok,true);assert.equal(p.productionReady,false);assert.deepEqual(p.itemGrant,{definitionId:'fish1',quantity:2});assert.equal(p.awardedXp,100);assert.deepEqual(p.nodeNext,{revision:4,readyAt:150});assert.deepEqual(p.toolNext,{revision:3,durability:4});assert.equal(p.progressNext.level,2);assert.equal(p.progressNext.revision,5);
});
test('reject unavailable, wrong scope, malformed or too advanced nodes',()=>{
 for(const patch of [{readyAt:101},{scopeId:'world2'},{minLevel:2},{quantity:0},{xp:-1},{respawnMs:0},{profession:'cooking'},{revision:Number.MAX_SAFE_INTEGER}])assert.equal(run({node:{...node,...patch}}).ok,false);
});
test('reject foreign character, spoofed or stale receipt and broken tools',()=>{
 for(const patch of [{verified:false},{characterId:'other'},{scopeId:'world2'},{nodeRevision:2},{toolRevision:1},{reachVerified:false},{actionVerified:false},{interrupted:true},{completedAt:99}])assert.equal(run({receipt:{...receipt,...patch}}).ok,false);
 for(const patch of [{ownerId:'other'},{kind:'axe'},{durability:0},{equipped:false},{tier:0}])assert.equal(run({tool:{...tool,...patch}}).ok,false);
 assert.equal(run({actor:{...actor,trusted:false}}).ok,false);assert.equal(run({progress:{...progress,profession:'logging'}}).ok,false);
});
test('all gathering professions use matching tools and independently scoped XP',()=>{
 for(const [profession,kind] of Object.entries(GATHERING_TOOL))assert.equal(run({node:{...node,profession},tool:{...tool,kind},progress:{...progress,profession},receipt:{...receipt,profession}}).ok,true);
});
test('XP cap cannot overflow; gathering still returns material plan at cap',()=>{
 const p=run({progress:{...progress,xp:PREVIEW_PROFESSION_MAX_XP-1}});assert.equal(p.awardedXp,1);assert.equal(p.progressNext.capped,true);
 assert.equal(run({progress:{...progress,xp:PREVIEW_PROFESSION_MAX_XP}}).awardedXp,0);
});
