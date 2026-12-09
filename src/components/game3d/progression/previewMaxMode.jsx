import { subscribeCharacterChange } from '../characterStorage';
import { allowsSpiritualPreviewMax, nextSpiritualTestLevel, validSpiritualTestPreset } from './previewMaxRules.mjs';

// In-memory only. Never write these flags into characterScopedStorage, the
// Character Vault, multiplayer replication, achievements or rewards.
const systems = ['halo', 'wings', 'titles'];
let characterLevelPreview = false;
export function isCharacterLevelPreviewActive() { return characterLevelPreview; }
export function setCharacterLevelPreviewActive(active) {
  characterLevelPreview = Boolean(active) && isSpiritualPreviewMode();
}

const maxed = { halo: false, wings: false, titles: false, kills: false };
const levelPresets = { halo: null, wings: null, titles: null };
export const SPIRITUAL_LEVEL_PRESETS = Object.freeze({
  halo: Object.freeze([1, 5, 20, 30, 'max']),
  wings: Object.freeze([1, 5, 20, 30, 'max']),
  titles: Object.freeze([1, 5, 10, 'max']),
});
export function getSpiritualPreviewPreset(system) {
  return isSpiritualPreviewMode() && systems.includes(system) ? levelPresets[system] : null;
}
export function isPreviewLevelActive(system) { return getSpiritualPreviewPreset(system) !== null; }
export function getSpiritualPreviewLevel(system, earned, cap) {
  const preset = getSpiritualPreviewPreset(system);
  return preset === null ? earned : preset === 'max' ? cap : Math.min(cap, preset);
}
export function setSpiritualPreviewPreset(system, preset) {
  if (!isSpiritualPreviewMode() || !systems.includes(system) || !validSpiritualTestPreset(system, preset)) return false;
  levelPresets[system] = preset;
  maxed[system] = preset === 'max';
  notify();
  return true;
}
// Presentation-only test balance. Never write to killCountStore or player data.
export const SPIRITUAL_PREVIEW_MAX_KILLS = 999999;
const listeners = new Set();
let ascensionAuraPreview = null;
export const ASCENSION_AURA_PREVIEW_PATHS = Object.freeze(['neutral','destroyer','defensive','marksman','balanced']);
export function getAscensionAuraPreview() {
  return isSpiritualPreviewMode() ? ascensionAuraPreview : null;
}
export function setAscensionAuraPreview(path) {
  if (!isSpiritualPreviewMode() || (path !== null && !ASCENSION_AURA_PREVIEW_PATHS.includes(path))) return false;
  ascensionAuraPreview = path;
  notify();
  return true;
}

let essenceLevel = null;
export const ESSENCE_PREVIEW_PRESETS = Object.freeze([1, 5, 20, 30, 'max']);
export function getEssencePreviewLevel() { return isSpiritualPreviewMode() ? essenceLevel : null; }
export function setEssencePreviewLevel(level) {
  if (!isSpiritualPreviewMode() || (level !== null && !ESSENCE_PREVIEW_PRESETS.includes(level))) return false;
  essenceLevel = level;
  notify();
  return true;
}

export function isSpiritualPreviewMode() {
  return allowsSpiritualPreviewMax({
    hostname: typeof window !== 'undefined' ? window.location.hostname : '',
    enabled: import.meta.env?.VITE_AXE_GAME3D_PREVIEW_MAX,
    serverEnv: import.meta.env?.VITE_AXE_GAME3D_SERVER_ENV,
    previewHost: import.meta.env?.VITE_AXE_GAME3D_PREVIEW_HOST,
    dev: import.meta.env?.DEV === true,
  });
}

export function isPreviewMaxActive(system) {
  return isSpiritualPreviewMode() && Boolean(maxed[system]);
}
export function isPreviewKillsActive() {
  return isSpiritualPreviewMode() && maxed.kills;
}
export function getPreviewKillCount(realKills) {
  return isPreviewKillsActive() ? SPIRITUAL_PREVIEW_MAX_KILLS : realKills;
}
export function isAnyPreviewMaxActive() {
  return systems.some(isPreviewLevelActive) || isPreviewKillsActive() || getEssencePreviewLevel() !== null;
}
export function getPreviewMaxSnapshot() {
  return { ...Object.fromEntries(systems.map(id => [id, isPreviewMaxActive(id)])),
    kills: isPreviewKillsActive(), essenceLevel: getEssencePreviewLevel(), ascensionAura: getAscensionAuraPreview(),
    presets: Object.fromEntries(systems.map(id => [id, getSpiritualPreviewPreset(id)])) };
}
function notify() {
  const snapshot = getPreviewMaxSnapshot();
  listeners.forEach(fn => fn(snapshot));
}
export function subscribePreviewMax(fn) {
  listeners.add(fn);
  fn(getPreviewMaxSnapshot());
  return () => listeners.delete(fn);
}
export function advanceSpiritualTestLevel(system,current,action='step') {
  const next=nextSpiritualTestLevel(system,current,action);
  return next!==null&&setSpiritualPreviewPreset(system,next);
}
export function setPreviewMax(system, enabled = true) {
  if (!isSpiritualPreviewMode() || !systems.includes(system)) return false;
  return setSpiritualPreviewPreset(system, enabled ? 'max' : null);
}
export function setPreviewKills(enabled = true) {
  if (!isSpiritualPreviewMode()) return false;
  maxed.kills = Boolean(enabled);
  notify();
  return true;
}
export function maxHaloAndWingsPreview() {
  if (!isSpiritualPreviewMode()) return false;
  for (const id of ['halo','wings']) {
    maxed[id] = true;
    levelPresets[id] = 'max';
  }
  notify();
  return true;
}
export function maxAllPreviewSystems() {
  if (!isSpiritualPreviewMode()) return false;
  systems.forEach(id => { maxed[id] = true; levelPresets[id] = 'max'; });
  essenceLevel = 'max';
  maxed.kills = true;
  notify();
  return true;
}
export function clearPreviewMax() {
  systems.forEach(id => { maxed[id] = false; levelPresets[id] = null; });
  maxed.kills = false;
  essenceLevel = null;
  ascensionAuraPreview = null;
  notify();
}

// Never carry a preview overlay across a character/account switch.
subscribeCharacterChange(() => clearPreviewMax());
