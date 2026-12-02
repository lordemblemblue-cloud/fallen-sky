/* global URL */ // node globals (eslint.config.js gives them to .js/.jsx only)
// Node side of the registry (tests and tools): scan a worldMaps folder the way import.meta.glob does in the browser.
// Never imported by browser code (it uses node:fs).
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createMapRegistry } from './mapRegistry.mjs';

/** The real package folder: src/components/game3d/worldMaps. */
export const WORLD_MAPS_DIR = new URL('../worldMaps/', import.meta.url);

/** { metas, builders, anchors } for every MAPxx folder under `dir` (a path or file URL). */
export async function scanMapPackageFolders(dir = WORLD_MAPS_DIR) {
  const rootPath = dir instanceof URL ? fileURLToPath(dir) : String(dir);
  const metas = {}, builders = {}, anchors = {};
  if (!existsSync(rootPath)) return { metas, builders, anchors };
  for (const name of readdirSync(rootPath, { withFileTypes: true })) {
    if (!name.isDirectory() || !/^MAP\d\d$/.test(name.name)) continue;
    const folder = join(rootPath, name.name);
    const key = (file) => `../worldMaps/${name.name}/${file}`;
    if (existsSync(join(folder, 'meta.mjs'))) metas[key('meta.mjs')] = await import(pathToFileURL(join(folder, 'meta.mjs')).href);
    if (existsSync(join(folder, 'build.mjs'))) {
      const url = pathToFileURL(join(folder, 'build.mjs')).href;
      builders[key('build.mjs')] = () => import(url);
    }
    if (existsSync(join(folder, 'anchors.json'))) {
      const file = join(folder, 'anchors.json');
      anchors[key('anchors.json')] = async () => JSON.parse(readFileSync(file, 'utf8'));
    }
  }
  return { metas, builders, anchors };
}

/** A registry of the packages under `dir` (default: the real worldMaps folder). */
export async function loadMapRegistryFromFolder(dir = WORLD_MAPS_DIR) {
  return createMapRegistry(await scanMapPackageFolders(dir));
}
