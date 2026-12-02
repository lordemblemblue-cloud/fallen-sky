// The Fallen Sky world atlas frame: one datum, one axis convention and one 250 m cell grid for every map package.
//
// Source: the owner's low-poly map prompt book (29 Nov 2026), p.2 "Use meters; Y up, +Z north, fountain origin for the
// proposed Wolfveil atlas. Prior blueprint: 2 km x 2 km regional pilot, 250 m cells", p.7 (MAP01) and MODULE 01
// ("fountain center (0,0,0); +Z north, Y up"). The book calls these proposed targets, not surveyed canon: the pilot's
// placement around the fountain is MAP01's proposal for the owner (docs/game3d/world-atlas/README.md).
//
// East is +X, as the game already uses (wolfveil/WolfveilLayout.js "+Z is NORTH; +X is EAST", and
// threeroads/cast/castMotion.mjs "rotation.y: 0 looks along +z (north), pi/2 along +x (east)"). In three.js's
// right-handed space that pairing mirrors a real compass: a top-down camera with +Z at the top of the screen shows +X on
// its left, and a player facing north has "east" on their left. Plans drawn by this package are maps (east to the right).
// Every package converts once, from its local frame through the atlas placement; none bakes a second axis change.

export const ATLAS_FRAME = Object.freeze({
  id: 'fallen-sky-atlas-v1',
  datum: 'ATLAS_ORIGIN', // the Wolfveil fountain centre at its ground level (book p.7 staging anchor)
  units: 'm',
  axes: Object.freeze({ up: '+Y', north: '+Z', east: '+X' }),
  // yaw in degrees: 0 faces +Z (north), 90 faces +X (east); three.js rotation.y = yaw * PI / 180
  cellSize: 250,
  columns: 8,
  rows: 8,
  // 2,000 x 2,000 m centred on the fountain (MAP01 proposal): 8 x 8 = 64 cells of 250 m
  pilot: Object.freeze({ minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 }),
  bufferMeters: 30, // book p.7: 30 m buffers at town approaches, stream seams and surveyed routes
});

const COLUMN_LETTERS = 'ABCDEFGH';

/** Yaw (degrees, 0 = north, 90 = east) to three.js rotation.y (radians). */
export const yawToRotationY = (yawDeg) => (Number(yawDeg) || 0) * Math.PI / 180;

/** The forward unit vector [x, z] of a yaw in degrees (0 = +Z north, 90 = +X east). */
export function yawForward(yawDeg) {
  const r = yawToRotationY(yawDeg);
  return [Math.sin(r), Math.cos(r)];
}

/** Cell id of column i (0 = west) and row j (0 = south): 'A1' is the south-west corner cell, 'H8' the north-east one. */
export function cellIdOf(i, j) {
  if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || j < 0 || i >= ATLAS_FRAME.columns || j >= ATLAS_FRAME.rows) {
    return null;
  }
  return COLUMN_LETTERS[i] + String(j + 1);
}

/** [column, row] of a cell id, or null. */
export function parseCellId(id) {
  const m = /^([A-H])([1-8])$/.exec(String(id || ''));
  if (!m) return null;
  return [COLUMN_LETTERS.indexOf(m[1]), Number(m[2]) - 1];
}

/** The cell containing world (x, z), or null outside the pilot. Points on an inner edge belong to the cell east/north. */
export function cellIdAt(x, z) {
  const { pilot, cellSize } = ATLAS_FRAME;
  if (!Number.isFinite(x) || !Number.isFinite(z) || x < pilot.minX || x > pilot.maxX || z < pilot.minZ || z > pilot.maxZ) {
    return null;
  }
  const i = Math.min(ATLAS_FRAME.columns - 1, Math.floor((x - pilot.minX) / cellSize));
  const j = Math.min(ATLAS_FRAME.rows - 1, Math.floor((z - pilot.minZ) / cellSize));
  return cellIdOf(i, j);
}

/** World bounds of a cell. */
export function cellBounds(id) {
  const ij = parseCellId(id);
  if (!ij) return null;
  const { pilot, cellSize } = ATLAS_FRAME;
  const minX = pilot.minX + ij[0] * cellSize;
  const minZ = pilot.minZ + ij[1] * cellSize;
  return Object.freeze({ minX, maxX: minX + cellSize, minZ, maxZ: minZ + cellSize });
}

export function cellCenter(id) {
  const b = cellBounds(id);
  return b ? [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2] : null;
}

/** All 64 cell ids, south-west first, row by row. */
export function allCellIds() {
  const ids = [];
  for (let j = 0; j < ATLAS_FRAME.rows; j += 1) for (let i = 0; i < ATLAS_FRAME.columns; i += 1) ids.push(cellIdOf(i, j));
  return ids;
}

/** The up-to-8 cells around a cell (not the cell itself). */
export function cellNeighbors(id) {
  const ij = parseCellId(id);
  if (!ij) return [];
  const out = [];
  for (let dj = -1; dj <= 1; dj += 1) {
    for (let di = -1; di <= 1; di += 1) {
      if (!di && !dj) continue;
      const n = cellIdOf(ij[0] + di, ij[1] + dj);
      if (n) out.push(n);
    }
  }
  return out;
}

/** Cells a world rectangle {minX, maxX, minZ, maxZ} touches (clipped to the pilot). */
export function cellsOverlapping(rect) {
  const { pilot, cellSize } = ATLAS_FRAME;
  const minX = Math.max(pilot.minX, rect.minX), maxX = Math.min(pilot.maxX, rect.maxX);
  const minZ = Math.max(pilot.minZ, rect.minZ), maxZ = Math.min(pilot.maxZ, rect.maxZ);
  if (!(minX <= maxX && minZ <= maxZ)) return [];
  const i0 = Math.floor((minX - pilot.minX) / cellSize), i1 = Math.min(ATLAS_FRAME.columns - 1, Math.floor((maxX - pilot.minX) / cellSize));
  const j0 = Math.floor((minZ - pilot.minZ) / cellSize), j1 = Math.min(ATLAS_FRAME.rows - 1, Math.floor((maxZ - pilot.minZ) / cellSize));
  const out = [];
  for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) out.push(cellIdOf(i, j));
  return out;
}

/** Local (package frame) point to world, by an atlas placement {origin: [x, y, z], yawDeg}. */
export function localToWorld(placement, local) {
  const [ox, oy, oz] = placement.origin;
  const r = yawToRotationY(placement.yawDeg);
  const c = Math.cos(r), s = Math.sin(r);
  const [lx, ly, lz] = local;
  // three.js rotation.y: x' = x cos + z sin, z' = -x sin + z cos
  return [ox + lx * c + lz * s, oy + ly, oz - lx * s + lz * c];
}

/** World point to a package's local frame (the inverse of localToWorld). */
export function worldToLocal(placement, world) {
  const [ox, oy, oz] = placement.origin;
  const r = yawToRotationY(placement.yawDeg);
  const c = Math.cos(r), s = Math.sin(r);
  const dx = world[0] - ox, dz = world[2] - oz;
  return [dx * c - dz * s, world[1] - oy, dx * s + dz * c];
}
