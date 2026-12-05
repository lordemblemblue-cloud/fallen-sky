// What the game does to a sky land after the owner's page code has built it (layout correction,
// 2026-12-05). The pages are whole viewers: each builds its world from thousands of separate meshes
// (Kazehana Celestia 2,795, Sirocco Solis 1,955, Aethelgard 1,718) and moves hundreds of small pieces
// one by one. Drawn like that, one sky land would cost more draw calls than the rest of the map.
// Nothing here changes what is built, only how it is handed to the renderer:
//   - bakeStaticMeshes: every piece that never moves is merged with the others of its material, in
//     squares of 260 m, so a sky land is some tens of draw calls and what is behind the viewer is
//     still left out;
//   - instanceMovingMeshes: pieces the page moves each frame (drifting snow and dust, shards in the
//     time streams, falling water) keep being moved by the page's own code, but are drawn through one
//     instanced batch per shape;
//   - the wind hook on the pages' tree materials is taken off: it bends a tree by the height of each
//     vertex above the tree's own foot, which a merged tree no longer has, and the game's default
//     renderer (WebGPU) never ran it.
// Sky lands cast no shadows of their own (they would be drawn a second time each frame for it); they
// receive the game's light and the player's shadow.

const hooked = (THREE, material) => material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile;

/** True when `object` or one of its ancestors below `root` is in `set`. */
function within(object, root, set) {
  for (let p = object; p && p !== root; p = p.parent) if (set.has(p)) return true;
  return false;
}
function shown(object, root) {
  for (let p = object; p && p !== root; p = p.parent) if (p.visible === false) return false;
  return true;
}

/**
 * Merge the static meshes under `root` by material and by ground square. `keep`: objects that move
 * (they and what hangs under them stay as they are); `keepGeometries`: geometries whose vertices are
 * animated. Returns { meshes, merged, draws, triangles }.
 */
export function bakeStaticMeshes(THREE, root, { keep = [], keepGeometries = [], cell = 260, name = "skyland" } = {}) {
  root.updateMatrixWorld(true);
  const keepSet = new Set(keep), geometrySet = new Set(keepGeometries);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
  const box = new THREE.Box3(), centre = new THREE.Vector3(), v = new THREE.Vector3();
  const buckets = new Map(), sources = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
    const g = o.geometry;
    if (!g?.attributes?.position || g.attributes.position.isInterleavedBufferAttribute || g.morphAttributes?.position) return;
    if (geometrySet.has(g) || within(o, root, keepSet) || !shown(o, root)) return;
    m.multiplyMatrices(toRoot, o.matrixWorld);
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(m).getCenter(centre);
    const colours = !!o.material.vertexColors && !!g.attributes.color, uvs = !!g.attributes.uv;
    const key = `${o.material.uuid}|${Math.floor(centre.x / cell)},${Math.floor(centre.z / cell)}|${colours ? "c" + g.attributes.color.itemSize : ""}${uvs ? "u" : ""}`;
    if (!buckets.has(key)) buckets.set(key, { material: o.material, colours, uvs, parts: [], vertices: 0, indices: 0 });
    const b = buckets.get(key);
    b.parts.push({ g, matrix: m.clone() });
    b.vertices += g.attributes.position.count; b.indices += g.index ? g.index.count : g.attributes.position.count;
    sources.push(o);
  });

  const meshes = []; let triangles = 0;
  for (const b of buckets.values()) {
    const position = new Float32Array(b.vertices * 3), normal = new Float32Array(b.vertices * 3);
    const itemSize = b.colours ? b.parts[0].g.attributes.color.itemSize : 0;
    const colour = b.colours ? new Float32Array(b.vertices * itemSize) : null, uv = b.uvs ? new Float32Array(b.vertices * 2) : null;
    const index = new Uint32Array(b.indices);
    let at = 0, ix = 0;
    for (const { g, matrix } of b.parts) {
      const p = g.attributes.position, n = g.attributes.normal, flip = matrix.determinant() < 0;
      normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(matrix); position.set([v.x, v.y, v.z], (at + i) * 3);
        if (n) { v.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize(); normal.set([v.x, v.y, v.z], (at + i) * 3); }
        else normal[(at + i) * 3 + 1] = 1;
      }
      if (colour) { const c = g.attributes.color; for (let i = 0; i < c.count * itemSize; i++) colour[at * itemSize + i] = c.array[i]; }
      if (uv) { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) { uv[(at + i) * 2] = t.getX(i); uv[(at + i) * 2 + 1] = t.getY(i); } }
      const count = g.index ? g.index.count : p.count;
      for (let i = 0; i < count; i += 3) {
        const a = g.index ? g.index.getX(i) : i, c1 = g.index ? g.index.getX(i + 1) : i + 1, c2 = g.index ? g.index.getX(i + 2) : i + 2;
        index[ix++] = at + a; index[ix++] = at + (flip ? c2 : c1); index[ix++] = at + (flip ? c1 : c2);
      }
      at += p.count;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    if (colour) geometry.setAttribute("color", new THREE.BufferAttribute(colour, itemSize));
    if (uv) geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    if (hooked(THREE, b.material)) { b.material.onBeforeCompile = THREE.Material.prototype.onBeforeCompile; b.material.needsUpdate = true; }
    const mesh = new THREE.Mesh(geometry, b.material);
    mesh.name = `${name}-static-${b.material.name || b.material.type}`; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; mesh.userData.skylandStatic = true;
    meshes.push(mesh); triangles += ix / 3;
  }
  // The merged pieces replace their sources; a source geometry nothing else uses is freed.
  const freed = new Set(sources.map((o) => o.geometry));
  for (const o of sources) o.removeFromParent();
  root.traverse((o) => { if (o.geometry) freed.delete(o.geometry); });
  for (const g of freed) g.dispose();
  for (const mesh of meshes) root.add(mesh);
  root.updateMatrixWorld(true);
  return { meshes, merged: sources.length, draws: meshes.length, triangles };
}

