# Hand-back: the Character page (C / I) loads on the first press (Claude, 2026-12-07)

## Project / feature
Fallen Sky Game 3D, services pages (C / I Character page; the same guards serve every page).
- Owner request: 2026-12-07 18:09 EST.
- Board claim: OWNER-20261207-CHARACTER-PAGE-LOAD.
- Owner page: `docs/game3d/CHARACTER_PAGE_LOAD_20261207.md`.

## Cause
1. **One failure took the whole page down, and stayed.**
   - `AXEServiceWorkspace`'s `WorkspaceBoundary` replaced the whole page with "could not load" on any error under it.
   - That included the 3D viewer's effect: `PlayerAvatarPreview` called `createAvatarScene` without a try.
   - The boundary's key is `groupId:serviceId`, so re-selecting Character kept the failed boundary. Only another page,
     then Character, remounted it.
2. **The first open waited on three lazy chunks in a row.** `AppearanceWorkspace` → `AXECharacterWorkspace` →
   `EquipmentPreview3D`, each requested only after the previous one rendered.

Reproduced in Chromium with the real modules (esbuild bundle with code splitting; CSS added per source sheet in Vite's
static-import order; the services hook plus GameView's key handler). The owner's sequence was reproduced exactly.

## Completed
- **`AXEServiceModeController`:** `openSerial` counts every `open()`, the same page included; `close()` keeps it.
- **`AXEServiceWorkspace` `WorkspaceBoundary`** (now exported):
  - one automatic retry after `WORKSPACE_RETRY_MS` = 300, showing "Opening {label}…" meanwhile;
  - then the message;
  - a new `resetKey` (= `mode.openSerial`) retries it, with its own automatic retry again;
  - the timer is cleared on unmount.
- **`EquipmentPreview3D`:**
  - `PreviewBoundary` (exported) around both stages (CreatorStage and PlayerAvatarPreview);
  - a failure shows "Character model unavailable" plus Retry, which remounts via a key;
  - the page stays.
- **`PlayerAvatarPreview`:** `createAvatarScene` is in a try. On a throw it shows its "unavailable" state and retries
  once after `AVATAR_PREVIEW_RETRY_MS` = 600. It's also used by the HUD portrait, which now can't be taken down by it
  either.
- **`avatarPreviewScene`:** `createAvatarScene` wraps the build. On a throw it disposes the renderer it created and
  removes its canvas (before, a failed attempt left a 300×150 canvas behind).
- **`servicePagePrefetch.mjs`** (new):
  - `SERVICE_PAGE_IMPORTS`: the Character page chain first, then Skill Book, Questbook, Companion, Spiritual,
    Blacksmith and its panels;
  - `prefetchServicePages({imports, wait, onError})`, one page per idle moment, cancellable.
  - `useAXEServiceMode` starts it once per page load, `startAfterMs` = 1500 after the first `game3dWorldAvatarReady`,
    and cancels it on unmount.
  - GameView.jsx is not touched.

## Tests
- `tests/game3d-character-page-load-20261207.test.mjs`: 7/7. Locally it needs `NODE_PATH=/opt/npm-tools/node_modules`
  for React; the repo install provides it.
  - The guards are bundled with esbuild, with the 3D modules stubbed and the lazy pages external, and driven as class
    instances.
  - It checks the prefetch list against every `lazy(() => import(...))` in `AXEServiceWorkspace.jsx` and the
    Character page's own steps.
- These two pinned the old source text and now accept the new form (intent unchanged):
  - `game3d-escape-services-drawer-20261120` (close publishes `initial()` and now keeps `openSerial`);
  - `game3d-mobile-armor-viewer-parity` (the viewer is still mounted only when visible, now inside its guard).
- 14 related test files: 78 tests, the same 10 failures as main 336bbf0.
- Lint: the new and changed files are clean. PlayerAvatarPreview's one finding (the react-hooks rule missing from the
  scratch config) is the same as main.

## Harness note (for whoever checks CSS this way)
esbuild with splitting puts every reachable sheet, lazy pages' included, into `entry.css`, in an order that shifts
with new `import()` calls. Its per-chunk CSS also copies shared sheets. Either one reorders equal-specificity rules:
- `.axe-service-workspace--panel .axe-service-progression` (1180 px cap) against the Character page's full width;
- `.axe-app-model-stage .axe-app-viewer-slot` against `.axe-char-root .axe-char-viewer-slot`.

Vite doesn't do this. With Vite's order (static imports only, each sheet once, at module evaluation), main and the
branch are pixel-identical on the Character and Equipment tabs.

## Not done / open
- Not played live. The exact error the owner's browser hit isn't known; the fix covers any first-open error and the
  slow first load.
- The equal-specificity pairs above depend on load order (pre-existing). They're safe in Vite today. Scoping them
  more tightly would remove the dependence.
