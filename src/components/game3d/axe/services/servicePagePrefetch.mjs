/* global requestIdleCallback, setTimeout */
// Loads the services pages' code in the background once the world is up, so the first C, I, K, L, P, J or = opens
// its page at once (owner 2026-12-07: pressing C or I, the Character page "doesn't load up ... sometimes it's not even
// done"). The Character page is three lazy chunks deep (the page, its Character tab, the 3D viewer), each fetched only
// once the one before it has rendered: on a busy game, a slow connection or the dev server, seconds on the first open.
//
// Each specifier resolves to the same file as the React.lazy call that renders it (AXEServiceWorkspace.jsx,
// AXEAppearanceWorkspace.jsx, AXECharacterWorkspace.jsx, AXEGlassLoadoutPane.jsx), so those find the module loaded.
// A failed prefetch is harmless: the page loads its code itself when it opens, as before.

export const SERVICE_PAGE_PREFETCH = Object.freeze({
  startAfterMs: 1500, // after the world reports its avatar ready (game3dWorldAvatarReady)
  gapMs: 120, // between two pages, when the browser has no idle callback
  idleTimeoutMs: 1500, // the longest one page waits for an idle moment
});

// The Character page first (C and I), then the other pages in their hotkey order.
export const SERVICE_PAGE_IMPORTS = Object.freeze([
  ['character', () => import('./AXEAppearanceWorkspace')],
  ['character tab', () => import('./AXECharacterWorkspace')],
  ['character viewer', () => import('../../equipment/EquipmentPreview3D')],
  ['skills', () => import('./AXESkillBookWorkspace')],
  ['quest_logbook', () => import('./AXEQuestLogbookWorkspace')],
  ['companion', () => import('./AXECompanionWorkspace')],
  ['spiritual', () => import('./AXESpiritualWorkspace')],
  ['blacksmith', () => import('./AXEBlacksmithImageWorkspace')],
  ['blacksmith panels', () => import('./AXEGlobalServicesMenu')],
]);

/** Waits for an idle moment (or gapMs where the browser has no idle callback). */
export function waitForIdle(config = SERVICE_PAGE_PREFETCH) {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: config.idleTimeoutMs });
    else setTimeout(resolve, config.gapMs);
  });
}

/**
 * Loads each page's code in turn, one per idle moment. Returns { cancel, done }; done resolves to the names loaded.
 * imports, wait: injectable for tests.
 */
export function prefetchServicePages({ imports = SERVICE_PAGE_IMPORTS, wait = waitForIdle, onError = null } = {}) {
  let cancelled = false;
  const done = (async () => {
    const loaded = [];
    for (const [name, load] of imports) {
      if (cancelled) break;
      await wait();
      if (cancelled) break;
      try {
        await load();
        loaded.push(name);
      } catch (error) {
        onError?.(name, error);
      }
    }
    return loaded;
  })();
  return { cancel: () => { cancelled = true; }, done };
}
