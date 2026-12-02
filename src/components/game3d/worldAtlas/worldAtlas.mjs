// The atlas query interface: where each map package sits in the world, which realities it exists in, and how far a
// point is from it. MAP01 owns the data (worldAtlas/data/); the streamer, the dev lab and the packages only read it.
//
// A package entry:
//   placement  { origin: [x, y, z], yawDeg } world transform of the package's local datum, or null while unplaced
//   footprint  { kind: 'rect', minX, maxX, minZ, maxZ } | { kind: 'polygon', points: [[x, z], ...] } in world metres
//   realities  the realities its content exists in (a subset of the package meta's)
//   space      'surface' | 'interior' | 'isolated'
//   status     'PROPOSED' (MAP01's proposal for the owner) | 'SURVEYED' (measured) | 'UNPLACED' (no placement allowed)
//   overlapAllowed  true only where the book allows a bounded two-reality overlap
//   streaming  optional { activateMeters, prefetchMeters, releaseMeters } overriding the streamer defaults
import { REALITIES } from './mapPackageContract.mjs';

const ATLAS_STATUSES = new Set(['PROPOSED', 'SURVEYED', 'UNPLACED']);

function rectOfPolygon(points) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  return { minX, maxX, minZ, maxZ };
}

function pointInPolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, zi] = points[i], [xj, zj] = points[j];
    if (((zi > z) !== (zj > z)) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToSegment(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
}

/** Distance (m) from a point to a footprint: 0 inside, Infinity for none. */
export function distanceToFootprint(footprint, x, z) {
  if (!footprint) return Infinity;
  if (footprint.kind === 'rect') {
    const dx = Math.max(footprint.minX - x, 0, x - footprint.maxX);
    const dz = Math.max(footprint.minZ - z, 0, z - footprint.maxZ);
    return Math.hypot(dx, dz);
  }
  if (footprint.kind === 'polygon') {
    if (pointInPolygon(x, z, footprint.points)) return 0;
    let best = Infinity;
    const p = footprint.points;
    for (let i = 0; i < p.length; i += 1) best = Math.min(best, distanceToSegment(x, z, p[i], p[(i + 1) % p.length]));
    return best;
  }
  return Infinity;
}

/** The bounding rectangle of a footprint. */
export function footprintBounds(footprint) {
  if (!footprint) return null;
  if (footprint.kind === 'rect') return { minX: footprint.minX, maxX: footprint.maxX, minZ: footprint.minZ, maxZ: footprint.maxZ };
  if (footprint.kind === 'polygon') return rectOfPolygon(footprint.points);
  return null;
}

/** Check atlas package entries. Returns { ok, errors }. */
export function validateAtlasPackages(packages) {
  const errors = [];
  for (const [id, entry] of Object.entries(packages || {})) {
    const at = `atlas ${id}`;
    if (!ATLAS_STATUSES.has(entry.status)) errors.push(`${at}: status must be PROPOSED, SURVEYED or UNPLACED`);
    if (!Array.isArray(entry.realities) || !entry.realities.length || !entry.realities.every((r) => REALITIES.includes(r))) {
      errors.push(`${at}: realities must be listed from ${REALITIES.join(', ')}`);
    }
    if (entry.status === 'UNPLACED') {
      if (entry.placement !== null || entry.footprint !== null) errors.push(`${at}: an UNPLACED package has no placement or footprint`);
      continue;
    }
    if (entry.realities?.includes('unplaced')) errors.push(`${at}: the unplaced reality cannot be placed`);
    const o = entry.placement?.origin;
    if (!Array.isArray(o) || o.length !== 3 || !o.every(Number.isFinite) || !Number.isFinite(entry.placement?.yawDeg)) {
      errors.push(`${at}: placement needs origin [x, y, z] and yawDeg`);
    }
    const f = entry.footprint;
    if (!f) errors.push(`${at}: a placed package needs a footprint`);
    else if (f.kind === 'rect') {
      if (!(f.minX < f.maxX && f.minZ < f.maxZ)) errors.push(`${at}: footprint rect is empty`);
    } else if (f.kind === 'polygon') {
      if (!Array.isArray(f.points) || f.points.length < 3) errors.push(`${at}: footprint polygon needs 3+ points`);
    } else errors.push(`${at}: footprint kind must be rect or polygon`);
    if (entry.overlapAllowed !== undefined && typeof entry.overlapAllowed !== 'boolean') errors.push(`${at}: overlapAllowed must be boolean`);
  }
  return { ok: errors.length === 0, errors };
}

export function createWorldAtlas({ packages }) {
  const { ok, errors } = validateAtlasPackages(packages);
  if (!ok) throw new Error(`world atlas: ${errors.join('; ')}`);
  const table = new Map(Object.entries(packages));
  const entry = (id) => table.get(id) || null;
  return {
    ids: () => [...table.keys()].sort(),
    has: (id) => table.has(id),
    entry,
    isPlaced: (id) => !!entry(id) && entry(id).status !== 'UNPLACED' && !!entry(id).placement,
    placementOf: (id) => entry(id)?.placement || null,
    footprintOf: (id) => entry(id)?.footprint || null,
    realitiesOf: (id) => entry(id)?.realities || [],
    allowsOverlap: (id) => entry(id)?.overlapAllowed === true,
    streamingOf: (id) => entry(id)?.streaming || null,
    distanceTo: (id, x, z) => distanceToFootprint(entry(id)?.footprint || null, x, z),
    /** Placed packages that exist in `reality`, nearest first, within `radius` of the point. */
    packagesAround(x, z, radius, reality) {
      const out = [];
      for (const [id, e] of table) {
        if (e.status === 'UNPLACED' || !e.placement) continue;
        if (reality && !e.realities.includes(reality)) continue;
        const d = distanceToFootprint(e.footprint, x, z);
        if (d <= radius) out.push({ id, distance: d });
      }
      return out.sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));
    },
  };
}
