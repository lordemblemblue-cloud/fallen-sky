// Deeper water (owner, 2026-12-05: "increase the body of water by 1.5 times the depth, so players can swim down").
//
// Every point of the atlas ground under water (the sea, the lakes, the rivers and the marsh under the water plane,
// and the oasis lagoon under its own level) goes 1.5 times as deep below its water line: a bed 4 m down is now 6 m
// down. The banks (ground at or above the water line) do not move, so no shore, road or town changes. The height
// function (world.getTerrainHeight) reads the same grid, so the hero's feet, the swim and everything placed on the
// ground follow; the owner's scatter that stood on a moved bed moves with it.
import { waterLevelAt } from "./atlasBiomeLandscape.mjs";

export const ATLAS_WATER_DEPTH = Object.freeze({ factor: 1.5 });

/** The new height of ground at `y` under water whose surface is `level` (unchanged above the water line). */
export function deepenedHeight(y, level, factor = ATLAS_WATER_DEPTH.factor) {
  return y < level ? level - (level - y) * factor : y;
}

export function installAtlasWaterDepth(THREE, world, { factor = ATLAS_WATER_DEPTH.factor } = {}) {
  const geo = world?.terrainMesh?.geometry, p = geo?.attributes?.position;
  if (!p) return { skipped: "no-terrain" };
  const side = Math.round(Math.sqrt(p.count));
  if (side * side !== p.count) return { skipped: "unexpected-terrain-grid" };
  const size = world.WORLD_SIZE, n = side - 1;
  const waterY = Number.isFinite(world.waterMesh?.position?.y) ? world.waterMesh.position.y : -0.35;
  const delta = new Float32Array(p.count);
  let changed = 0, maxDepth = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const level = waterLevelAt(x, z, waterY);
    const ny = deepenedHeight(y, level, factor);
    if (ny === y) continue;
    delta[i] = ny - y;
    p.setY(i, ny);
    changed++;
    maxDepth = Math.max(maxDepth, level - ny);
  }
  if (!changed) return { changed: 0, maxDepth: 0 };
  p.needsUpdate = true;
  geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
  // what stood on the bed goes down with it (the plane's grid is row by row along x, from -size/2)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const deltaAt = (x, z) => {
    const gx = clamp((x + size / 2) * n / size, 0, n), gz = clamp((z + size / 2) * n / size, 0, n);
    const ix = Math.min(n - 1, Math.floor(gx)), iz = Math.min(n - 1, Math.floor(gz)), u = gx - ix, v = gz - iz, a = iz * side + ix, b = a + side;
    return u + v <= 1 ? delta[a] * (1 - u - v) + delta[b] * v + delta[a + 1] * u : delta[b + 1] * (u + v - 1) + delta[a + 1] * (1 - v) + delta[b] * (1 - u);
  };
  const matrix = new THREE.Matrix4();
  let regrounded = 0;
  for (const mesh of world.scatterGroup?.children || []) {
    if (!mesh.isInstancedMesh) continue;
    let moved = false;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix); const e = matrix.elements;
      if (!Number.isFinite(e[12] + e[13] + e[14])) continue;
      const d = deltaAt(e[12], e[14]);
      if (d > -0.0001) continue;
      e[13] += d; mesh.setMatrixAt(i, matrix); moved = true; regrounded++;
    }
    if (moved) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingBox?.(); mesh.computeBoundingSphere(); }
  }
  world.waterDepth = { factor, deltaAt };
  return { changed, maxDepth, regrounded, factor };
}
