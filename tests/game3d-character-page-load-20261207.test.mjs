/* global URL, process, console */
// Owner 2026-12-07: "you press C, press I, and you go to the inventory, it doesn't load up ... sometimes it's not even
// done. You got to go back to skill book, then put it back on inventory before it shows up and load up."
// Two causes, both fixed here:
// - an error while the page first opens (the 3D character viewer failing to start was enough) replaced the whole
//   Character page with "This service panel could not load", and only a remount (another page, then back) cleared it;
// - the page's code loaded in three steps on the first open (the page, its Character tab, the 3D viewer), each after
//   the one before had rendered: seconds on a busy game, a slow connection or the dev server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createAXEServiceModeController } from '../src/components/game3d/axe/services/AXEServiceModeController.js';
import {
  SERVICE_PAGE_IMPORTS, SERVICE_PAGE_PREFETCH, prefetchServicePages,
} from '../src/components/game3d/axe/services/servicePagePrefetch.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SERVICES = path.join(root, 'src/components/game3d/axe/services');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// ------------------------------------------------------------------------------------------------ the controller

test('the controller counts every request to open a page, the same page again included; closing keeps the count', async () => {
  const controller = createAXEServiceModeController({ summon: async () => ({ ok: false }), enter: async () => ({ ok: false }), leave: () => {} });
  assert.equal(controller.getSnapshot().openSerial, 0);
  await controller.open('character', { serviceId: 'character' });
  assert.equal(controller.getSnapshot().groupId, 'character');
  assert.equal(controller.getSnapshot().phase, 'active', 'a panel page is shown at once');
  assert.equal(controller.getSnapshot().openSerial, 1);
  await controller.open('character');
  assert.equal(controller.getSnapshot().openSerial, 2, 'the same page again: a new request (a failed page retries on it)');
  await controller.open('skills');
  assert.equal(controller.getSnapshot().openSerial, 3);
  controller.close();
  assert.equal(controller.getSnapshot().groupId, null);
  assert.equal(controller.getSnapshot().openSerial, 3, 'closing keeps the count');
  await controller.open('appearance');
  assert.equal(controller.getSnapshot().groupId, 'character', 'I opens the same Character page');
  assert.equal(controller.getSnapshot().openSerial, 4);
});

// ------------------------------------------------------------------------------------------------ the two guards

let guards;
test.before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'charpage-'));
  const stubs = {
    name: 'stubs',
    setup(b) {
      // the pages each guard wraps are not needed to test the guard itself
      b.onResolve({ filter: /.*/ }, (a) => (a.kind === 'dynamic-import' ? { path: a.path, external: true } : undefined));
      const stub = (re, contents) => {
        b.onResolve({ filter: re }, (a) => ({ path: a.path, namespace: 'stub' }));
        b.onLoad({ filter: re, namespace: 'stub' }, () => ({ contents, loader: 'js' }));
      };
      stub(/PlayerAvatarPreview$/, 'export default function PlayerAvatarPreview() { return null; }');
      stub(/CreatorStage$/, 'export default function CreatorStage() { return null; }');
      stub(/avatarCustomization$/, 'export const creatorBody = () => null;');
      stub(/useGameAvatar$/, 'export const useGameAvatar = () => ({});');
      stub(/AXEQuestbookRemoteReader170$/, 'export const verifiedQuestbookReader170 = null;');
      stub(/AXEServiceStationStore\.js$/, 'export const setAXEStationPreview = () => {}, setAXEStationPreviewRotation = () => {}, playAXEStationTransaction = () => {}, getAXEServiceStationSnapshot = () => ({});');
    },
  };
  const entry = `export { WorkspaceBoundary, WORKSPACE_RETRY_MS } from ${JSON.stringify(path.join(SERVICES, 'AXEServiceWorkspace.jsx'))};
export { PreviewBoundary } from ${JSON.stringify(path.join(root, 'src/components/game3d/equipment/EquipmentPreview3D.jsx'))};`;
  const outfile = path.join(dir, 'guards.mjs');
  await build({
    stdin: { contents: entry, resolveDir: root, loader: 'jsx', sourcefile: 'guards-entry.jsx' },
    bundle: true, platform: 'node', format: 'esm', outfile, jsx: 'automatic', logLevel: 'silent', plugins: [stubs],
    alias: { '@': path.join(root, 'src') },
    loader: { '.js': 'jsx', '.css': 'empty', '.png': 'empty', '.webp': 'empty', '.jpg': 'empty', '.svg': 'empty' },
    resolveExtensions: ['.jsx', '.js', '.mjs', '.json'],
    nodePaths: process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [],
    define: { 'import.meta.env': '{"DEV":false,"PROD":true}', 'process.env.NODE_ENV': '"production"' },
    banner: { js: "import { createRequire as __cpRequire } from 'node:module'; const require = __cpRequire(import.meta.url);" },
  });
  guards = await import(pathToFileURL(outfile).href);
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
});

