/* global process, console */
// Bundles a harness page with the game's own modules. Paths: THREE_ROOT (three.js 0.171 package; default the repo's
// node_modules/three), ESBUILD (esbuild's lib/main.js; default the `esbuild` package). Packages the scenes do not need
// are replaced by stub-any.cjs; three-mesh-bvh by bvh-shim.mjs (three.js' plain raycast, same answers, slower).
import { existsSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
const HERE = fileURLToPath(new URL('.', import.meta.url));
const REPO = fileURLToPath(new URL('../../', import.meta.url));
const esbuild = await import(process.env.ESBUILD || 'esbuild');
const THREE_ROOT = process.env.THREE_ROOT || REPO + 'node_modules/three';
const SRC = REPO + 'src/';
const STUB = HERE + 'stub-any.cjs';
const plugin = { name: 'harness', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: THREE_ROOT + '/build/three.module.js' }));
  // three's own BufferGeometryUtils when the package has it, else the harness copy of mergeGeometries
  b.onResolve({ filter: /BufferGeometryUtils(\.js)?$/ }, () => {
    const f = THREE_ROOT + '/examples/jsm/utils/BufferGeometryUtils.js';
    return { path: existsSync(f) ? f : HERE + 'buffer-geometry-utils.mjs' };
  });
  b.onResolve({ filter: /^three\/(examples\/jsm|addons)\/(.*)$/ }, (a) => {
    const f = THREE_ROOT + '/examples/jsm/' + a.path.replace(/^three\/(examples\/jsm|addons)\//, '');
    return { path: existsSync(f) ? f : STUB };
  });
  b.onResolve({ filter: /^three\/webgpu$/ }, () => ({ path: THREE_ROOT + '/build/three.webgpu.js' }));
  b.onResolve({ filter: /^three\/tsl$/ }, () => ({ path: THREE_ROOT + '/build/three.tsl.js' }));
  b.onResolve({ filter: /^three-mesh-bvh$/ }, () => ({ path: HERE + 'bvh-shim.mjs' }));
  b.onResolve({ filter: /^@\// }, (a) => {
    const base = SRC + a.path.slice(2);
    for (const ext of ['', '.js', '.jsx', '.mjs', '.ts', '/index.js', '/index.jsx']) if (existsSync(base + ext) && !(ext === '' && !/\.[a-z]+$/.test(base))) return { path: base + ext };
    return { path: STUB };
  });
  b.onResolve({ filter: /^[a-z@][^:]*$/ }, (a) => {
    if (/^(react|react-dom|scheduler)(\/|$)/.test(a.path)) return undefined;
    if (a.path.startsWith('three')) return undefined;
    return { path: STUB };
  });
}};
const [entry, out] = process.argv.slice(2);
await esbuild.build({ entryPoints: [entry], bundle: true, outfile: out, format: 'esm', splitting: false, platform: 'browser', target: 'es2022',
  resolveExtensions: ['.mjs', '.js', '.jsx', '.ts', '.tsx', '.json', '.css'], plugins: [plugin], loader: { '.jsx': 'jsx', '.js': 'jsx', '.ts': 'ts', '.css': 'css', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.glb': 'file', '.mp3': 'file' },
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' }, logLevel: 'error', sourcemap: false });
console.log('built', out);
