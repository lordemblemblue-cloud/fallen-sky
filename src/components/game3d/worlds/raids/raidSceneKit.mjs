import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';

// Shared parts for the owner's raid pages in the game: fewer draw calls, fewer lights, the same picture, plus the
// invisible floor, wall and ceiling shell the game's camera, aim and ceiling rays test against.

/**
 * three r128 (the pages) multiplied every light by π in its shaders ("legacy lights"); three r171 (the game) uses
 * physical units without it, so the pages' intensities are scaled by π to light the rooms as the pages do.
 */
export const PAGE_LIGHT_SCALE = Math.PI;

/**
 * Merge every static mesh under `root` into one mesh per material and map cell (positions, normals and UVs baked
 * into the root's space). Meshes in `keep` (and everything under them), instanced meshes and skinned meshes stay as
 * they are. The pages build thousands of separate bricks, seams and tiles; each would be its own draw call. Grouping
 * by cell (`cellSize` metres square) keeps each merged mesh compact, so rooms out of view are culled.
 * Returns { meshes, from }.
 */
export function mergeStaticMeshes(THREE, root, { keep = new Set(), cellSize = 40, maxVertices = 1_000_000 } = {}) {
  root.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const centre = new THREE.Vector3();
  const kept = (object) => { for (let o = object; o && o !== root; o = o.parent) if (keep.has(o)) return true; return false; };
  const buckets = new Map();
  const originals = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || kept(o)) return;
    if (!o.geometry?.attributes?.position) return;
    originals.push(o);
  });
  for (const o of originals) {
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    local.multiplyMatrices(rootInverse, o.matrixWorld);
    geo.applyMatrix4(local);
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.morphAttributes = {};
    geo.clearGroups();
    geo.computeBoundingBox();
    geo.boundingBox.getCenter(centre);
    const key = `${o.material.uuid}|${Math.floor(centre.x / cellSize)},${Math.floor(centre.z / cellSize)}`;
    if (!buckets.has(key)) buckets.set(key, { material: o.material, geometries: [], receiveShadow: false });
    const bucket = buckets.get(key);
    bucket.geometries.push(geo);
    bucket.receiveShadow = bucket.receiveShadow || o.receiveShadow;
  }
  const oldGeometries = new Set();
  for (const o of originals) { oldGeometries.add(o.geometry); o.parent?.remove(o); }
  for (const g of oldGeometries) g.dispose();
  let meshes = 0;
  for (const bucket of buckets.values()) {
    const chunks = [];
    let current = [], count = 0;
    for (const g of bucket.geometries) {
      const n = g.attributes.position.count;
      if (count + n > maxVertices && current.length) { chunks.push(current); current = []; count = 0; }
      current.push(g); count += n;
    }
    if (current.length) chunks.push(current);
    for (const chunk of chunks) {
      const mergedGeometry = concatGeometries(THREE, chunk);
      for (const g of chunk) g.dispose();
      if (!mergedGeometry) continue;
      mergedGeometry.computeBoundingBox();
      mergedGeometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(mergedGeometry, bucket.material);
      mesh.name = `merged:${bucket.material.name || bucket.material.type}`;
      mesh.receiveShadow = bucket.receiveShadow;
      mesh.castShadow = false;
      root.add(mesh);
      meshes++;
    }
  }
  return { meshes, from: originals.length };
}