// a class component outside React: setState applies at once, as React would before the next render
const mount = (Klass, props) => {
  const c = new Klass(props);
  c.setState = (update) => { c.state = { ...c.state, ...(typeof update === 'function' ? update(c.state, c.props) : update) }; };
  const fail = () => { c.state = { ...c.state, ...Klass.getDerivedStateFromError(new Error('x')) }; c.componentDidCatch?.(new Error('x'), {}); };
  return { c, fail };
};
const textOf = (el) => (el == null || typeof el === 'boolean' ? '' : typeof el === 'string' || typeof el === 'number' ? String(el)
  : Array.isArray(el) ? el.map(textOf).join('') : textOf(el.props?.children));

test('the page guard: a failure while opening is retried by itself after 300 ms ("Opening Character…" meanwhile)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const quiet = t.mock.method(console, 'error', () => {});
  const { WorkspaceBoundary, WORKSPACE_RETRY_MS } = guards;
  assert.equal(WORKSPACE_RETRY_MS, 300);
  const page = { type: 'page' };
  const { c, fail } = mount(WorkspaceBoundary, { resetKey: 1, label: 'Character', onClose() {}, children: page });
  assert.equal(c.render(), page);
  fail();
  assert.equal(quiet.mock.callCount(), 1, 'the cause is still logged');
  const waiting = c.render();
  assert.equal(waiting.type, 'p');
  assert.equal(textOf(waiting), 'Opening Character…', 'no error flashed before the retry');
  t.mock.timers.tick(WORKSPACE_RETRY_MS);
  assert.equal(c.render(), page, 'tried again');
});

test('the page guard: a second failure shows the message; opening the page again (C, I, the menus) retries it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  const { WorkspaceBoundary, WORKSPACE_RETRY_MS } = guards;
  const page = { type: 'page' };
  const { c, fail } = mount(WorkspaceBoundary, { resetKey: 1, label: 'Character', onClose() {}, children: page });
  fail();
  t.mock.timers.tick(WORKSPACE_RETRY_MS);
  fail();
  const shown = c.render();
  assert.equal(shown.props.role, 'alert');
  assert.match(textOf(shown), /could not load/);
  t.mock.timers.tick(5000);
  assert.equal(c.render().props.role, 'alert', 'no endless retrying');
  // the same props again: nothing changes (a re-render is not a reopen)
  c.componentDidUpdate({ ...c.props });
  assert.equal(c.render().props.role, 'alert');
  // the player opens the page again: before, the message stayed until another page had been opened
  const previous = c.props;
  c.props = { ...c.props, resetKey: 2 };
  c.componentDidUpdate(previous);
  assert.equal(c.render(), page, 'reopening retries it');
  // and that attempt has its own automatic retry again
  fail();
  assert.equal(c.render().type, 'p');
  t.mock.timers.tick(WORKSPACE_RETRY_MS);
  assert.equal(c.render(), page);
  c.componentWillUnmount();
});

test('the 3D viewer guard: a viewer that fails stays in its box with a Retry that mounts it afresh', (t) => {
  t.mock.method(console, 'warn', () => {});
  const { PreviewBoundary } = guards;
  const stage = { type: 'stage' };
  const { c, fail } = mount(PreviewBoundary, { children: stage });
  const first = c.render();
  assert.equal(first.props.children, stage);
  fail();
  const shown = c.render();
  assert.equal(shown.props.role, 'status');
  assert.match(textOf(shown), /Character model unavailable/);
  const retry = [].concat(shown.props.children).find((el) => el?.type === 'button');
  assert.equal(textOf(retry), 'Retry');
  retry.props.onClick();
  const again = c.render();
  assert.equal(again.props.children, stage, 'the viewer again');
  assert.notEqual(again.key, first.key, 'a fresh mount, not the failed one');
});

// ------------------------------------------------------------------------------------------------ the preload

test('preload: the pages load one at a time, the Character page first; a failure is reported and the rest still load', async () => {
  assert.deepEqual(SERVICE_PAGE_IMPORTS.slice(0, 3).map(([name]) => name), ['character', 'character tab', 'character viewer']);
  assert.ok(SERVICE_PAGE_PREFETCH.startAfterMs >= 1000, 'after the world is up, not while it loads');
  const order = [], errors = [];
  let waits = 0;
  const run = prefetchServicePages({
    imports: [['a', async () => order.push('a')], ['b', async () => { throw new Error('offline'); }], ['c', async () => order.push('c')]],
    wait: async () => { waits += 1; },
    onError: (name, error) => errors.push([name, error.message]),
  });
  assert.deepEqual(await run.done, ['a', 'c']);
  assert.deepEqual(order, ['a', 'c']);
  assert.deepEqual(errors, [['b', 'offline']]);
  assert.equal(waits, 3, 'one idle moment per page');
  // cancelled (the game left): nothing more loads
  const loaded = [];
  let release;
  const stopped = prefetchServicePages({
    imports: [['a', async () => loaded.push('a')], ['b', async () => loaded.push('b')]],
    wait: () => new Promise((r) => { release = r; }),
  });
  stopped.cancel();
  release();
  assert.deepEqual(await stopped.done, []);
  assert.deepEqual(loaded, []);
});

