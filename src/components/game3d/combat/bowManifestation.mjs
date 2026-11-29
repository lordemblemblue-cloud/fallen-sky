// Where the bow's spirit manifestations stand (owner 2026-11-28; docs/game3d/BOW_SPIRIT_20261128.md). Pure maths: no
// three.js, no DOM. The values are combat/BowCinematicRules.mjs's (BOW_CINEMATIC.sequence and .manifestation).
//
// The owner's answers: the spirit appears "Around the target", "a new side each shot", "About 3.5 m" ("the same
// distance as the blink dodge"), "3 shots", then "All spirits fire at once": "Every spirit reappears around you and
// they all release together". Defaults until the owner confirms (MI-FS-BOW-04): the ring circles the hero (around
// 'hero'), its sides taken from the line toward the target; with no target the line toward the reticle's aim point.
//
// Positions are { x, y, z } (y up, metres). Directions on the ground are { x, z }. This world's convention: a facing
// yaw looks along (sin yaw, cos yaw), and the left of a direction d is (d.z, -d.x).
import { BOW_CINEMATIC } from './BowCinematicRules.mjs';

const DEG = Math.PI / 180;
const finitePoint = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.z);
const copy = (p) => ({ x: Number(p.x) || 0, y: Number.isFinite(p.y) ? p.y : 0, z: Number(p.z) || 0 });

/** The unit direction on the ground from `a` toward `b`, or null when they stand in the same place. */
export function groundDirection(a, b) {
  if (!finitePoint(a) || !finitePoint(b)) return null;
  const dx = b.x - a.x, dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  return length > 1e-6 ? { x: dx / length, z: dz / length } : null;
}

/** `dir` turned by `degrees` on the ground: + toward its left (90 = left, -90 = right, 180 = behind). */
export function turnDirection(dir, degrees) {
  const a = (Number(degrees) || 0) * DEG, c = Math.cos(a), s = Math.sin(a);
  return { x: dir.x * c + dir.z * s, z: dir.z * c - dir.x * s };
}

/** The yaw that faces from `p` toward `target` (forward = (sin yaw, cos yaw)). */
export function yawFacing(p, target) {
  return Math.atan2((Number(target?.x) || 0) - (Number(p?.x) || 0), (Number(target?.z) || 0) - (Number(p?.z) || 0));
}

/**
 * What the ring circles and the line its sides are measured from, for a shot from `origin` (the hero's physical spot):
 *   target       the target's point (a lock-on, or what the reticle covers), or null
 *   aimPoint     where the reticle's ray lands (no target: noTarget 'aim')
 *   aimDirection the camera's forward on the ground: the last resort
 * Returns { center, reference, face }: the ring's centre, the 0-degree side (unit), and the point the spirits face.
 */
export function manifestationRing({ origin, target = null, aimPoint = null, aimDirection = null, config = BOW_CINEMATIC,
  around = config.manifestation.around } = {}) {
  const o = copy(origin);
  const goal = finitePoint(target) ? copy(target) : finitePoint(aimPoint) ? copy(aimPoint) : null;
  const fallback = aimDirection && Number.isFinite(aimDirection.x) && Number.isFinite(aimDirection.z)
    && Math.hypot(aimDirection.x, aimDirection.z) > 1e-6
    ? { x: aimDirection.x / Math.hypot(aimDirection.x, aimDirection.z), z: aimDirection.z / Math.hypot(aimDirection.x, aimDirection.z) }
    : { x: 0, z: 1 };
  const toward = (goal && groundDirection(o, goal)) || fallback;
  const face = goal || { x: o.x + toward.x * 20, y: o.y, z: o.z + toward.z * 20 };
  if (around === 'target' && finitePoint(target)) {
    // a ring around the target itself, its 0-degree side the one facing the hero
    const t = copy(target);
    return { center: t, reference: groundDirection(t, o) || { x: -toward.x, z: -toward.z }, face: t };
  }
  return { center: o, reference: toward, face };
}

/** The bearing of manifestation `index` (0-based), in degrees from the ring's reference side. */
export function manifestationBearing(index, config = BOW_CINEMATIC) {
  const list = config.manifestation.bearingsDeg;
  const n = list.length;
  return list[((Math.trunc(Number(index) || 0) % n) + n) % n];
}

/**
 * Where manifestation `index` should stand before any collision is considered: { desired, face, bearingDeg, yaw }.
 * `desired` is on the ring at displacementMeters (y the origin's: the sweep finds the ground); the spirit faces `face`.
 */
export function manifestationSpot({ origin, target = null, aimPoint = null, aimDirection = null, index = 0,
  config = BOW_CINEMATIC, around } = {}) {
  const ring = manifestationRing({ origin, target, aimPoint, aimDirection, config, around });
  const bearingDeg = manifestationBearing(index, config);
  const side = turnDirection(ring.reference, bearingDeg);
  const reach = Math.max(0, Number(config.sequence.displacementMeters) || 0);
  const desired = { x: ring.center.x + side.x * reach, y: copy(origin).y, z: ring.center.z + side.z * reach };
  return { desired, face: ring.face, bearingDeg, yaw: yawFacing(desired, ring.face) };
}

/**
 * The finisher's spirits: every one reappears around the hero (owner: "around you"), on the sides the sequence used,
 * all facing the target. Returns one entry per shot of the standard sequence, as manifestationSpot does.
 */
export function finisherSpots({ origin, target = null, aimPoint = null, aimDirection = null, config = BOW_CINEMATIC } = {}) {
  const count = Math.max(0, Math.trunc(Number(config.sequence.standardLength) || 0));
  const spots = [];
  for (let i = 0; i < count; i++) {
    spots.push(manifestationSpot({ origin, target, aimPoint, aimDirection, index: i, config, around: 'hero' }));
  }
  return spots;
}

/**
 * A spirit's spot checked against the world, with the world's own probes:
 *   sweep(from, dir, distance) -> { x, y, z, travelled, blocked }   the hero's own collision walked from the origin
 *                                  toward the spot (player/game3dBlinkDodge.mjs planBlinkDestination with blinkStepTo)
 *   clear(point) -> { x, y, z }                                     out of every enemy body (a dodge materializes the
 *                                  hero there; combat/phantomBlade resolveClearSpot)
 * Returns { x, y, z, travelled, blocked }: never through a wall, off a ledge or into an enemy.
 */
export function validateSpiritSpot({ origin, desired, sweep, clear = null } = {}) {
  const o = copy(origin);
  const dir = groundDirection(o, desired);
  const reach = finitePoint(desired) ? Math.hypot(desired.x - o.x, desired.z - o.z) : 0;
  let spot = { ...o, travelled: 0, blocked: null };
  if (dir && reach > 1e-6 && typeof sweep === 'function') {
    const run = sweep(o, dir, reach);
    if (run && Number.isFinite(run.x) && Number.isFinite(run.z))
      spot = { x: run.x, y: Number.isFinite(run.y) ? run.y : o.y, z: run.z, travelled: Number(run.travelled) || 0, blocked: run.blocked ?? null };
  }
  if (typeof clear === 'function') {
    const out = clear({ x: spot.x, y: spot.y, z: spot.z });
    if (out && Number.isFinite(out.x) && Number.isFinite(out.z)) spot = { ...spot, x: out.x, y: Number.isFinite(out.y) ? out.y : spot.y, z: out.z };
  }
  return spot;
}
