// The atlas's draw budget (owner, 2026-12-05: "Make sure there's nothing that would cause the world to lag ...
// optimization", answered "cut far detail" and "keep near detail where possible", speed first).
//
// Measured on the built atlas at its start (tools: tests/game3d/worlds/fallenSkyAtlas, the profile in the docs):
// about 10,300 objects drawn or frustum-tested every frame, 8,551 of them the map sites' own small meshes (three
// towns alone ~8,400, two of them 700-900 m away), and the botanical trees' near models out to 135 m (25k
// triangles a tree) with their far models drawn across the whole 2 km map.
//
// Here, nothing about how a near thing looks changes:
//  - mergeAtlasSites: the static meshes of each map site are merged per material (monsters/mergeStaticParts.mjs),
//    once at build. Kept as they are: whatever the page's own animate() moves (rotators, seals, clouds, vortices),
//    see-through, custom-shader (the flora's wind) and multi-material meshes. A mesh the game walks on or collides with
//    is drawn merged like the rest; the collision index keeps the original object (static, its world matrix as built),
//    so walking and blocking do not change.
//  - createAtlasSiteCulling: a map site whose nearest edge is further than `siteFar` is not drawn (fog covers most
//    of it there). Sites the page hid at build stay hidden.
// The trees' far-model cut and the shorter near-model range are in landscaping/atlasBotanicalReview.mjs.
import { findAnimatedMeshes, mergeStaticParts, meshesInOrder } from '../../../monsters/mergeStaticParts.mjs';

export const ATLAS_DRAW_BUDGET = Object.freeze({
  siteFar: 650, // m from the player to a site's bounding sphere
  siteHysteresis: 40,
  moveStep: 8, // m the player moves before the sites are checked again
});

function hasCustomShader(THREE, material) {
  return !!material && (material.isShaderMaterial || material.isRawShaderMaterial ||
    (material.onBeforeCompile && material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile));
}

/** Merge the map sites' static meshes. `colliders`: the objects the collision index holds (their geometry is kept). */
export function mergeAtlasSites(THREE, world, { colliders = new Set() } = {}) {
  const sites = world?.landmarksGroup;
  if (!sites || typeof world.animate !== 'function') return { before: 0, after: 0, skipped: 'no-sites' };
  sites.updateMatrixWorld(true);
  // the page's motion, played for a few seconds: anything it moves is kept; afterwards everything it moved (water
  // shimmer, clouds, rotators, the flora's wind time) is put back where the build left it
  const placed = [];
  world.root.traverse((o) => placed.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone(), o.visible]));
  const windTime = world.floraShaderUniforms?.uTime?.value;
  let t = 1;
  const moved = findAnimatedMeshes(sites, (check) => {
    for (let i = 0; i < 90; i++) { t += 1 / 30; world.animate(1 / 30, t); if (i % 10 === 0) check(); }
  }, () => world.animate(1 / 30, t));
  for (const [o, p, q, sc, v] of placed) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(sc); o.visible = v; }
  if (windTime !== undefined) world.floraShaderUniforms.uTime.value = windTime;
  world.root.updateMatrixWorld(true);
  const keep = new Set(moved);
  const meshes = meshesInOrder(sites);
  meshes.forEach((m, i) => {
    const mats = [m.material].flat();
    if (mats.some((mat) => !mat || mat.transparent || mat.opacity < 1 || hasCustomShader(THREE, mat))) keep.add(i);
  });
  // a merged collision mesh keeps its world matrix as built (nothing re-parents or moves it again)
  for (const m of meshes) if (colliders.has(m)) m.matrixAutoUpdate = false;
  const removedGeometries = new Set(meshes.filter((m, i) => !keep.has(i) && !colliders.has(m)).map((m) => m.geometry));
  const result = mergeStaticParts(THREE, sites, keep);
  sites.updateMatrixWorld(true);
  // the originals' geometry stays in memory only while something still holds the mesh (nothing does)
  for (const m of meshesInOrder(sites)) removedGeometries.delete(m.geometry);
  for (const m of colliders) if (m?.geometry) removedGeometries.delete(m.geometry);
  for (const g of removedGeometries) g.dispose();
  return { ...result, kept: keep.size };
}

/** Far map sites are not drawn. update(position) is cheap to call every frame. */
export function createAtlasSiteCulling(THREE, world, cfg = ATLAS_DRAW_BUDGET) {
  const sites = [];
  const sphere = new THREE.Sphere(), box = new THREE.Box3();
  world.landmarksGroup?.updateMatrixWorld(true);
  for (const child of world.landmarksGroup?.children || []) {
    if (!child.visible) continue; // hidden by the page or the layout at build: not ours
    let meshes = 0;
    child.traverse((o) => { if (o.isMesh && o.visible) meshes++; });
    if (!meshes) continue;
    box.setFromObject(child);
    if (box.isEmpty()) continue;
    box.getBoundingSphere(sphere);
    sites.push({ object: child, x: sphere.center.x, z: sphere.center.z, r: sphere.radius, meshes });
  }
  let at = null;
  return {
    sites,
    /** Returns how many sites are drawn. */
    update(position, force = false) {
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return null;
      if (!force && at && Math.hypot(position.x - at.x, position.z - at.z) < cfg.moveStep) return null;
      at = { x: position.x, z: position.z };
      let drawn = 0;
      for (const s of sites) {
        const edge = Math.hypot(position.x - s.x, position.z - s.z) - s.r;
        const show = edge < cfg.siteFar + (s.object.visible ? cfg.siteHysteresis : 0);
        s.object.visible = show;
        if (show) drawn++;
      }
      return drawn;
    },
    /** Everything back as it was built (the dragon arena and the cave hide the whole root on their own). */
    showAll() { for (const s of sites) s.object.visible = true; at = null; },
  };
}
