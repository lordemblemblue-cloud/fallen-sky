// Teleporting from the map (owner, 2026-12-07: "You also need to have teleport points, such as if you want to teleport
// to a certain area, you should be able to do so by doing it from your map. You use the same spawn points, or we can
// create new points on the map that are unlockable teleportation points. But for the sake of this particular add-on,
// we can just unlock all of them").
//
// The points are the atlas's respawn points (death/atlasRespawnPoints.mjs): the Wolfveil Town gate, one at each named
// place and the wayshrines between them. Each point has an unlock flag so they can be earned later; for now every one
// is open (MAP_TELEPORT_RULES.unlockAll). The map asks the world with a window event; the world checks the point
// against its own registry (never a position sent by the page), finds the landing with the respawn's own ground and
// footprint test, and answers.
/* global window, CustomEvent, setTimeout */
import { ATLAS_RESPAWN_POINTS } from './atlasRespawnPoints.mjs';

export const MAP_TELEPORT_EVENT = 'fallenSkyMapTeleport';
export const MAP_TELEPORT_RULES = Object.freeze({
  unlockAll: true, // the owner: "for the sake of this particular add-on, we can just unlock all of them"
  cooldownSeconds: 3, // one jump at a time
});

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Where a point lies from the town gate (the atlas's +z is north on its maps): "640 m NE". */
export function fromTown(p, town = { x: 0, z: -14 }) {
  const dx = p.x - town.x, dz = p.z - town.z, d = Math.hypot(dx, dz);
  const dir = COMPASS[Math.round(((Math.atan2(dx, dz) / (Math.PI * 2)) * 8 + 8)) % 8];
  return `${Math.round(d / 10) * 10} m ${dir}`;
}
/**
 * The teleport points with their unlock state: the town first, then the places by name, then the wayshrines (those
 * sharing a name told apart by where they lie from the town).
 */
export function mapTeleportPoints({ points = ATLAS_RESPAWN_POINTS, unlocked = null, unlockAll = MAP_TELEPORT_RULES.unlockAll } = {}) {
  const open = (p) => unlockAll || !!p.default || !!unlocked?.has?.(p.id);
  const town = points.find((p) => p.kind === 'start') || { x: 0, z: -14 };
  const named = new Map();
  for (const p of points) named.set(p.label, (named.get(p.label) || 0) + 1);
  const rank = { start: 0, place: 1 };
  return points
    .map((p) => Object.freeze({ id: p.id, kind: p.kind, code: p.code || null, x: p.x, z: p.z, unlocked: open(p),
      label: named.get(p.label) > 1 ? `${p.label} · ${fromTown(p, town)}` : p.label }))
    .sort((a, b) => (rank[a.kind] ?? 2) - (rank[b.kind] ?? 2) || a.label.localeCompare(b.label, undefined, { numeric: true }));
}

/**
 * Why a teleport cannot happen now, or null. state: { ready, onAtlas, alive, inCave, riding, mounted, secondsSinceLast,
 * point (the registry's point or null), unlocked }.
 */
export function mapTeleportRefusal(state = {}) {
  if (!state.ready) return 'The world is not ready yet.';
  if (!state.onAtlas) return 'Teleport points are on the open world map.';
  if (!state.point) return 'That teleport point is not known.';
  if (state.unlocked === false) return `${state.point.label} is not unlocked yet.`;
  if (!state.alive) return 'You cannot teleport while down.';
  if (state.inCave) return 'Leave the cave first.';
  if (state.riding) return 'Get off the coaster first.';
  if (state.mounted) return 'Dismount first.';
  if (Number.isFinite(state.secondsSinceLast) && state.secondsSinceLast < MAP_TELEPORT_RULES.cooldownSeconds) return 'Teleporting… one moment.';
  return null;
}

/** Ask the world to teleport to a point. Resolves { ok, reason?, label? }; { ok: false } if nothing answers. */
export function requestMapTeleport(pointId, { target = typeof window !== 'undefined' ? window : null, timeoutMs = 1500 } = {}) {
  return new Promise((resolve) => {
    if (!target) { resolve({ ok: false, reason: 'No world to teleport in.' }); return; }
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    target.dispatchEvent(new CustomEvent(MAP_TELEPORT_EVENT, { detail: { pointId, respond: finish } }));
    setTimeout(() => finish({ ok: false, reason: 'The world did not answer.' }), timeoutMs);
  });
}
