// Proposed Enchantment Energy balance model; intentionally not wired into the live economy.
// The authority layer must derive inputs from verified receipts and saved items, never client amounts.
export const CONFIG = Object.freeze({
  "capacity": 1000,
  "chargePerStone": 20,
  "protectionCharge": 20,
  "overEnchantMultiplier": 2,
  "refineMultiplier": 1,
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
export function equipmentSalvageQuote(item,{protectedIds=[]}={}){if(!item?.instanceId||item.equipped||item.locked||item.favorite||item.favorited||item.isFavorite||item.vanityOnly||item.questItem||item.starter||protectedIds.includes(item.instanceId))return {ok:false,reason:'protected_or_missing_item'};const amount=CONFIG.salvage[String(item.rarity||'').toLowerCase()];if(!integer(amount)||amount===0)return {ok:false,reason:'unsupported_rarity'};return {ok:true,amount};}

// Provisional single-wallet quotes. The calling authority supplies the canonical cost.
// Over-Enchant costs twice the energy of a standard attempt at that progression band.
export function forgeEnergyAttemptCost(operation, materialCost) {
  if (operation === 'reinforcement') return percentageAttemptCost(materialCost);
  const key = operation === 'over_enchant' ? 'mat_over_enchant' : operation === 'refine' ? 'mat_reinforce' : null;
  if (!key || !materialCost || Object.keys(materialCost).some(k => k !== key && k !== 'mat_protection')) return null;
  const units = materialCost[key], protection = materialCost.mat_protection ?? 0;
  if (!integer(units) || units < 1 || !integer(protection) || protection > 1) return null;
  const scale = operation === 'over_enchant' ? CONFIG.overEnchantMultiplier : CONFIG.refineMultiplier;
  const cost = (units * CONFIG.chargePerStone + protection * CONFIG.protectionCharge) * scale;
  return integer(cost) && cost <= CONFIG.capacity ? cost : null;
}

// Use-based advancement proposal: immutable source level, +20 lifetime levels,
// never beyond character level or the game's supported ceiling. No mutation here.
export const WEAPON_GROWTH = Object.freeze({ bonusLevelCap: 20, absoluteCap: 200, baseXP: 100, xpStep: 25, hitXP: 1, killXP: 10 });
export function weaponGrowthQuote({ sourceLevel, itemLevel, heroLevel, xp = 0 } = {}) {
  if (![sourceLevel, itemLevel, heroLevel, xp].every(integer) || sourceLevel < 1 || itemLevel < sourceLevel || heroLevel < 1 || sourceLevel > WEAPON_GROWTH.absoluteCap) return { ok:false, reason:'invalid_weapon_growth' };
  const cap = Math.min(sourceLevel + WEAPON_GROWTH.bonusLevelCap, WEAPON_GROWTH.absoluteCap);
  const gained = itemLevel - sourceLevel;
  const requiredXP = WEAPON_GROWTH.baseXP + gained * WEAPON_GROWTH.xpStep;
  const nextLevel = itemLevel + 1;
  const reason = nextLevel > cap ? 'growth_cap' : nextLevel > heroLevel ? 'hero_level_required' : xp < requiredXP ? 'insufficient_xp' : null;
  return { ok: !reason, reason, cap, nextLevel: nextLevel > cap ? null : nextLevel, requiredXP, gained };
}
