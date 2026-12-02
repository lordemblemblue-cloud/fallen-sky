// Shape-true blockers for the Fallen Sky Play world.
//
// Every collider proxy a module builds becomes an oriented box in its own
// local frame (its geometry's bounding box carried by its world matrix), not a
// world-aligned box around it. A rotated plank, a leaning trunk or a diagonal
// wall therefore blocks only where it is. Torus arcs (arches, rings) are split
// into short segments so the opening they frame stays open. Upright cylinders
// and cones (pillars, posts, trunks) stay round: a box around one would block
// up to 0.41 x its radius beyond the drawn surface at the corners.
//
// The player is an upright column from just above step height to head height: things
// lower than the step (pebbles, roots, slab lips) never stop the feet, and
// walkable pieces (floors, decks, treads, ramps) are ground, never blockers.

export const FALLEN_SKY_STEP_HEIGHT = 0.4;
export const FALLEN_SKY_ACTOR_HEIGHT = 1.7;
const INDEX_CELL = 8;
const TORUS_SEGMENTS_PER_HALF_TURN = 8;

function invertAffine(e) {
  // Column-major 4x4 (three.js Matrix4.elements) with an affine upper 3x3.
  const a00 = e[0], a01 = e[4], a02 = e[8], a10 = e[1], a11 = e[5], a12 = e[9], a20 = e[2], a21 = e[6], a22 = e[10];
  const tx = e[12], ty = e[13], tz = e[14];
  const b01 = a22 * a11 - a12 * a21, b11 = -a22 * a10 + a12 * a20, b21 = a21 * a10 - a11 * a20;
  const det = a00 * b01 + a01 * b11 + a02 * b21;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const id = 1 / det;
  const m00 = b01 * id, m01 = (-a22 * a01 + a02 * a21) * id, m02 = (a12 * a01 - a02 * a11) * id;
  const m10 = b11 * id, m11 = (a22 * a00 - a02 * a20) * id, m12 = (-a12 * a00 + a02 * a10) * id;
  const m20 = b21 * id, m21 = (-a21 * a00 + a01 * a20) * id, m22 = (a11 * a00 - a01 * a10) * id;
  return [m00, m01, m02, -(m00 * tx + m01 * ty + m02 * tz),
    m10, m11, m12, -(m10 * tx + m11 * ty + m12 * tz),
    m20, m21, m22, -(m20 * tx + m21 * ty + m22 * tz)];
}

function makeBox(elements, min, max, label) {
  // elements: local->world matrix; min/max: the box in that local frame.
  const inv = invertAffine(elements);
  if (!inv) return null;
  const corners = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
    corners.push([
      elements[0] * x + elements[4] * y + elements[8] * z + elements[12],
      elements[1] * x + elements[5] * y + elements[9] * z + elements[13],
      elements[2] * x + elements[6] * y + elements[10] * z + elements[14],
    ]);
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const c of corners) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i]); hi[i] = Math.max(hi[i], c[i]); }
  // Scale of each local axis in world units: point-to-box distances must be
  // measured in metres, so keep the forward matrix columns' lengths.
  const scale = [
    Math.hypot(elements[0], elements[1], elements[2]),
    Math.hypot(elements[4], elements[5], elements[6]),
    Math.hypot(elements[8], elements[9], elements[10]),
  ];
  // World Y of a local point: lets a contact be kept only between step and head height.
  const rowY = [elements[1], elements[5], elements[9], elements[13]];
  return { kind: "obb", inv, rowY, min: [...min], max: [...max], scale, label,
    minX: lo[0], minY: lo[1], minZ: lo[2], maxX: hi[0], maxY: hi[1], maxZ: hi[2] };
}

function multiply(a, b) {
  // Column-major 4x4 product a*b.
  const out = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return out;
}

