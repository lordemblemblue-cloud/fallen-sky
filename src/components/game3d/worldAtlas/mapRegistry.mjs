// The map package registry. It is built from three path -> module maps, so no map package ever edits a shared list:
// the browser gets them from import.meta.glob (mapPackages.glob.js), Node tests from the folder scan in
// mapRegistryNode.mjs. A broken package is left out and reported in `problems`; the others still register, so one
// session's half-finished folder never stops another session's package from loading.
import { validateMapMeta } from './mapPackageContract.mjs';
import { validateAnchorManifest } from './anchorManifest.mjs';

/** 'MAP02' from '../worldMaps/MAP02/meta.mjs' (either slash), or null. */
export function packageFolderOf(path) {
  const m = /(?:^|[\\/])(MAP\d\d)[\\/][^\\/]+$/.exec(String(path));
  return m ? m[1] : null;
}

const moduleDefault = (mod) => (mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod);

/**
 * @param metas    { [path]: module } eager modules of MAPxx/meta.mjs (default export = the meta)
 * @param builders { [path]: () => Promise<module> } lazy MAPxx/build.mjs (default export = async build(ctx))
 * @param anchors  { [path]: () => Promise<rows | module> } lazy MAPxx/anchors.json
 */
export function createMapRegistry({ metas = {}, builders = {}, anchors = {} } = {}) {
  const table = new Map();
  const problems = [];
  const byFolder = (paths) => {
    const out = new Map();
    for (const [path, value] of Object.entries(paths)) {
      const folder = packageFolderOf(path);
      if (folder) out.set(folder, value);
    }
    return out;
  };
  const builderOf = byFolder(builders), anchorsOf = byFolder(anchors);
  for (const [path, mod] of Object.entries(metas)) {
    const folder = packageFolderOf(path);
    const meta = moduleDefault(mod);
    const { ok, errors } = validateMapMeta(meta, { folderName: folder });
    const missing = [];
    if (!builderOf.has(folder)) missing.push('build.mjs');
    if (!anchorsOf.has(folder)) missing.push('anchors.json');
    if (!ok || missing.length) {
      problems.push({ path, id: folder, errors: [...errors, ...missing.map((f) => `missing ${f}`)] });
      continue;
    }
    if (table.has(meta.id)) { problems.push({ path, id: meta.id, errors: ['duplicate package id'] }); continue; }
    table.set(meta.id, { meta, loadBuild: builderOf.get(folder), loadAnchorRows: anchorsOf.get(folder) });
  }
  for (const folder of builderOf.keys()) {
    if (!table.has(folder) && !problems.some((p) => p.id === folder)) problems.push({ path: folder, id: folder, errors: ['build.mjs without meta.mjs'] });
  }

  return {
    ids: () => [...table.keys()].sort(),
    has: (id) => table.has(id),
    meta: (id) => table.get(id)?.meta || null,
    problems: () => problems.map((p) => ({ ...p, errors: [...p.errors] })),
    /** The package's build(ctx) function. */
    async loadBuilder(id) {
      const record = table.get(id);
      if (!record) throw new Error(`no map package ${id}`);
      const build = moduleDefault(await record.loadBuild());
      if (typeof build !== 'function') throw new Error(`${id}/build.mjs must default-export async build(ctx)`);
      return build;
    },
    /** The package's anchor rows, validated against the book p.4 schema (throws when invalid). */
    async loadAnchors(id, options = {}) {
      const record = table.get(id);
      if (!record) throw new Error(`no map package ${id}`);
      const rows = moduleDefault(await record.loadAnchorRows());
      const report = validateAnchorManifest(rows, { mapId: id, ...options });
      if (!report.ok) throw new Error(`${id}/anchors.json: ${report.errors.join('; ')}`);
      return rows;
    },
  };
}
