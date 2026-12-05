// Character model detail (docs/GAME3D_LOW_POLY_CHARACTER_20261204.md).
//
// The Graphics "Quality preset" also sets how detailed the player's body is:
//   Low, Medium  -> 'low':  the low-poly Eve (Female_Fused_v2_low.glb), and the Knight costume body when the
//                           Knight costume is worn (axe/progression/AXECostumeSystem.js, removable in Vanity);
//   High, Ultra  -> 'high': the character's full body (Female_Fused_v2.glb / Male_Fused_v2.glb), as before.
// Pure logic plus browser storage: no React, no three.js.

export const GAME3D_GRAPHICS_SETTINGS_KEY = 'game_graphics_settings';
export const GAME3D_GRAPHICS_SETTINGS_EVENT = 'graphicsSettingsChanged';
export const GAME3D_LOW_DETAIL_QUALITIES = Object.freeze(['low', 'medium']);
export const GAME3D_MODEL_DETAILS = Object.freeze(['low', 'high']);

/** 'low' for the Low and Medium presets, 'high' for High and Ultra (and anything unknown keeps today's body). */
export function game3dModelDetail(quality) {
  return GAME3D_LOW_DETAIL_QUALITIES.includes(quality) ? 'low' : 'high';
}

const defaultHost = () => (typeof window === 'undefined' ? null : window);

/** The model detail of the saved Graphics quality. A missing setting is the game's default preset, Low. */
export function readGame3DModelDetail(host = defaultHost()) {
  try {
    const saved = JSON.parse(host?.localStorage?.getItem(GAME3D_GRAPHICS_SETTINGS_KEY) || 'null');
    return game3dModelDetail(saved?.quality ?? 'low');
  } catch {
    return game3dModelDetail('low');
  }
}

/** Calls fn when the Graphics quality changes (pause menu, platform profile switch, another tab). */
export function subscribeGame3DModelDetail(fn, host = defaultHost()) {
  if (!host?.addEventListener) return () => {};
  const onStorage = (event) => { if (!event || event.key === GAME3D_GRAPHICS_SETTINGS_KEY) fn(); };
  host.addEventListener(GAME3D_GRAPHICS_SETTINGS_EVENT, fn);
  host.addEventListener('storage', onStorage);
  return () => {
    host.removeEventListener?.(GAME3D_GRAPHICS_SETTINGS_EVENT, fn);
    host.removeEventListener?.('storage', onStorage);
  };
}

// ---- the "you are in low graphics" notice shown on entering the world (Game3DLowGraphicsNotice.jsx) ----
export const GAME3D_OPEN_GRAPHICS_EVENT = 'game3dOpenGraphicsSettings';
export const GAME3D_LOW_GRAPHICS_NOTICE_KEY = 'game3d_low_graphics_notice_muted_v1';

/** The saved Graphics quality preset; a new player has none and is on the default, Low. */
export function readGame3DGraphicsQuality(host = defaultHost()) {
  try {
    const saved = JSON.parse(host?.localStorage?.getItem(GAME3D_GRAPHICS_SETTINGS_KEY) || 'null');
    return ['low', 'medium', 'high', 'ultra'].includes(saved?.quality) ? saved.quality : 'low';
  } catch {
    return 'low';
  }
}

/** The notice shows on every world entry in Low/Medium until the player picks "Don't show again". */
export function game3dLowGraphicsNoticeDue(quality, muted = false) {
  return !muted && game3dModelDetail(quality) === 'low';
}

export function readLowGraphicsNoticeMuted(host = defaultHost()) {
  try { return host?.localStorage?.getItem(GAME3D_LOW_GRAPHICS_NOTICE_KEY) === '1'; }
  catch { return false; }
}

export function muteLowGraphicsNotice(host = defaultHost()) {
  try { host?.localStorage?.setItem(GAME3D_LOW_GRAPHICS_NOTICE_KEY, '1'); }
  catch { /* private mode: it simply shows again next time */ }
}
