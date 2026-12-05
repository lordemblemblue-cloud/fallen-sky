// Bundles the real Quest Logbook, HUD quest tracker and story overlay, with the real story runtime and the
// real quest store, into one page a browser can open (check.py drives it). No game world is needed.
//
//   node tools/fallen-sky-story/quest-log-check/build.mjs [--modules <a node_modules folder>] [--out <folder>]
//
// It uses the project's node_modules when they are installed. Where a package is missing (a machine without
// `npm install`), --modules names another folder that has esbuild, react, react-dom and react-icons, and
// two packages are stood in for: lucide-react (the same Lucide icons, from react-icons/lu) and @base44/sdk
// (a client with no session: the check plays as a guest with no server).
/* global process, console */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = resolve(arg('--out', join(here, 'dist')));
const nodePaths = [join(repo, 'node_modules'), arg('--modules', null)].filter(Boolean).map((p) => resolve(p));
const has = (pkg) => nodePaths.some((p) => existsSync(join(p, pkg)));
const esbuildDir = nodePaths.map((p) => join(p, 'esbuild')).find((p) => existsSync(p));
if (!esbuildDir) { console.error('esbuild was not found in', nodePaths.join(' or ')); process.exit(2); }
const { build } = await import(pathToFileURL(join(esbuildDir, 'lib/main.js')).href);
mkdirSync(out, { recursive: true });

/** lucide-react's names for every icon the game imports, drawn by react-icons/lu. */
function writeLucideStandIn() {
  const names = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(jsx?|mjs|tsx?)$/.test(entry.name)) {
        for (const m of readFileSync(path, 'utf8').matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)) {
          for (const part of m[1].split(',')) { const n = part.trim().split(/\s+as\s+/)[0]; if (/^[A-Za-z0-9_]+$/.test(n)) names.add(n); }
        }
      }
    }
  };
  walk(join(repo, 'src'));
  const file = join(out, 'lucide-stand-in.jsx');
  writeFileSync(file, [
    "import * as Lu from 'react-icons/lu';",
    "const renamed = { CheckCircle2: 'CircleCheck', CheckCircle: 'CircleCheck', Globe2: 'Globe', Layers3: 'Layers', AlertTriangle: 'TriangleAlert', AlertCircle: 'CircleAlert', Loader2: 'LoaderCircle', XCircle: 'CircleX', HelpCircle: 'CircleHelp', Unlock: 'LockOpen' };",
    "const icon = (name) => { const C = Lu['Lu' + (renamed[name] || name)] || Lu.LuCircle; const I = ({ size = 24, ...rest }) => <C size={size} {...rest} />; I.displayName = name; return I; };",
    ...[...names].sort().map((n) => `export const ${n} = icon('${n}');`),
  ].join('\n') + '\n');
  return file;
}

const stoodIn = [];
const standIns = {
  name: 'stand-ins',
  setup(b) {
    if (!has('lucide-react')) {
      const file = writeLucideStandIn();
      stoodIn.push('lucide-react');
      b.onResolve({ filter: /^lucide-react$/ }, () => ({ path: file }));
    }
    if (!has('@base44/sdk')) {
      stoodIn.push('@base44/sdk');
      b.onResolve({ filter: /^@base44\/sdk/ }, (args) => ({ path: args.path, namespace: 'no-server' }));
      b.onLoad({ filter: /.*/, namespace: 'no-server' }, () => ({
        loader: 'js',
        contents: `
          const handler = { get: (t, k) => (k === 'then' ? undefined : proxy), apply: () => proxy };
          const proxy = new Proxy(function () {}, handler);
          export const getAccessToken = () => null;
          export const createClient = () => proxy;
          export const createClientFromRequest = () => proxy;
          export default proxy;
        `,
      }));
    }
    // the project's "@/..." alias (vite.config): src/
    b.onResolve({ filter: /^@\// }, (args) => {
      const base = join(repo, 'src', args.path.slice(2));
      for (const ext of ['', '.js', '.jsx', '.mjs', '.ts', '.tsx', '/index.js', '/index.jsx']) {
        if (existsSync(base + ext) && !existsSync(join(base + ext, '.'))) return { path: base + ext };
      }
      return null;
    });
  },
};

const result = await build({
  entryPoints: [join(here, 'entry.jsx')],
  bundle: true, format: 'iife', outdir: out, logLevel: 'silent', metafile: true,
  jsx: 'automatic',
  loader: { '.js': 'jsx', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.webp': 'dataurl', '.glb': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' },
  nodePaths,
  define: { 'import.meta.env': '{"DEV":false,"MODE":"check"}', 'process.env.NODE_ENV': '"development"' },
  plugins: [standIns],
}).catch((e) => ({ errors: e.errors || [{ text: String(e) }] }));
if (result.errors?.length) {
  const seen = new Set();
  for (const e of result.errors) if (!seen.has(e.text)) { seen.add(e.text); console.error('ERROR', e.text, e.location ? `${e.location.file}:${e.location.line}` : ''); }
  process.exit(1);
}
writeFileSync(join(out, 'index.html'), readFileSync(join(here, 'page.html'), 'utf8'));
console.log(`built ${out} from ${Object.keys(result.metafile.inputs).length} files; stood in for: ${stoodIn.join(', ') || 'nothing'}`);
