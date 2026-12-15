import test from 'node:test';
import assert from 'node:assert/strict';
import {planProfessionRecipe} from '../livingWorldRecipePreview.mjs';
const actor={trusted:true,ownerId:'owner',characterId:'hero',scopeId:'world1'};
const recipe={id:'smelt1',revision:1,profession:'smelting',minLevel:1,xp:90,stationKind:'forge',stationTier:1,inputs:[{itemId:'ore',quantity:4}],outputs:[{itemId:'ingot',quantity:1}]};
const station={id:'forge1',scopeId:'world1',kind:'forge',tier:1,revision:3,available:true};
const progress={ownerId:'owner',characterId:'hero',profession:'smelting',revision:0,xp:0};
const stack=(id,quantity,extra={})=>({id,itemId:'ore',quantity,ownerId:'owner',characterId:'hero',revision:1,availableForCraft:true,...extra});
const inventory={ownerId:'owner',characterId:'hero',revision:5,stacks:[stack('b',3),stack('a',2)]};
const receipt={id:'craft1',verified:true,ownerId:'owner',characterId:'hero',scopeId:'world1',recipeId:'smelt1',recipeRevision:1,stationId:'forge1',stationRevision:3,inventoryRevision:5,progressRevision:0,completedAt:100,reachVerified:true,unlockedRecipeVerified:true,actionVerified:true,interrupted:false,outputCapacityReserved:true};
const run=(overrides={})=>planProfessionRecipe({actor,recipe,station,progress,inventory,receipt,now:100,...overrides});
test('refining plan consumes exact quantities across stacks, grants output and independent XP',()=>{
 const p=run();assert.equal(p.ok,true);assert.equal(p.productionReady,false);assert.equal(p.consume.length,2);assert.equal(p.consume[0].stackId,'a');assert.equal(p.consume[0].quantity,2);assert.equal(p.consume[1].quantity,2);assert.equal(p.consume[1].nextQuantity,1);assert.deepEqual(p.outputs,[{definitionId:'ingot',quantity:1}]);assert.equal(p.progressNext.level,2);assert.equal(p.provenance.creatorCharacterId,'hero');
});
test('insufficient or locked material fails without partial plan',()=>{
 for(const stacks of [[stack('a',3)],[stack('a',10,{availableForCraft:false})]])assert.equal(run({inventory:{...inventory,stacks}}).reason,'insufficient_materials');
});
test('duplicate or foreign stacks cannot be spent',()=>{
 for(const stacks of [[stack('a',3),stack('a',3)],[stack('a',5,{characterId:'other'})]])assert.equal(run({inventory:{...inventory,stacks}}).reason,'invalid_stack');
});
test('station, recipe unlock, capacity and revisions must match verified receipt',()=>{
 for(const patch of [{outputCapacityReserved:false},{unlockedRecipeVerified:false},{inventoryRevision:4},{progressRevision:1},{stationRevision:2},{recipeRevision:2},{scopeId:'other'},{interrupted:true}])assert.equal(run({receipt:{...receipt,...patch}}).ok,false);
 assert.equal(run({station:{...station,available:false}}).ok,false);
 assert.equal(run({recipe:{...recipe,minLevel:2}}).ok,false);
});
test('reject duplicate ingredient rows and gathering skills as recipes',()=>{
 assert.equal(run({recipe:{...recipe,inputs:[...recipe.inputs,...recipe.inputs]}}).ok,false);assert.equal(run({recipe:{...recipe,profession:'fishing'}}).ok,false);
});
test('crafting may build from refined materials with distinct XP and immutable provenance plan',()=>{
 const p=run({recipe:{...recipe,profession:'weaponsmithing',inputs:[{itemId:'ingot',quantity:2}],outputs:[{itemId:'sword',quantity:1}]},progress:{...progress,profession:'weaponsmithing'},inventory:{...inventory,stacks:[stack('i',3,{itemId:'ingot'})]}});
 assert.equal(p.ok,true);assert.equal(p.consume[0].nextQuantity,1);assert.equal(p.outputs[0].definitionId,'sword');assert.equal(p.provenance.receiptId,'craft1');
});
