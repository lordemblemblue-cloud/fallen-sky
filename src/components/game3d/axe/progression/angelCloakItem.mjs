// The one ascension reward. Ownership is separate from wearing it.
export const ANGEL_CLOAK_ID='axe_angel_cloak';
export const ANGEL_CLOAK_CONFIG=Object.freeze({label:'Angel Cloak',flat:Object.freeze({hp:500,defense:40,attributionDefense:30}),moveSpeedPct:.03});
export const isAngelCloak=item=>item?.slot==='cape'&&item.templateId===ANGEL_CLOAK_ID&&item.instanceId===ANGEL_CLOAK_ID;
export const isAngelCloakEquipped=items=>items.some(i=>isAngelCloak(i)&&i.equipped===true);
export function angelCloakReward(){
 return {id:ANGEL_CLOAK_ID,templateId:ANGEL_CLOAK_ID,instanceId:ANGEL_CLOAK_ID,name:ANGEL_CLOAK_CONFIG.label,category:'cape',slot:'cape',type:'Cape — Ascension Reward',rarity:'legendary',itemLevel:1,baseStats:{...ANGEL_CLOAK_CONFIG.flat,movementSpeedPct:ANGEL_CLOAK_CONFIG.moveSpeedPct*100},source:'character_ascension',bindState:'bound',tradeable:false,equipped:false,locked:false,iconUrl:'/game3d/test-gear/angel-cloak.svg',appearance:{assetId:ANGEL_CLOAK_ID}};
}
export function grantAngelCloak(inventory,ascended,normalize=x=>x){
 if(!ascended||inventory.angelCloakGranted)return inventory;
 const existing=inventory.items.some(isAngelCloak);
 return {...inventory,angelCloakGranted:true,items:existing?inventory.items:[...inventory.items,normalize(angelCloakReward())]};
}
