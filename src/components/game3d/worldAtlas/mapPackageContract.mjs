// The map package plug-in contract (MAP01). Every MAPxx of the owner's prompt book lives in its own folder,
// src/components/game3d/worldMaps/MAPxx/, with three files the registry finds by import glob (no shared registry line):
//   meta.mjs      default export: the package's metadata (small; loaded eagerly)          -> validateMapMeta
//   build.mjs     default export: async build(ctx) returning an instance (loaded lazily)    -> validatePackageInstance
//   anchors.json  the package's anchor manifest rows (book p.4 schema; loaded lazily)      -> anchorManifest.mjs
// The atlas (MAP01) owns where a package sits in the world; a package builds in its own local frame with local zero at
// its entrance/road datum (book p.7-p.51: "establish local zero at entrance/road datum"), Y up, +Z north, +X east.

/** The realities a package may build for (book p.2 "Narrative continuity"; R85/R111 terms). */
export const REALITIES = Object.freeze([
  'preserved', // the lived reality of the 15-year-old (the world the Moon Goddess preserved)
  'original', // the lived reality of the 18-year-old, devastated by the external invasion
  'restored', // ending A, sacrifice/restoration (MAP18; owner gates remain)
  'fused', // ending B, fusion and the coda (MAP19; owner gates remain)
  'unplaced', // the third reality (MAP20): never placed, travelled to or linked; a neutral isolated test cell at most
]);

/** Map package ids of the prompt book: MAP01 to MAP45. */
export const MAP_ID_PATTERN = /^MAP(0[1-9]|[1-3][0-9]|4[0-5])$/;

/** Story ids as the book and the story docs write them (M01-M20, S01-S55, D01-D50). */
export const STORY_ID_PATTERN = /^(M(0[1-9]|1[0-9]|20)|S(0[1-9]|[1-4][0-9]|5[0-5])|D(0[1-9]|[1-4][0-9]|50))$/;

/** Where a package's geometry lives: on the shared heightfield, or an interior (cave, building) entered from it. */
export const PACKAGE_SPACES = Object.freeze(['surface', 'interior', 'isolated']);

/** Package progress, as the book's review flow (p.4 "stop after the package; owner approves integration"). */
export const PACKAGE_STATUSES = Object.freeze([
  'CLAIMED', 'SURVEY', 'BLOCKOUT', 'LOW_BUILT', 'REVIEW', 'OWNER_ACCEPTED',
]);

export const QUALITY_TIERS = Object.freeze(['low', 'mid', 'high']); // R87B: Low first, Mid/High derive from it

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const finitePositive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * Check a package's meta. Returns { ok, errors }.
 * Required: id (MAPxx), title, bookPage, questIds, realities, space, localDatum, extentMeters {x, z} (> 0, proposed),
 * status, sources (non-empty list of where its facts come from).
 * Optional: quality (tiers built, default ['low']), overlap (true only where the atlas allows bounded overlap),
 * owner (a non-secret session label), notes.
 */
export function validateMapMeta(meta, { folderName = null } = {}) {
  const errors = [];
  if (!meta || typeof meta !== 'object') return { ok: false, errors: ['meta must be an object'] };
  if (!MAP_ID_PATTERN.test(String(meta.id))) errors.push(`id ${JSON.stringify(meta.id)} is not MAP01-MAP45`);
  if (folderName !== null && folderName !== meta.id) errors.push(`folder ${folderName} holds meta id ${meta.id}`);
  if (!isNonEmptyString(meta.title)) errors.push('title is required');
  if (!Number.isInteger(meta.bookPage) || meta.bookPage < 7 || meta.bookPage > 51) errors.push('bookPage must be the prompt page, 7-51');
  if (!Array.isArray(meta.questIds)) errors.push('questIds must be an array (the book index line)');
  else for (const q of meta.questIds) if (!STORY_ID_PATTERN.test(q)) errors.push(`questId ${q} is not an M/S/D story id`);
  if (!Array.isArray(meta.realities) || !meta.realities.length) errors.push('realities must list at least one reality');
  else {
    for (const r of meta.realities) if (!REALITIES.includes(r)) errors.push(`reality ${r} is not one of ${REALITIES.join(', ')}`);
    if (new Set(meta.realities).size !== meta.realities.length) errors.push('realities has duplicates');
    if (meta.realities.includes('unplaced') && meta.realities.length > 1) errors.push('the unplaced reality is never paired with another');
  }
  if (!PACKAGE_SPACES.includes(meta.space)) errors.push(`space must be one of ${PACKAGE_SPACES.join(', ')}`);
  if (!isNonEmptyString(meta.localDatum)) errors.push('localDatum is required (where local zero is: entrance/road datum)');
  if (!meta.extentMeters || !finitePositive(meta.extentMeters.x) || !finitePositive(meta.extentMeters.z)) {
    errors.push('extentMeters {x, z} must be positive metres (the proposed local footprint)');
  }
  if (!PACKAGE_STATUSES.includes(meta.status)) errors.push(`status must be one of ${PACKAGE_STATUSES.join(', ')}`);
  if (meta.quality !== undefined) {
    if (!Array.isArray(meta.quality) || !meta.quality.includes('low')) errors.push('quality must include low (R87B: Low first)');
    else for (const q of meta.quality) if (!QUALITY_TIERS.includes(q)) errors.push(`quality tier ${q} unknown`);
  }
  if (meta.overlap !== undefined && typeof meta.overlap !== 'boolean') errors.push('overlap must be a boolean');
  if (!Array.isArray(meta.sources) || !meta.sources.length || !meta.sources.every(isNonEmptyString)) {
    errors.push('sources must name where the facts come from (book page, story doc, survey)');
  }
  return { ok: errors.length === 0, errors };
}

