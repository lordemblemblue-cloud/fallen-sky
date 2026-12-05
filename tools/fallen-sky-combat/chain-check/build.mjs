// Bundles the chain check's page: the real player controller, weapon combo binder, weapon runtime, authored weapon
// clips and Archer pack segments on a fused body, stepped frame by frame and drawn with WebGL (check.py drives it).
// No game world is needed.
//
//   node tools/fallen-sky-combat/chain-check/build.mjs [--root <a checkout of the game>] [--label <name>]
//        [--modules <a node_modules folder>] [--out <folder>]
//
// --root   the checkout whose src/ is bundled (default: this one). Build a second copy from a checkout of main with
//          --label before to compare the two (check.py --before).
// --label  the sub-folder of the output the bundle goes to (default: after).
// It uses the project's node_modules when they are installed; --modules names another folder that has esbuild
// (and three, when the project's is missing).
/* global process, console */
import { existsSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const root = resolve(arg('--root', repo));
const label = arg('--label', 'after');
const out = resolve(arg('--out', join(here, 'dist')));
const nodePaths = [join(repo, 'node_modules'), join(root, 'node_modules'), arg('--modules', null)].filter(Boolean).map((p) => resolve(p));
const esbuildDir = nodePaths.map((p) => join(p, 'esbuild')).find((p) => existsSync(p));
if (!esbuildDir) { console.error('esbuild was not found in', nodePaths.join(' or ')); process.exit(2); }
const { build } = await import(pathToFileURL(join(esbuildDir, 'lib/main.js')).href);
mkdirSync(join(out, label), { recursive: true });

// The controller reads the time from `performance`; the page steps its own clock instead, so a run is the same every time.
const clockShim = join(out, 'stepped-clock.js');
writeFileSync(clockShim, 'export const performance = { now: () => (globalThis.__chainClock ? globalThis.__chainClock.seconds * 1000 : 0) };\n');

const game = join(root, 'src/components/game3d');
const hasChainRule = existsSync(join(game, 'weapons/weaponChainCombo.mjs'));
await build({
  entryPoints: [join(here, 'entry.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  outfile: join(out, label, 'harness.js'),
  nodePaths,
  inject: [clockShim],
  define: { __CHAIN_LABEL__: JSON.stringify(label), __CHAIN_HAS_RULE__: JSON.stringify(hasChainRule) },
  loader: { '.jsx': 'jsx', '.js': 'jsx' },
  logLevel: 'warning',
  plugins: [{
    name: 'game-root',
    setup(b) {
      // '@game3d/...' is the game's src/components/game3d of the chosen checkout
      b.onResolve({ filter: /^@game3d\// }, (args) => ({ path: join(game, args.path.slice('@game3d/'.length)) }));
    },
  }],
});
copyFileSync(join(here, 'page.html'), join(out, 'index.html'));
console.log(`chain check page built: ${join(out, label, 'harness.js')} from ${root}${hasChainRule ? '' : ' (no three-weapon rule in this checkout)'}`);
