// Fewer draw calls for the owner's procedural monsters (a Phantom Legion troop is ~130 meshes, the wyrm ~500).
// Parts that never move on their own (a plate on a forearm, a fang in a jaw) are merged, per material, into one
// mesh under the part that does move (the forearm, the jaw). What moves is found by playing the monster's own
// animation once (every mode): a mesh whose place, size, visibility or vertices changed is kept as it is.
// Nothing is changed in how the monster looks or moves; only how many pieces the renderer draws.

/** Every mesh under `root`, in a fixed traversal order (the same for two builds of the same monster). */
export function meshesInOrder(root) {
  const out = [];
  root.traverse((o) => { if (o.isMesh) out.push(o); });
  return out;
}

/** The meshes (by traversal index) that move on their own while `exercise()` plays the monster's animation. */
export function findAnimatedMeshes(root, exercise, warmUp = null) {
  // one frame first: what the animation puts in place once (and then keeps) is not moving
  warmUp?.();
  const meshes = meshesInOrder(root);
  const before = meshes.map((m) => ({
    e: (m.updateMatrix(), m.matrix.elements.slice()), visible: m.visible,
    version: m.geometry?.attributes?.position?.version ?? 0,
  }));
  const moved = new Set();
  const check = () => {
    meshes.forEach((m, i) => {
      if (moved.has(i)) return;
      m.updateMatrix();
      const b = before[i];
      if (m.visible !== b.visible || (m.geometry?.attributes?.position?.version ?? 0) !== b.version) { moved.add(i); return; }
      const e = m.matrix.elements;
      for (let k = 0; k < 16; k++) if (Math.abs(e[k] - b.e[k]) > 1e-6) { moved.add(i); return; }
    });
  };
  exercise(check);
  check();
  return moved;
}

function signature(geometry) {
  const attrs = Object.keys(geometry.attributes).sort();
  return attrs.map((a) => `${a}:${geometry.attributes[a].itemSize}`).join(',');
}

function mergeInto(THREE, geometries) {
  const parts = geometries.map((g) => (g.index ? g.toNonIndexed() : g));
  const names = Object.keys(parts[0].attributes);
  const merged = new THREE.BufferGeometry();
  for (const name of names) {
    const itemSize = parts[0].attributes[name].itemSize;
    const total = parts.reduce((n, g) => n + g.attributes[name].count * itemSize, 0);
    const array = new Float32Array(total);
    let at = 0;
    for (const g of parts) {
      const attr = g.attributes[name];
      for (let i = 0; i < attr.count; i++) for (let k = 0; k < itemSize; k++) array[at++] = attr.getComponent(i, k);
    }
    merged.setAttribute(name, new THREE.BufferAttribute(array, itemSize, parts[0].attributes[name].normalized));
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Merge the static meshes of `root` (see above). `animated`: the set of mesh indices (meshesInOrder) to keep.
 * Returns { before, after } draw counts.
 */
export function mergeStaticParts(THREE, root, animated = new Set()) {
  const meshes = meshesInOrder(root);
  const keep = new Set(meshes.filter((_, i) => animated.has(i)));
  // the page's outline and wireframe helpers (Phantom Legion) are off in the game: drop them
  for (const m of meshes) for (const c of [...m.children]) if (c.userData?.isHelper) m.remove(c);
  const before = meshes.filter((m) => m.visible).length;
  const parents = new Set(meshes.map((m) => m.parent).filter(Boolean));
  const tmp = new THREE.Matrix4();
  for (const parent of parents) {
    const buckets = new Map();
    for (const c of parent.children) {
      if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || keep.has(c) || !c.visible || c.userData?.keepUnmerged) continue;
      if (c.children.length || Array.isArray(c.material) || !c.geometry?.attributes?.position) continue;
      if (Object.keys(c.geometry.morphAttributes || {}).length) continue;
      if (c.onBeforeRender && c.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) continue;
      const key = `${c.material.uuid}|${signature(c.geometry)}|${c.castShadow ? 1 : 0}${c.receiveShadow ? 1 : 0}|${c.renderOrder}`;
      (buckets.get(key) || buckets.set(key, []).get(key)).push(c);
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const geos = list.map((c) => {
        c.updateMatrix();
        const g = c.geometry.clone();
        g.applyMatrix4(tmp.copy(c.matrix));
        return g;
      });
      const merged = new THREE.Mesh(mergeInto(THREE, geos), list[0].material);
      merged.name = `${parent.name || 'part'}-merged`;
      merged.castShadow = list[0].castShadow;
      merged.receiveShadow = list[0].receiveShadow;
      merged.renderOrder = list[0].renderOrder;
      merged.userData.mergedParts = list.length;
      if (list[0].userData?.ownerUpgrade) merged.userData.ownerUpgrade = true;
      geos.forEach((g) => g.dispose());
      for (const c of list) parent.remove(c); // their geometry may be shared with other monsters: kept
      parent.add(merged);
    }
  }
  const after = meshesInOrder(root).filter((m) => m.visible).length;
  return { before, after };
}

/**
 * Give one monster its own copy of every material (so its death fade or hit flash is its own), sharing textures.
 * Returns the copies.
 */
export function ownMaterials(root) {
  const copies = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const own = (m) => {
      if (!copies.has(m)) copies.set(m, m.clone());
      return copies.get(m);
    };
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
  });
  return [...copies.values()];
}
