// Proposed Enchantment Energy balance model; intentionally not wired into the live economy.
// The authority layer must derive inputs from verified receipts and saved items, never client amounts.
export const CONFIG = Object.freeze({
  "capacity": 1000,
  "chargePerStone": 20,
  "protectionCharge": 20,
  "kill": {
    "normal": 2,
    "elite": 10,
    "boss": 50
  },
  "gather": 5,
  "material": 5,
  "salvage": {
    "common": 20,
    "uncommon": 30,
    "unique": 30,
    "rare": 50,
    "elite": 80,
    "epic": 80,
    "legendary": 150,
    "mythic": 200,
    "mystical": 200
  }
});
function integer(n){return Number.isSafeInteger(n)&&n>=0;}
export function creditCharge(balance,amount,{requireFull=false}={}){if(!integer(balance)||balance>CONFIG.capacity||!integer(amount)||amount===0)return {ok:false,reason:'invalid_charge',balance};const credited=Math.min(CONFIG.capacity-balance,amount);if(!credited||requireFull&&credited!==amount)return {ok:false,reason:'gauge_capacity',balance};return {ok:true,balance:balance+credited,credited};}
export function percentageAttemptCost(materialCost){const stones=materialCost?.mat_reinforce,protection=materialCost?.mat_protection??0;if(!integer(stones)||stones<1||!integer(protection)||protection>1||Object.keys(materialCost).some(k=>!['mat_reinforce','mat_protection'].includes(k)))return null;const charge=stones*CONFIG.chargePerStone+protection*CONFIG.protectionCharge;return integer(charge)&&charge<=CONFIG.capacity?charge:null;}
export function spendCharge(balance,cost){if(!integer(balance)||balance>CONFIG.capacity||!integer(cost)||cost<1)return {ok:false,reason:'invalid_charge',balance};if(balance<cost)return {ok:false,reason:'insufficient_charge',balance};return {ok:true,balance:balance-cost,spent:cost};}
export function equipmentSalvageQuote(item,{protectedIds=[]}={}){if(!item?.instanceId||item.equipped||item.locked||item.favorite||item.questItem||item.starter||protectedIds.includes(item.instanceId))return {ok:false,reason:'protected_or_missing_item'};const amount=CONFIG.salvage[String(item.rarity||'').toLowerCase()];if(!integer(amount)||amount===0)return {ok:false,reason:'unsupported_rarity'};return {ok:true,amount};}
