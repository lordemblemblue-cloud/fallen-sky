import { CONFIG, creditCharge, spendCharge, forgeEnergyAttemptCost, equipmentSalvageQuote } from './axeEnchantmentEnergy.mjs';

// One character-wide state. Only the caller's trusted adapter may supply receipts.
// This module has no network, storage or client authorization responsibilities.
export const ENERGY_WALLET_KEY = 'axe_local_energy_wallet_v1';
export const newEnergyWallet = () => ({ version: 1, revision: 0, balance: 0, gathered: {}, lastKillByActor: {} });
const integer = n => Number.isSafeInteger(n) && n >= 0;
const validKey = s => typeof s === 'string' && s.length > 0 && s.length <= 200 && !['__proto__','constructor','prototype'].includes(s);
const dictionary = v => v && typeof v === 'object' && !Array.isArray(v);
export function validEnergyWallet(v) {
  return v?.version === 1 && integer(v.revision) && integer(v.balance) && v.balance <= CONFIG.capacity
    && dictionary(v.gathered) && dictionary(v.lastKillByActor)
    && Object.entries(v.gathered).every(([k,n]) => validKey(k) && integer(n))
    && Object.entries(v.lastKillByActor).every(([k,n]) => validKey(k) && integer(n));
}
export function applyEarnedEnergy(wallet, event) {
  const refuse = reason => ({ ok:false, reason, wallet });
  if (!validEnergyWallet(wallet)) return refuse('invalid_wallet');
  const { kind, id, sequence, tier } = event || {};
  if (!validKey(id) || !integer(sequence) || sequence < 1) return refuse('invalid_receipt');
  let key, amount;
  if (kind === 'kill' && Object.hasOwn(CONFIG.kill, tier)) {
    key = 'lastKillByActor'; amount = CONFIG.kill[tier];
  } else if (kind === 'gather') {
    key = 'gathered'; amount = CONFIG.gather;
  } else return refuse('unsupported_receipt');
  if (sequence <= (Object.hasOwn(wallet[key], id) ? wallet[key][id] : 0)) return refuse('duplicate_receipt');
  const credited = creditCharge(wallet.balance, amount);
  // Even when full, consume the receipt. It may not be replayed after spending.
  const actual = credited.ok ? credited.credited : 0;
  return { ok:true, credited:actual, wallet:{ ...wallet, revision:wallet.revision+1,
    balance:wallet.balance+actual, [key]:{...wallet[key], [id]:sequence} } };
}

// Quotes for later atomic settlement. No item destruction or upgrade is performed
// by a quote; the authority must commit balance and item records together.
export function quoteEnergyPayment(wallet, operation, materialCost) {
  if (!validEnergyWallet(wallet)) return {ok:false, reason:'invalid_wallet'};
  const cost = forgeEnergyAttemptCost(operation, materialCost);
  if (cost === null) return {ok:false, reason:'unsupported_cost'};
  const payment = spendCharge(wallet.balance, cost);
  return payment.ok ? {...payment,cost} : {...payment,cost};
}
export function quoteEnergySalvage(wallet,item,options) {
  if (!validEnergyWallet(wallet)) return {ok:false,reason:'invalid_wallet'};
  const quote = equipmentSalvageQuote(item,options);
  if (!quote.ok) return quote;
  return creditCharge(wallet.balance,quote.amount,{requireFull:true});
}