/**
 * Draw meshes the page moves each frame through instanced batches. `drivers` are the page's own
 * meshes: they leave the scene and keep being moved by the page's code; sync() copies where they are
 * into the batches (call it after the page's update). A driver whose shape fewer than `least` share
 * stays in the scene as it is and is returned in `left`. Returns { batches, drivers, left, sync(), dispose() }.
 */
export function instanceMovingMeshes(THREE, root, drivers, { name = "skyland-moving", least = 3 } = {}) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map(), left = [];
  for (const o of drivers) {
    if (!o?.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.children.length || !o.parent) { left.push(o); continue; }
    const key = o.geometry.uuid + "|" + o.material.uuid;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  const batches = [], zero = new THREE.Matrix4().makeScale(0, 0, 0), tmp = new THREE.Matrix4();
  let moved = 0;
  for (const list of groups.values()) {
    if (list.length < least) { left.push(...list); continue; }
    const batch = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
    batch.name = `${name}-${list[0].material.name || list[0].material.type}`; batch.frustumCulled = false;
    batch.castShadow = false; batch.receiveShadow = false; batch.raycast = () => {}; batch.userData.skylandMoving = true;
    // Each driver's parent does not move: its place under the root is taken once.
    const items = list.map((o) => ({ o, parent: o.parent ? new THREE.Matrix4().multiplyMatrices(toRoot, o.parent.matrixWorld) : new THREE.Matrix4() }));
    for (const { o } of items) o.removeFromParent();
    root.add(batch); batches.push({ batch, items }); moved += list.length;
  }
  const sync = () => {
    for (const { batch, items } of batches) {
      for (let i = 0; i < items.length; i++) {
        const { o, parent } = items[i];
        if (o.visible === false) { batch.setMatrixAt(i, zero); continue; }
        o.updateMatrix(); batch.setMatrixAt(i, tmp.multiplyMatrices(parent, o.matrix));
      }
      batch.instanceMatrix.needsUpdate = true;
    }
  };
  sync();
  return { batches: batches.map((b) => b.batch), drivers: moved, left, sync, dispose() { for (const { batch } of batches) { batch.removeFromParent(); batch.dispose?.(); } } };
}

/**
 * The same for moving pieces that share a material but not a shape (Aethelgard's 300 drifting stones,
 * each sculpted on its own): they are drawn as one mesh whose vertices are set from the drivers each
 * frame. Worth it from `least` pieces up; the rest stay in the scene. Flat-shaded materials need no
 * normals moved. Returns { meshes, drivers, vertices, left, sync(), dispose() }.
 */