test('preload: it covers every page the menu keys open, by the very files those pages load lazily', () => {
  const lazyTargets = (file) => [...read(file).matchAll(/lazy\(\(\) => import\('([^']+)'\)/g)]
    .map((m) => path.resolve(path.dirname(path.join(root, file)), m[1]));
  const prefetched = new Set([...read('src/components/game3d/axe/services/servicePagePrefetch.mjs')
    .matchAll(/\(\) => import\('([^']+)'\)/g)].map((m) => path.resolve(SERVICES, m[1])));
  const pages = lazyTargets('src/components/game3d/axe/services/AXEServiceWorkspace.jsx');
  assert.ok(pages.length >= 7);
  for (const page of pages) assert.ok(prefetched.has(page), `${path.basename(page)} is preloaded`);
  // the Character page's own steps: its Character tab and the 3D viewer it and Equipment show
  const characterSteps = [
    ...lazyTargets('src/components/game3d/axe/services/AXEAppearanceWorkspace.jsx'),
    ...lazyTargets('src/components/game3d/axe/services/AXECharacterWorkspace.jsx'),
  ].filter((p) => /AXECharacterWorkspace|EquipmentPreview3D/.test(p));
  assert.ok(characterSteps.length >= 2);
  for (const step of characterSteps) assert.ok(prefetched.has(step), `${path.basename(step)} is preloaded`);
  for (const file of prefetched) {
    const exists = ['.jsx', '.js', '.mjs'].some((ext) => fs.existsSync(file + ext));
    assert.ok(exists, `${path.basename(file)} exists`);
  }
});

// ------------------------------------------------------------------------------------------------ the wiring

test('wiring: the services hook preloads once after the world is ready; the page guard follows openSerial; the viewers are guarded', () => {
  const hook = read('src/components/game3d/axe/services/useAXEServiceMode.js');
  assert.match(hook, /import \{ prefetchServicePages, SERVICE_PAGE_PREFETCH \} from '\.\/servicePagePrefetch\.mjs';/);
  assert.match(hook, /window\.addEventListener\('game3dWorldAvatarReady', onWorldReady\);/);
  assert.match(hook, /if \(servicePagesPrefetched \|\| timer\) return;[\s\S]{0,120}setTimeout\(\(\) => \{\s*servicePagesPrefetched = true;\s*prefetch = prefetchServicePages\(/);
  assert.match(hook, /prefetch\?\.cancel\(\);/);
  const workspace = read('src/components/game3d/axe/services/AXEServiceWorkspace.jsx');
  assert.match(workspace, /resetKey=\{mode\.openSerial\} label=\{group\.label\}/);
  const viewer = read('src/components/game3d/equipment/EquipmentPreview3D.jsx');
  assert.match(viewer, /\{visible && <PreviewBoundary>\{body\s*\? <CreatorStage[\s\S]*?: <PlayerAvatarPreview[\s\S]*?\/>\}<\/PreviewBoundary>\}/,
    'both kinds of viewer sit inside their own guard');
  const avatar = read('src/components/onboarding/PlayerAvatarPreview.jsx');
  assert.match(avatar, /try \{\s*scene\.current = createAvatarScene\(/);
  assert.match(avatar, /if \(attempt > 0\) return undefined;\s*const retry = setTimeout\(\(\) => setAttempt\(\(n\) => n \+ 1\), AVATAR_PREVIEW_RETRY_MS\);/);
  assert.match(avatar, /\}, \[modelUrlOverride, portrait, attempt\]\);/);
  const scene = read('src/components/onboarding/avatarPreviewScene.js');
  assert.match(scene, /export function createAvatarScene\(mount, options = \{\}\) \{\s*const made = \[\];\s*try \{\s*return buildAvatarScene\(mount, options, made\);\s*\} catch \(error\) \{\s*for \(const renderer of made\) \{[\s\S]{0,120}renderer\.domElement\?\.remove\(\);\s*\}\s*throw error;/);
  assert.match(scene, /const renderer = createSceneRenderer\('fallen-sky', \{ antialias: true, alpha: true \}\)\.renderer;\s*made\.push\(renderer\);/);
});
