// Faceted low-poly ground for the owner's atlas (owner, 2026-12-04: re-landscape the current map with
// the rolling-mound, sand/snow and environment-asset studios). Those studios all draw their ground the
// same way: unshared triangles, one flat normal per triangle, a colour chosen per facet from its own
// slope and height, and a fine grit normal map on top (RollingMoundTerrain.syncGeometry/_emitTopVert,
// LowPolyTerrainSlabBase.syncGeometry). The atlas page shares vertices between triangles, so its
// colours blur from vertex to vertex and no facet reads on its own.
//
// buildFacetGeometry turns the atlas terrain grid into that kind of mesh WITHOUT moving anything:
// the same vertices, the same two triangles per cell and the same diagonal as the grid (the height
// sampler, RoadForge's draping and the bridge kit all assume that diagonal), so the ground you see is
// exactly the ground you walk on. Plain attributes only (position, normal, colour, uv): the game's
// WebGPU renderer and the classic WebGL one draw it the same way.

import { cellHash } from "./atlasTerrainForms.mjs";

/**
 * Seeded grit maps for the ground, after the rolling-mound studio's createNatureGroundMaps (fine
 * soil grit, turf clumps in 3 px blocks, embedded pebbles), as DataTextures so no canvas is needed.
 */
export function createGroundGritMaps(THREE, { size = 256, pebbles = 110, strength = 3.1, seed = 4117 } = {}) {
  const field = new Float32Array(size * size), rough = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4);
  const stones = [];
  for (let i = 0; i < pebbles; i++) stones.push({ x: cellHash(i, 1, seed) * size, y: cellHash(i, 2, seed) * size, r: 1.4 + cellHash(i, 3, seed) * 3.8, h: 0.38 + cellHash(i, 4, seed) * 0.48 });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    field[y * size + x] = (cellHash(x, y, seed + 9) * 2 - 1) * 0.42 + (cellHash(Math.floor(x / 3), Math.floor(y / 3), seed + 17) * 2 - 1) * 0.34;
  // Each pebble is stamped over its own few pixels (wrapping at the edges, so the map tiles).
  for (const s of stones) {
    for (let py = Math.floor(s.y - s.r); py <= Math.ceil(s.y + s.r); py++) for (let px = Math.floor(s.x - s.r); px <= Math.ceil(s.x + s.r); px++) {
      const d = Math.hypot(px - s.x, py - s.y); if (d >= s.r) continue;
      field[((py % size + size) % size) * size + (px % size + size) % size] += Math.cos((d / s.r) * Math.PI * 0.5) * s.h;
    }
  }
  for (let i = 0; i < size * size; i++) {
    const j = i * 4, r = Math.max(120, Math.min(248, Math.floor(214 - field[i] * 42)));
    rough[j] = rough[j + 1] = rough[j + 2] = r; rough[j + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (field[y * size + (x - 1 + size) % size] - field[y * size + (x + 1) % size]) * strength;
    const dy = (field[((y - 1 + size) % size) * size + x] - field[((y + 1) % size) * size + x]) * strength;
    const l = Math.hypot(dx, dy, 1), j = (y * size + x) * 4;
    normal[j] = (dx / l * 0.5 + 0.5) * 255; normal[j + 1] = (dy / l * 0.5 + 0.5) * 255; normal[j + 2] = (1 / l * 0.5 + 0.5) * 255; normal[j + 3] = 255;
  }
  const texture = (data) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.needsUpdate = true; return t;
  };
  return { normalMap: texture(normal), roughnessMap: texture(rough) };
}

/**
 * The grid as unshared triangles. `grid` = { position (the grid's position attribute), side }.
 * `shade(ia, ib, ic, normal, out)` writes the three vertex colours of one triangle into out[0..8]
 * and may write a sand weight in out[9] and a dirt weight in out[10] (the WebGL sand and dirt
 * texture masks of the Stage 03/04 surface pass). `uvTile`: metres per repeat of the grit maps.
 */
export function buildFacetGeometry(THREE, grid, shade, { uvTile = 5 } = {}) {
  const p = grid.position, side = grid.side, n = side - 1, triangles = n * n * 2;
  const pos = new Float32Array(triangles * 9), nor = new Float32Array(triangles * 9), col = new Float32Array(triangles * 9);
  const uv = new Float32Array(triangles * 6), sand = new Float32Array(triangles * 3), dirt = new Float32Array(triangles * 3);
  const out = new Float32Array(11), normal = { x: 0, y: 1, z: 0 };
  let v = 0, t = 0;
  const emit = (ia, ib, ic) => {
    const ax = p.getX(ia), ay = p.getY(ia), az = p.getZ(ia), bx = p.getX(ib), by = p.getY(ib), bz = p.getZ(ib), cx = p.getX(ic), cy = p.getY(ic), cz = p.getZ(ic);
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    normal.x = nx; normal.y = ny; normal.z = nz; out[9] = 0; out[10] = 0;
    shade(ia, ib, ic, normal, out);
    const o = v * 3;
    pos[o] = ax; pos[o + 1] = ay; pos[o + 2] = az; pos[o + 3] = bx; pos[o + 4] = by; pos[o + 5] = bz; pos[o + 6] = cx; pos[o + 7] = cy; pos[o + 8] = cz;
    for (let k = 0; k < 9; k += 3) { nor[o + k] = nx; nor[o + k + 1] = ny; nor[o + k + 2] = nz; }
    col.set(out.subarray(0, 9), o);
    const u = v * 2;
    uv[u] = ax / uvTile; uv[u + 1] = az / uvTile; uv[u + 2] = bx / uvTile; uv[u + 3] = bz / uvTile; uv[u + 4] = cx / uvTile; uv[u + 5] = cz / uvTile;
    sand[v] = sand[v + 1] = sand[v + 2] = out[9]; dirt[v] = dirt[v + 1] = dirt[v + 2] = out[10];
    v += 3; t++;
  };
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
    const a = iz * side + ix, b = a + side;
    emit(a, b, a + 1);       // PlaneGeometry's first triangle of the cell (u + v <= 1)
    emit(b, b + 1, a + 1);   // and its second
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("reviewSandMask", new THREE.BufferAttribute(sand, 1));
  geometry.setAttribute("reviewDirtMask", new THREE.BufferAttribute(dirt, 1));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.facets = { triangles: t, cellsPerSide: n };
  return geometry;
}
