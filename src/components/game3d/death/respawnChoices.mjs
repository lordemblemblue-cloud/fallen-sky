// Which respawn points the death panel offers, nearest first (owner, 2026-12-06: "if you're close to one, you should be
// [respawning at] it"). Pure functions: no React, no three.js. North is +z, as on the in-game map.
import { ATLAS_RESPAWN_POINTS } from './atlasRespawnPoints.mjs';

const finite = Number.isFinite;
const COMPASS = Object.freeze(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);

/** The compass direction from `from` to `to` ('N' is +z, 'E' is +x), or '' when they are the same place. */
export function compassBearing(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  if (!finite(dx) || !finite(dz) || Math.hypot(dx, dz) < 1) return '';
  const deg = (Math.atan2(dx, dz) * 180 / Math.PI + 360) % 360;
  return COMPASS[Math.round(deg / 45) % 8];
}

export function nearestRespawnPoint(position, points = ATLAS_RESPAWN_POINTS) {
  if (!finite(position?.x) || !finite(position?.z) || !points.length) return points.find((p) => p.default) || points[0] || null;
  let best = null, bestD = Infinity;
  for (const p of points) {
    const d = Math.hypot(p.x - position.x, p.z - position.z);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

/**
 * The points to offer from where the player fell: the `limit` nearest, nearest first, each with its distance (m) and
 * compass direction, and the default point (the Wolfveil Town gate) last when it is not among them, so the way home is
 * always there.
 */
export function rankRespawnPoints(position, points = ATLAS_RESPAWN_POINTS, { limit = 5 } = {}) {
  const at = finite(position?.x) && finite(position?.z) ? position : null;
  const ranked = points.map((p) => ({ ...p, distance: at ? Math.round(Math.hypot(p.x - at.x, p.z - at.z)) : null,
    bearing: at ? compassBearing(at, p) : '' }))
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
  const shown = ranked.slice(0, Math.max(1, limit));
  const home = ranked.find((p) => p.default);
  if (home && !shown.includes(home)) shown.push(home);
  return shown;
}

/** The one line under a point's name in the panel. */
export function respawnPointDetail(point) {
  const where = point.kind === 'start' ? 'Town gate' : point.kind === 'wayshrine' ? (point.near ? 'Wayshrine near ' + point.near : 'Wayshrine')
    : point.kind === 'place' ? 'Landmark' : point.temporary ? 'Safe ground near where you fell'
      : point.default ? 'Town spawn' : point.detail || 'Checkpoint';
  const far = finite(point.distance) ? `${point.distance} m${point.bearing ? ' ' + point.bearing : ''}` : '';
  return far ? `${where} · ${far}` : where;
}
