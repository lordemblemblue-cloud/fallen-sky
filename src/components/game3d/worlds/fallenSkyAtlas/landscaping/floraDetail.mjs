// Near and far versions of the atlas plants, chosen plant by plant (owner, 2026-12-06: "if you're far from them, it
// seems like a lesser version. As you get closer to them, it kind of turns into a more higher end version. Make sure
// that feature works as well").
//
// The forests and the botanical trees switched whole cells (160 m and 190 m squares) by the distance to the cell's
// centre: a tree can stand 140 m from its cell's centre, so a player beside it could still see its far version (in
// the built atlas, about one tree in 200 seen from 1.5 m away). Here each cell keeps its two batches (the same draw
// calls), but each plant goes in the near batch or the far batch by its own distance from the viewer, with the same
// ranges and the same dead band as before. Only cells within reach of the near range are sorted; the others are all
// far (or not drawn), and a cell is re-sorted only when one of its plants changes side.
//
// Points: { x, y, z, s, rot } (uniform scale, a turn about y). Parts: [{ geo, material }] (one InstancedMesh each).
//
// WebGPU (three r171): an InstancedMesh's shader holds its instance matrices as an array sized by its count when it is
// first drawn, and a mesh of count 1 shares its built shader (and so its matrices) with any other of the same material
// settings (RenderObject.getMaterialCacheKey adds the mesh's id only for count > 1). A batch whose count changed
// lost the plants past its first count, and lone plants were drawn at another's place. So every batch here keeps
// one count for life, at least 2 (`fixedInstanceCount`): the plants of the other version and the spare slots get a
// matrix of zero scale (nothing is drawn), and the batch is hidden when it holds no plant.

/** The count an InstancedMesh keeps for life (see the header). */
export const fixedInstanceCount = (n) => Math.max(2, n | 0);
const ZERO = new Float32Array(16); // a matrix of zero scale: the instance is not drawn

const place = (dummy, p) => {
  dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rot || 0, 0); dummy.scale.setScalar(p.s ?? 1); dummy.updateMatrix();
  return dummy.matrix;
};

/**
 * Plant `points` in cells of `cell` metres, near parts within `nearRange` of the viewer (kept until `nearKeep`),
 * far parts out to `farRange` (kept until `farKeep`, measured to the cell's centre, as the cell switch did). `far` may
 * be null: then a plant beyond the near range is not drawn. The batches go straight into `parent` (named by `setup(mesh,
 * lod)` if it likes). Returns { meshes, cells, update(position, { near: allowed, farExtra }), counts(), isNear(point),
 * isFar(point), dispose() }.
 */