// An upright, round cylinder or cone (local Y kept vertical, equal X / Z scale, full turn): its axis
// and radii in world units. Anything else returns null and is treated as an oriented box.
function uprightCylinder(mesh, label) {
  const p = mesh.geometry.parameters || {};
  const isCone = mesh.geometry.type === "ConeGeometry";
  const top = isCone ? 0 : Number(p.radiusTop), bottom = isCone ? Number(p.radius) : Number(p.radiusBottom);
  const height = Number(p.height);
  if (![top, bottom, height].every(Number.isFinite) || height <= 0) return null;
  if (Number.isFinite(p.thetaLength) && p.thetaLength < Math.PI * 2 - 1e-6) return null;
  const e = mesh.matrixWorld.elements;
  const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
  if (!(sx > 1e-9 && sy > 1e-9 && sz > 1e-9) || Math.abs(sx - sz) > 1e-6 * Math.max(sx, sz)) return null;
  if (Math.abs(e[1]) > 1e-6 * sx || Math.abs(e[9]) > 1e-6 * sz || e[5] <= 0 || Math.hypot(e[4], e[6]) > 1e-6 * sy) return null;
  const yLow = e[13] - e[5] * height / 2, yHigh = e[13] + e[5] * height / 2;
  const rLow = bottom * sx, rHigh = top * sx, reach = Math.max(rLow, rHigh);
  return { kind: "cylinder", x: e[12], z: e[14], yLow, yHigh, rLow, rHigh, label,
    minX: e[12] - reach, maxX: e[12] + reach, minY: yLow, maxY: yHigh, minZ: e[14] - reach, maxZ: e[14] + reach };
}

function torusSegments(mesh, label) {
  const p = mesh.geometry.parameters || {};
  const radius = Number(p.radius) || 1, tube = Number(p.tube) || 0.4;
  const arc = Number.isFinite(p.arc) ? p.arc : Math.PI * 2;
  const count = Math.max(2, Math.ceil(arc / Math.PI * TORUS_SEGMENTS_PER_HALF_TURN));
  const step = arc / count;
  const chord = 2 * radius * Math.sin(step / 2) + tube;
  const boxes = [];
  for (let i = 0; i < count; i++) {
    const angle = (i + 0.5) * step;
    // Torus lies in its local XY plane; each segment is a box along the arc.
    const c = Math.cos(angle), s = Math.sin(angle);
    const segment = [
      -s, c, 0, 0,
      -c, -s, 0, 0,
      0, 0, 1, 0,
      c * radius, s * radius, 0, 1,
    ];
    const world = multiply(mesh.matrixWorld.elements, segment);
    const box = makeBox(world, [-chord / 2, -tube, -tube], [chord / 2, tube, tube], label);
    if (box) boxes.push(box);
  }
  return boxes;
}

/** Oriented blocker boxes for collider meshes (world matrices must be current). */
export function collectFallenSkyBlockerShapes(meshes) {
  const shapes = [];
  for (const mesh of meshes || []) {
    const geometry = mesh?.geometry;
    if (!geometry?.attributes?.position) continue;
    const label = (mesh.userData?.ownerInstanceId ? mesh.userData.ownerInstanceId + "/" : "") + (mesh.name || "collider");
    if (geometry.type === "TorusGeometry") {
      shapes.push(...torusSegments(mesh, label));
      continue;
    }
    if (geometry.type === "CylinderGeometry" || geometry.type === "ConeGeometry") {
      const cylinder = uprightCylinder(mesh, label);
      if (cylinder) { shapes.push(cylinder); continue; }
    }
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    if (!bb || !Number.isFinite(bb.min.x) || bb.isEmpty?.()) continue;
    const box = makeBox(mesh.matrixWorld.elements, [bb.min.x, bb.min.y, bb.min.z], [bb.max.x, bb.max.y, bb.max.z], label);
    if (box) shapes.push(box);
  }
  return shapes;
}