export function batchMovingMeshes(THREE, root, drivers, { name = "skyland-moving", least = 8 } = {}) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map(), left = [];
  for (const o of drivers) {
    if (!o?.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.children.length || !o.parent) { left.push(o); continue; }
    if (!groups.has(o.material.uuid)) groups.set(o.material.uuid, []);
    groups.get(o.material.uuid).push(o);
  }
  const batches = [], tmp = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
  let moved = 0, vertices = 0;
  for (const list of groups.values()) {
    const attributes = (g) => Object.keys(g.attributes).sort().join(",") + (g.index ? "i" : "");
    if (list.length < least || list.some((o) => attributes(o.geometry) !== attributes(list[0].geometry))) { left.push(...list); continue; }
    const material = list[0].material, total = list.reduce((n, o) => n + o.geometry.attributes.position.count, 0);
    const indices = list.reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count), 0);
    const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), index = new Uint32Array(indices);
    const g0 = list[0].geometry, colourSize = g0.attributes.color?.itemSize ?? 0;
    const colour = colourSize ? new Float32Array(total * colourSize) : null, uv = g0.attributes.uv ? new Float32Array(total * 2) : null;
    let at = 0, ix = 0;
    const items = list.map((o) => {
      const g = o.geometry, n = g.attributes.position.count, item = { o, g, at, parent: new THREE.Matrix4().multiplyMatrices(toRoot, o.parent.matrixWorld) };
      if (colour) colour.set(g.attributes.color.array.subarray(0, n * colourSize), at * colourSize);
      if (uv) uv.set(g.attributes.uv.array.subarray(0, n * 2), at * 2);
      const count = g.index ? g.index.count : n;
      for (let i = 0; i < count; i++) index[ix++] = at + (g.index ? g.index.getX(i) : i);
      at += n; return item;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3).setUsage(material.flatShading ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage));
    if (colour) geometry.setAttribute("color", new THREE.BufferAttribute(colour, colourSize));
    if (uv) geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${name}-${material.name || material.type}`; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.raycast = () => {}; mesh.userData.skylandMoving = true;
    for (const { o } of items) o.removeFromParent();
    root.add(mesh); batches.push({ mesh, items, smooth: !material.flatShading }); moved += list.length; vertices += total;
  }
  const sync = () => {
    for (const { mesh, items, smooth } of batches) {
      const out = mesh.geometry.attributes.position.array, outNormal = mesh.geometry.attributes.normal.array;
      for (const { o, g, at, parent } of items) {
        o.updateMatrix(); tmp.multiplyMatrices(parent, o.matrix);
        const e = tmp.elements, p = g.attributes.position.array, n = g.attributes.position.count, show = o.visible !== false;
        for (let i = 0, k = at * 3; i < n * 3; i += 3, k += 3) {
          const x = p[i], y = p[i + 1], z = p[i + 2];
          if (!show) { out[k] = out[k + 1] = out[k + 2] = 0; continue; }
          out[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        if (smooth && g.attributes.normal) {
          normalMatrix.getNormalMatrix(tmp); const m3 = normalMatrix.elements, q = g.attributes.normal.array;
          for (let i = 0, k = at * 3; i < n * 3; i += 3, k += 3) {
            const x = q[i], y = q[i + 1], z = q[i + 2];
            outNormal[k] = m3[0] * x + m3[3] * y + m3[6] * z; outNormal[k + 1] = m3[1] * x + m3[4] * y + m3[7] * z; outNormal[k + 2] = m3[2] * x + m3[5] * y + m3[8] * z;
          }
        }
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      if (smooth) mesh.geometry.attributes.normal.needsUpdate = true;
    }
  };
  sync();
  return { meshes: batches.map((b) => b.mesh), drivers: moved, vertices, left, sync, dispose() { for (const { mesh } of batches) { mesh.removeFromParent(); mesh.geometry.dispose(); } } };
}

/**
 * Hide every light under `root` (the game lights its world itself) and stop its pieces casting shadows.
 * Glass (a physical material's transmission) becomes plain see-through (owner 2026-12-05, optimization: one
 * transmissive surface in view makes three draw the whole scene a second time, every frame, to see through it).
 */
export function quietSkyland(root) {
  let lights = 0;
  root.traverse((o) => {
    if (o.isLight) { o.visible = false; lights++; }
    if (o.isMesh || o.isPoints) { o.castShadow = false; }
    if (o.isMesh) for (const m of [o.material].flat()) plainGlass(m);
  });
  return lights;
}

/** A transmissive material as plain see-through: about the same look, no second pass of the scene. */
export function plainGlass(material) {
  const t = Number(material?.transmission) || 0;
  if (!(t > 0)) return false;
  material.transmission = 0;
  material.transparent = true;
  material.opacity = Math.min(material.opacity ?? 1, 1 - 0.55 * Math.min(1, t));
  material.needsUpdate = true;
  return true;
}

/** Counts for reports and tests: what the renderer is asked to draw. */
export function skylandStats(root) {
  let draws = 0, triangles = 0, meshes = 0;
  root.traverse((o) => {
    for (let p = o; p && p !== root.parent; p = p.parent) if (p.visible === false) return;
    if (!(o.isMesh || o.isPoints)) return;
    draws++; if (o.isMesh) meshes++;
    const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count;
    triangles += o.isMesh ? (n / 3) * (o.isInstancedMesh ? o.count : 1) : 0;
  });
  return { draws, meshes, triangles: Math.round(triangles) };
}
