// Whole-body hit volumes (owner, 2026-12-05: "The entire body should be hitbox, not certain points of it").
//
// A large target (the story dragons, the mini-bosses) can offer `getBodyVolumes()`: a list of world-space spheres
// { x, y, z, r, part } that cover its whole body in its CURRENT pose: head, neck, back, tail, wings and legs.
// Bow shots, melee and dagger strikes, magic reach and the middle-click lock-on test these spheres, computed
// when the hit is checked (no cached bounds, so no delay behind a moving body). A target without the hook keeps
// its old single-point rules. This file only measures; damage, timing and animation stay where they are.

const finite = (v) => Number.isFinite(v);

/** The target's body volumes now, or null when it has none (an ordinary enemy). */
export function targetBodyVolumes(target) {
  if (typeof target?.getBodyVolumes !== 'function') return null;
  const list = target.getBodyVolumes();
  return Array.isArray(list) && list.length ? list : null;
}

/**
 * The nearest point where a ray meets a body volume (spheres grown by `pad` metres), or null.
 * `ray`: { origin: {x,y,z}, direction: {x,y,z} (unit) }. Returns { distance, point:{x,y,z}, part, volume, grace }:
 * `grace` is true when only the padding was met.
 */
export function rayHitBodyVolumes(ray, volumes, { pad = 0, far = Infinity } = {}) {
  if (!ray?.origin || !ray?.direction || !Array.isArray(volumes)) return null;
  const o = ray.origin, d = ray.direction;
  let best = null;
  for (const v of volumes) {
    if (!v || !finite(v.x) || !finite(v.y) || !finite(v.z) || !(v.r > 0)) continue;
    const ox = o.x - v.x, oy = o.y - v.y, oz = o.z - v.z;
    const b = ox * d.x + oy * d.y + oz * d.z;
    const c0 = ox * ox + oy * oy + oz * oz;
    for (const [r, grace] of pad > 0 ? [[v.r, false], [v.r + pad, true]] : [[v.r, false]]) {
      const disc = b * b - (c0 - r * r);
      if (disc < 0) continue;
      const s = Math.sqrt(disc);
      let t = -b - s;
      if (t < 0) t = -b + s; // the ray starts inside the sphere
      if (t < 0 || t > far) continue;
      // a real hit always beats a padding-only hit; then the nearest wins
      if (!best || (best.grace && !grace) || (best.grace === grace && t < best.distance)) {
        best = { distance: t, point: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, part: v.part || 'body', volume: v, grace };
      }
      break; // the real sphere was met: its padding adds nothing
    }
  }
  return best;
}

/**
 * The body volume nearest a point and the distance to its surface (0 inside). `flat`: measured on the ground plane,
 * as the game's melee reach is. Returns { distance, volume, point } (point = the volume's centre) or null.
 */
export function nearestBodyVolume(origin, volumes, { flat = true } = {}) {
  if (!origin || !Array.isArray(volumes)) return null;
  let best = null;
  for (const v of volumes) {
    if (!v || !finite(v.x) || !finite(v.z) || !(v.r > 0)) continue;
    const dy = flat ? 0 : (Number(origin.y) || 0) - v.y;
    const centre = Math.hypot(origin.x - v.x, dy, origin.z - v.z);
    const distance = Math.max(0, centre - v.r);
    if (!best || distance < best.distance) best = { distance, volume: v, point: { x: v.x, y: v.y, z: v.z } };
  }
  return best;
}

/** The sphere around all of a body's volumes (a cheap first test). */
export function bodyVolumesBounds(volumes) {
  if (!Array.isArray(volumes) || !volumes.length) return null;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of volumes) {
    minX = Math.min(minX, v.x - v.r); maxX = Math.max(maxX, v.x + v.r);
    minY = Math.min(minY, v.y - v.r); maxY = Math.max(maxY, v.y + v.r);
    minZ = Math.min(minZ, v.z - v.r); maxZ = Math.max(maxZ, v.z + v.r);
  }
  const x = (minX + maxX) / 2, y = (minY + maxY) / 2, z = (minZ + maxZ) / 2;
  return { x, y, z, r: Math.hypot(maxX - x, maxY - y, maxZ - z),
    min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ } };
}

/**
 * Spheres along a line, a to b, `count` of them (ends included), for limbs, wing bones and tails.
 * Returns the volumes, pushed onto `out` when given.
 */
export function volumesAlong(a, b, r, part, count = 3, out = []) {
  const n = Math.max(2, Math.round(count));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, r, part });
  }
  return out;
}

// a click that meets nothing still locks a large body (a story dragon, a mini-boss) whose nearest part is within this
// angle of the reticle and this far away (owner 2026-12-05: "it's almost close to impossible to lock onto it")
export const LOCK_ON_SOFT = Object.freeze({ degrees: 14, far: 90 });

/** The large body nearest the reticle's line, within LOCK_ON_SOFT, or null. `ray`: { origin, direction } (unit). */
export function softLockBody(ray, targets, cfg = LOCK_ON_SOFT) {
  if (!ray?.origin || !ray?.direction) return null;
  const o = ray.origin, d = ray.direction;
  let best = null;
  for (const en of targets || []) {
    if (!en?.alive || en.dying || en.defeated || en.group?.visible === false) continue;
    const volumes = targetBodyVolumes(en);
    if (!volumes) continue;
    for (const v of volumes) {
      const dx = v.x - o.x, dy = v.y - o.y, dz = v.z - o.z;
      const dist = Math.hypot(dx, dy, dz);
      if (!(dist > 1e-6) || dist - v.r > cfg.far) continue;
      const along = (dx * d.x + dy * d.y + dz * d.z) / dist;
      if (along <= 0) continue; // behind the camera
      // the angle off the reticle to the part's edge (its own size counts)
      const off = Math.acos(Math.min(1, along)) - Math.asin(Math.min(1, v.r / dist));
      const deg = Math.max(0, off) * 180 / Math.PI;
      if (deg <= cfg.degrees && (!best || deg < best.deg || (deg === best.deg && dist < best.dist))) best = { en, deg, dist };
    }
  }
  return best;
}
