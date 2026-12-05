// A fast raycast for one big static mesh (the atlas terrain, 115,200 triangles). three's own Mesh.raycast tests
// every triangle: ~4 ms a ray, and the game casts many each frame (the hero's feet, glide, jump checks, every walking
// monster). Here the triangles are bucketed once on a ground grid (in the mesh's own space) and a ray tests only the
// cells its path crosses: a straight-down probe tests one cell. Same hits as three's (distance, point, face, faceIndex,
// object, near/far, the material's side); the index is rebuilt if the geometry's positions change.
export const GRID_RAYCAST = Object.freeze({ cell: 8 });

export function installGridRaycast(THREE, mesh, { cell = GRID_RAYCAST.cell } = {}) {
  const geometry = mesh.geometry;
  if (!geometry?.attributes?.position || Array.isArray(mesh.material) || geometry.groups?.length > 1) return null;
  const original = mesh.raycast;
  let index = null;
  const inverse = new THREE.Matrix4(), localRay = new THREE.Ray(), sphere = new THREE.Sphere();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  const stats = { builds: 0, rays: 0, tested: 0 };

  function build() {
    const pos = geometry.attributes.position, idx = geometry.index;
    const triCount = (idx ? idx.count : pos.count) / 3 | 0;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const cols = Math.max(1, Math.ceil((maxX - minX) / cell) + 1), rows = Math.max(1, Math.ceil((maxZ - minZ) / cell) + 1);
    const vert = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
    const span = (t) => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let k = 0; k < 3; k++) { const v = vert(t, k), x = pos.getX(v), z = pos.getZ(v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return [Math.floor((x0 - minX) / cell), Math.floor((x1 - minX) / cell), Math.floor((z0 - minZ) / cell), Math.floor((z1 - minZ) / cell)];
    };
    // two passes (count, then fill): one flat array of triangle numbers per cell
    const counts = new Int32Array(cols * rows + 1);
    const spans = new Int32Array(triCount * 4);
    for (let t = 0; t < triCount; t++) {
      const [i0, i1, j0, j1] = span(t);
      spans.set([i0, i1, j0, j1], t * 4);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) counts[j * cols + i + 1]++;
    }
    for (let k = 1; k < counts.length; k++) counts[k] += counts[k - 1];
    const fill = counts.slice(0, cols * rows), tris = new Int32Array(counts[cols * rows]);
    for (let t = 0; t < triCount; t++) {
      const o = t * 4;
      for (let j = spans[o + 2]; j <= spans[o + 3]; j++) for (let i = spans[o]; i <= spans[o + 1]; i++) tris[fill[j * cols + i]++] = t;
    }
    index = { version: pos.version, minX, minZ, maxX, maxZ, cols, rows, start: counts, tris, stamp: new Uint32Array(triCount), mark: 0, vert };
    stats.builds++;
  }

  mesh.raycast = function gridRaycast(raycaster, intersects) {
    const material = mesh.material;
    if (!material || material.visible === false) return;
    if (!index || index.version !== geometry.attributes.position.version) build();
    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    sphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
    if (!raycaster.ray.intersectsSphere(sphere)) return;
    inverse.copy(mesh.matrixWorld).invert();
    localRay.copy(raycaster.ray).applyMatrix4(inverse);
    stats.rays++;
    const ix = index, pos = geometry.attributes.position;
    const o = localRay.origin, d = localRay.direction;
    // the ray's path over the grid's box, in the mesh's space (clipped in x and z; y is free)
    let t0 = 0, t1 = Infinity;
    for (const [orig, dir, lo, hi] of [[o.x, d.x, ix.minX, ix.maxX], [o.z, d.z, ix.minZ, ix.maxZ]]) {
      if (Math.abs(dir) < 1e-12) { if (orig < lo || orig > hi) return; continue; }
      let ta = (lo - orig) / dir, tb = (hi - orig) / dir;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) return;
    }
    if (!Number.isFinite(t1)) t1 = t0; // a vertical ray: one cell
    const side = material.side;
    const mark = ++ix.mark === 0xffffffff ? (ix.stamp.fill(0), ix.mark = 1) : ix.mark;
    const testCell = (i, j) => {
      if (i < 0 || j < 0 || i >= ix.cols || j >= ix.rows) return;
      const k = j * ix.cols + i;
      for (let n = ix.start[k], end = ix.start[k + 1]; n < end; n++) {
        const t = ix.tris[n];
        if (ix.stamp[t] === mark) continue;
        ix.stamp[t] = mark;
        stats.tested++;
        const va = ix.vert(t, 0), vb = ix.vert(t, 1), vc = ix.vert(t, 2);
        a.fromBufferAttribute(pos, va); b.fromBufferAttribute(pos, vb); c.fromBufferAttribute(pos, vc);
        const got = side === THREE.BackSide
          ? localRay.intersectTriangle(c, b, a, true, hit)
          : localRay.intersectTriangle(a, b, c, side === THREE.FrontSide, hit);
        if (!got) continue;
        const point = hit.clone().applyMatrix4(mesh.matrixWorld);
        const distance = raycaster.ray.origin.distanceTo(point);
        if (distance < raycaster.near || distance > raycaster.far) continue;
        const normal = new THREE.Vector3();
        THREE.Triangle.getNormal(a, b, c, normal);
        intersects.push({ distance, point, object: mesh, face: { a: va, b: vb, c: vc, normal, materialIndex: 0 }, faceIndex: t });
      }
    };
    // walk the cells along the path (Amanatides & Woo)
    const cx = (x) => Math.floor((x - ix.minX) / cell), cz = (z) => Math.floor((z - ix.minZ) / cell);
    const sx = o.x + d.x * t0, sz = o.z + d.z * t0;
    let i = Math.min(ix.cols - 1, Math.max(0, cx(sx))), j = Math.min(ix.rows - 1, Math.max(0, cz(sz)));
    const ei = Math.min(ix.cols - 1, Math.max(0, cx(o.x + d.x * t1))), ej = Math.min(ix.rows - 1, Math.max(0, cz(o.z + d.z * t1)));
    const stepI = d.x > 0 ? 1 : -1, stepJ = d.z > 0 ? 1 : -1;
    const nextX = ix.minX + (i + (stepI > 0 ? 1 : 0)) * cell, nextZ = ix.minZ + (j + (stepJ > 0 ? 1 : 0)) * cell;
    let tMaxX = Math.abs(d.x) < 1e-12 ? Infinity : (nextX - o.x) / d.x;
    let tMaxZ = Math.abs(d.z) < 1e-12 ? Infinity : (nextZ - o.z) / d.z;
    const tDeltaX = Math.abs(d.x) < 1e-12 ? Infinity : cell / Math.abs(d.x);
    const tDeltaZ = Math.abs(d.z) < 1e-12 ? Infinity : cell / Math.abs(d.z);
    for (let guard = ix.cols + ix.rows + 2; guard > 0; guard--) {
      testCell(i, j);
      if (i === ei && j === ej) break;
      if (tMaxX < tMaxZ) { i += stepI; tMaxX += tDeltaX; } else { j += stepJ; tMaxZ += tDeltaZ; }
      if (i < 0 || j < 0 || i >= ix.cols || j >= ix.rows) break;
    }
  };
  return {
    stats,
    restore() { mesh.raycast = original; index = null; },
  };
}
