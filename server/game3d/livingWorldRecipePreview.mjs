// Living World LW04/LW05: preview only. A server must resolve all inputs,
// reserve material stacks and output capacity, and commit the full plan atomically.
// No client supplied recipe/output, XP, station or owner may be trusted.
import {PROFESSION_CATALOG,PREVIEW_PROFESSION_CAP,PREVIEW_PROFESSION_MAX_XP,professionProgress} from './livingWorldProfessionPreview.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__anon__','__default__'].includes(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const pos=x=>int(x)&&x>0;
const deny=reason=>({ok:false,reason,productionReady:false});
const recipeList=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=32&&xs.every(x=>x&&id(x.itemId)&&pos(x.quantity))&&new Set(xs.map(x=>x.itemId)).size===xs.length;
export function planProfessionRecipe({actor,recipe,station,progress,inventory,receipt,now}={}){
 if(!actor||actor.trusted!==true||!id(actor.ownerId)||!id(actor.characterId)||!id(actor.scopeId)||!int(now))return deny('invalid_actor');
 if(!recipe||!id(recipe.id)||!int(recipe.revision)||!Object.hasOwn(PROFESSION_CATALOG,recipe.profession)||
 !['refining','crafting'].includes(PROFESSION_CATALOG[recipe.profession].category)||
 !pos(recipe.minLevel)||recipe.minLevel>PREVIEW_PROFESSION_CAP||!pos(recipe.xp)||
 !id(recipe.stationKind)||!pos(recipe.stationTier)||!recipeList(recipe.inputs)||!recipeList(recipe.outputs))
 return deny('invalid_recipe');
 if(!station||!id(station.id)||station.scopeId!==actor.scopeId||station.kind!==recipe.stationKind||
 !pos(station.tier)||station.tier<recipe.stationTier||!int(station.revision)||station.available!==true)return deny('station_unavailable');
 if(!progress||progress.ownerId!==actor.ownerId||progress.characterId!==actor.characterId||
 progress.profession!==recipe.profession||!int(progress.revision)||progress.revision>=Number.MAX_SAFE_INTEGER)return deny('invalid_progress');
 const prior=professionProgress(progress.xp);
 if(!prior||prior.level<recipe.minLevel)return deny('profession_level_required');
 if(!inventory||inventory.ownerId!==actor.ownerId||inventory.characterId!==actor.characterId||
 !int(inventory.revision)||inventory.revision>=Number.MAX_SAFE_INTEGER||!Array.isArray(inventory.stacks))return deny('invalid_inventory');
 if(!receipt||receipt.verified!==true||!id(receipt.id)||receipt.ownerId!==actor.ownerId||
 receipt.characterId!==actor.characterId||receipt.scopeId!==actor.scopeId||receipt.recipeId!==recipe.id||
 receipt.recipeRevision!==recipe.revision||receipt.stationId!==station.id||receipt.stationRevision!==station.revision||
 receipt.inventoryRevision!==inventory.revision||receipt.progressRevision!==progress.revision||
 receipt.completedAt!==now||receipt.reachVerified!==true||receipt.unlockedRecipeVerified!==true||
 receipt.actionVerified!==true||receipt.interrupted!==false||receipt.outputCapacityReserved!==true)
 return deny('invalid_recipe_receipt');
 const seen=new Set(),byItem=new Map();
 for(const s of inventory.stacks){
  if(!s||!id(s.id)||!id(s.itemId)||!int(s.quantity)||!int(s.revision)||s.revision>=Number.MAX_SAFE_INTEGER||
  s.ownerId!==actor.ownerId||s.characterId!==actor.characterId||seen.has(s.id))return deny('invalid_stack');
  seen.add(s.id);
  if(s.availableForCraft!==true||s.quantity===0)continue;
  if(!byItem.has(s.itemId))byItem.set(s.itemId,[]);
  byItem.get(s.itemId).push(s);
 }
 const consume=[];
 for(const input of recipe.inputs){
  let remaining=input.quantity;
  for(const s of (byItem.get(input.itemId)||[]).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)){
   if(!remaining)break;
   const quantity=Math.min(remaining,s.quantity);
   consume.push({stackId:s.id,expectedRevision:s.revision,quantity,nextQuantity:s.quantity-quantity,nextRevision:s.revision+1});
   remaining-=quantity;
  }
  if(remaining)return deny('insufficient_materials');
 }
 const awardedXp=Math.min(recipe.xp,PREVIEW_PROFESSION_MAX_XP-progress.xp);
 return {ok:true,productionReady:false,receiptKey:[actor.scopeId,receipt.id],
 expected:{inventoryRevision:inventory.revision,progressRevision:progress.revision,recipeRevision:recipe.revision,stationRevision:station.revision},
 consume,outputs:recipe.outputs.map(x=>({definitionId:x.itemId,quantity:x.quantity})),
 inventoryNextRevision:inventory.revision+1,progressNext:{revision:progress.revision+1,...professionProgress(progress.xp+awardedXp)},
 awardedXp,provenance:{creatorCharacterId:actor.characterId,recipeId:recipe.id,recipeRevision:recipe.revision,receiptId:receipt.id,createdAt:now}};
}