export function installFloraDetail(THREE, {
  parent, points, near, far = null, cell = 160, nearRange, nearKeep = nearRange + 20, farRange = Infinity,
  farKeep = farRange + 40, name = "flora", setup = () => {}, keyOf = () => "",
}) {
  const meshes = [];
  const dummy = new THREE.Object3D();
  const byKey = new Map();
  for (const p of points) {
    const k = Math.floor(p.x / cell) + "," + Math.floor(p.z / cell) + "," + keyOf(p);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(p);
  }
  const cells = [];
  const pointCell = new Map();
  const build = (parts, n, lod) => parts.map(({ geo, material }) => {
    const mesh = new THREE.InstancedMesh(geo, material, fixedInstanceCount(n));
    mesh.name = name + "-" + lod; mesh.castShadow = false; mesh.receiveShadow = true; mesh.raycast = () => {};
    mesh.userData.ownerBotanicalVisual = true; // scenery, never a floor or a collider by itself
    setup(mesh, lod);
    return mesh;
  });
  for (const pts of byKey.values()) {
    const n = pts.length, matrices = new Float32Array(n * 16);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    pts.forEach((p, i) => {
      place(dummy, p).toArray(matrices, i * 16);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    });
    const cx = pts.reduce((s, p) => s + p.x, 0) / n, cz = pts.reduce((s, p) => s + p.z, 0) / n;
    const c = { points: pts, matrices, x0, x1, z0, z1, cx, cz, isNear: new Uint8Array(n), nearCount: 0, farVisible: false, dirty: true,
      near: build(near, n, "near"), far: far ? build(far, n, "far") : [] };
    // bounds that hold every plant of the cell, whichever batch it is in (frustum culling)
    for (const mesh of [...c.near, ...c.far]) {
      // bounds from every plant of the cell (the spare slot, if any, repeats the first plant)
      mesh.instanceMatrix.array.set(matrices);
      if (n < mesh.count) mesh.instanceMatrix.array.set(matrices.subarray(0, 16), n * 16);
      mesh.computeBoundingBox(); mesh.computeBoundingSphere();
      mesh.instanceMatrix.array.fill(0); mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = false; parent?.add(mesh); meshes.push(mesh);
    }
    pts.forEach((p) => pointCell.set(p, c));
    cells.push(c);
  }

  // write the cell's two batches from its isNear flags: each plant at its own slot in the batch of its version,
  // a zero matrix at the same slot in the other (the counts never change)
  function rewrite(c) {
    let ni = 0;
    const nearArr = c.near[0]?.instanceMatrix.array, farArr = c.far[0]?.instanceMatrix.array;
    for (let i = 0; i < c.points.length; i++) {
      const src = c.matrices.subarray(i * 16, i * 16 + 16);
      if (c.isNear[i]) { nearArr?.set(src, i * 16); farArr?.set(ZERO, i * 16); ni++; }
      else { nearArr?.set(ZERO, i * 16); farArr?.set(src, i * 16); }
    }
    for (const mesh of c.near) { if (mesh !== c.near[0]) mesh.instanceMatrix.array.set(nearArr); mesh.instanceMatrix.needsUpdate = true; }
    for (const mesh of c.far) { if (mesh !== c.far[0]) mesh.instanceMatrix.array.set(farArr); mesh.instanceMatrix.needsUpdate = true; }
    c.nearCount = ni;
    c.dirty = false;
  }
  const boxDistance = (c, x, z) => Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1));

  return {
    meshes, cells,
    /** `options.near`: false keeps every plant in its far version (e.g. high in the air); `farExtra` widens the far range. */
    update(position, { near: nearAllowed = true, farExtra = 0 } = {}) {
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return;
      for (const c of cells) {
        const box = boxDistance(c, position.x, position.z);
        let changed = c.dirty;
        if (nearAllowed && box < nearKeep) {
          for (let i = 0; i < c.points.length; i++) {
            const p = c.points[i];
            const d = Math.hypot(p.x - position.x, p.z - position.z);
            const want = d < (c.isNear[i] ? nearKeep : nearRange) ? 1 : 0;
            if (want !== c.isNear[i]) { c.isNear[i] = want; changed = true; }
          }
        } else if (c.nearCount > 0) {
          c.isNear.fill(0); changed = true;
        }
        if (changed) rewrite(c);
        const centre = Math.hypot(c.cx - position.x, c.cz - position.z);
        c.farVisible = far ? centre < (c.farVisible ? farKeep + farExtra : farRange + farExtra) : false;
        for (const mesh of c.near) mesh.visible = c.nearCount > 0;
        for (const mesh of c.far) mesh.visible = c.farVisible && c.nearCount < c.points.length;
      }
    },
    isNear(point) { const c = pointCell.get(point); return !!c && !!c.isNear[c.points.indexOf(point)] && c.near[0]?.visible; },
    isFar(point) { const c = pointCell.get(point); return !!c && !c.isNear[c.points.indexOf(point)] && c.farVisible; },
    counts() {
      let nearN = 0, farN = 0;
      for (const c of cells) { if (c.nearCount) nearN += c.nearCount; if (c.farVisible) farN += c.points.length - c.nearCount; }
      return { near: nearN, far: farN, cells: cells.length, drawCalls: cells.reduce((s, c) => s + (c.nearCount ? c.near.length : 0) + (c.farVisible ? c.far.length : 0), 0) };
    },
    dispose() {
      for (const mesh of meshes) { mesh.removeFromParent(); mesh.dispose?.(); }
    },
  };
}
