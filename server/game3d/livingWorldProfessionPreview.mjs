// Fallen Sky Living World P01: isolated, tunable preview. No live rewards.
// Production must load trusted character, inventory, node and receipt state
// from the existing server authority inside a transaction.
const ids = {
 gathering: ['fishing','logging','mining','skinning','harvesting','archaeology'],
 refining: ['smelting','woodworking','stonecutting','leatherworking','weaving'],
 crafting: ['weaponsmithing','armorsmithing','engineering','jewelcrafting','alchemy','cooking','furnishing','enchanting'],
 service: ['merchant','exploration','scholarship','mercenary','mentorship']
};
export const PROFESSION_CATALOG = Object.freeze(Object.fromEntries(Object.entries(ids).flatMap(([category,skills])=>skills.map(id=>[id,Object.freeze({id,category})]))));
export const PREVIEW_PROFESSION_CAP=200;
const known=id=>typeof id==='string'&&Object.hasOwn(PROFESSION_CATALOG,id);
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__anon__','__default__'].includes(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const fail=reason=>({ok:false,reason,productionReady:false});
const good=data=>({ok:true,...data,productionReady:false});
// Proposed curve, intentionally independent of combat XP/admin multipliers.
export function professionXpForNextLevel(level) {
 if(!Number.isInteger(level)||level<1||level>=PREVIEW_PROFESSION_CAP)return null;
 return 60+12*level+Math.floor(level*level/4);
}
const thresholds=[0,0];
for(let level=1;level<PREVIEW_PROFESSION_CAP;level++)thresholds.push(thresholds[level]+professionXpForNextLevel(level));
export const PREVIEW_PROFESSION_MAX_XP=thresholds[PREVIEW_PROFESSION_CAP];
export function professionProgress(xp) {
 if(!int(xp)||xp>PREVIEW_PROFESSION_MAX_XP)return null;
 let low=1,high=PREVIEW_PROFESSION_CAP;
 while(low<high){const mid=Math.ceil((low+high)/2);if(thresholds[mid]<=xp)low=mid;else high=mid-1}
 const level=low, cap=level===PREVIEW_PROFESSION_CAP;
 return {level,xp,levelXp:xp-thresholds[level],nextLevelXp:cap?null:professionXpForNextLevel(level),capped:cap};
}
// Tier definitions are proposed preview values, never a claim about existing
// item definitions or placed map nodes. The registry adapter must map IDs.
export const PREVIEW_TIERS=Object.freeze([1,25,50,100,150,200].map((minLevel,i)=>Object.freeze({tier:i+1,minLevel})));
const tools=Object.freeze({fishing:'rod',logging:'axe',mining:'pickaxe',skinning:'skinning_knife',harvesting:'sickle',archaeology:'excavation_kit'});
export const GATHERING_TOOL=tools;
// The node definition, not a client packet, determines XP, item, quantity,
// range, tool tier, cooldown and required profession level. Preview defaults
// are deliberately absent: a trusted registry must provide each value.
export function planGatheringReward({actor,progress,node,tool,receipt,now}={}) {
 if(!actor||actor.trusted!==true||!validId(actor.ownerId)||!validId(actor.characterId)||!validId(actor.scopeId)||
 !node||!validId(node.id)||!validId(node.definitionId)||node.scopeId!==actor.scopeId||
 !Object.hasOwn(tools,node.profession)||!int(node.revision)||node.revision>=Number.MAX_SAFE_INTEGER||
 !int(node.minLevel)||node.minLevel<1||node.minLevel>PREVIEW_PROFESSION_CAP||
 !int(node.minToolTier)||node.minToolTier<1||!int(node.xp)||node.xp<1||
 !int(node.quantity)||node.quantity<1||!validId(node.itemId)||
 !int(node.readyAt)||!int(node.respawnMs)||node.respawnMs<1||!int(now)||
 node.readyAt>now||!int(now+node.respawnMs))return fail('invalid_or_unavailable_node');
 if(!progress||progress.ownerId!==actor.ownerId||progress.characterId!==actor.characterId||
 progress.profession!==node.profession||!int(progress.revision)||progress.revision>=Number.MAX_SAFE_INTEGER)return fail('invalid_progress');
 const prior=professionProgress(progress.xp);
 if(!prior||prior.level<node.minLevel)return fail('profession_level_required');
 if(!tool||tool.ownerId!==actor.ownerId||tool.characterId!==actor.characterId||
 tool.kind!==tools[node.profession]||!validId(tool.id)||!int(tool.tier)||tool.tier<node.minToolTier||
 !int(tool.durability)||tool.durability<1||!int(tool.revision)||tool.revision>=Number.MAX_SAFE_INTEGER||
 tool.equipped!==true)return fail('gathering_tool_required');
 if(!receipt||receipt.verified!==true||!validId(receipt.id)||receipt.ownerId!==actor.ownerId||
 receipt.characterId!==actor.characterId||receipt.scopeId!==actor.scopeId||receipt.nodeId!==node.id||
 receipt.nodeRevision!==node.revision||receipt.toolId!==tool.id||receipt.toolRevision!==tool.revision||
 receipt.profession!==node.profession||receipt.completedAt!==now||receipt.reachVerified!==true||
 receipt.actionVerified!==true||receipt.interrupted!==false)return fail('invalid_gather_receipt');
 const awardedXp=Math.min(node.xp,PREVIEW_PROFESSION_MAX_XP-progress.xp);
 return good({receiptKey:[actor.scopeId,receipt.id],expected:{nodeRevision:node.revision,toolRevision:tool.revision,progressRevision:progress.revision},
 nodeNext:{revision:node.revision+1,readyAt:now+node.respawnMs},toolNext:{revision:tool.revision+1,durability:tool.durability-1},
 progressNext:{revision:progress.revision+1,...professionProgress(progress.xp+awardedXp)},awardedXp,
 itemGrant:{definitionId:node.itemId,quantity:node.quantity}});
}
