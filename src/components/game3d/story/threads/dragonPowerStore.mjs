// Dragon powers: defeating a story dragon grants its power once per character.
// Owner, 2026-12-03: the power is a damage boost, +5% per dragon, stacking.
// The bonus joins the stat sheet's damage % (axe/balance/AXEBuildEffects.js), so every
// attack, skill, spell and combo that resolves from the sheet carries it.
/* global localStorage */

export const DRAGON_POWER_DAMAGE_PCT = 5;
const STORAGE_KEY = 'fallenSky.dragonPowers.v1';

let resolveCharacterId = () => 'default';
const listeners = new Set();

function readAll() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch { /* private mode: the power still counts for this session through memory */ }
}

let memory = null; // used when localStorage is missing
const characterId = () => String(resolveCharacterId?.() || 'default');

/** The game binds this to the active character (characterStore). */
export function bindDragonPowerCharacter(getId) {
  resolveCharacterId = typeof getId === 'function' ? getId : () => 'default';
  listeners.forEach((fn) => fn());
}

export function getDragonPowers(id = characterId()) {
  const all = typeof localStorage !== 'undefined' ? readAll() : (memory || {});
  const list = all[id];
  return Array.isArray(list) ? [...new Set(list.map(String))] : [];
}

export function hasDragonPower(dragonId, id = characterId()) {
  return getDragonPowers(id).includes(String(dragonId));
}

/** Grants a dragon's power once; returns true only the first time. */
export function collectDragonPower(dragonId, id = characterId()) {
  if (!dragonId || hasDragonPower(dragonId, id)) return false;
  const all = typeof localStorage !== 'undefined' ? readAll() : (memory || {});
  all[id] = [...getDragonPowers(id), String(dragonId)];
  if (typeof localStorage !== 'undefined') writeAll(all); else memory = all;
  listeners.forEach((fn) => fn());
  return true;
}

/** The sheet's extra damage %, from every dragon power the active character holds. */
export function getDragonPowerDamagePct(id = characterId()) {
  return getDragonPowers(id).length * DRAGON_POWER_DAMAGE_PCT;
}

export function subscribeDragonPowers(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Tests only. */
export function resetDragonPowersForTests() {
  memory = null;
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  resolveCharacterId = () => 'default';
  listeners.forEach((fn) => fn());
}
