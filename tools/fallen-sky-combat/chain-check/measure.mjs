// Measures how the hands move when one weapon's swing cuts in over another's, on both fused bodies, under Node (no
// browser). It plays every cut-in between the sword's swings, the bow's ground steps, Phantom Blade's cuts and the
// daggers' hooks at the outgoing swing's cancel point (136 per body, and 15 inside one weapon for comparison) and
// records, for the 0.2 s after the click: the largest change of a hand's speed from one frame to the next (a snap is a
// large change), the fastest a hand moves, and when the contact comes.
//
//   node tools/fallen-sky-combat/chain-check/measure.mjs [--root <a checkout of the game>] [--out <file.json>]
//        [--bodies Male,Female] [--modules <a node_modules folder>]
//   node tools/fallen-sky-combat/chain-check/measure.mjs --compare <before.json> <after.json>
//
// --root     the checkout whose src/ is measured (default: this one); the models and clips are read from this
//            checkout's public/ folder either way.
// --compare  two runs side by side; exits 1 when a contact moved or a same-weapon cut-in changed.
/* global process, console */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

const stat = (rows, key) => {
  const values = rows.map((row) => row[key]).sort((a, b) => a - b);
  return values.length ? [values[Math.floor(values.length / 2)], values[Math.floor(values.length * 0.9)], values.at(-1)] : null;
};
const show = (numbers) => (numbers ? numbers.map((n) => n.toFixed(1)).join(', ') : '-');
function summary(rows, title) {
  console.log(title);
  for (const body of [...new Set(rows.map((row) => row.body))]) {
    const played = rows.filter((row) => row.body === body && !row.refused);
    const refused = rows.filter((row) => row.body === body && row.refused).length;
    const same = played.filter((row) => row.sameWeapon), other = played.filter((row) => !row.sameWeapon);
    console.log(`  ${body}: ${other.length} cut-ins between weapons, ${same.length} inside one weapon${refused ? `, ${refused} REFUSED` : ''}`);
    console.log(`    frame-to-frame change of hand speed, m/s (median, 9 in 10, largest):  same weapon ${show(stat(same, 'jump'))}   another weapon ${show(stat(other, 'jump'))}`);
    console.log(`    fastest hand, m/s (median, 9 in 10, largest):                         same weapon ${show(stat(same, 'peak'))}   another weapon ${show(stat(other, 'peak'))}`);
    for (const kind of [...new Set(other.map((row) => row.to))]) {
      const into = other.filter((row) => row.to === kind);
      console.log(`      into ${kind.padEnd(14)} change ${show(stat(into, 'jump'))}   fastest ${show(stat(into, 'peak'))}`);
    }
  }
}

const compare = process.argv.indexOf('--compare');
if (compare > 0) {
  const [before, after] = [process.argv[compare + 1], process.argv[compare + 2]].map((file) => JSON.parse(readFileSync(file, 'utf8')));
  summary(before, 'before'); summary(after, 'after');
  const key = (row) => [row.body, row.from, row.i, row.to, row.j].join(' ');
  const was = new Map(before.map((row) => [key(row), row]));
  let failed = false;
  for (const body of [...new Set(after.map((row) => row.body))]) {
    const pairs = after.filter((row) => row.body === body && was.has(key(row))).map((row) => [was.get(key(row)), row]);
    const other = pairs.filter(([, row]) => !row.sameWeapon && !row.refused), same = pairs.filter(([, row]) => row.sameWeapon);
    const moved = pairs.filter(([a, b]) => a.contact !== b.contact);
    const changed = same.filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b));
    console.log(`${body}: of ${other.length} cut-ins between weapons, the change is smaller in ${other.filter(([a, b]) => b.jump < a.jump - 0.5).length}`
      + ` and larger in ${other.filter(([a, b]) => b.jump > a.jump + 0.5).length}; the fastest hand is slower in ${other.filter(([a, b]) => b.peak < a.peak - 0.5).length}`
      + ` and faster in ${other.filter(([a, b]) => b.peak > a.peak + 0.5).length} (by at most ${Math.max(0, ...other.map(([a, b]) => b.peak - a.peak)).toFixed(1)} m/s)`);
    console.log(`${moved.length ? 'FAIL' : 'ok  '} ${body}: the contact is on the same frame in ${pairs.length - moved.length} of ${pairs.length} cut-ins`);
    console.log(`${changed.length ? 'FAIL' : 'ok  '} ${body}: ${same.length - changed.length} of ${same.length} same-weapon cut-ins are the same to the last digit`);
    for (const [a, b] of [...moved, ...changed].slice(0, 6)) console.log(`       ${key(b)}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`);
    failed ||= moved.length > 0 || changed.length > 0;
  }
  process.exit(failed ? 1 : 0);
}

const root = resolve(arg('--root', repo));
const out = resolve(here, 'dist');
const nodePaths = [join(repo, 'node_modules'), join(root, 'node_modules'), arg('--modules', null)].filter(Boolean).map((p) => resolve(p));
const esbuildDir = nodePaths.map((p) => join(p, 'esbuild')).find((p) => existsSync(p));
if (!esbuildDir) { console.error('esbuild was not found in', nodePaths.join(' or ')); process.exit(2); }
const { build } = await import(pathToFileURL(join(esbuildDir, 'lib/main.js')).href);
mkdirSync(out, { recursive: true });
// the controller reads the time from `performance`: the harness steps its own clock instead
const clockShim = join(out, 'stepped-clock.js');
writeFileSync(clockShim, 'export const performance = { now: () => (globalThis.__chainClock ? globalThis.__chainClock.seconds * 1000 : 0) };\n');
const game = join(root, 'src/components/game3d');
const bundle = join(out, 'measure.cjs');
await build({
  entryPoints: [join(here, 'measure-harness.js')], bundle: true, format: 'cjs', platform: 'node', target: 'node20', outfile: bundle,
  nodePaths, inject: [clockShim], loader: { '.jsx': 'jsx', '.js': 'jsx' }, logLevel: 'warning',
  plugins: [{ name: 'game-root', setup(b) { b.onResolve({ filter: /^@game3d\// }, (args) => ({ path: join(game, args.path.slice('@game3d/'.length)) })); } }],
});
const { measure } = createRequire(import.meta.url)(bundle);
const rows = await measure({ publicDir: join(repo, 'public'), bodies: arg('--bodies', 'Male,Female').split(',').filter(Boolean) });
summary(rows, `measured ${root}`);
const file = arg('--out', null);
if (file) { writeFileSync(resolve(file), JSON.stringify(rows)); console.log(`written ${resolve(file)}`); }