/** Validate and freeze a meta (throws with every problem listed). Use as `export default defineMapMeta({...})`. */
export function defineMapMeta(meta) {
  const { ok, errors } = validateMapMeta(meta);
  if (!ok) throw new Error(`map meta ${meta?.id ?? '?'}: ${errors.join('; ')}`);
  return Object.freeze({ quality: ['low'], overlap: false, ...meta });
}

/**
 * What build(ctx) returns. Render, collision and navigation stay separate (book p.2 "use separate render, collision,
 * navigation, interaction and VFX assets"); everything is in the package's local frame, the host places it.
 *   root           THREE.Object3D: what is drawn
 *   collisionRoot  THREE.Object3D (not drawn): parent of ground and colliders
 *   ground         THREE.Mesh[]: walkable floors for the downward ground ray (solid, no gaps; book p.3)
 *   colliders      THREE.Mesh[]: walls and blocking volumes, independent of the render meshes
 *   navmesh        { regions: [{ id, polygon: [[x, z], ...], y }], links: [{ from, to, width }] } or null
 *   update(viewer) optional, every frame while active; viewer = { x, y, z } in the package's local frame
 *   setQuality(t)  optional, 'low' | 'mid' | 'high' (R87B); must keep ground and colliders identical
 *   stats()        { triangles, drawCalls, materials, textures } of the drawn part
 *   dispose()      frees what the package made and releases what it acquired (ctx.materials.release)
 */
export function validatePackageInstance(instance) {
  const errors = [];
  if (!instance || typeof instance !== 'object') return { ok: false, errors: ['build(ctx) must resolve to an object'] };
  const isObject3D = (o) => !!o && typeof o === 'object' && o.isObject3D === true;
  if (!isObject3D(instance.root)) errors.push('root must be a THREE.Object3D');
  if (!isObject3D(instance.collisionRoot)) errors.push('collisionRoot must be a THREE.Object3D (not drawn)');
  if (!Array.isArray(instance.ground) || !instance.ground.length) errors.push('ground must list at least one walkable mesh');
  else if (!instance.ground.every((m) => m && m.isMesh)) errors.push('ground entries must be meshes');
  if (!Array.isArray(instance.colliders)) errors.push('colliders must be an array (may be empty)');
  if (instance.navmesh !== null && (typeof instance.navmesh !== 'object' || !Array.isArray(instance.navmesh?.regions))) {
    errors.push('navmesh must be null or { regions: [...] }');
  }
  if (typeof instance.stats !== 'function') errors.push('stats() is required');
  if (typeof instance.dispose !== 'function') errors.push('dispose() is required');
  if (instance.update !== undefined && typeof instance.update !== 'function') errors.push('update must be a function');
  if (isObject3D(instance.root) && isObject3D(instance.collisionRoot)) {
    let shared = false;
    instance.collisionRoot.traverse?.((o) => { if (o === instance.root) shared = true; });
    instance.root.traverse?.((o) => { if (o === instance.collisionRoot) shared = true; });
    if (shared) errors.push('root and collisionRoot must be separate trees');
  }
  return { ok: errors.length === 0, errors };
}

/** Count triangles and draw calls of an Object3D tree (visible meshes only; instanced meshes count every instance). */
export function measureObject(root) {
  let triangles = 0, drawCalls = 0;
  const materials = new Set(), textures = new Set();
  root?.traverseVisible?.((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const count = g.index ? g.index.count : g.attributes?.position?.count || 0;
    const instances = o.isInstancedMesh ? o.count : 1;
    const groups = Array.isArray(o.material) ? Math.max(1, g.groups?.length || 1) : 1;
    triangles += Math.floor(count / 3) * instances;
    drawCalls += groups;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      materials.add(m);
      for (const key of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap', 'aoMap']) if (m[key]) textures.add(m[key]);
    }
  });
  return { triangles, drawCalls, materials: materials.size, textures: textures.size };
}
