import { characterScopedStorage, getActiveId, getStorageUser, subscribeCharacterChange } from '../../characterStorage';
import { isAXETestWeaponTunerEnabled, hasAXETestWeaponTuning } from '../equipment/AXETestWeaponTuner.mjs';
import { isAnyPreviewMaxActive } from '../../progression/previewMaxMode';
import { CONFIG } from '../../../../../base44/shared/axeEnchantmentEnergy.mjs';
import { ENERGY_WALLET_KEY, newEnergyWallet, validEnergyWallet, applyEarnedEnergy } from '../../../../../base44/shared/axeEnergyWallet.mjs';

// Device-only guest rehearsal of the real earning hooks. Never an authority
// for an authenticated upgrade, and never exported to Character Vault.
const storage = characterScopedStorage(ENERGY_WALLET_KEY);
const listeners = new Set();
const deathMarkers = new WeakMap();
const identity = () => JSON.stringify([getStorageUser(), getActiveId()]);
export function isEarnedEnergyAvailable() {
  return isAXETestWeaponTunerEnabled() && getStorageUser() === '__anon__'
    && !['__default__','__dev_test__'].includes(getActiveId());
}
function load() {
  try {
    const raw = storage.get();
    if (raw === null) return newEnergyWallet();
    const parsed = JSON.parse(raw);
    return validEnergyWallet(parsed) ? parsed : null;
  } catch { return null; }
}
export function getEarnedEnergy() {
  const available = isEarnedEnergyAvailable();
  const wallet = available ? load() : null;
  return { available, balance:wallet?.balance ?? 0, capacity:CONFIG.capacity, storageError:available && !wallet };
}
function notify() { const value = getEarnedEnergy(); listeners.forEach(fn => fn(value)); }
subscribeCharacterChange(notify);
export function subscribeEarnedEnergy(fn) { listeners.add(fn); fn(getEarnedEnergy()); return () => listeners.delete(fn); }
if (typeof window !== 'undefined') window.addEventListener('storage', notify);
function canEarn() {
  return isEarnedEnergyAvailable() && !isAnyPreviewMaxActive() && !hasAXETestWeaponTuning();
}
// Serialize same-character tabs before reading/writing. Fail closed without
// Web Locks instead of silently racing another tab. No network authorization.
async function credit(eventOrFactory) {
  if (!canEarn() || !globalThis.navigator?.locks) return {ok:false,reason:'energy_unavailable'};
  const owner = identity();
  return navigator.locks.request('axe-earned-energy:' + owner, () => {
    if (owner !== identity() || !canEarn()) return {ok:false,reason:'character_changed'};
    const wallet = load();
    if (!wallet) return {ok:false,reason:'invalid_wallet'};
    const event = typeof eventOrFactory === 'function' ? eventOrFactory(wallet) : eventOrFactory;
    const result = applyEarnedEnergy(wallet,event);
    if (!result.ok) return result;
    if (!storage.setChecked(JSON.stringify(result.wallet))) return {ok:false,reason:'save_failed'};
    notify();
    if (result.credited > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('skillActivatedToast', { detail: { text: `+${result.credited} Enchantment Energy` } }));
    }
    return {ok:true,credited:result.credited};
  });
}
export function creditEarnedEnergyKill(enemy, deathMarker) {
  if (!canEarn() || !enemy || typeof enemy !== 'object' || !Number.isFinite(deathMarker)
    || enemy.wolfveilVisualSpawn || enemy.dungeonTrainingSpawn || enemy.wolfveilZombieCampSpawn
    || enemy.isTrainingDummy || enemy.trainingDummy || enemy.metadata?.rewardAuthority === 'server_pending') return;
  if (deathMarkers.get(enemy) === deathMarker) return;
  deathMarkers.set(enemy,deathMarker);
  const tier = enemy.isBoss ? 'boss' : ['elite','champion'].includes(enemy.tier || enemy.derived?.tier) ? 'elite' : 'normal';
  void credit(wallet => ({kind:'kill',id:'world',sequence:(wallet.lastKillByActor.world || 0)+1,tier})).catch(() => {});
}
export function creditEarnedEnergyGather(result, {serverGranted = false} = {}) {
  if (serverGranted || result?.kind !== 'material_node' || !result.discoveryId || !result.claim?.count) return;
  void credit({kind:'gather',id:result.discoveryId,sequence:result.claim.count}).catch(() => {});
}