/** Concatenate non-indexed geometries that all have position, normal and uv (what mergeStaticMeshes makes). */
export function concatGeometries(THREE, geometries) {
  let count = 0;
  for (const g of geometries) count += g.attributes.position.count;
  if (!count) return null;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  let offset = 0;
  for (const g of geometries) {
    const n = g.attributes.position.count;
    position.set(g.attributes.position.array.subarray(0, n * 3), offset * 3);
    normal.set(g.attributes.normal.array.subarray(0, n * 3), offset * 3);
    uv.set(g.attributes.uv.array.subarray(0, n * 2), offset * 2);
    offset += n;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return merged;
}

/**
 * Replace the page's point lights under `root` with a pool of `size` lights that sit on the lights nearest the player
 * (a fixed number of lights: no shader rebuilds as the player walks). `flicker`: Map(light -> {baseIntensity, phase})
 * for the page's torches (intensity + sin(t * flickerSpeed + phase) * flickerAmount, as the page animates them).
 * `distanceScale`: a page built bigger than the game and shrunk (its group scaled) keeps each light's look with the
 * range scaled and the intensity times distanceScale^decay. Hemisphere and directional lights stay, times `scale`.
 * Returns { count, pooled, update(timeSec, playerPosition), dispose }.
 */
export function createRaidLightPool(THREE, root, { size = 10, flicker = new Map(), scale = PAGE_LIGHT_SCALE, distanceScale = 1,
  flickerSpeed = 7.2, flickerAmount = 0.35 } = {}) {
  root.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const specs = [];
  const found = [];
  root.traverse((o) => { if (o.isLight) found.push(o); });
  const world = new THREE.Vector3();
  for (const light of found) {
    if (light.isPointLight) {
      light.getWorldPosition(world);
      const at = world.clone().applyMatrix4(rootInverse);
      const torch = flicker.get(light);
      const fade = distanceScale === 1 ? 1 : distanceScale ** light.decay;
      specs.push({ position: at, color: light.color.clone(), intensity: (torch?.baseIntensity ?? light.intensity), fade,
        distance: light.distance * distanceScale, decay: light.decay, phase: torch ? torch.phase : null });
      light.parent?.remove(light);
    } else {
      light.intensity *= scale;
    }
  }
  const pool = [];
  for (let i = 0; i < Math.min(size, specs.length); i++) {
    const light = new THREE.PointLight(0xffffff, 0, 10, 1.5);
    light.name = `raid-light-${i}`;
    root.add(light);
    pool.push(light);
  }
  let lastPick = -Infinity;
  let chosen = [];
  const local = new THREE.Vector3();
  function update(timeSec, playerPosition) {
    if (!pool.length) return;
    if (playerPosition && timeSec - lastPick > 0.35) {
      lastPick = timeSec;
      local.copy(playerPosition).applyMatrix4(rootInverse);
      chosen = specs
        .map((s) => ({ s, d: s.position.distanceTo(local) - Math.min(8, s.intensity * s.fade) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, pool.length)
        .map((e) => e.s);
    }
    for (let i = 0; i < pool.length; i++) {
      const light = pool[i], s = chosen[i];
      if (!s) { light.intensity = 0; continue; }
      light.position.copy(s.position);
      light.color.copy(s.color);
      light.distance = s.distance;
      light.decay = s.decay;
      const base = s.phase === null ? s.intensity : s.intensity + Math.sin(timeSec * flickerSpeed + s.phase) * flickerAmount;
      light.intensity = base * s.fade * scale;
    }
  }
  function dispose() { for (const l of pool) l.parent?.remove(l); pool.length = 0; }
  return { count: specs.length, pooled: pool.length, update, dispose };
}

/**
 * The invisible shell a raid hands the game as `ground` and `roof` (both groups): the floor zones the page walks on,
 * and its walls and ceilings as flat quads. Nothing here is drawn (the material is invisible) but rays hit it from
 * either side, so the follow camera stops in front of a wall, aimed spells meet the floor and jumps meet the ceiling,
 * without testing the millions of triangles the rooms are drawn with.
 *   floors:   { minX, maxX, minZ, maxZ, getY(x, z) }  (sloped zones are cut into strips that follow getY)
 *   walls:    { x0, z0, x1, z1, y0, y1 }              (a vertical quad between two floor points)
 *   ceilings: { minX, maxX, minZ, maxZ, y }
 *   quads:    [[x, y, z] x 4]                         (any other face, corners in order)
 * Returns { ground, roof, triangles, dispose }.
 */
export function createRaidCollisionShell(THREE, { floors = [], walls = [], ceilings = [], quads = [] } = {}) {
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  material.visible = false;
  const floorPositions = [], shellPositions = [];
  const quad = (out, a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const f of floors) {
    const w = f.maxX - f.minX, depth = f.maxZ - f.minZ;
    if (!(w > 0) || !(depth > 0)) continue;
    const y00 = f.getY(f.minX, f.minZ), y10 = f.getY(f.maxX, f.minZ), y01 = f.getY(f.minX, f.maxZ), y11 = f.getY(f.maxX, f.maxZ);
    const yc = f.getY((f.minX + f.maxX) / 2, (f.minZ + f.maxZ) / 2);
    const flat = [y10, y01, y11, yc].every((y) => Math.abs(y - y00) < 1e-4);
    const nx = flat ? 1 : Math.max(1, Math.ceil(w / 0.5)), nz = flat ? 1 : Math.max(1, Math.ceil(depth / 0.5));
    for (let i = 0; i < nx; i++) {
      const xa = f.minX + (w * i) / nx, xb = f.minX + (w * (i + 1)) / nx;
      for (let j = 0; j < nz; j++) {
        const za = f.minZ + (depth * j) / nz, zb = f.minZ + (depth * (j + 1)) / nz;
        quad(floorPositions, [xa, f.getY(xa, za), za], [xa, f.getY(xa, zb), zb], [xb, f.getY(xb, zb), zb], [xb, f.getY(xb, za), za]);
      }
    }
  }
  for (const s of walls) {
    if (!(s.y1 > s.y0) || Math.hypot(s.x1 - s.x0, s.z1 - s.z0) < 0.02) continue;
    quad(shellPositions, [s.x0, s.y0, s.z0], [s.x1, s.y0, s.z1], [s.x1, s.y1, s.z1], [s.x0, s.y1, s.z0]);
  }
  for (const c of ceilings) {
    if (!(c.maxX > c.minX) || !(c.maxZ > c.minZ)) continue;
    quad(shellPositions, [c.minX, c.y, c.minZ], [c.maxX, c.y, c.minZ], [c.maxX, c.y, c.maxZ], [c.minX, c.y, c.maxZ]);
  }
  for (const q of quads) if (q?.length === 4 && q.flat().every(Number.isFinite)) quad(shellPositions, ...q);
  const meshOf = (positions, name) => {
    const group = new THREE.Group();
    group.name = name;
    if (!positions.length) return { group, mesh: null };
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    geometry.boundsTree = new MeshBVH(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${name}:mesh`;
    mesh.raycast = acceleratedRaycast;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    return { group, mesh };
  };
  const floor = meshOf(floorPositions, 'raid-floor-shell');
  const shell = meshOf(shellPositions, 'raid-wall-shell');
  if (floor.mesh) floor.group.userData.walkableSurfaces = [floor.mesh];
  function dispose() {
    for (const part of [floor, shell]) {
      part.group.parent?.remove(part.group);
      if (part.mesh) { part.mesh.geometry.boundsTree = null; part.mesh.geometry.dispose(); }
    }
    material.dispose();
  }
  return { ground: floor.group, roof: shell.group, triangles: (floorPositions.length + shellPositions.length) / 9, dispose };
}

/**
 * The quads a page's straight brick wall (axis, fixedCoord, normalDir, spanMin, spanMax, wallHeight, openings) needs
 * in the shell, in the wall's own group space: the face is put `inset` metres in front of the wall line, where the
 * bricks and seams end; openings stay open up to their lintel. Returns { x0, z0, x1, z1, y0, y1 } entries.
 */
export function brickWallShellQuads(config, inset = 0.15) {
  const { axis = 'z', fixedCoord = 0, normalDir = 1, spanMin = -12, spanMax = 12, wallHeight = 3.9, openings = [] } = config;
  const face = fixedCoord + normalDir * inset;
  const at = (s, y0, y1, s1) => (axis === 'z'
    ? { x0: face, z0: s, x1: face, z1: s1, y0, y1 }
    : { x0: s, z0: face, x1: s1, z1: face, y0, y1 });
  let ranges = [[spanMin, spanMax]];
  for (const op of openings) {
    const next = [];
    for (const [r0, r1] of ranges) {
      if (r1 <= op.min || r0 >= op.max) { next.push([r0, r1]); continue; }
      if (r0 < op.min) next.push([r0, op.min]);
      if (r1 > op.max) next.push([op.max, r1]);
    }
    ranges = next;
  }
  const quads = ranges.filter(([a, b]) => b - a > 0.05).map(([a, b]) => at(a, -0.5, wallHeight, b));
  for (const op of openings) if (op.maxY !== undefined && op.maxY < wallHeight - 0.05) quads.push(at(op.min, op.maxY, wallHeight, op.max));
  return quads;
}
