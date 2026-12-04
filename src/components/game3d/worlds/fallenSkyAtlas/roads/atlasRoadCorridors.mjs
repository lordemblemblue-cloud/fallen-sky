// Keep clear of the RoadForge roads on the owner's atlas: for towns, landscaping, scatter and
// anything else placed by world position. Reads the generated atlasRoadPaths.mjs only (no
// three.js, no world build), so it is cheap to import anywhere.
//   nearestAtlasRoad(x, z) -> { route, distance (to the centre line), edge (to the road's edge,
//     negative = on the road), point: [x, z] on the centre line, tile, piece, territory }
//   isClearOfAtlasRoads(x, z, radius = 0, margin = 1) -> true when a footprint of `radius`
//     around (x, z) stays `margin` metres off every road's edge.
import { ATLAS_ROAD_PATHS } from "./atlasRoadPaths.mjs";

export { ATLAS_ROAD_PATHS };
export const ATLAS_ROAD_CELL = 32;

const segments = [];
const cells = new Map();
for (const route of ATLAS_ROAD_PATHS.routes) {
  for (let i = 0; i + 1 < route.joints.length; i++) {
    const [ax, , az] = route.joints[i], [bx, , bz] = route.joints[i + 1];
    const seg = { route: route.id, tile: i, ax, az, bx, bz, piece: route.pieces[i], territory: route.territories[i] };
    segments.push(seg);
    const pad = ATLAS_ROAD_PATHS.halfWidth;
    for (let cx = Math.floor((Math.min(ax, bx) - pad) / ATLAS_ROAD_CELL); cx <= Math.floor((Math.max(ax, bx) + pad) / ATLAS_ROAD_CELL); cx++) {
      for (let cz = Math.floor((Math.min(az, bz) - pad) / ATLAS_ROAD_CELL); cz <= Math.floor((Math.max(az, bz) + pad) / ATLAS_ROAD_CELL); cz++) {
        const key = cx + "," + cz;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(seg);
      }
    }
  }
}

const PIECES = { e: "endcap", s: "straight", b: "bridge" };
const TERRITORY = { f: "forest", w: "winter", d: "desert" };

function nearestIn(list, x, z, best) {
  for (const s of list) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
    const px = s.ax + dx * t, pz = s.az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.distance) Object.assign(best, { seg: s, distance: d, point: [px, pz] });
  }
  return best;
}

/** The nearest road to (x, z); searches outwards cell ring by cell ring, all roads if needed. */
export function nearestAtlasRoad(x, z) {
  const best = { seg: null, distance: Infinity, point: null };
  const cx = Math.floor(x / ATLAS_ROAD_CELL), cz = Math.floor(z / ATLAS_ROAD_CELL);
  for (let r = 0; r <= 4; r++) {
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const list = cells.get(cx + dx + "," + (cz + dz));
      if (list) nearestIn(list, x, z, best);
    }
    if (best.distance <= r * ATLAS_ROAD_CELL) break;
  }
  if (!best.seg || best.distance > 4 * ATLAS_ROAD_CELL) nearestIn(segments, x, z, best);
  const s = best.seg;
  return { route: s.route, distance: best.distance, edge: best.distance - ATLAS_ROAD_PATHS.halfWidth, point: best.point,
    tile: s.tile, piece: PIECES[s.piece], territory: TERRITORY[s.territory] };
}

export function isClearOfAtlasRoads(x, z, radius = 0, margin = 1) {
  return nearestAtlasRoad(x, z).edge >= radius + margin;
}

/** Every road segment (tile) as { route, tile, ax, az, bx, bz, piece, territory } letters. */
export function atlasRoadSegments() {
  return segments.slice();
}