// Distance (metres) from a point to the box, and the world Y of the box's
// closest point to it.
function pointBoxContact(shape, x, y, z) {
  const m = shape.inv;
  const lx = m[0] * x + m[1] * y + m[2] * z + m[3];
  const ly = m[4] * x + m[5] * y + m[6] * z + m[7];
  const lz = m[8] * x + m[9] * y + m[10] * z + m[11];
  const cx = Math.min(shape.max[0], Math.max(shape.min[0], lx));
  const cy = Math.min(shape.max[1], Math.max(shape.min[1], ly));
  const cz = Math.min(shape.max[2], Math.max(shape.min[2], lz));
  const r = shape.rowY;
  return {
    distance: Math.hypot((lx - cx) * shape.scale[0], (ly - cy) * shape.scale[1], (lz - cz) * shape.scale[2]),
    closestY: r[0] * cx + r[1] * cy + r[2] * cz + r[3],
  };
}

/** Grid index over blocker shapes so a footprint test reads only nearby boxes. */
export function createFallenSkyBlockerIndex(shapes, cell = INDEX_CELL) {
  const cells = new Map();
  for (const shape of shapes) {
    const x0 = Math.floor(shape.minX / cell), x1 = Math.floor(shape.maxX / cell);
    const z0 = Math.floor(shape.minZ / cell), z1 = Math.floor(shape.maxZ / cell);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4096) continue; // a runaway box is a module bug, never a wall
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const key = ix + "," + iz;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(shape);
    }
  }
  return { kind: "fallen-sky-blocker-index", cell, cells, shapes };
}

function nearbyShapes(index, x, z, radius) {
  const { cell, cells } = index;
  const found = new Set();
  for (let ix = Math.floor((x - radius) / cell); ix <= Math.floor((x + radius) / cell); ix++) {
    for (let iz = Math.floor((z - radius) / cell); iz <= Math.floor((z + radius) / cell); iz++) {
      for (const shape of cells.get(ix + "," + iz) || []) found.add(shape);
    }
  }
  return found;
}

/**
 * The shapes a standing body overlaps: an upright column of radius `radius`
 * from feet + stepHeight to feet + height (flat ends, so the top of an arch
 * opening above the head and a curb below the step never count).
 * Returns [] when the spot is clear.
 */
export function fallenSkyCapsuleContacts(position, radius, index, options = {}) {
  const stepHeight = Number.isFinite(options.stepHeight) ? options.stepHeight : FALLEN_SKY_STEP_HEIGHT;
  const height = Number.isFinite(options.height) ? options.height : FALLEN_SKY_ACTOR_HEIGHT;
  const { x, y, z } = position;
  const bottom = y + stepHeight, top = y + height;
  const contacts = [];
  const candidates = index?.kind === "fallen-sky-blocker-index" ? nearbyShapes(index, x, z, radius) : (index || []);
  for (const shape of candidates) {
    if (x + radius <= shape.minX || x - radius >= shape.maxX || z + radius <= shape.minZ || z - radius >= shape.maxZ) continue;
    if (top <= shape.minY || bottom >= shape.maxY) continue;
    if (shape.kind === "cylinder") {
      // Upright column against upright round solid: overlap in height, then compare the
      // horizontal distance with the solid's radius at heights both share.
      const lo = Math.max(bottom, shape.yLow), hi = Math.min(top, shape.yHigh);
      const d = Math.hypot(x - shape.x, z - shape.z);
      const radiusAt = (h) => shape.rLow + (shape.rHigh - shape.rLow) * (h - shape.yLow) / (shape.yHigh - shape.yLow);
      if (d < Math.max(radiusAt(lo), radiusAt(hi)) + radius) contacts.push(shape);
      continue;
    }
    // Sample the column's axis every 0.2 m. A contact counts only where the
    // box's nearest point is itself between step and head height.
    const samples = Math.max(2, Math.ceil((top - bottom) / 0.2) + 1);
    for (let i = 0; i < samples; i++) {
      const sy = bottom + (top - bottom) * i / (samples - 1);
      const { distance, closestY } = pointBoxContact(shape, x, sy, z);
      if (distance < radius && closestY >= bottom - 1e-6 && closestY <= top + 1e-6) { contacts.push(shape); break; }
    }
  }
  return contacts;
}

export function isFallenSkyCapsuleBlocked(position, radius, index, options = {}) {
  return fallenSkyCapsuleContacts(position, radius, index, options).length > 0;
}
