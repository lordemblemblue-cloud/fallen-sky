// Who and where a ranged Arcana spell is aimed (owner 2026-12-05: "make sure each skill if it is range can be cast
// and aimed at the target ... it seem like the skill doesnt hit the target and or doesnt go far enough").
// Pure flat {x, z} maths, so the priority below is unit-tested (tests/game3d-magic-arcana.test.mjs);
// magicWorldRuntime.mjs adds the camera trace (BowCameraAim, the bow's own) and the ground height.

import { targetBodyVolumes, nearestBodyVolume } from '../../combat/bodyHitVolumes.mjs';

export const MAGIC_AIM = Object.freeze({
  assistDeg: 30, // where the camera looks: an enemy within 30° of it is the one the player means
  facingDeg: 75, // the hero's facing, when the camera finds nothing; never wide enough to reach behind
  minAimDistance: 2, // a spell aimed at the ground at the hero's feet still leaves the hand
});

const posOf = (en) => en?.group?.position;
export const flatDistance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

/** Distance from the hero to an enemy's edge (its hit radius), on the ground plane. */
export function aimReach(origin, en) {
  // a large body (the story dragons, mini-bosses): to its nearest part as it is now (combat/bodyHitVolumes.mjs)
  const volumes = targetBodyVolumes(en);
  if (volumes) return nearestBodyVolume(origin, volumes)?.distance ?? Infinity;
  const p = posOf(en);
  return p ? Math.max(0, flatDistance(origin, p) - (Number(en.hitRadius) || 0)) : Infinity;
}

/** Is the enemy within `degrees` of the flat unit direction `dir`? (One standing on the hero always is.) */
export function withinAimCone(origin, dir, en, degrees) {
  const p = posOf(en);
  if (!p || !dir) return false;
  const dx = p.x - origin.x, dz = p.z - origin.z;
  const d = Math.hypot(dx, dz);
  return d < 0.5 || (dx * dir.x + dz * dir.z) / d >= Math.cos(degrees * Math.PI / 180);
}

/**
 * The spell's primary target, in order: the locked target (lock-on or a clicked enemy); the one under the screen's
 * centre dot (`reticleTarget`: a value, or a function so the trace only runs when needed); the nearest within 30° of
 * where the camera looks; the nearest within 75° of the hero's facing. Self-centred spells take any direction.
 * Training dummies (`practice`) are picked only where the player aims (locked, under the dot, or within the camera's
 * 30° after every real enemy), never by facing. Nothing beyond `reach` is ever picked.
 * @returns {{ primary: object|null, how: 'locked'|'reticle'|'assist'|'facing'|null }}
 */
export function pickMagicPrimary({
  origin, reach, selfCentred = false, lockedId = null, reticleTarget = null,
  cameraDir = null, facingDir = null, enemies = [], practice = [],
}) {
  const candidates = [...enemies, ...practice];
  const inReach = (en) => aimReach(origin, en) <= reach;
  const nearest = (list) => [...list].sort((a, b) => aimReach(origin, a) - aimReach(origin, b))[0] || null;
  if (lockedId != null) {
    const locked = candidates.find(en => String(en.id) === String(lockedId) && inReach(en));
    if (locked) return { primary: locked, how: 'locked' };
  }
  if (!selfCentred && reticleTarget) {
    let hit;
    try { hit = typeof reticleTarget === 'function' ? reticleTarget() : reticleTarget; } catch { hit = null; }
    if (hit && candidates.includes(hit) && inReach(hit)) return { primary: hit, how: 'reticle' };
  }
  const spread = (deg) => (selfCentred ? 180 : deg);
  if (cameraDir) {
    const aimed = (en) => inReach(en) && withinAimCone(origin, cameraDir, en, spread(MAGIC_AIM.assistDeg));
    const primary = nearest(enemies.filter(aimed)) || nearest(practice.filter(aimed));
    if (primary) return { primary, how: 'assist' };
  }
  if (facingDir) {
    const primary = nearest(enemies.filter(en => inReach(en) && withinAimCone(origin, facingDir, en, spread(MAGIC_AIM.facingDeg))));
    if (primary) return { primary, how: 'facing' };
  }
  return { primary: null, how: null };
}

/**
 * How far along the flat unit direction `dir` a spell with nothing to hit flies: to where the centre dot meets the
 * world (`point`, from the camera trace), kept between 2 m and the spell's range. No point: the full range.
 */
export function magicAimDistance(origin, dir, point, range) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return range;
  const along = (point.x - origin.x) * dir.x + (point.z - origin.z) * dir.z;
  return Math.max(Math.min(MAGIC_AIM.minAimDistance, range), Math.min(range, along));
}
